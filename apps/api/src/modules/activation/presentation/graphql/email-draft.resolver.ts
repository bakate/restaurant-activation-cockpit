import { Inject, Logger } from "@nestjs/common";
import { Args, ID, Query, Resolver } from "@nestjs/graphql";

import { DraftEmailUseCase } from "#src/modules/activation/application/use-cases/draft-email.use-case";
import type { Persona } from "#src/modules/personas/domain/persona";
import {
  AllowedRoles,
  CurrentPersona,
} from "#src/modules/personas/presentation/graphql/persona-access";
import {
  type DraftEmailResultGraph,
  DraftEmailResultUnion,
  toDraftEmailResultGraph,
} from "./email-draft.types";

@Resolver()
export class EmailDraftResolver {
  private readonly logger = new Logger(EmailDraftResolver.name);

  constructor(
    @Inject(DraftEmailUseCase)
    private readonly draftEmailUseCase: DraftEmailUseCase,
  ) {}

  // A query, not a mutation: a draft changes nothing, and nothing of it is stored.
  @Query(() => DraftEmailResultUnion, {
    description:
      "A draft email to a restaurant of the account manager's call list, written from computed facts only.",
  })
  @AllowedRoles("account_manager")
  async emailDraft(
    @CurrentPersona() persona: Persona,
    @Args("restaurantId", { type: () => ID }) restaurantId: string,
  ): Promise<DraftEmailResultGraph> {
    const result = await this.draftEmailUseCase.execute({
      persona,
      restaurantId,
    });

    // The account manager sees one message either way; the logs tell an AI that does not answer
    // from a draft that broke a rule, the sign that the prompt drifts. Never the draft itself.
    if (result.kind === "draft_unavailable") {
      this.logger.warn(
        `No draft for restaurant ${result.restaurantId}: ${result.cause}.`,
      );
    }

    return toDraftEmailResultGraph(result);
  }
}
