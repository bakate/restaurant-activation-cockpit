import { Button, EmptyState } from "@workspace/ui/core";
import {
  type Icon,
  IconAlertTriangle,
  IconBug,
  IconLock,
  IconPlugConnectedX,
  IconRefresh,
} from "@workspace/ui/icons";

import {
  GraphQLRequestError,
  type RequestFailureKind,
} from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";

const failureIcons = {
  unreachable: IconPlugConnectedX,
  unauthenticated: IconLock,
  forbidden: IconLock,
  unexpected: IconAlertTriangle,
} as const satisfies Record<RequestFailureKind, Icon>;

const failureKindOf = (error: unknown): RequestFailureKind =>
  error instanceof GraphQLRequestError ? error.kind : "unexpected";

// Nothing to show, and nothing wrong: an empty list, a search with no match.
export const EmptyMessage = ({
  icon: MessageIcon,
  title,
  description,
}: {
  readonly icon: Icon;
  readonly title: string;
  readonly description: string;
}) => (
  <EmptyState
    py="xl"
    withIndicatorBackground
    icon={<MessageIcon size={28} aria-hidden />}
    title={title}
    description={description}
  />
);

// A view whose data could not be loaded: what went wrong in the visitor's words, and a retry. The
// raw message stays in the console.
export const LoadFailure = ({
  title,
  error,
  onRetry,
}: {
  readonly title: string;
  readonly error: unknown;
  readonly onRetry: () => void;
}) => {
  const { t } = useI18n();
  const kind = failureKindOf(error);
  const FailureIcon = failureIcons[kind];

  return (
    <EmptyState
      py="xl"
      variant="light"
      color="danger"
      icon={<FailureIcon size={28} aria-hidden />}
      title={title}
      description={t.failures.kinds[kind]}
      role="alert"
    >
      <EmptyState.Actions>
        <Button
          variant="light"
          leftSection={<IconRefresh size={16} aria-hidden />}
          onClick={onRetry}
        >
          {t.failures.retry}
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  );
};

// What an error boundary shows instead of a view that crashed while rendering.
export const ViewCrash = ({ onRetry }: { readonly onRetry: () => void }) => {
  const { t } = useI18n();

  return (
    <EmptyState
      py="xl"
      variant="light"
      color="danger"
      icon={<IconBug size={28} aria-hidden />}
      title={t.failures.viewCrashTitle}
      description={t.failures.viewCrashBody}
      role="alert"
    >
      <EmptyState.Actions>
        <Button
          variant="light"
          leftSection={<IconRefresh size={16} aria-hidden />}
          onClick={onRetry}
        >
          {t.failures.retry}
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  );
};

// The last net, around the whole cockpit: a reload starts afresh.
export const AppCrash = () => {
  const { t } = useI18n();

  return (
    <EmptyState
      py="xl"
      variant="light"
      color="danger"
      icon={<IconBug size={28} aria-hidden />}
      title={t.failures.appCrashTitle}
      description={t.failures.appCrashBody}
      role="alert"
    >
      <EmptyState.Actions>
        <Button
          leftSection={<IconRefresh size={16} aria-hidden />}
          onClick={() => window.location.reload()}
        >
          {t.failures.reload}
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  );
};
