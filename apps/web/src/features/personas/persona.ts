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

// Only the picked id is kept: the API says whose name and role it stands for (currentPersona), so
// the cockpit never acts on a role it remembers (ADR 0005). A new key: the former one held the whole
// persona.
const storageKey = "cockpit.persona-id";

// The picked persona survives a reload. Storage can be missing or blocked: the picker shows then.
export const readStoredPersonaId = (): string | undefined => {
  try {
    return localStorage.getItem(storageKey) ?? undefined;
  } catch {
    return undefined;
  }
};

export const storePersonaId = (personaId: string | undefined): void => {
  try {
    if (personaId === undefined) {
      localStorage.removeItem(storageKey);
    } else {
      localStorage.setItem(storageKey, personaId);
    }
  } catch {
    // A blocked storage only costs the persona at the next reload.
  }
};
