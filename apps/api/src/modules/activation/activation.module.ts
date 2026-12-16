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
import {
  FOLLOW_UP_REPOSITORY,
  type FollowUpRepository,
} from "./application/ports/follow-up-repository.port";
import { GetCallListUseCase } from "./application/use-cases/get-call-list.use-case";
import { GetDataFreshnessUseCase } from "./application/use-cases/get-data-freshness.use-case";
import { GetPortfolioUseCase } from "./application/use-cases/get-portfolio.use-case";
import { RecordFollowUpUseCase } from "./application/use-cases/record-follow-up.use-case";
import { DrizzleActivationReadModel } from "./infrastructure/persistence/drizzle-activation-read-model";
import { DrizzleFollowUpRepository } from "./infrastructure/persistence/drizzle-follow-up.repository";
import { CallListResolver } from "./presentation/graphql/call-list.resolver";
import { FollowUpResolver } from "./presentation/graphql/follow-up.resolver";

// The activation read model dbt builds and the reverse ETL syncs, served to the cockpit, and the
// follow-ups the cockpit records, which join it when the call list is read (ADR 0004).
@Module({
  providers: [
    {
      provide: ACTIVATION_READ_MODEL,
      inject: [DATABASE],
      useFactory: (database: Database): ActivationReadModel =>
        new DrizzleActivationReadModel(database),
    },
    {
      provide: FOLLOW_UP_REPOSITORY,
      inject: [DATABASE],
      useFactory: (database: Database): FollowUpRepository =>
        new DrizzleFollowUpRepository(database),
    },
    {
      provide: GetCallListUseCase,
      inject: [ACTIVATION_READ_MODEL, FOLLOW_UP_REPOSITORY, CLOCK],
      useFactory: (
        activationReadModel: ActivationReadModel,
        followUpRepository: FollowUpRepository,
        clock: Clock,
      ) =>
        new GetCallListUseCase({
          activationReadModel,
          followUpRepository,
          clock,
        }),
    },
    {
      provide: RecordFollowUpUseCase,
      inject: [ACTIVATION_READ_MODEL, FOLLOW_UP_REPOSITORY, CLOCK],
      useFactory: (
        activationReadModel: ActivationReadModel,
        followUpRepository: FollowUpRepository,
        clock: Clock,
      ) =>
        new RecordFollowUpUseCase({
          activationReadModel,
          followUpRepository,
          clock,
        }),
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
    FollowUpResolver,
  ],
})
export class ActivationModule {}
