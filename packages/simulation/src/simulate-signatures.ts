import type { CrmSignatureRecord } from "@workspace/ingestion-contract/crm-import";

import { createSeededRandom, type SeededRandom } from "./seeded-random";
import { simulateLifecycle } from "./simulate-lifecycle";

// About 180 signatures a month: 6 to 10 on a weekday, 0 to 2 on a weekend day.
const signaturesPerDay = {
  weekday: { minimum: 6, maximum: 10 },
  weekend: { minimum: 0, maximum: 2 },
} as const;

// The CRM signatures dbt cannot match to exactly one back-office restaurant, and quarantines
// (ADR 0003, GLOSSARY.md). None changes what the back-office sends: a restaurant has one lifecycle.
export type IdentityAnomaly =
  | "missing-back-office-id"
  | "unknown-back-office-id"
  | "re-signature"
  | "crm-duplicate";

// A signature as the CRM sends it, with the anomaly the generator gave it, if any: dbt never sees
// the anomaly, it finds it from the records alone.
export type SimulatedSignature = {
  readonly record: CrmSignatureRecord;
  readonly identityAnomaly: IdentityAnomaly | undefined;
};

// About 5% of signatures lack the back-office ID, and 1% name one the back-office never sends.
const missingBackOfficeIdRate = 0.05;
const unknownBackOfficeIdRate = 0.01;

// About 1% of signatures are entered twice, within a week, under another CRM account.
const crmDuplicateRate = 0.01;
const crmDuplicateDaysBack = { minimum: 0, maximum: 7 } as const;

// About 0.5% of signatures are a churned restaurant coming back under a new CRM account. Signed 4
// to 11 months earlier, it churned 3 to 5 months after its signature, so most candidates have
// cancelled by then; a day whose restaurants have not all churned gives fewer.
const reSignatureAttemptRate = 0.006;
const reSignatureDaysBack = { minimum: 120, maximum: 330 } as const;

const accountManagerCount = 12;

// Tablée signs its first restaurant on this day: the history starts with no restaurant signed
// before it, so no back-office event, booking or cancellation arrives without its signature. The
// backfill starts here (README).
export const firstSignatureDay = "2025-12-15";

// Paris appears more than once: it weighs more in the draw.
const cities = [
  { city: "Paris", postalCode: "75011" },
  { city: "Paris", postalCode: "75003" },
  { city: "Paris", postalCode: "75018" },
  { city: "Lyon", postalCode: "69002" },
  { city: "Marseille", postalCode: "13001" },
  { city: "Bordeaux", postalCode: "33000" },
  { city: "Lille", postalCode: "59000" },
  { city: "Toulouse", postalCode: "31000" },
  { city: "Nantes", postalCode: "44000" },
  { city: "Nice", postalCode: "06000" },
  { city: "Strasbourg", postalCode: "67000" },
  { city: "Montpellier", postalCode: "34000" },
] as const;

const nameHeads = [
  "Le Comptoir",
  "La Table",
  "Le Bistrot",
  "La Cantine",
  "L'Atelier",
  "Le Zinc",
  "La Maison",
  "Le Petit Four",
  "La Brasserie",
  "Le Jardin",
] as const;

const nameTails = [
  "du Marché",
  "des Halles",
  "Saint-Jean",
  "du Port",
  "de la Gare",
  "des Amis",
  "du Canal",
  "des Arts",
] as const;

// ISO weekdays: Monday is 1, Saturday 6 and Sunday 7.
const isWeekend = (day: string): boolean =>
  Temporal.PlainDate.from(day).dayOfWeek >= 6;

const simulateSignature = ({
  random,
  day,
}: {
  readonly random: SeededRandom;
  readonly day: string;
}): SimulatedSignature => {
  const crmAccountId = `CRM-${random.identifier(10)}`;
  const identityDraw = random.next();
  const identityAnomaly =
    identityDraw < missingBackOfficeIdRate
      ? "missing-back-office-id"
      : identityDraw < missingBackOfficeIdRate + unknownBackOfficeIdRate
        ? "unknown-back-office-id"
        : undefined;
  // An unknown ID looks like any other: only the back-office, which never sends it, tells them apart.
  const backOfficeRestaurantId =
    identityAnomaly === "missing-back-office-id"
      ? null
      : `BO-${random.identifier(8)}`;
  const { city, postalCode } = random.pick(cities);

  return {
    record: {
      idempotencyKey: `crm-signature:${crmAccountId}`,
      type: "contract-signed",
      crmAccountId,
      backOfficeRestaurantId,
      restaurantName: `${random.pick(nameHeads)} ${random.pick(nameTails)}`,
      city,
      postalCode,
      country: "FR",
      signedOn: day,
      accountManagerId: accountManagerIdOf(random),
    },
    identityAnomaly,
  };
};

const accountManagerIdOf = (random: SeededRandom): string =>
  `account-manager-${String(random.integerBetween(1, accountManagerCount)).padStart(2, "0")}`;

// The signatures of one day before any re-signature or CRM duplicate: their stream never reads
// another day, so a later day can read them back without recursion.
const simulateOrdinarySignatures = ({
  seed,
  day,
}: {
  readonly seed: number;
  readonly day: string;
}): ReadonlyArray<SimulatedSignature> => {
  if (day < firstSignatureDay) {
    return [];
  }

  const random = createSeededRandom(`${seed}:${day}`);
  const { minimum, maximum } = isWeekend(day)
    ? signaturesPerDay.weekend
    : signaturesPerDay.weekday;
  const signatureCount = random.integerBetween(minimum, maximum);

  return Array.from({ length: signatureCount }, () =>
    simulateSignature({ random, day }),
  );
};

