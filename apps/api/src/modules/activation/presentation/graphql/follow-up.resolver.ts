import { Inject } from "@nestjs/common";
import { Args, Mutation, Resolver } from "@nestjs/graphql";
import { GraphQLError } from "graphql";
import { z } from "zod";

import { RecordFollowUpUseCase } from "#src/modules/activation/application/use-cases/record-follow-up.use-case";
import { followUpNoteMaxLength } from "#src/modules/activation/domain/follow-up";
import type { Persona } from "#src/modules/personas/domain/persona";
import {
  AllowedRoles,
  CurrentPersona,
} from "#src/modules/personas/presentation/graphql/persona-access";
import {
  followUpOutcomeOf,
  followUpTypeOf,
  RecordFollowUpInputType,
  type RecordFollowUpResultGraph,
  RecordFollowUpResultUnion,
  toRecordFollowUpResultGraph,
} from "./follow-up.types";

// The cockpit caps the note's length: a longer one comes from another client, a bug of the caller.
const noteSchema = z.string().trim().max(followUpNoteMaxLength);

const invalidNote = (): GraphQLError =>
  new GraphQLError(
    `A follow-up note holds ${followUpNoteMaxLength} characters at most.`,
    { extensions: { code: "BAD_USER_INPUT", http: { status: 400 } } },
  );

@Resolver()
export class FollowUpResolver {
  constructor(
    @Inject(RecordFollowUpUseCase)
    private readonly recordFollowUpUseCase: RecordFollowUpUseCase,
  ) {}

  @Mutation(() => RecordFollowUpResultUnion, {
    description:
      "Records a follow-up of a restaurant of the account manager's portfolio. The call list counts it at once.",
  })
  @AllowedRoles("account_manager")
  async recordFollowUp(
    @CurrentPersona() persona: Persona,
    @Args("input", { type: () => RecordFollowUpInputType })
    input: RecordFollowUpInputType,
  ): Promise<RecordFollowUpResultGraph> {
    const note = noteSchema.safeParse(input.note);
    if (!note.success) {
      throw invalidNote();
    }

    const result = await this.recordFollowUpUseCase.execute({
      persona,
      restaurantId: input.restaurantId,
      type: followUpTypeOf[input.type],
      outcome: followUpOutcomeOf[input.outcome],
      note: note.data,
    });

    return toRecordFollowUpResultGraph(result);
  }
}
