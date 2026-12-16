import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from "@workspace/ui/core";

import { graphql } from "../../generated/graphql";
import type { PersonaRole } from "../../generated/graphql/graphql";
import { executeGraphQL } from "../../shared/graphql-client";
import { type Persona, roleLabels } from "./persona";

const personasDocument = graphql(`
  query Personas {
    personas {
      id
      name
      role
    }
  }
`);

const roles = Object.keys(roleLabels) as Array<PersonaRole>;

// The demo login: one click on a persona, no password. The API still enforces its role.
export const PersonaPicker = ({
  onPick,
}: {
  readonly onPick: (persona: Persona) => void;
}) => {
  const personas = useQuery({
    queryKey: ["personas"],
    queryFn: () => executeGraphQL({ document: personasDocument }),
  });

  return (
    <Stack gap="lg">
      <Stack gap={4}>
        <Title order={1}>Activation cockpit</Title>
        <Text c="dimmed">
          Pick a persona to see the cockpit as they do. Tablée, its people and
          its restaurants are fictional.
        </Text>
      </Stack>
      {personas.isPending ? <Loader /> : null}
      {personas.isError ? (
        <Alert color="danger" title="The personas could not be loaded">
          {personas.error.message}
        </Alert>
      ) : null}
      {personas.data
        ? roles.map((role) => (
            <Card key={role} withBorder>
              <Stack gap="xs">
                <Text fw={600}>{roleLabels[role].other}</Text>
                <Group gap="xs">
                  {personas.data.personas
                    .filter((persona) => persona.role === role)
                    .map((persona) => (
                      <Button
                        key={persona.id}
                        variant="light"
                        onClick={() => onPick(persona)}
                      >
                        {persona.name}
                      </Button>
                    ))}
                </Group>
              </Stack>
            </Card>
          ))
        : null}
    </Stack>
  );
};
