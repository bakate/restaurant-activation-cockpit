// biome-ignore lint/plugin/domain-imports: a SHA-256 of the payload is a pure function, not I/O.
import { createHash } from "node:crypto";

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
