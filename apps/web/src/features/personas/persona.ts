import type { PersonaRole } from "../../generated/graphql/graphql";

export type Persona = {
  readonly id: string;
  readonly name: string;
  readonly role: PersonaRole;
};

export const roleLabels = {
  ACCOUNT_MANAGER: "Account managers",
  TEAM_LEAD: "Team leads",
  HEAD_OF_SALES: "Head of sales",
  ONBOARDING_TEAM: "Onboarding team",
} as const satisfies Record<PersonaRole, string>;

const storageKey = "cockpit.persona";

// The picked persona survives a reload. Storage can be missing or blocked: the picker shows then.
export const readStoredPersona = (): Persona | undefined => {
  try {
    const stored = localStorage.getItem(storageKey);

    return stored === null ? undefined : (JSON.parse(stored) as Persona);
  } catch {
    return undefined;
  }
};

export const storePersona = (persona: Persona | undefined): void => {
  try {
    if (persona === undefined) {
      localStorage.removeItem(storageKey);
    } else {
      localStorage.setItem(storageKey, JSON.stringify(persona));
    }
  } catch {
    // A blocked storage only costs the persona at the next reload.
  }
};
