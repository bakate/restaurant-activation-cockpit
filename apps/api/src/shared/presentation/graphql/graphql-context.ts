import type { IncomingMessage, ServerResponse } from "node:http";

import {
  findPersona,
  type Persona,
} from "#src/modules/personas/domain/persona";

// The demo login sends the picked persona's id in this header on every request (ADR 0005).
export const PERSONA_HEADER = "x-demo-persona";

// One per request, built from its headers before any resolver runs.
export type GraphQLRequestContext = {
  readonly req: IncomingMessage;
  readonly res: ServerResponse;
  // Missing when the header is missing or names no persona: the guard refuses the request then.
  readonly persona: Persona | undefined;
};

export const createRequestContext = ({
  req,
  res,
}: {
  readonly req: IncomingMessage;
  readonly res: ServerResponse;
}): GraphQLRequestContext => {
  const personaId = req.headers[PERSONA_HEADER];

  return {
    req,
    res,
    persona: typeof personaId === "string" ? findPersona(personaId) : undefined,
  };
};
