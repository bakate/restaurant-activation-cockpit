import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

import { PersonaRoleGuard } from "./presentation/graphql/persona-access";
import { PersonasResolver } from "./presentation/graphql/personas.resolver";

@Module({
  providers: [
    PersonasResolver,
    { provide: APP_GUARD, useClass: PersonaRoleGuard },
  ],
})
export class PersonasModule {}
