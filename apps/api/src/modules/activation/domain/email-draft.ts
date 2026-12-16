import { type CallListEntry, noFollowUpYetCode } from "./call-list";
import type { ReasonFacts } from "./restaurant";

// Every restaurant of the MVP speaks French: the draft is in its language, whatever the cockpit's.
export type DraftLanguage = "fr";

export const restaurantLanguage: DraftLanguage = "fr";

// A draft raises one or two reasons, the weightiest: an email asking for everything gets nothing.
export const draftReasonMaxCount = 2;

// What the facts cannot say yet, so the draft says it rather than invents it.
export type MissingInformation = "similar_restaurant_medians";

// A reason the draft raises: dbt's English text is the reference, the facts are its numbers, and
// its action is the one the draft proposes.
export type DraftReason = {
  readonly code: string;
  readonly explanation: string;
  readonly action: string;
  readonly facts: ReasonFacts;
};

// Everything the AI may know to write a draft: computed facts only. No diner data, no owner
// contact details, no follow-up note (an account manager may have written a name in one), no
// score and no commitment end: the AI writes, it never decides whom to call or why.
export type DraftFacts = {
  readonly language: DraftLanguage;
  // The persona who signs the draft: a fictional account manager of Tablée.
  readonly accountManagerName: string;
  readonly restaurant: {
    readonly name: string;
    readonly city: string;
    readonly daysSinceLive: number;
    readonly seatedBookingCount: number;
  };
  // The weightiest first, two at most.
  readonly reasons: ReadonlyArray<DraftReason>;
  readonly similarRestaurants:
    | {
        readonly kind: "medians";
        readonly area: string;
        readonly similarRestaurantCount: number;
        readonly medianPhotoCount: number;
        readonly medianWeekendSlotCount: number;
        readonly medianSeatedBookingCount: number;
      }
    | {
        readonly kind: "not_enough";
        readonly area: string;
        readonly similarRestaurantCount: number;
      };
  readonly missingInformation: ReadonlyArray<MissingInformation>;
};

export type WrittenDraft = {
  readonly subject: string;
  readonly body: string;
};

export type EmailDraft = WrittenDraft & {
  readonly restaurantId: string;
  readonly language: DraftLanguage;
};

// The facts of a call list entry the AI may write from. "No follow-up yet" is about the account
// manager, not the restaurant: it is no reason to write to them.
export const draftFactsOf = ({
  entry,
  accountManagerName,
}: {
  readonly entry: CallListEntry;
  readonly accountManagerName: string;
}): DraftFacts => {
  const { restaurant, similarRestaurants } = entry;
  const { restaurantId: _, ...similar } = similarRestaurants;

  return {
    language: restaurantLanguage,
    accountManagerName,
    restaurant: {
      name: restaurant.name,
      city: restaurant.city,
      daysSinceLive: restaurant.daysSinceLive,
      seatedBookingCount: restaurant.seatedBookingCount,
    },
    reasons: entry.reasons
      .filter(({ code }) => code !== noFollowUpYetCode)
      .slice(0, draftReasonMaxCount)
      .map(({ code, explanation, action, facts }) => ({
        code,
        explanation,
        action,
        facts,
      })),
    similarRestaurants: similar,
    missingInformation:
      similar.kind === "not_enough" ? ["similar_restaurant_medians"] : [],
  };
};

// What a draft never does, whoever wrote it: offer a discount or anything free, promise revenue
// or bookings, or sell a paid option. The prompt asks for it; this checks it.
const forbiddenPatterns: ReadonlyArray<RegExp> = [
  /\bremises?\b/i,
  /\br[ée]ductions?\b/i,
  /\brabais\b/i,
  /\bpromo(tion)?s?\b/i,
  /\bgratuit(e|s|es|ement)?\b/i,
  /\bmois offerts?\b/i,
  /\bdiscounts?\b/i,
  /\bfree\b/i,
  /\d\s?%/,
  /€|\beuros?\b/i,
  /\bchiffre d'affaires\b/i,
  /\brevenus?\b/i,
  /\brevenue\b/i,
  /\bgaranti(e|s|es|r|t)?\b/i,
  /\bguarantee(d|s)?\b/i,
  /\bpremium\b/i,
  /\boptions? payantes?\b/i,
  /\bupgrade\b/i,
  /\bupsell\b/i,
];

export const breaksDraftRules = ({ subject, body }: WrittenDraft): boolean =>
  forbiddenPatterns.some(
    (pattern) => pattern.test(subject) || pattern.test(body),
  );
