// The demo login (ADR 0005): a visitor picks one of these personas instead of signing in, and the
// API enforces its role on every request. Tablée and its people are fictional.

export const personaRoles = [
  "account_manager",
  "team_lead",
  "head_of_sales",
  "onboarding_team",
] as const;

export type PersonaRole = (typeof personaRoles)[number];

// An account manager's id is the account_manager_id the CRM gives their restaurants: their
// portfolio is the restaurants that carry it.
export type Persona = {
  readonly id: string;
  readonly name: string;
  readonly role: PersonaRole;
};

const accountManagerNames = [
  "Camille Laurent",
  "Hugo Martin",
  "Léa Bernard",
  "Karim Haddad",
  "Sophie Morel",
  "Thomas Girard",
  "Inès Fontaine",
  "Julien Roux",
  "Aïssata Diallo",
  "Nicolas Lefèvre",
  "Manon Chevalier",
  "Yanis Benali",
] as const;

const accountManagers: ReadonlyArray<Persona> = accountManagerNames.map(
  (name, index) => ({
    id: `account-manager-${String(index + 1).padStart(2, "0")}`,
    name,
    role: "account_manager",
  }),
);

export const personas: ReadonlyArray<Persona> = [
  ...accountManagers,
  { id: "team-lead-01", name: "Claire Dubois", role: "team_lead" },
  { id: "team-lead-02", name: "Mehdi Saïdi", role: "team_lead" },
  { id: "head-of-sales", name: "Anne Rousseau", role: "head_of_sales" },
  { id: "onboarding-team-01", name: "Lucas Petit", role: "onboarding_team" },
];

const personaById = new Map(personas.map((persona) => [persona.id, persona]));

export const findPersona = (id: string): Persona | undefined =>
  personaById.get(id);

// A team lead and the account managers they manage. Each account manager is in one team.
export type Team = {
  readonly teamLead: Persona;
  readonly accountManagers: ReadonlyArray<Persona>;
};

const teamLeadOf = (teamLeadId: string): Persona => {
  const teamLead = personaById.get(teamLeadId);
  if (teamLead?.role !== "team_lead") {
    throw new Error(`${teamLeadId} is not a team lead of the roster.`);
  }

  return teamLead;
};

// Two teams of six: the first six account managers report to the first team lead.
export const teams: ReadonlyArray<Team> = [
  {
    teamLead: teamLeadOf("team-lead-01"),
    accountManagers: accountManagers.slice(0, 6),
  },
  {
    teamLead: teamLeadOf("team-lead-02"),
    accountManagers: accountManagers.slice(6),
  },
];

// The teams each role manages: a new role states its own, or the build fails.
const visibleTeamsByRole = {
  head_of_sales: () => teams,
  team_lead: (persona) =>
    teams.filter(({ teamLead }) => teamLead.id === persona.id),
  account_manager: () => [],
  onboarding_team: () => [],
} as const satisfies Record<
  PersonaRole,
  (persona: Persona) => ReadonlyArray<Team>
>;

// The teams a persona manages: a team lead sees their own, the head of sales sees every team,
// anyone else none.
export const teamsVisibleTo = (persona: Persona): ReadonlyArray<Team> =>
  visibleTeamsByRole[persona.role](persona);

// The account manager, when the persona manages their team; undefined otherwise, or when the id
// names no account manager.
export const findManagedAccountManager = ({
  persona,
  accountManagerId,
}: {
  readonly persona: Persona;
  readonly accountManagerId: string;
}): Persona | undefined =>
  teamsVisibleTo(persona)
    .flatMap(({ accountManagers }) => accountManagers)
    .find(({ id }) => id === accountManagerId);
