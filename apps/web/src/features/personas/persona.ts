import type { PersonaRole } from "../../generated/graphql/graphql";
import type { Noun } from "../../shared/format";

export type Persona = {
  readonly id: string;
  readonly name: string;
  readonly role: PersonaRole;
};

// One persona under their name, all of them over the picker's groups.
export const roleLabels = {
  ACCOUNT_MANAGER: { one: "Account manager", other: "Account managers" },
  TEAM_LEAD: { one: "Team lead", other: "Team leads" },
  HEAD_OF_SALES: { one: "Head of sales", other: "Head of sales" },
  ONBOARDING_TEAM: { one: "Onboarding team", other: "Onboarding team" },
} as const satisfies Record<PersonaRole, Noun>;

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
