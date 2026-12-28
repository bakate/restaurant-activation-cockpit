import type { IncomingMessage } from "node:http";
import type { ApolloDriverConfig } from "@nestjs/apollo";
import type { Span } from "@opentelemetry/api";

// @nestjs/apollo is ESM only and takes the ESM types of @apollo/server, which this CommonJS build
// cannot import by name: the driver's own options give them.
export type ApolloPlugin = NonNullable<ApolloDriverConfig["plugins"]>[number];

// Every GraphQL operation reaches the same route: the request's span would read "POST /api/graphql"
// for all of them. The GraphQL server notes the operation once it has parsed it, and the HTTP
// instrumentation names the request's span after it, "query CallList", when the response ends.
type RequestOperation = {
  readonly type: "query" | "mutation" | "subscription";
  // Missing for an anonymous operation.
  readonly name: string | undefined;
};

const operationByRequest = new WeakMap<IncomingMessage, RequestOperation>();

// The GraphQL server's side: notes each request's operation.
export const notingRequestOperations: ApolloPlugin = {
  requestDidStart: async () => ({
    didResolveOperation: async ({ operation, operationName, contextValue }) => {
      if (operation === undefined) {
        return;
      }

      const { req }: { readonly req: IncomingMessage } = contextValue;

      operationByRequest.set(req, {
        type: operation.operation,
        name: operationName ?? undefined,
      });
    },
  }),
};

// The HTTP instrumentation's side: runs once the route has named the span, and leaves a request
// that ran no GraphQL operation as it is.
export const nameRequestSpanAfterOperation = (
  span: Span,
  request: IncomingMessage,
): void => {
  const operation = operationByRequest.get(request);

  if (operation === undefined) {
    return;
  }

  span.updateName(
    operation.name === undefined
      ? operation.type
      : `${operation.type} ${operation.name}`,
  );
  span.setAttribute("graphql.operation.type", operation.type);

  if (operation.name !== undefined) {
    span.setAttribute("graphql.operation.name", operation.name);
  }
};
