import type { DraftWriter } from "#src/modules/activation/application/ports/draft-writer.port";
import type {
  DraftFacts,
  WrittenDraft,
} from "#src/modules/activation/domain/email-draft";
import { deterministicDraftWriter } from "#src/modules/activation/infrastructure/drafts/deterministic-draft-writer";

// The AI at the edge of the system under test: it writes as the deterministic stub does, keeps the
// facts it received, and can be told to answer otherwise. Mistral is never called in a test.
export const createRecordingDraftWriter = () => {
  const receivedFacts: Array<DraftFacts> = [];
  let answer: (facts: DraftFacts) => Promise<WrittenDraft> =
    deterministicDraftWriter.write;

  const writer: DraftWriter = {
    write: (facts) => {
      receivedFacts.push(facts);

      return answer(facts);
    },
  };

  return {
    writer,
    receivedFacts: (): ReadonlyArray<DraftFacts> => receivedFacts,
    answerWith: (draft: WrittenDraft) => {
      answer = async () => draft;
    },
    fail: () => {
      answer = async () => {
        throw new Error("The AI does not answer.");
      };
    },
  };
};
