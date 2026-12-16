import {
  summarizeTeamFollowUps,
  type TeamFollowUps,
} from "#src/modules/activation/domain/team-follow-ups";
import {
  type Persona,
  teamsVisibleTo,
} from "#src/modules/personas/domain/persona";

import type { GetCallListUseCase } from "./get-call-list.use-case";

// The usage metric of each account manager of the teams the persona manages, counted on their
// call lists as they read them: the same entries, the same overdue badges, read in one pass for
// every team.
export class GetTeamFollowUpsUseCase {
  constructor(
    private readonly dependencies: {
      readonly getCallList: GetCallListUseCase;
    },
  ) {}

  async execute({
    persona,
  }: {
    readonly persona: Persona;
  }): Promise<Array<TeamFollowUps>> {
    const teams = teamsVisibleTo(persona);
    const callListEntries = await this.dependencies.getCallList.execute({
      accountManagerIds: teams.flatMap(({ accountManagers }) =>
        accountManagers.map(({ id }) => id),
      ),
    });

    return summarizeTeamFollowUps({ teams, callListEntries });
  }
}
