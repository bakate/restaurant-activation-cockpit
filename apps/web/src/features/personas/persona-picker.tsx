import { useQuery } from "@tanstack/react-query";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Group,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from "@workspace/ui/core";
import {
  type Icon,
  IconChartBar,
  IconChevronRight,
  IconPhoneCall,
  IconRocket,
  IconUsersGroup,
} from "@workspace/ui/icons";
import { type ReactNode, useId } from "react";
import type { PersonaRole } from "#src/generated/graphql/graphql";
import { graphql } from "#src/generated/graphql/index";
import { WaitingForApi } from "#src/shared/feedback/api-wake-up.tsx";
import { LoadFailure } from "#src/shared/feedback/feedback.tsx";
import { executeGraphQL } from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";

const personasDocument = graphql(`
  query Personas {
    personas {
      id
      name
      role
    }
  }
`);

// The order of the picker's groups. Their labels are in the catalogs.
const personaRoles = [
  "ACCOUNT_MANAGER",
  "TEAM_LEAD",
  "HEAD_OF_SALES",
  "ONBOARDING_TEAM",
] as const satisfies ReadonlyArray<PersonaRole>;

const roleIcons = {
  ACCOUNT_MANAGER: IconPhoneCall,
  TEAM_LEAD: IconUsersGroup,
  HEAD_OF_SALES: IconChartBar,
  ONBOARDING_TEAM: IconRocket,
} as const satisfies Record<PersonaRole, Icon>;

// The account managers are many: their card spans the page. The other roles sit side by side.
const [wideRole, ...narrowRoles] = personaRoles;

// How many persona tiles a role card fits per row, by screen width.
const tileColumns = {
  wide: { base: 1, xs: 2, sm: 3, md: 4 },
  narrow: { base: 1 },
} as const;

// Side by side, the cards share their rows (CSS subgrid): a shorter summary does not lift the
// persona tiles above those of the next card. Out of a grid, the rows simply stack.
const alignedRows = {
  display: "grid",
  gridRow: "span 2",
  gridTemplateRows: "subgrid",
  alignContent: "start",
  rowGap: "var(--mantine-spacing-md)",
} as const;

// A role card's frame: what the role is for, and how many personas hold it.
const RoleCard = ({
  role,
  count,
  children,
}: {
  readonly role: PersonaRole;
  readonly count: number | undefined;
  readonly children: ReactNode;
}) => {
  const { t } = useI18n();
  const RoleIcon = roleIcons[role];
  const titleId = useId();

  return (
    <Card
      component="section"
      aria-labelledby={titleId}
      withBorder
      padding="lg"
      style={alignedRows}
    >
      <Group gap="sm" wrap="nowrap" align="flex-start">
        <ThemeIcon variant="light" size="lg" radius="md">
          <RoleIcon size={20} aria-hidden />
        </ThemeIcon>
        <Stack gap={2} style={{ flex: 1 }}>
          <Group gap="xs">
            <Title order={2} size="h4" id={titleId}>
              {t.personas.roles[role].other}
            </Title>
            {count === undefined ? null : (
              <Badge color="muted" variant="light" size="sm" circle>
                {count}
              </Badge>
            )}
          </Group>
          <Text size="sm" c="dimmed">
            {t.personas.roleSummaries[role]}
          </Text>
        </Stack>
      </Group>
      {children}
    </Card>
  );
};

const RoleCards = ({
  renderRole,
}: {
  readonly renderRole: (
    role: PersonaRole,
    columns: (typeof tileColumns)[keyof typeof tileColumns],
  ) => ReactNode;
}) => (
  <Stack gap="lg">
    {renderRole(wideRole, tileColumns.wide)}
    <SimpleGrid cols={{ base: 1, sm: narrowRoles.length }} spacing="lg">
      {narrowRoles.map((role) => renderRole(role, tileColumns.narrow))}
    </SimpleGrid>
  </Stack>
);

// One click signs in as the persona: their initials, their name, and where the click leads.
const PersonaTile = ({
  persona,
  onPick,
}: {
  readonly persona: Persona;
  readonly onPick: (persona: Persona) => void;
}) => (
  <Button
    variant="default"
    size="md"
    fw={500}
    fz="sm"
    fullWidth
    justify="flex-start"
    styles={{ label: { flex: 1 } }}
    leftSection={
      <Avatar name={persona.name} color="initials" size="sm" aria-hidden />
    }
    rightSection={
      <IconChevronRight
        size={16}
        color="var(--mantine-color-dimmed)"
        aria-hidden
      />
    }
    onClick={() => onPick(persona)}
  >
    {persona.name}
  </Button>
);

// The role cards' own frame, so the picker does not jump when the personas arrive.
const PersonaCardsSkeleton = () => (
  <RoleCards
    renderRole={(role, columns) => (
      <RoleCard key={role} role={role} count={undefined}>
        <SimpleGrid cols={columns} spacing="sm">
          <Skeleton height={42} />
          <Skeleton height={42} />
        </SimpleGrid>
      </RoleCard>
    )}
  />
);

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
      {personas.isPending ? (
        <WaitingForApi placeholder={<PersonaCardsSkeleton />} />
      ) : null}
      {personas.isError ? (
        <LoadFailure
          title={t.personas.loadError}
          error={personas.error}
          onRetry={() => void personas.refetch()}
        />
      ) : null}
      {personas.data ? (
        <RoleCards
          renderRole={(role, columns) => {
            const personasOfRole = personas.data.personas.filter(
              (persona) => persona.role === role,
            );
            return (
              <RoleCard key={role} role={role} count={personasOfRole.length}>
                <SimpleGrid cols={columns} spacing="sm">
                  {personasOfRole.map((persona) => (
                    <PersonaTile
                      key={persona.id}
                      persona={persona}
                      onPick={onPick}
                    />
                  ))}
                </SimpleGrid>
              </RoleCard>
            );
          }}
        />
      ) : null}
    </Stack>
  );
};
