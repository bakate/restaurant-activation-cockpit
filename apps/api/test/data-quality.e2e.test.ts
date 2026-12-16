import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import { quarantineCountsTable } from "#src/modules/reverse-etl/infrastructure/persistence/cockpit.tables";
import * as schema from "#src/shared/infrastructure/database/schema";
import {
  createSystemUnderTest,
  type SystemUnderTest,
} from "./create-system-under-test";

// DATABASE_URL is the test database here (vitest.e2e.config.ts). The scenarios seed the cockpit
// schema as a sync of the quarantine_counts mart would leave it.
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const database = drizzle(pool, { schema });

const camille = "account-manager-01";
const claire = "team-lead-01";
const headOfSales = "head-of-sales";
const onboardingTeam = "onboarding-team-01";

const quarantineCountsQuery = `
  query QuarantineCounts {
    quarantineCounts { source quarantineReason quarantinedRecordCount }
  }
`;

// Every reason of the quarantine_reasons seed, as the mart lists them: even at zero.
const seedQuarantine = () =>
  database.insert(quarantineCountsTable).values([
    {
      source: "crm",
      quarantineReason: "unknown_back_office_id",
      quarantinedRecordCount: 21,
    },
    {
      source: "crm",
      quarantineReason: "re_signature",
      quarantinedRecordCount: 0,
    },
    {
      source: "crm",
      quarantineReason: "missing_back_office_id",
      quarantinedRecordCount: 108,
    },
    {
      source: "crm",
      quarantineReason: "crm_duplicate",
      quarantinedRecordCount: 21,
    },
  ]);

let system: SystemUnderTest;

beforeEach(async () => {
  system = await createSystemUnderTest();
  await pool.query("TRUNCATE cockpit.quarantine_counts");
});

afterEach(async () => {
  await system.close();
});

afterAll(async () => {
  await pool.end();
});

describe("Data quality", () => {
  it.each([
    ["a team lead", claire],
    ["the head of sales", headOfSales],
  ])(
    "Given a synced quarantine, when %s reads the quarantine counts, then they see the quarantined records per source and reason, the most quarantined first",
    async (_, persona) => {
      await seedQuarantine();

      const { body } = await system.queryGraphQL({
        query: quarantineCountsQuery,
        persona,
      });

      expect(body.errors).toBeUndefined();
      expect(body.data.quarantineCounts).toEqual([
        {
          source: "crm",
          quarantineReason: "missing_back_office_id",
          quarantinedRecordCount: 108,
        },
        {
          source: "crm",
          quarantineReason: "crm_duplicate",
          quarantinedRecordCount: 21,
        },
        {
          source: "crm",
          quarantineReason: "unknown_back_office_id",
          quarantinedRecordCount: 21,
        },
        {
          source: "crm",
          quarantineReason: "re_signature",
          quarantinedRecordCount: 0,
        },
      ]);
    },
  );

  // The mart lists every reason even at zero: no count at all means no sync yet.
  it("Given no sync yet, when a team lead reads the quarantine counts, then there is none", async () => {
    const { body } = await system.queryGraphQL({
      query: quarantineCountsQuery,
      persona: claire,
    });

    expect(body.errors).toBeUndefined();
    expect(body.data.quarantineCounts).toEqual([]);
  });

  it.each([
    ["an account manager", camille],
    ["the onboarding team", onboardingTeam],
  ])(
    "Given %s, when they read the quarantine counts, then it is forbidden",
    async (_, persona) => {
      await seedQuarantine();

      const { body } = await system.queryGraphQL({
        query: quarantineCountsQuery,
        persona,
      });

      expect(body.data).toBeNull();
      expect(body.errors[0].extensions.code).toBe("FORBIDDEN");
    },
  );
});
