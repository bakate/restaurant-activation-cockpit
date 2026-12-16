import {
  Button,
  Container,
  Group,
  Stack,
  Tabs,
  Text,
  Title,
} from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { CallList } from "./features/call-list/call-list";
import { DataFreshness } from "./features/data-freshness/data-freshness";
import {
  type Persona,
  readStoredPersona,
  roleLabels,
  storePersona,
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

export const App = () => {
  const queryClient = useQueryClient();
  const [persona, setPersona] = useState(readStoredPersona);

  const switchPersona = (next: Persona | undefined): void => {
    storePersona(next);
    queryClient.clear();
    setPersona(next);
  };

  return (
    <Container py="xl" size="md">
      {persona === undefined ? (
        <PersonaPicker onPick={switchPersona} />
      ) : (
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
            <Button variant="subtle" onClick={() => switchPersona(undefined)}>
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
      )}
    </Container>
  );
};
