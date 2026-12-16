// What the onboarding team chases for a blocked restaurant before it can go live.
export const onboardingItems = ["menu", "bank_details", "photos"] as const;

export type OnboardingItem = (typeof onboardingItems)[number];

// A signed restaurant not live 14 days after its signature, as the last sync describes it: dbt
// applies the rule, from the settings file.
export type BlockedRestaurant = {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly signedOn: string;
  readonly daysSinceSignature: number;
  // In the order of onboardingItems; empty when the profile misses none of them.
  readonly missingItems: ReadonlyArray<OnboardingItem>;
};

// The longest wait first; signed the same day, by name, then id, so the order never shuffles.
export const byOldestSignatureFirst = (
  left: BlockedRestaurant,
  right: BlockedRestaurant,
): number =>
  right.daysSinceSignature - left.daysSinceSignature ||
  left.name.localeCompare(right.name) ||
  left.id.localeCompare(right.id);
