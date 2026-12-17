import type { ApolloServerPlugin } from "@apollo/server";
import type { ApolloDriverConfig } from "@nestjs/apollo";
import { Logger } from "@nestjs/common";
import { GraphQLError, type GraphQLFormattedError } from "graphql";
import depthLimit from "graphql-depth-limit";
// The CommonJS build: its ESM build imports graphql's .mjs files by name, a second copy of graphql
// next to the one Nest requires, which then rejects the schema as "from another realm".
import { getComplexity, simpleEstimator } from "graphql-query-complexity/cjs";

import { notingRequestOperations } from "#src/shared/infrastructure/telemetry/graphql-operation-names";
import { createRequestContext } from "./graphql-context";

export const GRAPHQL_PATH = "/graphql";

// The deepest view, a call list entry's restaurant and its similar restaurants, is 4 levels deep.
export const maximumQueryDepth = 6;
// One point per field: the cockpit's call list query costs about 35.
export const maximumQueryComplexity = 100;

const tooComplex = (complexity: number): GraphQLError =>
  new GraphQLError(
    `The query costs ${complexity} points, over the limit of ${maximumQueryComplexity}.`,
    { extensions: { code: "QUERY_TOO_COMPLEX", http: { status: 400 } } },
  );

// Rejects an over-complex query once it is parsed and validated, before any resolver runs.
const complexityLimit: ApolloServerPlugin = {
  requestDidStart: async () => ({
    didResolveOperation: async ({ request, document, schema }) => {
      const complexity = getComplexity({
        schema,
        query: document,
        variables: request.variables ?? {},
        ...(request.operationName === undefined ||
        request.operationName === null
          ? {}
          : { operationName: request.operationName }),
        estimators: [simpleEstimator({ defaultComplexity: 1 })],
      });

      if (complexity > maximumQueryComplexity) {
        throw tooComplex(complexity);
      }
    },
  }),
};

const logger = new Logger("GraphQL");

// Expected failures are union types in the schema; an error with a code is for authentication,
// limits and bugs (ADR 0002). A bug's message and stack go to the logs only.
const formatError = (
  formattedError: GraphQLFormattedError,
  error: unknown,
): GraphQLFormattedError => {
  if (formattedError.extensions?.code !== "INTERNAL_SERVER_ERROR") {
    return formattedError;
  }

  logger.error(error);

  return {
    message: "An unexpected error occurred.",
    ...(formattedError.path === undefined ? {} : { path: formattedError.path }),
    extensions: { code: "INTERNAL_SERVER_ERROR" },
  };
};

export const createGraphQLOptions = ({
  isProduction,
  schemaFile,
}: {
  readonly isProduction: boolean;
  // Where the generated SDL is written, committed so a pull request shows a contract change.
  readonly schemaFile: string;
}): Omit<ApolloDriverConfig, "driver"> => ({
  path: GRAPHQL_PATH,
  useGlobalPrefix: true,
  // In production the schema stays in memory: the container never writes the SDL.
  autoSchemaFile: isProduction ? true : schemaFile,
  sortSchema: true,
  introspection: !isProduction,
  playground: false,
  includeStacktraceInErrorResponses: false,
  validationRules: [depthLimit(maximumQueryDepth)],
  plugins: [notingRequestOperations, complexityLimit],
  formatError,
  context: createRequestContext,
});
