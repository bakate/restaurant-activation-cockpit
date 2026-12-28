import { useMutation } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Center,
  Group,
  Modal,
  SegmentedControl,
  Stack,
  Text,
  Textarea,
} from "@workspace/ui/core";
import {
  type Icon,
  IconAlertTriangle,
  IconCheck,
  IconShieldLock,
} from "@workspace/ui/icons";
import { notifications } from "@workspace/ui/notifications";
import { type FormEvent, useState } from "react";
import type {
  FollowUpOutcome,
  FollowUpType,
} from "#src/generated/graphql/graphql";
import { graphql } from "#src/generated/graphql/index";
import {
  executeGraphQL,
  GraphQLRequestError,
  type RequestFailureKind,
} from "#src/shared/graphql-client";
import { useI18n } from "#src/shared/i18n/i18n.tsx";
import type { Persona } from "#src/shared/persona";
import { followUpOutcomeIcons, followUpTypeIcons } from "./follow-up-icons";

const recordFollowUpDocument = graphql(`
  mutation RecordFollowUp($input: RecordFollowUpInput!) {
    recordFollowUp(input: $input) {
      __typename
    }
  }
`);

// The API refuses a longer note (followUpNoteMaxLength): the field stops the visitor first.
const followUpNoteMaxLength = 500;

const followUpTypes = [
  "CALL",
  "EMAIL",
] as const satisfies ReadonlyArray<FollowUpType>;

const followUpOutcomes = [
  "REACHED",
  "NOT_REACHED",
] as const satisfies ReadonlyArray<FollowUpOutcome>;

const isOneOf = <TValue extends string>(
  values: ReadonlyArray<TValue>,
  value: string,
): value is TValue => values.some((candidate) => candidate === value);

type FollowUpDraft = {
  readonly type: FollowUpType;
  readonly outcome: FollowUpOutcome;
  readonly note: string;
};

const emptyDraft: FollowUpDraft = {
  type: "CALL",
  outcome: "REACHED",
  note: "",
};

// A choice of the form: its icon, then its word, which stays the accessible name.
const SegmentLabel = ({
  icon: SegmentIcon,
  label,
}: {
  readonly icon: Icon;
  readonly label: string;
}) => (
  <Center style={{ gap: 8 }}>
    <SegmentIcon size={16} aria-hidden />
    <span>{label}</span>
  </Center>
);

// Why nothing was recorded: the expected failure the API answers with, or how the request failed.
type RecordFailure = "not_in_portfolio" | RequestFailureKind;

// The follow-up of one restaurant, recorded when the account manager hangs up or sends the email.
// The view that shows follow-ups reloads in onRecorded, and the form closes once it has: the
// form does not know which views those are.
export const RecordFollowUp = ({
  persona,
  restaurant,
  onRecorded,
}: {
  readonly persona: Persona;
  readonly restaurant: { readonly id: string; readonly name: string };
  readonly onRecorded: () => Promise<unknown>;
}) => {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [failure, setFailure] = useState<RecordFailure | undefined>();

  const close = () => {
    setIsOpen(false);
    setDraft(emptyDraft);
    setFailure(undefined);
  };

  const recordFollowUp = useMutation({
    mutationFn: (followUp: FollowUpDraft) =>
      executeGraphQL({
        document: recordFollowUpDocument,
        variables: { input: { restaurantId: restaurant.id, ...followUp } },
        personaId: persona.id,
      }),
    onSuccess: async ({ recordFollowUp: result }) => {
      if (result.__typename === "RestaurantNotInPortfolio") {
        setFailure("not_in_portfolio");
        return;
      }
      await onRecorded();
      close();
      notifications.show({
        color: "success",
        icon: <IconCheck size={18} aria-hidden />,
        title: t.followUps.recorded(restaurant.name),
        message: t.followUps.recordedHint(t.callList.filters.all),
      });
    },
    onError: (error) =>
      setFailure(
        error instanceof GraphQLRequestError ? error.kind : "unexpected",
      ),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(undefined);
    recordFollowUp.mutate(draft);
  };

  const failureMessages = {
    not_in_portfolio: t.followUps.notInPortfolio,
    ...t.failures.kinds,
  } satisfies Record<RecordFailure, string>;

  return (
    <>
      <Button variant="light" size="xs" onClick={() => setIsOpen(true)}>
        {t.followUps.record}
      </Button>
      <Modal
        opened={isOpen}
        onClose={close}
        title={t.followUps.formTitle(restaurant.name)}
      >
        <form onSubmit={submit}>
          <Stack gap="md">
            <SegmentedControl
              aria-label={t.followUps.typeLabel}
              value={draft.type}
              onChange={(value) => {
                if (isOneOf(followUpTypes, value)) {
                  setDraft({ ...draft, type: value });
                }
              }}
              data={followUpTypes.map((type) => ({
                value: type,
                label: (
                  <SegmentLabel
                    icon={followUpTypeIcons[type]}
                    label={t.followUps.types[type]}
                  />
                ),
              }))}
            />
            <SegmentedControl
              aria-label={t.followUps.outcomeLabel}
              value={draft.outcome}
              onChange={(value) => {
                if (isOneOf(followUpOutcomes, value)) {
                  setDraft({ ...draft, outcome: value });
                }
              }}
              data={followUpOutcomes.map((outcome) => ({
                value: outcome,
                label: (
                  <SegmentLabel
                    icon={followUpOutcomeIcons[outcome]}
                    label={t.followUps.outcomes[outcome]}
                  />
                ),
              }))}
            />
            <Stack gap={4}>
              <Textarea
                label={t.followUps.noteLabel}
                description={
                  <Group gap={4} component="span" wrap="nowrap">
                    <IconShieldLock size={14} aria-hidden />
                    {t.followUps.noteWarning}
                  </Group>
                }
                placeholder={t.followUps.notePlaceholder}
                maxLength={followUpNoteMaxLength}
                rows={4}
                value={draft.note}
                onChange={(event) =>
                  setDraft({ ...draft, note: event.currentTarget.value })
                }
              />
              <Text
                size="xs"
                ta="right"
                c={
                  draft.note.length < followUpNoteMaxLength
                    ? "dimmed"
                    : "warning"
                }
              >
                {t.followUps.noteLength(
                  draft.note.length,
                  followUpNoteMaxLength,
                )}
              </Text>
            </Stack>
            {failure === undefined ? null : (
              <Alert
                color="danger"
                icon={<IconAlertTriangle size={16} aria-hidden />}
                title={t.followUps.recordError}
              >
                {failureMessages[failure]}
              </Alert>
            )}
            <Group justify="flex-end" gap="sm">
              <Button variant="subtle" onClick={close}>
                {t.followUps.cancel}
              </Button>
              <Button
                type="submit"
                loading={recordFollowUp.isPending}
                leftSection={<IconCheck size={16} aria-hidden />}
              >
                {t.followUps.submit}
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </>
  );
};
