import type { z } from "zod";

import type { FieldError } from "./problem-details";

type ZodIssue = z.core.$ZodIssue;

const sizeCodesByOrigin = {
  string: { tooSmall: "too_short", tooBig: "too_long" },
  number: { tooSmall: "too_small", tooBig: "too_large" },
} as const satisfies Record<
  string,
  { readonly tooSmall: FieldError["code"]; readonly tooBig: FieldError["code"] }
>;

const sizeCodesFor = (origin: string) =>
  origin === "string" ? sizeCodesByOrigin.string : sizeCodesByOrigin.number;

// RFC 6901: "~" and "/" inside a segment are escaped as "~0" and "~1".
const toJsonPointer = (path: ReadonlyArray<PropertyKey>): string =>
  path
    .map(
      (segment) =>
        `/${String(segment).replaceAll("~", "~0").replaceAll("/", "~1")}`,
    )
    .join("");

const toFieldErrors = ({
  issue,
  location,
  parentPath,
}: {
  readonly issue: ZodIssue;
  readonly location: FieldError["in"];
  readonly parentPath: ReadonlyArray<PropertyKey>;
}): ReadonlyArray<FieldError> => {
  const path = [...parentPath, ...issue.path];
  const fieldError = (
    code: FieldError["code"],
    params?: FieldError["params"],
  ): FieldError => ({
    in: location,
    pointer: toJsonPointer(path),
    code,
    ...(params === undefined ? {} : { params }),
  });

  switch (issue.code) {
    case "invalid_type":
      return [
        issue.input === undefined
          ? fieldError("required")
          : fieldError("invalid_type", { expected: issue.expected }),
      ];
    case "too_small":
      return [
        fieldError(sizeCodesFor(issue.origin).tooSmall, {
          minimum: Number(issue.minimum),
        }),
      ];
    case "too_big":
      return [
        fieldError(sizeCodesFor(issue.origin).tooBig, {
          maximum: Number(issue.maximum),
        }),
      ];
    case "invalid_format":
      return [fieldError("invalid_format", { format: issue.format })];
    case "invalid_value":
      return [fieldError("invalid_value")];
    case "unrecognized_keys":
      return issue.keys.map((key) => ({
        in: location,
        pointer: toJsonPointer([...path, key]),
        code: "unrecognized_key",
      }));
    default:
      return [fieldError("invalid")];
  }
};

// The rejected values never reach the field errors: a response does not echo the request.
export const toZodFieldErrors = ({
  error,
  location,
  parentPath = [],
}: {
  readonly error: z.ZodError;
  readonly location: FieldError["in"];
  readonly parentPath?: ReadonlyArray<PropertyKey>;
}): ReadonlyArray<FieldError> =>
  error.issues.flatMap((issue) =>
    toFieldErrors({ issue, location, parentPath }),
  );
