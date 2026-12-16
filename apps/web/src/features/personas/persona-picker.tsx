import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Card,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from "@workspace/ui/core";

import { graphql } from "../../generated/graphql";
import { LoadFailure } from "../../shared/feedback/feedback";
import { executeGraphQL } from "../../shared/graphql-client";
import { useI18n } from "../../shared/i18n/i18n";
import { type Persona, personaRoles } from "./persona";

const personasDocument = graphql(`
  query Personas {
    personas {
      id
      name
      role
    }
  }
`);

// The demo login: one click on a persona, no password. The API still enforces its role.
export const PersonaPicker = ({
  onPick,
}: {
  readonly onPick: (persona: Persona) => void;
}) => {
  const { t } = useI18n();
  const personas = useQuery({
    queryKey: ["personas"],
    queryFn: () => executeGraphQL({ document: personasDocument }),
  });

  return (
    <Stack gap="lg">
      <Stack gap={4}>
        <Title order={1}>{t.personas.title}</Title>
        <Text c="dimmed">{t.personas.intro}</Text>
      </Stack>
      {personas.isPending ? <Loader /> : null}
      {personas.isError ? (
        <LoadFailure
          title={t.personas.loadError}
          error={personas.error}
          onRetry={() => void personas.refetch()}
        />
      ) : null}
      {personas.data
        ? personaRoles.map((role) => (
            <Card key={role} withBorder>
              <Stack gap="xs">
                <Text fw={600}>{t.personas.roles[role].other}</Text>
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
