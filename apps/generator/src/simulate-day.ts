import type { CrmSignatureRecord } from "@workspace/ingestion-contract/crm-import";

import { createSeededRandom, type SeededRandom } from "./seeded-random";

export type SimulatedDay = {
  readonly crmImport: {
    readonly records: ReadonlyArray<CrmSignatureRecord>;
  };
};

// About 180 signatures a month: 6 to 10 on a weekday, 0 to 2 on a weekend day.
const signaturesPerDay = {
  weekday: { minimum: 6, maximum: 10 },
  weekend: { minimum: 0, maximum: 2 },
} as const;

// About 2% of CRM records lack the back-office ID; dbt quarantines them (ADR 0003).
const missingBackOfficeIdRate = 0.02;

const accountManagerCount = 12;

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
}): CrmSignatureRecord => {
  const crmAccountId = `CRM-${random.identifier(10)}`;
  const backOfficeRestaurantId =
    random.next() < missingBackOfficeIdRate
      ? null
      : `BO-${random.identifier(8)}`;
  const { city, postalCode } = random.pick(cities);
  const accountManagerNumber = random.integerBetween(1, accountManagerCount);

  return {
    idempotencyKey: `crm-signature:${crmAccountId}`,
    crmAccountId,
    backOfficeRestaurantId,
    restaurantName: `${random.pick(nameHeads)} ${random.pick(nameTails)}`,
    city,
    postalCode,
    country: "FR",
    signedOn: day,
    accountManagerId: `account-manager-${String(accountManagerNumber).padStart(2, "0")}`,
  };
};

// A pure function of the seed and the day: no clock, no I/O (ADR 0003).
export const simulateDay = ({
  seed,
  day,
}: {
  readonly seed: number;
  readonly day: string;
}): SimulatedDay => {
  const random = createSeededRandom(`${seed}:${day}`);
  const { minimum, maximum } = isWeekend(day)
    ? signaturesPerDay.weekend
    : signaturesPerDay.weekday;
  const signatureCount = random.integerBetween(minimum, maximum);

  return {
    crmImport: {
      records: Array.from({ length: signatureCount }, () =>
        simulateSignature({ random, day }),
      ),
    },
  };
};
