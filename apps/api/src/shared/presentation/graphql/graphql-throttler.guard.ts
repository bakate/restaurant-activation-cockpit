import type { ExecutionContext } from "@nestjs/common";
import { Injectable } from "@nestjs/common";
import { type GqlContextType, GqlExecutionContext } from "@nestjs/graphql";
import { ThrottlerGuard } from "@nestjs/throttler";

import type { GraphQLRequestContext } from "./graphql-context";

// The rate limit of the REST routes, applied to GraphQL operations too: their request and
// response live in the GraphQL context, not in the HTTP arguments.
@Injectable()
export class GraphQLAwareThrottlerGuard extends ThrottlerGuard {
  protected override getRequestResponse(context: ExecutionContext) {
    if (context.getType<GqlContextType>() !== "graphql") {
      return super.getRequestResponse(context);
    }

    const { req, res } =
      GqlExecutionContext.create(context).getContext<GraphQLRequestContext>();

    return { req, res };
  }
}
