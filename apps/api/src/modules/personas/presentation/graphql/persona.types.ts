import { Field, ID, ObjectType, registerEnumType } from "@nestjs/graphql";

import type {
  Persona,
  PersonaRole,
} from "#src/modules/personas/domain/persona";

export enum PersonaRoleType {
  ACCOUNT_MANAGER = "account_manager",
  TEAM_LEAD = "team_lead",
  HEAD_OF_SALES = "head_of_sales",
  ONBOARDING_TEAM = "onboarding_team",
}

registerEnumType(PersonaRoleType, {
  name: "PersonaRole",
  description: "What a persona may read and write.",
});

const roleTypeOf: Record<PersonaRole, PersonaRoleType> = {
  account_manager: PersonaRoleType.ACCOUNT_MANAGER,
  team_lead: PersonaRoleType.TEAM_LEAD,
  head_of_sales: PersonaRoleType.HEAD_OF_SALES,
  onboarding_team: PersonaRoleType.ONBOARDING_TEAM,
};

@ObjectType("Persona", {
  description:
    "A demo identity a visitor picks instead of signing in. Send its id in the x-demo-persona header.",
})
export class PersonaType {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  name!: string;

  @Field(() => PersonaRoleType)
  role!: PersonaRoleType;
}

export const toPersonaType = (persona: Persona): PersonaType => ({
  id: persona.id,
  name: persona.name,
  role: roleTypeOf[persona.role],
});
