import {
  Alert,
  Button,
  Container,
  Group,
  Loader,
  Stack,
  Tabs,
  Text,
  Title,
} from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import { CallList } from "./features/call-list/call-list";
import { DataFreshness } from "./features/data-freshness/data-freshness";
import { useCurrentPersona } from "./features/personas/current-persona";
import {
  type Persona,
  readStoredPersonaId,
  roleLabels,
  storePersonaId,
} from "./features/personas/persona";
import { PersonaPicker } from "./features/personas/persona-picker";
import { Portfolio } from "./features/portfolio/portfolio";

const AccountManagerViews = ({ persona }: { readonly persona: Persona }) => (
  <Tabs defaultValue="call-list" keepMounted={false}>
    <Tabs.List>
      <Tabs.Tab value="call-list">Call list</Tabs.Tab>
      <Tabs.Tab value="portfolio">Portfolio</Tabs.Tab>
    </Tabs.List>
    <Tabs.Panel value="call-list" pt="md">
      <CallList persona={persona} />
    </Tabs.Panel>
    <Tabs.Panel value="portfolio" pt="md">
      <Portfolio persona={persona} />
    </Tabs.Panel>
  </Tabs>
);

// The cockpit of the picked persona, with the name and role the API gives it, never a remembered
// one. An id the API does not know sends the visitor back to the picker.
const PersonaCockpit = ({
  personaId,
  onSwitch,
}: {
  readonly personaId: string;
  readonly onSwitch: () => void;
}) => {
  const currentPersona = useCurrentPersona(personaId);
  const isUnknown = currentPersona.data?.currentPersona === null;

  useEffect(() => {
    if (isUnknown) {
      onSwitch();
    }
  }, [isUnknown, onSwitch]);

  if (currentPersona.isPending) {
    return <Loader />;
  }
  if (currentPersona.isError) {
    return (
      <Alert color="red" title="The persona could not be loaded">
        {currentPersona.error.message}
      </Alert>
    );
  }

  const persona = currentPersona.data.currentPersona;

  if (persona === null) {
    return null;
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Stack gap={0}>
          <Title order={1} size="h2">
            {persona.name}
          </Title>
          <Text size="sm" c="dimmed">
            {roleLabels[persona.role]}
          </Text>
        </Stack>
        <Button variant="subtle" onClick={onSwitch}>
          Switch persona
        </Button>
      </Group>
      <DataFreshness persona={persona} />
      {persona.role === "ACCOUNT_MANAGER" ? (
        <AccountManagerViews persona={persona} />
      ) : (
        <Text c="dimmed">
          The view of this role comes with a later milestone.
        </Text>
      )}
    </Stack>
  );
};

export const App = () => {
  const queryClient = useQueryClient();
  const [personaId, setPersonaId] = useState(readStoredPersonaId);

  const switchPersona = useCallback(
    (nextPersonaId: string | undefined): void => {
      storePersonaId(nextPersonaId);
      queryClient.clear();
      setPersonaId(nextPersonaId);
    },
    [queryClient],
  );
  const forgetPersona = useCallback(
    () => switchPersona(undefined),
    [switchPersona],
  );

  return (
    <Container py="xl" size="md">
      {personaId === undefined ? (
        <PersonaPicker onPick={(persona) => switchPersona(persona.id)} />
      ) : (
        <PersonaCockpit personaId={personaId} onSwitch={forgetPersona} />
      )}
    </Container>
  );
};
