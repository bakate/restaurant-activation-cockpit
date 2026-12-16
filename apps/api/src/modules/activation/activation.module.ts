import { Module } from "@nestjs/common";

import { CLOCK, type Clock } from "#src/shared/application/ports/clock";
import {
  DATABASE,
  type Database,
} from "#src/shared/infrastructure/database/database.module";
import {
  ACTIVATION_READ_MODEL,
  type ActivationReadModel,
} from "./application/ports/activation-read-model.port";
import { GetCallListUseCase } from "./application/use-cases/get-call-list.use-case";
import { GetDataFreshnessUseCase } from "./application/use-cases/get-data-freshness.use-case";
import { GetPortfolioUseCase } from "./application/use-cases/get-portfolio.use-case";
import { DrizzleActivationReadModel } from "./infrastructure/persistence/drizzle-activation-read-model";
import { CallListResolver } from "./presentation/graphql/call-list.resolver";

// The activation read model dbt builds and the reverse ETL syncs, served to the cockpit.
@Module({
  providers: [
    {
      provide: ACTIVATION_READ_MODEL,
      inject: [DATABASE],
      useFactory: (database: Database): ActivationReadModel =>
        new DrizzleActivationReadModel(database),
    },
    {
      provide: GetCallListUseCase,
      inject: [ACTIVATION_READ_MODEL],
      useFactory: (activationReadModel: ActivationReadModel) =>
        new GetCallListUseCase({ activationReadModel }),
    },
    {
      provide: GetPortfolioUseCase,
      inject: [ACTIVATION_READ_MODEL],
      useFactory: (activationReadModel: ActivationReadModel) =>
        new GetPortfolioUseCase({ activationReadModel }),
    },
    {
      provide: GetDataFreshnessUseCase,
      inject: [ACTIVATION_READ_MODEL, CLOCK],
      useFactory: (activationReadModel: ActivationReadModel, clock: Clock) =>
        new GetDataFreshnessUseCase({ activationReadModel, clock }),
    },
    CallListResolver,
  ],
})
export class ActivationModule {}
