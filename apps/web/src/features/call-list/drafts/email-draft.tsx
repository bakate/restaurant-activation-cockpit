import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  CopyButton,
  Group,
  Modal,
  Skeleton,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@workspace/ui/core";
import {
  IconAlertTriangle,
  IconCheck,
  IconCopy,
  IconMail,
  IconRefresh,
  IconShieldLock,
  IconSparkles,
} from "@workspace/ui/icons";
import { useState } from "react";
import { graphql } from "#src/generated/graphql/index";
import { LoadFailure } from "#src/shared/feedback/feedback.tsx";
import { executeGraphQL } from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";

const emailDraftDocument = graphql(`
  query EmailDraft($restaurantId: ID!) {
    emailDraft(restaurantId: $restaurantId) {
      __typename
      ... on EmailDraft {
        subject
        body
      }
    }
  }
`);

type Restaurant = { readonly id: string; readonly name: string };

// The cockpit holds no owner's address: the account manager picks the recipient in their client.
const mailtoOf = ({
  subject,
  body,
}: {
  readonly subject: string;
  readonly body: string;
}): string =>
  `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

// The draft as the account manager edits it: in this component's state only. Nothing reaches the
// API; closing the window discards it.
const EditableDraft = ({
  written,
  isWritingAgain,
  onWriteAgain,
}: {
  readonly written: { readonly subject: string; readonly body: string };
  readonly isWritingAgain: boolean;
  readonly onWriteAgain: () => void;
}) => {
  const { t } = useI18n();
  const [subject, setSubject] = useState(written.subject);
  const [body, setBody] = useState(written.body);

  return (
    <Stack gap="md">
      <TextInput
        label={t.drafts.subjectLabel}
        value={subject}
        onChange={(event) => setSubject(event.currentTarget.value)}
      />
      <Textarea
        label={t.drafts.bodyLabel}
        autosize
        minRows={10}
        maxRows={20}
        value={body}
        onChange={(event) => setBody(event.currentTarget.value)}
      />
      <Group gap={6} wrap="nowrap" c="dimmed">
        <IconShieldLock size={14} aria-hidden />
        <Text size="xs">{t.drafts.notStored}</Text>
      </Group>
      <Group justify="space-between">
        <Button
          variant="subtle"
          loading={isWritingAgain}
          leftSection={<IconRefresh size={16} aria-hidden />}
          onClick={onWriteAgain}
        >
          {t.drafts.writeAgain}
        </Button>
        <Group gap="sm">
          <CopyButton value={`${subject}\n\n${body}`}>
            {({ copied, copy }) => (
              <Button
                variant="light"
                color={copied ? "success" : undefined}
                leftSection={
                  copied ? (
                    <IconCheck size={16} aria-hidden />
                  ) : (
                    <IconCopy size={16} aria-hidden />
                  )
                }
                onClick={copy}
              >
                {copied ? t.drafts.copied : t.drafts.copy}
              </Button>
            )}
          </CopyButton>
          <Button
            component="a"
            href={mailtoOf({ subject, body })}
            leftSection={<IconMail size={16} aria-hidden />}
          >
            {t.drafts.openInMailClient}
          </Button>
        </Group>
      </Group>
    </Stack>
  );
};

const DraftUnavailable = ({
  message,
  onWriteAgain,
}: {
  readonly message: string;
  readonly onWriteAgain?: () => void;
}) => {
  const { t } = useI18n();

  return (
    <Alert
      color="warning"
      icon={<IconAlertTriangle size={16} aria-hidden />}
      title={t.drafts.loadError}
    >
      <Stack gap="sm" align="flex-start">
        <Text size="sm">{message}</Text>
        {onWriteAgain === undefined ? null : (
          <Button variant="light" size="xs" onClick={onWriteAgain}>
            {t.drafts.writeAgain}
          </Button>
        )}
      </Stack>
    </Alert>
  );
};

// Written when the window opens, and again on demand: never cached, each draft is a new one.
const DraftOfRestaurant = ({
  persona,
  restaurant,
}: {
  readonly persona: Persona;
  readonly restaurant: Restaurant;
}) => {
  const { t } = useI18n();
  const draft = useQuery({
    queryKey: ["email-draft", persona.id, restaurant.id],
    queryFn: () =>
      executeGraphQL({
        document: emailDraftDocument,
        variables: { restaurantId: restaurant.id },
        personaId: persona.id,
      }),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  const writeAgain = () => void draft.refetch();

  if (draft.isPending) {
    return (
      <Stack gap="sm" aria-busy aria-label={t.drafts.writing}>
        <Skeleton height={36} />
        <Skeleton height={12} mt="sm" />
        <Skeleton height={12} width="90%" />
        <Skeleton height={12} width="75%" />
        <Skeleton height={12} width="85%" />
      </Stack>
    );
  }
  if (draft.isError) {
    return (
      <LoadFailure
        title={t.drafts.loadError}
        error={draft.error}
        onRetry={writeAgain}
      />
    );
  }

  const result = draft.data.emailDraft;

  if (result.__typename === "RestaurantNotInCallList") {
    return <DraftUnavailable message={t.drafts.notInCallList} />;
  }
  if (result.__typename === "DraftUnavailable") {
    return (
      <DraftUnavailable
        message={t.drafts.unavailable}
        onWriteAgain={writeAgain}
      />
    );
  }

  return (
    <EditableDraft
      // A new draft replaces the edits of the previous one.
      key={draft.dataUpdatedAt}
      written={result}
      isWritingAgain={draft.isFetching}
      onWriteAgain={writeAgain}
    />
  );
};

// The AI drafts, the account manager reviews, edits and sends (GLOSSARY: Draft): the cockpit
// never sends and stores nothing of it.
export const EmailDraft = ({
  persona,
  restaurant,
}: {
  readonly persona: Persona;
  readonly restaurant: Restaurant;
}) => {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        variant="light"
        size="xs"
        leftSection={<IconSparkles size={14} aria-hidden />}
        onClick={() => setIsOpen(true)}
      >
        {t.drafts.open}
      </Button>
      <Modal
        opened={isOpen}
        onClose={() => setIsOpen(false)}
        title={t.drafts.title(restaurant.name)}
        size="lg"
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            {t.drafts.intro}
          </Text>
          {isOpen ? (
            <DraftOfRestaurant persona={persona} restaurant={restaurant} />
          ) : null}
        </Stack>
      </Modal>
    </>
  );
};
