// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalePicker } from "#src/shared/i18n/locale-picker.tsx";
import type { Persona } from "#src/shared/persona";
import {
  answerRequestsWith,
  graphQLAnswer,
  renderView,
} from "#src/test/render-view.tsx";
import { DataQuality } from "./data-quality";

const claire: Persona = {
  id: "team-lead-01",
  name: "Claire Dubois",
  role: "TEAM_LEAD",
};

// As the API serves the quarantine_counts mart: every reason, the most quarantined first.
const quarantineCountsAnswer = graphQLAnswer({
  data: {
    quarantineCounts: [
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
        quarantinedRecordCount: 20,
      },
      {
        source: "crm",
        quarantineReason: "re_signature",
        quarantinedRecordCount: 0,
      },
    ],
  },
});

const rowOf = async (reason: string): Promise<HTMLElement> => {
  const cell = await screen.findByText(reason);
  const row = cell.closest("tr");
  if (row === null) {
    throw new Error(`No row for ${reason}.`);
  }

  return row;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Data quality", () => {
  it("Given a synced quarantine, when the panel opens, then each reason shows its source and the records it quarantines, even at zero", async () => {
    answerRequestsWith(quarantineCountsAnswer);

    renderView(<DataQuality persona={claire} />);

    const missing = await rowOf("ID back-office manquant");
    expect(within(missing).getByText("CRM")).toBeDefined();
    expect(within(missing).getByText("108")).toBeDefined();
    expect(within(await rowOf("Doublon CRM")).getByText("21")).toBeDefined();
    expect(
      within(await rowOf("ID back-office inconnu")).getByText("20"),
    ).toBeDefined();
    expect(within(await rowOf("Re-signature")).getByText("0")).toBeDefined();
  });

  it("Given a synced quarantine, when the panel opens, then it shows the records in quarantine in all", async () => {
    answerRequestsWith(quarantineCountsAnswer);

    renderView(<DataQuality persona={claire} />);

    const total = await screen.findByRole("group", {
      name: "Enregistrements en quarantaine",
    });
    expect(within(total).getByText("149")).toBeDefined();
  });

  it("Given a reason the cockpit does not know yet, when the panel opens, then it shows the reason's code", async () => {
    answerRequestsWith(
      graphQLAnswer({
        data: {
          quarantineCounts: [
            {
              source: "crm",
              quarantineReason: "closed_restaurant",
              quarantinedRecordCount: 3,
            },
          ],
        },
      }),
    );

    renderView(<DataQuality persona={claire} />);

    expect(
      within(await rowOf("closed_restaurant")).getByText("3"),
    ).toBeDefined();
  });

  it("Given no sync yet, when the panel opens, then it says there is no data yet", async () => {
    answerRequestsWith(graphQLAnswer({ data: { quarantineCounts: [] } }));

    renderView(<DataQuality persona={claire} />);

    expect(await screen.findByText("Pas encore de données")).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("Given a visitor reading English, when the panel opens, then the reasons are in English", async () => {
    answerRequestsWith(quarantineCountsAnswer);
    renderView(
      <>
        <LocalePicker />
        <DataQuality persona={claire} />
      </>,
    );
    await rowOf("ID back-office manquant");

    fireEvent.click(screen.getByRole("radio", { name: "EN" }));

    expect(
      within(await rowOf("Missing back-office ID")).getByText("108"),
    ).toBeDefined();
  });
});
