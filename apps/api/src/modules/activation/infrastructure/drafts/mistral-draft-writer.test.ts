import { afterEach, describe, expect, it, vi } from "vitest";

import type { DraftFacts } from "#src/modules/activation/domain/email-draft";
import { createMistralDraftWriter } from "./mistral-draft-writer";

const facts: DraftFacts = {
  language: "fr",
  accountManagerName: "Camille Laurent",
  restaurant: {
    name: "Chez Paul",
    city: "Lyon",
    daysSinceLive: 18,
    seatedBookingCount: 3,
  },
  reasons: [
    {
      code: "no_menu",
      explanation: "No menu published",
      action: "Ask for the menu, with prices",
      facts: { kind: "no_menu", dishCount: 0 },
    },
  ],
  similarRestaurants: {
    kind: "not_enough",
    area: "Lyon 1er",
    similarRestaurantCount: 3,
  },
  missingInformation: ["similar_restaurant_medians"],
};

const writer = createMistralDraftWriter({
  apiKey: "test-key",
  model: "mistral-small-latest",
});

// The network edge: Mistral answers this, once.
const mistralAnswers = (response: Response) => {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => response);
  vi.stubGlobal("fetch", fetch);

  return fetch;
};

const completionOf = (content: string) =>
  new Response(
    JSON.stringify({ choices: [{ message: { role: "assistant", content } }] }),
    { status: 200, headers: { "content-type": "application/json" } },
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Mistral draft writer", () => {
  it("Given Mistral answers a draft, when the writer writes, then it returns its subject and body, written from the facts it sent", async () => {
    const fetch = mistralAnswers(
      completionOf(
        JSON.stringify({ subject: "Votre carte", body: "Bonjour,\n\n…" }),
      ),
    );

    const draft = await writer.write(facts);

    expect(draft).toEqual({ subject: "Votre carte", body: "Bonjour,\n\n…" });
    const sentBody = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
    expect(sentBody.messages.at(-1)).toEqual({
      role: "user",
      content: JSON.stringify(facts),
    });
  });

  it.each([
    ["an error status", new Response("", { status: 429 })],
    ["text that is not a draft", completionOf("Bonjour, voici un e-mail.")],
    ["a draft without a body", completionOf(JSON.stringify({ subject: "x" }))],
  ])(
    "Given Mistral answers %s, when the writer writes, then it fails",
    async (_, response) => {
      mistralAnswers(response);

      await expect(writer.write(facts)).rejects.toThrow();
    },
  );
});
