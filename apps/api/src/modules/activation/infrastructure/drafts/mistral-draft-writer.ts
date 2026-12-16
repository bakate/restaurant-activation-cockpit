import { Logger } from "@nestjs/common";
import { z } from "zod";

import type { DraftWriter } from "#src/modules/activation/application/ports/draft-writer.port";
import type {
  DraftFacts,
  WrittenDraft,
} from "#src/modules/activation/domain/email-draft";

const mistralChatCompletionsUrl = "https://api.mistral.ai/v1/chat/completions";

// An account manager waits for it in the cockpit: past this, they get no draft rather than a spinner.
const mistralTimeoutMs = 20_000;

const languageNames = { fr: "French" } as const satisfies Record<
  DraftFacts["language"],
  string
>;

// The rules of a draft (GLOSSARY: Draft; AGENTS.md: the AI only writes from computed facts). The
// API checks the answer against the forbidden ones too: a prompt is a request, not a guarantee.
const systemPromptOf = (language: DraftFacts["language"]): string =>
  [
    "You write a short email from an account manager of Tablée, a restaurant booking platform, to a restaurant that went live recently.",
    "The user message is a JSON object of computed facts. Write only from these facts: never invent a number, a name or a fact.",
    `Write in ${languageNames[language]}, polite and plain, 120 to 200 words, signed with accountManagerName.`,
    "Raise the reasons in their order and propose their actions, one per reason: at most two actions, and no other.",
    "For each item of missingInformation, say plainly that this information is not available yet. similar_restaurant_medians means there are not enough similar restaurants nearby to compare.",
    "Never offer a discount, a free period or anything free. Never promise revenue, bookings or results. Never sell a paid option or an upgrade. Never mention prices, percentages, a score or the contract.",
    'Answer with a JSON object only: {"subject": string, "body": string}. The body is plain text, paragraphs separated by blank lines.',
  ].join("\n");

// Mistral's answer, parsed at the boundary: the chat completion, then the draft it holds.
const chatCompletionSchema = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string() }) }))
    .min(1),
});

const writtenDraftSchema = z.object({
  subject: z.string().trim().min(1),
  body: z.string().trim().min(1),
});

// The AI of production: Mistral's chat completions, in JSON mode. It sends the facts and nothing
// else, and fails on any answer it cannot read as a draft.
export const createMistralDraftWriter = ({
  apiKey,
  model,
}: {
  readonly apiKey: string;
  readonly model: string;
}): DraftWriter => {
  const logger = new Logger("MistralDraftWriter");

  return {
    write: async (facts: DraftFacts): Promise<WrittenDraft> => {
      const response = await fetch(mistralChatCompletionsUrl, {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPromptOf(facts.language) },
            { role: "user", content: JSON.stringify(facts) },
          ],
        }),
        signal: AbortSignal.timeout(mistralTimeoutMs),
      });

      if (!response.ok) {
        // The status only: Mistral's body may echo the request.
        logger.warn(`Mistral answered ${response.status}: no draft written.`);
        throw new Error(`Mistral answered ${response.status}.`);
      }

      const completion = chatCompletionSchema.parse(await response.json());
      const [choice] = completion.choices;

      return writtenDraftSchema.parse(
        JSON.parse(choice?.message.content ?? ""),
      );
    },
  };
};
