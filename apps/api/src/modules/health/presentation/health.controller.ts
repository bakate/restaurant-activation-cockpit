import { Controller, Get, HttpStatus, Inject } from "@nestjs/common";
import type { Pool } from "pg";

import { DATABASE_POOL } from "#src/shared/infrastructure/database/database.module";
import { HEALTH_CONTROLLER_PATH } from "#src/shared/presentation/api-routes";
import {
  ProblemDetailsException,
  serverProblems,
} from "#src/shared/presentation/problem-details";

type LivenessResponse = {
  readonly status: "ok";
};

type ReadinessResponse = {
  readonly status: "ok";
  readonly database: "up" | "disabled";
};

@Controller(HEALTH_CONTROLLER_PATH)
export class HealthController {
  constructor(@Inject(DATABASE_POOL) private readonly pool: Pool | null) {}

  // Render probes this route: it never touches the database, so Neon can suspend its compute when nobody uses the API.
  @Get("live")
  live(): LivenessResponse {
    return { status: "ok" };
  }

  @Get()
  async check(): Promise<ReadinessResponse> {
    if (this.pool === null) {
      return { status: "ok", database: "disabled" };
    }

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