// The signatures of a past day that the back-office knows under the ID the CRM gives.
const matchedSignaturesOf = ({
  seed,
  random,
  day,
  daysBack,
}: {
  readonly seed: number;
  readonly random: SeededRandom;
  readonly day: string;
  readonly daysBack: { readonly minimum: number; readonly maximum: number };
}): ReadonlyArray<CrmSignatureRecord> => {
  // Never before the history: the first months still find earlier signatures to read.
  const daysSinceFirstSignature = Temporal.PlainDate.from(firstSignatureDay)
    .until(day)
    .total("days");
  const maximumDaysBack = Math.min(daysBack.maximum, daysSinceFirstSignature);

  if (maximumDaysBack < daysBack.minimum) {
    return [];
  }

  return simulateOrdinarySignatures({
    seed,
    day: Temporal.PlainDate.from(day)
      .subtract({
        days: random.integerBetween(daysBack.minimum, maximumDaysBack),
      })
      .toString(),
  }).flatMap(({ record, identityAnomaly }) =>
    identityAnomaly === undefined ? [record] : [],
  );
};

// Another CRM account for the restaurant of an earlier signature, signed on `day`.
const signAgain = ({
  random,
  day,
  earlier,
  restaurantName,
  identityAnomaly,
}: {
  readonly random: SeededRandom;
  readonly day: string;
  readonly earlier: CrmSignatureRecord;
  readonly restaurantName: string;
  readonly identityAnomaly: "re-signature" | "crm-duplicate";
}): SimulatedSignature => {
  const crmAccountId = `CRM-${random.identifier(10)}`;

  return {
    record: {
      ...earlier,
      idempotencyKey: `crm-signature:${crmAccountId}`,
      crmAccountId,
      restaurantName,
      signedOn: day,
      accountManagerId: accountManagerIdOf(random),
    },
    identityAnomaly,
  };
};

// The same deal entered again within a week, sometimes spelled another way.
const simulateCrmDuplicate = ({
  seed,
  random,
  day,
}: {
  readonly seed: number;
  readonly random: SeededRandom;
  readonly day: string;
}): SimulatedSignature | undefined => {
  const candidates = matchedSignaturesOf({
    seed,
    random,
    day,
    daysBack: crmDuplicateDaysBack,
  });

  if (candidates.length === 0) {
    return undefined;
  }

  const earlier = random.pick(candidates);
  const spellings = [
    earlier.restaurantName,
    earlier.restaurantName.toUpperCase(),
    `Restaurant ${earlier.restaurantName}`,
  ];

  return signAgain({
    random,
    day,
    earlier,
    restaurantName: random.pick(spellings),
    identityAnomaly: "crm-duplicate",
  });
};

// The day an ordinary signature's contract is cancelled, read from its own lifecycle, if it churns.
const cancelledOnOf = ({
  seed,
  record,
}: {
  readonly seed: number;
  readonly record: CrmSignatureRecord;
}): string | undefined =>
  simulateLifecycle({
    seed,
    signature: { record, identityAnomaly: undefined },
  }).flatMap((delivery) =>
    delivery.source === "crm" ? [delivery.record().cancelledOn] : [],
  )[0];

// A restaurant whose earlier contract was cancelled before `day`, signing again.
const simulateReSignature = ({
  seed,
  random,
  day,
}: {
  readonly seed: number;
  readonly random: SeededRandom;
  readonly day: string;
}): SimulatedSignature | undefined => {
  const churnedBeforeDay = matchedSignaturesOf({
    seed,
    random,
    day,
    daysBack: reSignatureDaysBack,
  }).filter((record) => {
    const cancelledOn = cancelledOnOf({ seed, record });

    return cancelledOn !== undefined && cancelledOn < day;
  });

  if (churnedBeforeDay.length === 0) {
    return undefined;
  }

  const earlier = random.pick(churnedBeforeDay);

  return signAgain({
    random,
    day,
    earlier,
    restaurantName: earlier.restaurantName,
    identityAnomaly: "re-signature",
  });
};

// The restaurants signed in the CRM on one day, re-signatures and CRM duplicates included: a pure
// function of the seed and the day. The anomalies have their own stream, so adding one never
// moves the ordinary signatures, and they read earlier days' ordinary signatures only.
export const simulateSignatures = ({
  seed,
  day,
}: {
  readonly seed: number;
  readonly day: string;
}): ReadonlyArray<SimulatedSignature> => {
  const ordinarySignatures = simulateOrdinarySignatures({ seed, day });
  const random = createSeededRandom(`${seed}:${day}:identity-anomalies`);
  const signedAgain = ordinarySignatures.flatMap(() => {
    const crmDuplicate =
      random.next() < crmDuplicateRate
        ? simulateCrmDuplicate({ seed, random, day })
        : undefined;
    const reSignature =
      random.next() < reSignatureAttemptRate
        ? simulateReSignature({ seed, random, day })
        : undefined;

    return [crmDuplicate, reSignature].filter(
      (signature) => signature !== undefined,
    );
  });

  return [...ordinarySignatures, ...signedAgain];
};
