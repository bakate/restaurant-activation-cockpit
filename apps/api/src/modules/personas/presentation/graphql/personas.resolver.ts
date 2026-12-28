import { Context, Query, Resolver } from "@nestjs/graphql";

import { personas } from "#src/shared/domain/persona";
import type { GraphQLRequestContext } from "#src/shared/presentation/graphql/graphql-context";
import {
  PersonaType,
  toPersonaType,
} from "#src/shared/presentation/graphql/persona.types";
import { AllowedToAnyone } from "#src/shared/presentation/graphql/persona-access";

@Resolver(() => PersonaType)
export class PersonasResolver {
  @Query(() => [PersonaType], {
    description: "The personas of the demo login, one click each.",
  })
  @AllowedToAnyone()
  personas(): Array<PersonaType> {
    return personas.map(toPersonaType);
  }

  // The cockpit keeps only the picked id: the API says whose name and role it stands for, and
  // null for an id it does not know, so the visitor picks again (ADR 0005).
  @Query(() => PersonaType, {
    nullable: true,
    description:
      "The persona of the x-demo-persona header. Null when the header is missing or names no persona.",
  })
  @AllowedToAnyone()
  currentPersona(
    @Context() { persona }: GraphQLRequestContext,
  ): PersonaType | null {
    return persona === undefined ? null : toPersonaType(persona);
  }
}
