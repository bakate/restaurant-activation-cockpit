import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import type { AppConfigService } from "#src/config/app.config";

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
  DRAFT_WRITER,
  type DraftWriter,
} from "./application/ports/draft-writer.port";
import {
  FOLLOW_UP_REPOSITORY,
  type FollowUpRepository,
} from "./application/ports/follow-up-repository.port";
import { DraftEmailUseCase } from "./application/use-cases/draft-email.use-case";
import { GetBlockedRestaurantsUseCase } from "./application/use-cases/get-blocked-restaurants.use-case";
import { GetCallListUseCase } from "./application/use-cases/get-call-list.use-case";
import { GetCohortsUseCase } from "./application/use-cases/get-cohorts.use-case";
import { GetDataFreshnessUseCase } from "./application/use-cases/get-data-freshness.use-case";
import { GetOverdueRestaurantsUseCase } from "./application/use-cases/get-overdue-restaurants.use-case";
import { GetPortfolioUseCase } from "./application/use-cases/get-portfolio.use-case";
import { GetQuarantineCountsUseCase } from "./application/use-cases/get-quarantine-counts.use-case";
import { GetTeamFollowUpsUseCase } from "./application/use-cases/get-team-follow-ups.use-case";
import { RecordFollowUpUseCase } from "./application/use-cases/record-follow-up.use-case";
import { deterministicDraftWriter } from "./infrastructure/drafts/deterministic-draft-writer";
import { createMistralDraftWriter } from "./infrastructure/drafts/mistral-draft-writer";
import { DrizzleActivationReadModel } from "./infrastructure/persistence/drizzle-activation-read-model";
import { DrizzleFollowUpRepository } from "./infrastructure/persistence/drizzle-follow-up.repository";
import { BlockedRestaurantsResolver } from "./presentation/graphql/blocked-restaurants.resolver";
import { CallListResolver } from "./presentation/graphql/call-list.resolver";
import { DataQualityResolver } from "./presentation/graphql/data-quality.resolver";
import { EmailDraftResolver } from "./presentation/graphql/email-draft.resolver";
import { FollowUpResolver } from "./presentation/graphql/follow-up.resolver";
import { TeamViewResolver } from "./presentation/graphql/team-view.resolver";

// The activation read model dbt builds and the reverse ETL syncs, served to the cockpit, and the
// follow-ups the cockpit records, which join it when the call list is read (ADR 0004), and the
// team view built from both, and the data quality panel: what quarantine leaves out of it. The
// onboarding team reads the blocked restaurants beside them, and the AI writes drafts from the
// call list's facts.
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
    {
      provide: GetTeamFollowUpsUseCase,
      inject: [GetCallListUseCase],
      useFactory: (getCallList: GetCallListUseCase) =>
        new GetTeamFollowUpsUseCase({ getCallList }),
    },
    {
      provide: GetOverdueRestaurantsUseCase,
      inject: [GetCallListUseCase],
      useFactory: (getCallList: GetCallListUseCase) =>
        new GetOverdueRestaurantsUseCase({ getCallList }),
    },
    {
      provide: GetCohortsUseCase,
      inject: [ACTIVATION_READ_MODEL],
      useFactory: (activationReadModel: ActivationReadModel) =>
        new GetCohortsUseCase({ activationReadModel }),
    },
    {
      provide: GetBlockedRestaurantsUseCase,
      inject: [ACTIVATION_READ_MODEL],
      useFactory: (activationReadModel: ActivationReadModel) =>
        new GetBlockedRestaurantsUseCase({ activationReadModel }),
    },
    {
      provide: GetQuarantineCountsUseCase,
      inject: [ACTIVATION_READ_MODEL],
      useFactory: (activationReadModel: ActivationReadModel) =>
        new GetQuarantineCountsUseCase({ activationReadModel }),
    },
    BlockedRestaurantsResolver,
    {
      // Mistral when a key is set; otherwise the deterministic writer, so a clone runs without one.
      provide: DRAFT_WRITER,
      inject: [ConfigService],
      useFactory: (configService: AppConfigService): DraftWriter => {
        const apiKey = configService.get("MISTRAL_API_KEY", { infer: true });

        return apiKey === undefined
          ? deterministicDraftWriter
          : createMistralDraftWriter({
              apiKey,
              model: configService.get("MISTRAL_MODEL", { infer: true }),
            });
      },
    },
    {
      provide: DraftEmailUseCase,
      inject: [GetCallListUseCase, DRAFT_WRITER],
      useFactory: (getCallList: GetCallListUseCase, draftWriter: DraftWriter) =>
        new DraftEmailUseCase({ getCallList, draftWriter }),
    },
    CallListResolver,
    DataQualityResolver,
    EmailDraftResolver,
    FollowUpResolver,
    TeamViewResolver,
  ],
})
export class ActivationModule {}
