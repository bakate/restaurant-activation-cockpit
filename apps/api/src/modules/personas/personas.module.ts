import { Module } from "@nestjs/common";

import { PersonasResolver } from "./presentation/graphql/personas.resolver";

@Module({
  providers: [PersonasResolver],
})
export class PersonasModule {}
