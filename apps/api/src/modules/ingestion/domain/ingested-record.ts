import { createHash } from "node:crypto";

// The contract owns the list of sources: a new source is one edit there.
export {
  type IngestionSource,
  ingestionSources,
} from "@workspace/ingestion-contract/import-batch";

export type RecordPayload = Readonly<Record<string, unknown>>;

// Keys are sorted at every depth: the same facts in another key order are the same payload.
const toCanonicalJson = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(toCanonicalJson).join(",")}]`;
  }

  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .toSorted(([left], [right]) => (left < right ? -1 : 1))
      .map(
        ([key, entry]) => `${JSON.stringify(key)}:${toCanonicalJson(entry)}`,
      );

    return `{${entries.join(",")}}`;
  }

  return JSON.stringify(value);
};

export const hashPayload = (payload: RecordPayload): string =>
  createHash("sha256").update(toCanonicalJson(payload)).digest("hex");
