import { Query, Resolver } from "@nestjs/graphql";

import { personas } from "#src/modules/personas/domain/persona";
import { PersonaType, toPersonaType } from "./persona.types";
import { AllowedToAnyone } from "./persona-access";

@Resolver(() => PersonaType)
export class PersonasResolver {
  @Query(() => [PersonaType], {
    description: "The personas of the demo login, one click each.",
  })
  @AllowedToAnyone()
  personas(): Array<PersonaType> {
    return personas.map(toPersonaType);
  }
}
