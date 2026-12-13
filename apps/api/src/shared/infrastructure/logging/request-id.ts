import { randomUUID } from "node:crypto";

export const REQUEST_ID_HEADER = "x-request-id";

// The header comes from the caller and lands in every log line: bound its length and charset to block log injection.
const safeRequestIdPattern = /^[A-Za-z0-9._-]{1,128}$/;

export const resolveRequestId = (
  incoming: string | ReadonlyArray<string> | undefined,
): string =>
  typeof incoming === "string" && safeRequestIdPattern.test(incoming)
    ? incoming
    : randomUUID();
