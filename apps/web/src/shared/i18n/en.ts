import type { Format } from "#src/shared/format";
import type { Messages } from "./fr";

// dbt's English text is the reference for the reasons: same words, put together from the facts.
export const createEnglish = (format: Format): Messages => {
  const nouns = {
    day: { one: "day", other: "days" },
    restaurant: { one: "restaurant", other: "restaurants" },
    seatedBooking: { one: "seated booking", other: "seated bookings" },
    photo: { one: "photo", other: "photos" },
    weekendSlot: { one: "weekend slot", other: "weekend slots" },
    lateNoShow: { one: "late no-show", other: "late no-shows" },
    dayLeft: { one: "day left", other: "days left" },
    overdueRestaurant: {
      one: "overdue restaurant",
      other: "overdue restaurants",
    },
  };

  const typeLabels = { CALL: "Call", EMAIL: "Email" };
  const outcomeLabels = { REACHED: "Reached", NOT_REACHED: "Not reached" };

  const signedPoints = (change: number) =>
    `${change > 0 ? "+" : ""}${format.number(change * 100)} pts`;

  return {
    nouns,
    localeNames: { fr: "Français", en: "English" },
    localePicker: { label: "Language" },
    apiWakeUp: {
      loading: "Loading",
      title: "The demo server is waking up",
      body: "The API runs on Render's free plan: it sleeps after fifteen minutes without a visit and starts again in about a minute. The page will show up by itself, no need to reload.",
      elapsed: (seconds: number) => `Waking up for ${format.seconds(seconds)}`,
    },
    failures: {
      retry: "Try again",
      reload: "Reload the page",
      kinds: {
        unreachable:
          "The API does not answer. On Render's free plan it wakes up in about a minute: try again.",
        unauthenticated:
          "The API no longer knows this persona. Switch persona.",
        forbidden: "This persona's role gives no access to this view.",
        unexpected:
          "Something unexpected went wrong. Try again; if it lasts, it is in the API's logs.",
      },
      viewCrashTitle: "This view ran into an error",
      viewCrashBody:
        "The rest of the cockpit works. Try to show this view again.",
      appCrashTitle: "The cockpit ran into an error",
      appCrashBody: "Reload the page to start afresh.",
    },
    personas: {
      title: "Activation cockpit",
      intro:
        "Pick a persona to see the cockpit as they do. Tablée, its people and its restaurants are fictional.",
      loadError: "The personas could not be loaded",
      currentLoadError: "Your persona could not be loaded",
      switch: "Switch persona",
      roles: {
        ACCOUNT_MANAGER: { one: "Account manager", other: "Account managers" },
        TEAM_LEAD: { one: "Team lead", other: "Team leads" },
        HEAD_OF_SALES: { one: "Head of sales", other: "Head of sales" },
        ONBOARDING_TEAM: { one: "Onboarding team", other: "Onboarding team" },
      },
      roleSummaries: {
        ACCOUNT_MANAGER:
          "Calls the live restaurants of their portfolio, starting with today's call list.",
        TEAM_LEAD:
          "Follows the team's follow-ups, the cohorts and the data quality.",
        HEAD_OF_SALES: "Sees both teams, like a team lead sees one.",
        ONBOARDING_TEAM:
          "Reads the blocked restaurants and what each misses to go live.",
      },
    },
    dataFreshness: {
      noDataTitle: "No data yet",
      noDataBody: "The nightly batch has not synced the cockpit yet.",
      description: ({ asOfDay, syncedAt }) =>
        `Data of ${asOfDay === null ? "an empty sync" : format.day(asOfDay)}, synced ${format.instant(syncedAt)} (Paris).`,
      staleTitle: "The data is more than 36 hours old",
      staleBody: "A restaurant may already have fixed what its reasons say.",
    },
    tabs: {
      callList: "Call list",
      portfolio: "Portfolio",
      team: "Team",
      cohorts: "Cohorts",
      dataQuality: "Data quality",
    },
    activation: {
      states: { ACTIVATED: "Activated", NOT_ACTIVATED: "Not activated" },
      churned: "Churned",
      provisional: "Provisional",
      provisionalHint:
        "Provisional: a late no-show can still change it until day 37",
    },
    callList: {
      loading: "Loading the call list",
      loadError: "The call list could not be loaded",
      emptyTitle: "No restaurant to call",
      emptyBody: "No restaurant of your portfolio is at risk.",
      liveFor: (days) => `Live for ${format.count(days, nouns.day)}`,
      seatedBookings: (count) => format.count(count, nouns.seatedBooking),
      daysLeft: (days) => format.count(days, nouns.dayLeft),
      score: (score) => `Score ${score}`,
      why: "Why: ",
      filterLabel: "Restaurants shown",
      filters: { overdue: "To follow up", all: "All" },
      noOverdueTitle: "No follow-up overdue",
      noOverdueBody:
        "Every restaurant of your list was followed up in the last 7 days.",
      similarRestaurants: {
        caption: ({ count, area }) =>
          `Median of ${format.count(count, { one: "activated restaurant", other: "activated restaurants" })} in ${area}, first 30 days`,
        notEnough: (area) =>
          `Not enough similar restaurants in ${area} to compare.`,
        medians: {
          photos: (value) => format.count(value, nouns.photo),
          weekendSlots: (value) => format.count(value, nouns.weekendSlot),
          seatedBookings: (value) => format.count(value, nouns.seatedBooking),
        },
      },
    },
    reasons: {
      bookingPaceBelowTrajectory: (facts) => ({
        explanation: `${format.count(facts.seatedBookingCount, nouns.seatedBooking)} in ${format.count(facts.daysIntoWindow, nouns.day)}, ${format.number(facts.expectedSeatedBookingCount)} expected on the way to ${facts.activationSeatedBookingThreshold} by day ${facts.activationWindowDays}`,
        action:
          "Find the seated bookings still needed: open weekend slots, complete the profile",
      }),
      provisionalActivationLost: (facts) => ({
        explanation: `Back to ${format.count(facts.seatedBookingCount, nouns.seatedBooking)}, under ${facts.activationSeatedBookingThreshold}, after ${format.count(facts.lateNoShowCount, nouns.lateNoShow)}`,
        action:
          "Ask how no-shows are handled: reminders, confirmations, a deposit policy",
      }),
      noWeekendSlotsOpen: {
        explanation: "No weekend slots open",
        action: "Ask to open Friday evening and weekend slots",
      },
      noMenu: {
        explanation: "No menu published",
        action: "Ask for the menu, with prices",
      },
      noPhotos: {
        explanation: "No photos on the profile",
        action: "Ask for photos of the dining room and of a few dishes",
      },
      noFollowUpYet: {
        explanation: "No follow-up recorded yet",
        action: "Call the restaurant: nobody has followed it up yet",
      },
    },
    followUps: {
      overdue: "Follow-up overdue",
      overdueHint: "No follow-up, reached or not, in the last 7 days",
      history: "Follow-ups",
      none: "No follow-up recorded.",
      summary: ({ type, outcome, accountManagerName, followedUpAt }) =>
        `${typeLabels[type]}, ${outcomeLabels[outcome].toLowerCase()}, by ${accountManagerName}, ${format.instant(followedUpAt)}`,
      record: "Record a follow-up",
      formTitle: (restaurantName) => `Follow-up of ${restaurantName}`,
      typeLabel: "Follow-up type",
      types: typeLabels,
      outcomeLabel: "Outcome",
      outcomes: outcomeLabels,
      noteLabel: "Note",
      noteWarning: "No names, no personal data: only what was agreed.",
      notePlaceholder: "Menu promised for Friday",
      noteLength: (length, maxLength) =>
        `${format.number(length)} / ${format.number(maxLength)} characters`,
      submit: "Record",
      cancel: "Cancel",
      recorded: (restaurantName) => `Follow-up of ${restaurantName} recorded`,
      recordedHint: (allFilter) =>
        `The restaurant is no longer overdue: it stays under "${allFilter}".`,
      recordError: "The follow-up was not recorded",
      notInPortfolio: "This restaurant is not in your portfolio.",
    },
    drafts: {
      open: "Draft an email",
      title: (restaurantName) => `Email to ${restaurantName}`,
      writing: "Writing the draft",
      intro:
        "A draft the AI wrote from computed facts. Review it and edit it: you send it.",
      subjectLabel: "Subject",
      bodyLabel: "Message",
      notStored:
        "Nothing is stored or sent: closing this window discards your edits.",
      copy: "Copy",
      copied: "Copied",
      openInMailClient: "Open in my mail client",
      writeAgain: "Write again",
      close: "Close",
      loadError: "The draft could not be written",
      unavailable:
        "No draft is available right now. Try again, or write the email yourself.",
      notInCallList: "This restaurant is not on your call list.",
    },
    portfolio: {
      loading: "Loading the portfolio",
      loadError: "The portfolio could not be loaded",
      searchLabel: "Search a restaurant",
      searchPlaceholder: "Search a restaurant or a city",
      noMatchTitle: "No restaurant found",
      noMatchBody: "No restaurant matches this search.",
      range: ({ first, last, total }) =>
        `${format.number(first)}–${format.number(last)} of ${format.count(total, nouns.restaurant)}`,
      breakdownLabel: "Portfolio breakdown",
      pagination: {
        label: "Portfolio pages",
        previous: "Previous page",
        next: "Next page",
        page: (page) => `Page ${page}`,
      },
      groups: {
        all: "All",
        not_activated: "Not activated",
        activated: "Activated",
        churned: "Churned",
      },
      columns: {
        restaurant: "Restaurant",
        city: "City",
        liveSince: "Live since",
        seatedBookings: "Seated bookings",
        activation: "Activation",
      },
    },
    figures: {
      change: { increase: "up", decrease: "down", neutral: "unchanged" },
    },
    teamView: {
      loading: "Loading the team",
      loadError: "The team could not be loaded",
      intro:
        "Each account manager's at-risk restaurants, those of their call list: followed up in the last 7 days, or overdue.",
      teamTitle: (teamLeadName) => `${teamLeadName}'s team`,
      stats: {
        atRisk: "At risk",
        followedUp: "Followed up",
        overdue: "Overdue",
      },
      noAtRisk: "No restaurant at risk.",
      followedUpRate: (rate) =>
        `${format.percent(rate)} followed up within 7 days`,
      showOverdue: (count) =>
        `Show ${format.count(count, nouns.overdueRestaurant)}`,
      openOverdue: (accountManagerName, count) =>
        `Show ${format.count(count, nouns.overdueRestaurant)} of ${accountManagerName}`,
    },
    overdueRestaurants: {
      title: (accountManagerName) =>
        `${accountManagerName}'s overdue follow-ups`,
      close: "Close",
      loading: "Loading the overdue restaurants",
      loadError: "The overdue restaurants could not be loaded",
      notInTeam: "This account manager is not in a team you manage.",
      emptyTitle: "No follow-up overdue",
      emptyBody:
        "Every at-risk restaurant of this account manager was followed up in the last 7 days.",
      columns: {
        restaurant: "Restaurant",
        score: "Score",
        daysLeft: "Commitment ends",
        lastFollowUp: "Last follow-up",
      },
      neverFollowedUp: "Never followed up",
    },
    blockedRestaurants: {
      loading: "Loading the blocked restaurants",
      loadError: "The blocked restaurants could not be loaded",
      title: (count) =>
        format.count(count, {
          one: "blocked restaurant",
          other: "blocked restaurants",
        }),
      intro:
        "The signed restaurants not live 14 days after their signature, the oldest first, with what they miss.",
      emptyTitle: "No blocked restaurant",
      emptyBody: "Every restaurant signed 14 days ago or more is live.",
      columns: {
        restaurant: "Restaurant",
        city: "City",
        signedOn: "Signed on",
        daysSinceSignature: "Since signature",
        missing: "Missing",
      },
      daysSinceSignature: (days) => format.count(days, nouns.day),
      items: {
        MENU: "Menu",
        BANK_DETAILS: "Bank details",
        PHOTOS: "Photos",
      },
      nothingMissing: "Nothing missing",
    },
    cohorts: {
      loading: "Loading the cohorts",
      loadError: "The cohorts could not be loaded",
      intro:
        "The activation rate at day 37 of each monthly cohort, over all the teams, and the 6-month churn of activated and not-activated restaurants: the check of the activation threshold.",
      emptyTitle: "No cohort",
      emptyBody: "No restaurant is live yet.",
      columns: {
        cohort: "Cohort",
        live: "Live",
        activationRate: "Activation rate at day 37",
        activatedChurn: "6-month churn: activated",
        notActivatedChurn: "6-month churn: not activated",
        gap: "Gap",
        validation: "Threshold validation",
      },
      provisionalHint:
        "Provisional: a restaurant of the cohort has not reached day 37, the rate can still change",
      noRate: "–",
      churnRate: ({ rate, churnedCount, count }) =>
        `${format.percent(rate)} (${format.number(churnedCount)}/${format.number(count)})`,
      gap: signedPoints,
      activationRateChange: signedPoints,
      validation: { final: "Final", inProgress: "In progress" },
      validationHint:
        "Final once every activation is and the 6 months of each restaurant have passed",
      chart: {
        caption:
          "Activation rate at day 37 of each cohort, month over month; dashed, a provisional rate. The table below gives every figure.",
        series: { final: "Final rate", provisional: "Provisional rate" },
      },
    },
    dataQuality: {
      loading: "Loading the data quality",
      loadError: "The data quality could not be loaded",
      intro:
        "The records no back-office restaurant identifies for certain are in quarantine: they count in no metric, neither the call lists nor the cohorts. Each night, those that finally match a restaurant leave it.",
      total: "Records in quarantine",
      noDataTitle: "No data yet",
      noDataBody: "The nightly batch has not synced the cockpit yet.",
      columns: {
        source: "Source",
        reason: "Reason",
        records: "Records",
      },
      sources: { crm: "CRM" },
      reasons: {
        missing_back_office_id: {
          label: "Missing back-office ID",
          hint: "The CRM signature gives no back-office ID.",
        },
        unknown_back_office_id: {
          label: "Unknown back-office ID",
          hint: "The CRM signature names an ID the back-office never sends, usually a typo.",
        },
        re_signature: {
          label: "Re-signature",
          hint: "A churned restaurant comes back under a new CRM account: it does not inherit the earlier account's history.",
        },
        crm_duplicate: {
          label: "CRM duplicate",
          hint: "A second CRM account for a restaurant still under contract: the same deal entered twice.",
        },
      },
    },
  };
};
