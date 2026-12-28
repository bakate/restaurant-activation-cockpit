import { Controller, Get, HttpStatus, Inject } from "@nestjs/common";
// biome-ignore lint/plugin/presentation-imports: the readiness probe checks the pool itself, with no use case.
import type { Pool } from "pg";
import { HEALTH_CONTROLLER_PATH } from "#src/shared/api-routes";
// biome-ignore lint/plugin/presentation-imports: the readiness probe checks the pool itself, with no use case.
import { DATABASE_POOL } from "#src/shared/infrastructure/database/database.module";
import {
  ProblemDetailsException,
  serverProblems,
} from "#src/shared/presentation/problem-details";

type LivenessResponse = {
  readonly status: "ok";
};

type ReadinessResponse = {
  readonly status: "ok";
  readonly database: "up";
};

@Controller(HEALTH_CONTROLLER_PATH)
export class HealthController {
  constructor(@Inject(DATABASE_POOL) private readonly pool: Pool) {}

  // Render probes this route: it never touches the database, so Neon can suspend its compute when nobody uses the API.
  @Get("live")
  live(): LivenessResponse {
    return { status: "ok" };
  }

  @Get()
  async check(): Promise<ReadinessResponse> {
    try {
      await this.pool.query("SELECT 1");
    } catch {
      throw new ProblemDetailsException({
        ...serverProblems.unavailable,
        status: HttpStatus.SERVICE_UNAVAILABLE,
        detail: "The database is unreachable.",
      });
    }

    return { status: "ok", database: "up" };
  }
}
