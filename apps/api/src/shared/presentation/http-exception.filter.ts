import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { GqlContextType } from "@nestjs/graphql";
import { z } from "zod";

import {
  PROBLEM_JSON_MEDIA_TYPE,
  type ProblemDetails,
  ProblemDetailsException,
  type ProblemKind,
  requestProblems,
  serverProblems,
} from "./problem-details";

const requestProblemByStatus = new Map<number, ProblemKind>([
  [HttpStatus.BAD_REQUEST, requestProblems.invalid],
  [HttpStatus.NOT_FOUND, requestProblems.notFound],
  [HttpStatus.PAYLOAD_TOO_LARGE, requestProblems.tooLarge],
  [HttpStatus.TOO_MANY_REQUESTS, requestProblems.rateLimited],
]);

// body-parser rejects with http-errors objects, which Nest does not wrap; `expose` marks a client error safe to report.
const exposedClientErrorSchema = z.object({
  status: z.number().int().min(400).max(499),
  expose: z.literal(true),
});

type HttpResponse = {
  status(statusCode: number): HttpResponse;
  type(mediaType: string): HttpResponse;
  json(body: ProblemDetails): void;
};

const toClientErrorStatus = (exception: unknown): number | undefined => {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();

    return status < HttpStatus.INTERNAL_SERVER_ERROR ? status : undefined;
  }

  const exposedClientError = exposedClientErrorSchema.safeParse(exception);

  return exposedClientError.success
    ? exposedClientError.data.status
    : undefined;
};

const toProblemDetails = (exception: unknown): ProblemDetails => {
  if (exception instanceof ProblemDetailsException) {
    return exception.problem;
  }

  const clientErrorStatus = toClientErrorStatus(exception);

  if (clientErrorStatus === undefined) {
    // The stack trace and message of an unexpected error go to the logs only, never to the response.
    return {
      ...serverProblems.internal,
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      detail: "An unexpected error occurred.",
    };
  }

  const kind =
    requestProblemByStatus.get(clientErrorStatus) ?? requestProblems.failed;

  // A parser or framework message can quote the request: the detail repeats the title instead.
  return { ...kind, status: clientErrorStatus, detail: kind.title };
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  // A GraphQL error goes back to Apollo, which answers it in the GraphQL format.
  catch(exception: unknown, host: ArgumentsHost): unknown {
    if (host.getType<GqlContextType>() === "graphql") {
      return exception;
    }

    const response = host.switchToHttp().getResponse<HttpResponse>();
    const problem = toProblemDetails(exception);

    if (problem.status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(exception);
    }

    response.status(problem.status).type(PROBLEM_JSON_MEDIA_TYPE).json(problem);

    return undefined;
  }
}
