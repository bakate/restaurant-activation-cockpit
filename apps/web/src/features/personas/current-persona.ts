import { useQuery } from "@tanstack/react-query";

import { graphql } from "../../generated/graphql";
import { executeGraphQL } from "../../shared/graphql-client";

const currentPersonaDocument = graphql(`
  query CurrentPersona {
    currentPersona {
      id
      name
      role
    }
  }
`);

// Who the stored id stands for, as the API knows it: null when the roster no longer has it.
export const useCurrentPersona = (personaId: string) =>
  useQuery({
    queryKey: ["current-persona", personaId],
    queryFn: () =>
      executeGraphQL({ document: currentPersonaDocument, personaId }),
  });
