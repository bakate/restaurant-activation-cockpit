import { Global, Module } from "@nestjs/common";

import { CLOCK } from "#src/shared/application/ports/clock";
import { systemClock } from "./system-clock";

@Global()
@Module({
  providers: [{ provide: CLOCK, useValue: systemClock }],
  exports: [CLOCK],
})
export class SharedModule {}
