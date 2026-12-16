import type { DraftWriter } from "#src/modules/activation/application/ports/draft-writer.port";
import {
  breaksDraftRules,
  draftFactsOf,
  type EmailDraft,
} from "#src/modules/activation/domain/email-draft";
import type { Persona } from "#src/modules/personas/domain/persona";
import type { GetCallListUseCase } from "./get-call-list.use-case";

// Expected failures, not errors: the restaurant is not on the account manager's call list (or
// does not exist, which the answer does not tell apart), or no draft could be written.
export type DraftEmailResult =
  | { readonly kind: "drafted"; readonly draft: EmailDraft }
  | {
      readonly kind: "restaurant_not_in_call_list";
      readonly restaurantId: string;
    }
  | {
      readonly kind: "draft_unavailable";
      readonly restaurantId: string;
      readonly cause: "writer_failed" | "rules_broken";
    };

// An account manager asks for a draft email to a restaurant of their call list. The facts are the
// call list's, as the cockpit shows them; the AI only puts them into words. Nothing is stored and
// nothing is sent: the account manager edits the draft and sends it themselves.
export class DraftEmailUseCase {
  constructor(
    private readonly dependencies: {
      readonly getCallList: GetCallListUseCase;
      readonly draftWriter: DraftWriter;
    },
  ) {}

  async execute({
    persona,
    restaurantId,
  }: {
    readonly persona: Persona;
    readonly restaurantId: string;
  }): Promise<DraftEmailResult> {
    const { getCallList, draftWriter } = this.dependencies;
    const callList = await getCallList.execute({
      accountManagerIds: [persona.id],
    });
    const entry = callList.find(
      ({ restaurant }) => restaurant.id === restaurantId,
    );
    if (entry === undefined) {
      return { kind: "restaurant_not_in_call_list", restaurantId };
    }

    const facts = draftFactsOf({ entry, accountManagerName: persona.name });
    const written = await draftWriter.write(facts).catch(() => undefined);
    if (written === undefined) {
      return {
        kind: "draft_unavailable",
        restaurantId,
        cause: "writer_failed",
      };
    }
    if (breaksDraftRules(written)) {
      return { kind: "draft_unavailable", restaurantId, cause: "rules_broken" };
    }

    return {
      kind: "drafted",
      draft: { ...written, restaurantId, language: facts.language },
    };
  }
}
