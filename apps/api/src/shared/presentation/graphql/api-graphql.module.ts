import { join } from "node:path";
import { ApolloDriver, type ApolloDriverConfig } from "@nestjs/apollo";
import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { GraphQLModule } from "@nestjs/graphql";

import type { AppConfigService } from "#src/config/app.config";
import { createGraphQLOptions } from "./graphql-options";

// apps/api/schema.gql, from src/ and from dist/ alike.
const schemaFile = join(__dirname, "../../../../schema.gql");

// The graph of the cockpit and the MCP server (ADR 0002), code-first: each module brings its
// resolvers, and the SDL is generated from them.
@Module({
  imports: [
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      inject: [ConfigService],
      useFactory: (configService: AppConfigService) =>
        createGraphQLOptions({
          isProduction:
            configService.get("NODE_ENV", { infer: true }) === "production",
          schemaFile,
        }),
    }),
  ],
})
export class ApiGraphQLModule {}
