import { join } from "node:path";
import { ApolloDriver, type ApolloDriverConfig } from "@nestjs/apollo";
import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { GraphQLModule } from "@nestjs/graphql";

import type { AppConfigService } from "#src/config/app.config";
import { createGraphQLOptions } from "./graphql-options";
import { PersonaRoleGuard } from "./persona-access";

// apps/api/schema.gql, from src/ and from dist/ alike.
const schemaFile = join(__dirname, "../../../../schema.gql");

// The graph of the cockpit and the MCP server (ADR 0002), code-first: each module brings its
// resolvers, and the SDL is generated from them. The guard comes with the graph: no operation is
// served without its roles checked.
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
  providers: [{ provide: APP_GUARD, useClass: PersonaRoleGuard }],
})
export class ApiGraphQLModule {}
