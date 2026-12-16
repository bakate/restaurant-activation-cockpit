import type { DraftWriter } from "#src/modules/activation/application/ports/draft-writer.port";
import type {
  DraftFacts,
  DraftReason,
  MissingInformation,
  WrittenDraft,
} from "#src/modules/activation/domain/email-draft";
import type { ReasonFacts } from "#src/modules/activation/domain/restaurant";

const plural = (count: number, one: string, other: string): string =>
  `${count} ${count > 1 ? other : one}`;

type ReasonKind = ReasonFacts["kind"];

type FactsOf<TKind extends ReasonKind> = Extract<
  ReasonFacts,
  { readonly kind: TKind }
>;

// One sentence per reason: what we see, then what we propose. A reason the API does not know yet
// gets a sentence without its numbers.
const sentencesByKind: {
  readonly [TKind in ReasonKind]: (facts: FactsOf<TKind>) => {
    readonly observation: string;
    readonly proposal: string;
  };
} = {
  // The days of the activation window, not the days since going live: past day 30 they differ.
  // Its proposal names no concrete fix, which the other reasons propose: none comes twice.
  booking_pace_below_trajectory: (facts) => ({
    observation: `Votre restaurant compte ${plural(facts.seatedBookingCount, "réservation honorée", "réservations honorées")} sur ses ${facts.daysIntoWindow > 1 ? `${facts.daysIntoWindow} premiers jours` : "premier jour"} en ligne.`,
    proposal: "faire le point ensemble sur ce qui freine les réservations",
  }),
  provisional_activation_lost: (facts) => ({
    observation: `${plural(facts.lateNoShowCount, "client ne s'est pas présenté", "clients ne se sont pas présentés")} ces derniers jours.`,
    proposal:
      "regarder ensemble comment confirmer les réservations et rappeler vos clients la veille",
  }),
  no_weekend_slots_open: () => ({
    observation: "Aucun créneau n'est ouvert le week-end sur votre page.",
    proposal: "ouvrir des créneaux le vendredi soir et le week-end",
  }),
  no_menu: () => ({
    observation: "Votre carte n'est pas encore publiée.",
    proposal: "publier votre carte, avec les prix",
  }),
  no_photos: () => ({
    observation: "Votre page n'a pas encore de photos.",
    proposal: "ajouter des photos de la salle et de quelques plats",
  }),
  no_follow_up_yet: () => ({
    observation: "Nous n'avons pas encore échangé depuis votre mise en ligne.",
    proposal: "faire un point rapide ensemble",
  }),
  other: () => ({
    observation: "Votre page peut encore gagner en visibilité.",
    proposal: "faire le point ensemble sur votre page",
  }),
};

const sentencesOf = ({ facts }: DraftReason) =>
  // The table is keyed by kind, so each entry receives its own facts.
  (
    sentencesByKind[facts.kind] as (facts: ReasonFacts) => {
      readonly observation: string;
      readonly proposal: string;
    }
  )(facts);

const missingInformationSentences = {
  similar_restaurant_medians:
    "Nous n'avons pas encore assez de restaurants comparables dans votre quartier pour vous donner des repères chiffrés.",
} as const satisfies Record<MissingInformation, string>;

const comparisonOf = (
  similar: DraftFacts["similarRestaurants"],
): ReadonlyArray<string> =>
  similar.kind === "medians"
    ? [
        `Pour repère, les restaurants activés de ${similar.area} ont en médiane ${plural(similar.medianPhotoCount, "photo", "photos")} et ${plural(similar.medianWeekendSlotCount, "créneau", "créneaux")} le week-end.`,
      ]
    : [];

// The deterministic stub of the AI: the same facts always give the same French draft. Tests run
// against it, and so does a cockpit without a Mistral key.
export const deterministicDraftWriter: DraftWriter = {
  write: async (facts: DraftFacts): Promise<WrittenDraft> => {
    const sentences = facts.reasons.map(sentencesOf);
    const proposals = sentences.map(({ proposal }) => `- ${proposal}`);

    const body = [
      "Bonjour,",
      `Je suis ${facts.accountManagerName}, votre contact chez Tablée. ${facts.restaurant.name} est en ligne depuis ${plural(facts.restaurant.daysSinceLive, "jour", "jours")}, et je voulais faire le point avec vous.`,
      sentences.map(({ observation }) => observation).join(" "),
      ...comparisonOf(facts.similarRestaurants),
      ...facts.missingInformation.map(
        (missing) => missingInformationSentences[missing],
      ),
      ...(proposals.length === 0
        ? []
        : [`Je vous propose de :\n${proposals.join("\n")}`]),
      "Je reste disponible pour en parler par téléphone quand cela vous convient.",
      `Bien à vous,\n${facts.accountManagerName}`,
    ]
      .filter((paragraph) => paragraph !== "")
      .join("\n\n");

    return {
      subject: `${facts.restaurant.name} sur Tablée : faisons le point`,
      body,
    };
  },
};
