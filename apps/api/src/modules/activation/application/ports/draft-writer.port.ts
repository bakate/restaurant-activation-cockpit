import type {
  DraftFacts,
  WrittenDraft,
} from "#src/modules/activation/domain/email-draft";

// The AI that writes a draft from computed facts only (GLOSSARY: Draft): Mistral in production,
// a deterministic writer in tests and without a key. It rejects when it cannot write one.
export type DraftWriter = {
  write(facts: DraftFacts): Promise<WrittenDraft>;
};

export const DRAFT_WRITER = Symbol("DRAFT_WRITER");
