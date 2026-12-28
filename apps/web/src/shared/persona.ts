import type { PersonaRole } from "#src/generated/graphql/graphql";

// Who reads the cockpit, as the API names them (ADR 0005).
export type Persona = {
  readonly id: string;
  readonly name: string;
  readonly role: PersonaRole;
};
