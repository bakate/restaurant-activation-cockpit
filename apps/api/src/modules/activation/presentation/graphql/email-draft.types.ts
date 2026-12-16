import {
  createUnionType,
  Field,
  ID,
  ObjectType,
  registerEnumType,
} from "@nestjs/graphql";

import type { DraftEmailResult } from "#src/modules/activation/application/use-cases/draft-email.use-case";
import type { DraftLanguage } from "#src/modules/activation/domain/email-draft";

export enum DraftLanguageEnum {
  FR = "fr",
}

registerEnumType(DraftLanguageEnum, {
  name: "DraftLanguage",
  description: "The restaurant's language, which the draft is written in.",
});

const draftLanguageEnumOf = {
  fr: DraftLanguageEnum.FR,
} as const satisfies Record<DraftLanguage, DraftLanguageEnum>;

@ObjectType("EmailDraft", {
  description:
    "An email the AI wrote from computed facts only. Not stored, never sent: the account manager edits and sends it.",
})
export class EmailDraftType {
  @Field(() => ID)
  restaurantId!: string;

  @Field(() => DraftLanguageEnum)
  language!: DraftLanguageEnum;

  @Field(() => String)
  subject!: string;

  @Field(() => String, {
    description: "Plain text, paragraphs separated by blank lines.",
  })
  body!: string;
}

@ObjectType("RestaurantNotInCallList", {
  description:
    "The restaurant is not on the account manager's call list: no draft was written.",
})
export class RestaurantNotInCallListType {
  @Field(() => ID)
  restaurantId!: string;
}

@ObjectType("DraftUnavailable", {
  description:
    "No draft could be written now, or the one written broke a rule of drafts: try again, or write it yourself.",
})
export class DraftUnavailableType {
  @Field(() => ID)
  restaurantId!: string;
}

// The use case's result as GraphQL reads it: its kind stays beside the fields, out of the schema.
export type DraftEmailResultGraph =
  | (EmailDraftType & { readonly kind: "drafted" })
  | (RestaurantNotInCallListType & {
      readonly kind: "restaurant_not_in_call_list";
    })
  | (DraftUnavailableType & { readonly kind: "draft_unavailable" });

const draftEmailResultTypeByKind = {
  drafted: EmailDraftType,
  restaurant_not_in_call_list: RestaurantNotInCallListType,
  draft_unavailable: DraftUnavailableType,
} as const satisfies Record<
  DraftEmailResult["kind"],
  | typeof EmailDraftType
  | typeof RestaurantNotInCallListType
  | typeof DraftUnavailableType
>;

// Why a draft is unavailable stays in the API: the account manager can do the same either way.
export const toDraftEmailResultGraph = (
  result: DraftEmailResult,
): DraftEmailResultGraph => {
  if (result.kind === "drafted") {
    const { draft } = result;

    return {
      kind: result.kind,
      ...draft,
      language: draftLanguageEnumOf[draft.language],
    };
  }

  return { kind: result.kind, restaurantId: result.restaurantId };
};

export const DraftEmailResultUnion = createUnionType({
  name: "DraftEmailResult",
  description: "The draft, or why there is none.",
  types: () =>
    [
      EmailDraftType,
      RestaurantNotInCallListType,
      DraftUnavailableType,
    ] as const,
  resolveType: (result: DraftEmailResultGraph) =>
    draftEmailResultTypeByKind[result.kind],
});
