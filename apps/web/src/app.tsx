import { useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Container,
  Group,
  Loader,
  Skeleton,
  Stack,
  Tabs,
  Text,
  Title,
} from "@workspace/ui/core";
import {
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useState,
} from "react";
import { BlockedRestaurants } from "./features/blocked-restaurants/blocked-restaurants";
import { CallList, useCallList } from "./features/call-list/call-list";
import { DataFreshness } from "./features/data-freshness/data-freshness";
import { DataQuality } from "./features/data-quality/data-quality";
import { useCurrentPersona } from "./features/personas/current-persona";
import { PersonaPicker } from "./features/personas/persona-picker";
import {
  readStoredPersonaId,
  storePersonaId,
} from "./features/personas/stored-persona";
import { Portfolio, usePortfolio } from "./features/portfolio/portfolio";
import { TeamFollowUps } from "./features/team-view/team-follow-ups";
import type { PersonaRole } from "./generated/graphql/graphql";
import { WaitingForApi } from "./shared/feedback/api-wake-up";
import { ErrorBoundary } from "./shared/feedback/error-boundary";
import { LoadFailure, ViewCrash } from "./shared/feedback/feedback";
import { useI18n } from "./shared/i18n/i18n";
import { LocalePicker } from "./shared/i18n/locale-picker";
import type { Persona } from "./shared/persona";

// The cohorts carry the chart library: it loads when the tab opens, not with the cockpit.
const Cohorts = lazy(async () => ({
  default: (await import("./features/team-view/cohorts")).Cohorts,
}));

// A count once its view has loaded: both queries start with the page, so switching tabs is instant.
const TabCount = ({ count }: { readonly count: number | undefined }) =>
  count === undefined ? null : (
    <Badge color="muted" size="sm" circle={count < 10}>
      {count}
    </Badge>
  );

const AccountManagerViews = ({ persona }: { readonly persona: Persona }) => {
  const { t } = useI18n();
  const callList = useCallList(persona);
  const portfolio = usePortfolio(persona);

  return (
    <Tabs defaultValue="call-list" keepMounted={false}>
      <Tabs.List>
        <Tabs.Tab
          value="call-list"
          rightSection={<TabCount count={callList.data?.callList.length} />}
        >
          {t.tabs.callList}
        </Tabs.Tab>
        <Tabs.Tab
          value="portfolio"
          rightSection={<TabCount count={portfolio.data?.portfolio.length} />}
        >
          {t.tabs.portfolio}
        </Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="call-list" pt="md">
        <ErrorBoundary fallback={(reset) => <ViewCrash onRetry={reset} />}>
          <CallList persona={persona} />
        </ErrorBoundary>
      </Tabs.Panel>
      <Tabs.Panel value="portfolio" pt="md">
        <ErrorBoundary fallback={(reset) => <ViewCrash onRetry={reset} />}>
          <Portfolio persona={persona} />
        </ErrorBoundary>
      </Tabs.Panel>
    </Tabs>
  );
};

// What a team lead and the head of sales read: the follow-ups of each account manager of the
// teams they manage, the cohorts, and the quarantine those figures leave out. The API scopes the
// teams to the persona.
const ManagerViews = ({ persona }: { readonly persona: Persona }) => {
  const { t } = useI18n();

  return (
    <Tabs defaultValue="team" keepMounted={false}>
      <Tabs.List>
        <Tabs.Tab value="team">{t.tabs.team}</Tabs.Tab>
        <Tabs.Tab value="cohorts">{t.tabs.cohorts}</Tabs.Tab>
        <Tabs.Tab value="data-quality">{t.tabs.dataQuality}</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="team" pt="md">
        <ErrorBoundary fallback={(reset) => <ViewCrash onRetry={reset} />}>
          <TeamFollowUps persona={persona} />
        </ErrorBoundary>
      </Tabs.Panel>
      <Tabs.Panel value="cohorts" pt="md">
        <ErrorBoundary fallback={(reset) => <ViewCrash onRetry={reset} />}>
          <Suspense
            fallback={<Loader role="status" aria-label={t.cohorts.loading} />}
          >
            <Cohorts persona={persona} />
          </Suspense>
        </ErrorBoundary>
      </Tabs.Panel>
      <Tabs.Panel value="data-quality" pt="md">
        <ErrorBoundary fallback={(reset) => <ViewCrash onRetry={reset} />}>
          <DataQuality persona={persona} />
        </ErrorBoundary>
      </Tabs.Panel>
    </Tabs>
  );
};

// What the onboarding team reads: the blocked restaurants, and nothing of the sales views.
const OnboardingTeamViews = ({ persona }: { readonly persona: Persona }) => (
  <ErrorBoundary fallback={(reset) => <ViewCrash onRetry={reset} />}>
    <BlockedRestaurants persona={persona} />
  </ErrorBoundary>
);

// The views of each role: a new role states its own, or the build fails.
const viewsByRole = {
  ACCOUNT_MANAGER: AccountManagerViews,
  TEAM_LEAD: ManagerViews,
  HEAD_OF_SALES: ManagerViews,
  ONBOARDING_TEAM: OnboardingTeamViews,
} as const satisfies Record<
  PersonaRole,
  (props: { readonly persona: Persona }) => ReactNode
>;

// The shape of the cockpit's header and first view, while the persona loads.
const CockpitSkeleton = () => (
  <Stack gap="md">
    <Stack gap={6}>
      <Skeleton height={28} width="35%" />
      <Skeleton height={12} width="20%" />
    </Stack>
    <Skeleton height={36} />
    <Skeleton height={160} />
    <Skeleton height={160} />
  </Stack>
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
  const { t } = useI18n();
  const currentPersona = useCurrentPersona(personaId);
  const isUnknown = currentPersona.data?.currentPersona === null;

  useEffect(() => {
    if (isUnknown) {
      onSwitch();
    }
  }, [isUnknown, onSwitch]);

  if (currentPersona.isPending) {
    return <WaitingForApi placeholder={<CockpitSkeleton />} />;
  }
  if (currentPersona.isError) {
    return (
      <LoadFailure
        title={t.personas.currentLoadError}
        error={currentPersona.error}
        onRetry={() => currentPersona.refetch()}
      />
    );
  }

  const persona = currentPersona.data.currentPersona;

  if (persona === null) {
    return null;
  }

  const RoleViews = viewsByRole[persona.role];

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Stack gap={0}>
          <Title order={1} size="h2">
            {persona.name}
          </Title>
          <Text size="sm" c="dimmed">
            {t.personas.roles[persona.role].one}
          </Text>
        </Stack>
        <Group gap="sm">
          <LocalePicker />
          <Button variant="subtle" onClick={onSwitch}>
            {t.personas.switch}
          </Button>
        </Group>
      </Group>
      <DataFreshness persona={persona} />
      <RoleViews persona={persona} />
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
        <Stack gap="lg">
          <Group justify="flex-end">
            <LocalePicker />
          </Group>
          <PersonaPicker onPick={(persona) => switchPersona(persona.id)} />
        </Stack>
      ) : (
        <PersonaCockpit personaId={personaId} onSwitch={forgetPersona} />
      )}
    </Container>
  );
};
