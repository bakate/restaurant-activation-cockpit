import { Alert, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";

import { graphql } from "../../generated/graphql";
import { executeGraphQL } from "../../shared/graphql-client";
import type { Persona } from "../personas/persona";

const dataFreshnessDocument = graphql(`
  query DataFreshness {
    dataFreshness {
      syncedAt
      asOfDay
      isStale
    }
  }
`);

const formatDay = (day: string): string =>
  new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));

const formatInstant = (instant: string): string =>
  new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  }).format(new Date(instant));

// The date of the data on every view, and a banner past 36 hours: a restaurant may already have
// fixed what a reason says.
export const DataFreshness = ({ persona }: { readonly persona: Persona }) => {
  const freshness = useQuery({
    queryKey: ["data-freshness", persona.id],
    queryFn: () =>
      executeGraphQL({
        document: dataFreshnessDocument,
        personaId: persona.id,
      }),
  });

  if (freshness.data === undefined) {
    return null;
  }

  const { dataFreshness } = freshness.data;

  if (dataFreshness === null) {
    return (
      <Alert color="yellow" title="No data yet">
        The nightly batch has not synced the cockpit yet.
      </Alert>
    );
  }

  const description = `Data of ${
    dataFreshness.asOfDay === null
      ? "an empty sync"
      : formatDay(dataFreshness.asOfDay)
  }, synced ${formatInstant(dataFreshness.syncedAt)} (Paris).`;

  return dataFreshness.isStale ? (
    <Alert color="orange" title="The data is more than 36 hours old">
      {description} A restaurant may already have fixed what its reasons say.
    </Alert>
  ) : (
    <Text size="sm" c="dimmed">
      {description}
    </Text>
  );
};
