// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Persona } from "#src/shared/persona";
import {
  answerRequestsWith,
  graphQLAnswer,
  renderView,
} from "#src/test/render-view.tsx";
import { EmailDraft } from "./email-draft";

const camille: Persona = {
  id: "account-manager-01",
  name: "Camille Laurent",
  role: "ACCOUNT_MANAGER",
};

const chezPaul = { id: "BO-C2", name: "Chez Paul" };

const draftAnswer = graphQLAnswer({
  data: {
    emailDraft: {
      __typename: "EmailDraft",
      subject: "Chez Paul sur Tablée : faisons le point",
      body: "Bonjour,\n\nVotre carte n'est pas encore publiée.\n\nBien à vous,\nCamille Laurent",
    },
  },
});

const unavailableAnswer = graphQLAnswer({
  data: { emailDraft: { __typename: "DraftUnavailable" } },
});

const requestsSent = () => vi.mocked(globalThis.fetch).mock.calls.length;

const openDraft = async () => {
  renderView(<EmailDraft persona={camille} restaurant={chezPaul} />);
  fireEvent.click(screen.getByRole("button", { name: "Rédiger un e-mail" }));

  return screen.findByLabelText("Message");
};

const edit = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Email draft", () => {
  it("Given a restaurant to call, when the account manager asks for a draft, then the AI's draft shows, ready to edit, for that restaurant", async () => {
    answerRequestsWith(draftAnswer);

    const message = await openDraft();

    expect(screen.getByText("E-mail à Chez Paul")).toBeDefined();
    expect(screen.getByLabelText("Objet")).toHaveProperty(
      "value",
      "Chez Paul sur Tablée : faisons le point",
    );
    expect(message).toHaveProperty(
      "value",
      "Bonjour,\n\nVotre carte n'est pas encore publiée.\n\nBien à vous,\nCamille Laurent",
    );
    const body = JSON.parse(
      String(vi.mocked(globalThis.fetch).mock.calls[0]?.[1]?.body),
    );
    expect(body.variables).toEqual({ restaurantId: "BO-C2" });
  });

  it("Given an edited draft, when the account manager opens it in their mail client, then the email carries their edits and the cockpit sends nothing to the API", async () => {
    answerRequestsWith(draftAnswer);
    await openDraft();

    edit("Objet", "Votre carte");
    edit("Message", "Bonjour Paul,\n\nPouvez-vous publier la carte ?");

    const link = screen.getByRole("link", {
      name: "Ouvrir dans ma messagerie",
    });
    expect(link.getAttribute("href")).toBe(
      `mailto:?subject=${encodeURIComponent("Votre carte")}&body=${encodeURIComponent("Bonjour Paul,\n\nPouvez-vous publier la carte ?")}`,
    );
    expect(requestsSent()).toBe(1);
  });

  it("Given an edited draft, when the account manager copies it, then the clipboard holds their edits and the cockpit sends nothing to the API", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    answerRequestsWith(draftAnswer);
    await openDraft();

    edit("Message", "Bonjour,\n\nÀ vendredi.");
    fireEvent.click(screen.getByRole("button", { name: "Copier" }));

    expect(writeText).toHaveBeenCalledWith(
      "Chez Paul sur Tablée : faisons le point\n\nBonjour,\n\nÀ vendredi.",
    );
    expect(await screen.findByRole("button", { name: "Copié" })).toBeDefined();
    expect(requestsSent()).toBe(1);
  });

  it("Given no draft available, when the account manager asks for one, then the cockpit says so, and a second try shows the draft", async () => {
    answerRequestsWith(unavailableAnswer, draftAnswer);
    renderView(<EmailDraft persona={camille} restaurant={chezPaul} />);
    fireEvent.click(screen.getByRole("button", { name: "Rédiger un e-mail" }));

    expect(
      await screen.findByText(
        "Aucun brouillon n'est disponible pour le moment. Réessayez, ou écrivez l'e-mail vous-même.",
      ),
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Rédiger à nouveau" }));

    await waitFor(() =>
      expect(screen.getByLabelText("Objet")).toHaveProperty(
        "value",
        "Chez Paul sur Tablée : faisons le point",
      ),
    );
  });
});
