import { z } from "zod";

import type { TypedDocumentString } from "#src/generated/graphql/graphql";

// The demo login sends the picked persona with every request; the API enforces its role (ADR 0005).
const personaHeader = "x-demo-persona";

// Netlify proxies it to the API on the same origin; Vite does in development.
const graphqlEndpoint = "/api/graphql";

// What went wrong, as the cockpit explains it: the views word each kind, never the raw message.
export type RequestFailureKind =
  "unreachable" | "unauthenticated" | "forbidden" | "unexpected";

// An error with a code is for authentication, limits and bugs only (ADR 0002).
const failureKindByCode: Readonly<Record<string, RequestFailureKind>> = {
  UNAUTHENTICATED: "unauthenticated",
  FORBIDDEN: "forbidden",
};

// No answer from the API behind the proxy: down, or waking up on Render's free plan.
const unreachableStatuses: ReadonlySet<number> = new Set([502, 503, 504]);

export class GraphQLRequestError extends Error {
  constructor(
    message: string,
    readonly kind: RequestFailureKind,
  ) {
    super(message);
    this.name = "GraphQLRequestError";
  }
}

// A sleeping API is retried until it has had time to wake up; any other failure once.
const wakeUpRetries = 10;

export const shouldRetryRequest = (failureCount: number, error: unknown) =>
  error instanceof GraphQLRequestError && error.kind === "unreachable"
    ? failureCount < wakeUpRetries
    : failureCount < 1;

// The envelope only: the data inside matches the generated types, which come from the SDL the API
// serves.
const responseEnvelope = z.object({
  data: z.unknown().optional(),
  errors: z
    .array(
      z.object({
        message: z.string(),
        extensions: z.object({ code: z.string().optional() }).optional(),
      }),
    )
    .optional(),
});

const sendRequest = async (init: RequestInit): Promise<Response> => {
  try {
    return await fetch(graphqlEndpoint, init);
  } catch (error) {
    throw new GraphQLRequestError(
      `The API could not be reached: ${String(error)}`,
      "unreachable",
    );
  }
};

const readEnvelope = async (response: Response) => {
  const isJson = response.headers
    .get("content-type")
    ?.includes("application/json");
  const envelope = isJson
    ? responseEnvelope.safeParse(await response.json().catch(() => undefined))
    : undefined;

  if (envelope?.success) {
    return envelope.data;
  }
  throw new GraphQLRequestError(
    `The API answered ${response.status} without a GraphQL response.`,
    unreachableStatuses.has(response.status) ? "unreachable" : "unexpected",
  );
};

export const executeGraphQL = async <TResult, TVariables>({
  document,
  variables,
  personaId,
}: {
  readonly document: TypedDocumentString<TResult, TVariables>;
  readonly variables?: TVariables;
  readonly personaId?: string;
}): Promise<TResult> => {
  const response = await sendRequest({
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      ...(personaId === undefined ? {} : { [personaHeader]: personaId }),
    },
    body: JSON.stringify({ query: document.toString(), variables }),
  });
  const { data, errors = [] } = await readEnvelope(response);
  const [firstError] = errors;

  if (firstError !== undefined) {
    const code = firstError.extensions?.code ?? "";
    throw new GraphQLRequestError(
      firstError.message,
      failureKindByCode[code] ?? "unexpected",
    );
  }
  if (data === undefined || data === null) {
    throw new GraphQLRequestError(
      `The API answered ${response.status} with no data.`,
      "unexpected",
    );
  }

  // biome-ignore lint/plugin/no-type-assertion: codegen types the document from the API's own SDL, and CI checks both are in step (ADR 0002).
  return data as TResult;
};
