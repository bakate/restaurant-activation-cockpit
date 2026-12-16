import { inArray } from "drizzle-orm";

import type { FollowUpRepository } from "#src/modules/activation/application/ports/follow-up-repository.port";
import type {
  FollowUp,
  FollowUpToRecord,
} from "#src/modules/activation/domain/follow-up";
import type { Database } from "#src/shared/infrastructure/database/database.module";

import { followUpsTable } from "./follow-ups.table";

type FollowUpRow = typeof followUpsTable.$inferSelect;

const toFollowUp = ({ followedUpAt, ...row }: FollowUpRow): FollowUp => ({
  ...row,
  followedUpAt: Temporal.Instant.from(followedUpAt),
});

export class DrizzleFollowUpRepository implements FollowUpRepository {
  constructor(private readonly database: Database) {}

  async record(followUp: FollowUpToRecord): Promise<FollowUp> {
    const [row] = await this.database
      .insert(followUpsTable)
      .values({
        ...followUp,
        followedUpAt: followUp.followedUpAt.toString(),
      })
      .returning();
    if (row === undefined) {
      throw new Error("The follow-up was not stored.");
    }

    return toFollowUp(row);
  }

  async followUpsOf(
    restaurantIds: ReadonlyArray<string>,
  ): Promise<Array<FollowUp>> {
    if (restaurantIds.length === 0) {
      return [];
    }

    const rows = await this.database
      .select()
      .from(followUpsTable)
      .where(inArray(followUpsTable.restaurantId, [...restaurantIds]));

    return rows.map(toFollowUp);
  }
}
