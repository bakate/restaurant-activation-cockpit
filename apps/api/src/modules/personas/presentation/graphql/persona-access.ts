import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { type GqlContextType, GqlExecutionContext } from "@nestjs/graphql";
import { GraphQLError } from "graphql";

import type {
  Persona,
  PersonaRole,
} from "#src/modules/personas/domain/persona";
import type { GraphQLRequestContext } from "#src/shared/presentation/graphql/graphql-context";

const ALLOWED_ROLES = Symbol("ALLOWED_ROLES");
const ANYONE = "anyone";

type AllowedRoles = ReadonlyArray<PersonaRole> | typeof ANYONE;

// Every query and mutation states who may call it; one that states nothing is refused.
export const AllowedRoles = (...roles: ReadonlyArray<PersonaRole>) =>
  SetMetadata(ALLOWED_ROLES, roles);

// The few operations a visitor calls before picking a persona, such as the list of personas.
export const AllowedToAnyone = () => SetMetadata(ALLOWED_ROLES, ANYONE);

const unauthenticated = (): GraphQLError =>
  new GraphQLError("Pick a demo persona first.", {
    extensions: { code: "UNAUTHENTICATED", http: { status: 401 } },
  });

const forbidden = (): GraphQLError =>
  new GraphQLError("This persona cannot read this.", {
    extensions: { code: "FORBIDDEN", http: { status: 403 } },
  });

// Checks the role of the persona the request carries against the operation it calls (ADR 0002);
// the use cases then scope the rows to that persona. REST routes are not its concern.
@Injectable()
export class PersonaRoleGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType<GqlContextType>() !== "graphql") {
      return true;
    }

    const allowedRoles = this.reflector.getAllAndOverride<
      AllowedRoles | undefined
    >(ALLOWED_ROLES, [context.getHandler(), context.getClass()]);

    if (allowedRoles === ANYONE) {
      return true;
    }

    const { persona } =
      GqlExecutionContext.create(context).getContext<GraphQLRequestContext>();

    if (persona === undefined) {
      throw unauthenticated();
    }

    if (allowedRoles === undefined || !allowedRoles.includes(persona.role)) {
      throw forbidden();
    }

    return true;
  }
}

// The persona the guard let through: only for operations with allowed roles.
export const CurrentPersona = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Persona => {
    const { persona } =
      GqlExecutionContext.create(context).getContext<GraphQLRequestContext>();

    if (persona === undefined) {
      throw unauthenticated();
    }

    return persona;
  },
);
