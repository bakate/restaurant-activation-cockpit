import {
  type ArgumentMetadata,
  HttpStatus,
  type Paramtype,
  type PipeTransform,
} from "@nestjs/common";
import type { z } from "zod";

import {
  type FieldError,
  ProblemDetailsException,
  requestProblems,
} from "./problem-details";
import { toZodFieldErrors } from "./zod-field-errors";

const fieldLocationByParamtype = {
  body: "body",
  query: "query",
  param: "path",
  custom: "body",
} as const satisfies Record<Paramtype, FieldError["in"]>;

export class ZodValidationPipe<TOutput>
  implements PipeTransform<unknown, TOutput>
{
  constructor(private readonly schema: z.ZodType<TOutput>) {}

  transform(value: unknown, metadata: ArgumentMetadata): TOutput {
    // The input is reported to tell a missing field from a wrong one; it never reaches the response.
    const result = this.schema.safeParse(value, { reportInput: true });

    if (result.success) {
      return result.data;
    }

    throw new ProblemDetailsException({
      ...requestProblems.invalid,
      status: HttpStatus.BAD_REQUEST,
      detail: "One or more fields are invalid.",
      errors: toZodFieldErrors({
        error: result.error,
        location: fieldLocationByParamtype[metadata.type],
      }),
    });
  }
}
