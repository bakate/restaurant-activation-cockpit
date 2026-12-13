import { HttpException } from "@nestjs/common";

export const PROBLEM_JSON_MEDIA_TYPE = "application/problem+json";

export type ProblemDetails = {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
};

export type ProblemKind = Pick<ProblemDetails, "type" | "title">;

// RFC 9457: clients match on `type`, so a published type never changes.
export const requestProblems = {
  invalid: { type: "request/invalid", title: "The request is invalid." },
  notFound: {
    type: "request/not-found",
    title: "The resource does not exist.",
  },
  failed: { type: "request/failed", title: "The request failed." },
} as const satisfies Record<string, ProblemKind>;

export const serverProblems = {
  internal: { type: "server/internal", title: "Internal server error." },
  unavailable: {
    type: "server/unavailable",
    title: "A dependency of the API is unavailable.",
  },
} as const satisfies Record<string, ProblemKind>;

export class ProblemDetailsException extends HttpException {
  readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails) {
    super(problem, problem.status);
    this.problem = problem;
  }
}
