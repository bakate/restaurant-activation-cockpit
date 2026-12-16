import type { TypedDocumentString } from "../generated/graphql/graphql";

// The demo login sends the picked persona with every request; the API enforces its role (ADR 0005).
const personaHeader = "x-demo-persona";

// Netlify proxies it to the API on the same origin; Vite does in development.
const graphqlEndpoint = "/api/graphql";

type GraphQLResponse<TResult> = {
  readonly data?: TResult | null;
  readonly errors?: ReadonlyArray<{
    readonly message: string;
    readonly extensions?: { readonly code?: string };
  }>;
};

// An error with a code is for authentication, limits and bugs only (ADR 0002).
export class GraphQLRequestError extends Error {
  constructor(
    message: string,
    readonly code: string | undefined,
  ) {
    super(message);
    this.name = "GraphQLRequestError";
  }
}

// The response matches the generated types: they come from the SDL the API serves.
export const executeGraphQL = async <TResult, TVariables>({
  document,
  variables,
  personaId,
}: {
  readonly document: TypedDocumentString<TResult, TVariables>;
  readonly variables?: TVariables;
  readonly personaId?: string;
}): Promise<TResult> => {
  const response = await fetch(graphqlEndpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      ...(personaId === undefined ? {} : { [personaHeader]: personaId }),
    },
    body: JSON.stringify({ query: document.toString(), variables }),
  });
  const body = (await response.json()) as GraphQLResponse<TResult>;
  const [firstError] = body.errors ?? [];

  if (firstError !== undefined) {
    throw new GraphQLRequestError(
      firstError.message,
      firstError.extensions?.code,
    );
  }
  if (body.data === undefined || body.data === null) {
    throw new GraphQLRequestError(
      `The API answered ${response.status}.`,
      undefined,
    );
  }

  return body.data;
};
