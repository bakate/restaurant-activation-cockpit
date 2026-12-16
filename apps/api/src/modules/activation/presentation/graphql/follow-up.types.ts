import {
  createUnionType,
  Field,
  ID,
  InputType,
  ObjectType,
  registerEnumType,
} from "@nestjs/graphql";

import type { RecordFollowUpResult } from "#src/modules/activation/application/use-cases/record-follow-up.use-case";
import {
  type FollowUp,
  type FollowUpOutcome,
  type FollowUpType,
  followUpNoteMaxLength,
} from "#src/modules/activation/domain/follow-up";
import { findPersona } from "#src/modules/personas/domain/persona";

export enum FollowUpTypeEnum {
  CALL = "call",
  EMAIL = "email",
}

registerEnumType(FollowUpTypeEnum, {
  name: "FollowUpType",
  description: "How the account manager contacted the restaurant.",
});

export enum FollowUpOutcomeEnum {
  REACHED = "reached",
  NOT_REACHED = "not_reached",
}

registerEnumType(FollowUpOutcomeEnum, {
  name: "FollowUpOutcome",
  description:
    "Whether the account manager reached the restaurant. Either way, it is a follow-up.",
});

export const followUpTypeEnumOf = {
  call: FollowUpTypeEnum.CALL,
  email: FollowUpTypeEnum.EMAIL,
} as const satisfies Record<FollowUpType, FollowUpTypeEnum>;

export const followUpTypeOf = {
  [FollowUpTypeEnum.CALL]: "call",
  [FollowUpTypeEnum.EMAIL]: "email",
} as const satisfies Record<FollowUpTypeEnum, FollowUpType>;

export const followUpOutcomeEnumOf = {
  reached: FollowUpOutcomeEnum.REACHED,
  not_reached: FollowUpOutcomeEnum.NOT_REACHED,
} as const satisfies Record<FollowUpOutcome, FollowUpOutcomeEnum>;

export const followUpOutcomeOf = {
  [FollowUpOutcomeEnum.REACHED]: "reached",
  [FollowUpOutcomeEnum.NOT_REACHED]: "not_reached",
} as const satisfies Record<FollowUpOutcomeEnum, FollowUpOutcome>;

@ObjectType("FollowUp", {
  description: "An account manager's contact with a restaurant.",
})
export class RecordedFollowUpType {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  restaurantId!: string;

  @Field(() => FollowUpTypeEnum)
  type!: FollowUpTypeEnum;

  @Field(() => FollowUpOutcomeEnum)
  outcome!: FollowUpOutcomeEnum;

  @Field(() => String, { description: "Empty when none was written." })
  note!: string;

  @Field(() => String, {
    description: "When the cockpit recorded it (ISO 8601).",
  })
  followedUpAt!: string;

  @Field(() => ID)
  accountManagerId!: string;

  @Field(() => String, {
    description: "Who followed up: a colleague's follow-up shows too.",
  })
  accountManagerName!: string;
}

export const toRecordedFollowUpType = ({
  followedUpAt,
  type,
  outcome,
  ...followUp
}: FollowUp): RecordedFollowUpType => ({
  ...followUp,
  type: followUpTypeEnumOf[type],
  outcome: followUpOutcomeEnumOf[outcome],
  followedUpAt: followedUpAt.toString(),
  // An id the roster no longer knows still says who it was.
  accountManagerName:
    findPersona(followUp.accountManagerId)?.name ?? followUp.accountManagerId,
});

@ObjectType("RestaurantNotInPortfolio", {
  description:
    "The restaurant is not a live restaurant of the account manager's portfolio: nothing was recorded.",
})
export class RestaurantNotInPortfolioType {
  @Field(() => ID)
  restaurantId!: string;
}

// The use case's result as GraphQL reads it: its kind stays beside the fields, out of the schema,
// so the union resolves on it, never on which fields happen to be there.
export type RecordFollowUpResultGraph =
  | (RecordedFollowUpType & { readonly kind: "recorded" })
  | (RestaurantNotInPortfolioType & {
      readonly kind: "restaurant_not_in_portfolio";
    });

// One member per kind of result: a new kind fails the build until the schema has its type.
const recordFollowUpResultTypeByKind = {
  recorded: RecordedFollowUpType,
  restaurant_not_in_portfolio: RestaurantNotInPortfolioType,
} as const satisfies Record<
  RecordFollowUpResult["kind"],
  typeof RecordedFollowUpType | typeof RestaurantNotInPortfolioType
>;

export const toRecordFollowUpResultGraph = (
  result: RecordFollowUpResult,
): RecordFollowUpResultGraph =>
  result.kind === "recorded"
    ? { kind: result.kind, ...toRecordedFollowUpType(result.followUp) }
    : result;

export const RecordFollowUpResultUnion = createUnionType({
  name: "RecordFollowUpResult",
  description: "The recorded follow-up, or why none was recorded.",
  types: () => [RecordedFollowUpType, RestaurantNotInPortfolioType] as const,
  resolveType: (result: RecordFollowUpResultGraph) =>
    recordFollowUpResultTypeByKind[result.kind],
});

@InputType("RecordFollowUpInput")
export class RecordFollowUpInputType {
  @Field(() => ID)
  restaurantId!: string;

  @Field(() => FollowUpTypeEnum)
  type!: FollowUpTypeEnum;

  @Field(() => FollowUpOutcomeEnum)
  outcome!: FollowUpOutcomeEnum;

  @Field(() => String, {
    description: `A short note, ${followUpNoteMaxLength} characters at most. Never names or personal data.`,
  })
  note!: string;
}
