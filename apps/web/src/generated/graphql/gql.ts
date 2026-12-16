/* eslint-disable */
import * as types from './graphql';



/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "\n  query BlockedRestaurants {\n    blockedRestaurants {\n      id\n      name\n      city\n      signedOn\n      daysSinceSignature\n      missingItems\n    }\n  }\n": typeof types.BlockedRestaurantsDocument,
    "\n  query CallList {\n    callList {\n      activationScore\n      commitmentEndsOn\n      daysLeftInCommitment\n      restaurant {\n        id\n        name\n        city\n        daysSinceLive\n        seatedBookingCount\n        isActivationProvisional\n      }\n      reasons {\n        __typename\n        code\n        weight\n        explanation\n        action\n        ... on BookingPaceBelowTrajectoryReason {\n          seatedBookingCount\n          expectedSeatedBookingCount\n          daysIntoWindow\n          activationSeatedBookingThreshold\n          activationWindowDays\n        }\n        ... on ProvisionalActivationLostReason {\n          seatedBookingCount\n          lateNoShowCount\n          activationSeatedBookingThreshold\n        }\n      }\n      isFollowUpOverdue\n      followUps {\n        id\n        type\n        outcome\n        note\n        followedUpAt\n        accountManagerName\n      }\n      similarRestaurants {\n        __typename\n        ... on SimilarRestaurantMedians {\n          area\n          similarRestaurantCount\n          medianPhotoCount\n          medianWeekendSlotCount\n          medianSeatedBookingCount\n        }\n        ... on NotEnoughSimilarRestaurants {\n          area\n          similarRestaurantCount\n        }\n      }\n    }\n  }\n": typeof types.CallListDocument,
    "\n  query DataFreshness {\n    dataFreshness {\n      syncedAt\n      asOfDay\n      isStale\n    }\n  }\n": typeof types.DataFreshnessDocument,
    "\n  query QuarantineCounts {\n    quarantineCounts {\n      source\n      quarantineReason\n      quarantinedRecordCount\n    }\n  }\n": typeof types.QuarantineCountsDocument,
    "\n  query EmailDraft($restaurantId: ID!) {\n    emailDraft(restaurantId: $restaurantId) {\n      __typename\n      ... on EmailDraft {\n        subject\n        body\n      }\n    }\n  }\n": typeof types.EmailDraftDocument,
    "\n  mutation RecordFollowUp($input: RecordFollowUpInput!) {\n    recordFollowUp(input: $input) {\n      __typename\n    }\n  }\n": typeof types.RecordFollowUpDocument,
    "\n  query CurrentPersona {\n    currentPersona {\n      id\n      name\n      role\n    }\n  }\n": typeof types.CurrentPersonaDocument,
    "\n  query Personas {\n    personas {\n      id\n      name\n      role\n    }\n  }\n": typeof types.PersonasDocument,
    "\n  query Portfolio {\n    portfolio {\n      id\n      name\n      city\n      wentLiveOn\n      seatedBookingCount\n      activationState\n      isActivationProvisional\n      isChurned\n    }\n  }\n": typeof types.PortfolioDocument,
    "\n  query Cohorts {\n    cohorts {\n      cohortMonth\n      liveRestaurantCount\n      activationRate\n      isProvisional\n      thresholdValidation {\n        activatedCount\n        activatedChurnedCount\n        activatedChurnRate\n        notActivatedCount\n        notActivatedChurnedCount\n        notActivatedChurnRate\n        churnRateGap\n        isFinal\n      }\n    }\n  }\n": typeof types.CohortsDocument,
    "\n  query OverdueRestaurants($accountManagerId: ID!) {\n    overdueRestaurants(accountManagerId: $accountManagerId) {\n      __typename\n      ... on OverdueRestaurants {\n        restaurants {\n          activationScore\n          daysLeftInCommitment\n          restaurant {\n            id\n            name\n            city\n          }\n          followUps {\n            id\n            type\n            outcome\n            followedUpAt\n            accountManagerName\n          }\n        }\n      }\n    }\n  }\n": typeof types.OverdueRestaurantsDocument,
    "\n  query Teams {\n    teams {\n      teamLead {\n        id\n        name\n      }\n      accountManagers {\n        accountManager {\n          id\n          name\n        }\n        atRiskRestaurantCount\n        followedUpWithin7DaysCount\n        overdueRestaurantCount\n      }\n    }\n  }\n": typeof types.TeamsDocument,
};
const documents: Documents = {
    "\n  query BlockedRestaurants {\n    blockedRestaurants {\n      id\n      name\n      city\n      signedOn\n      daysSinceSignature\n      missingItems\n    }\n  }\n": types.BlockedRestaurantsDocument,
    "\n  query CallList {\n    callList {\n      activationScore\n      commitmentEndsOn\n      daysLeftInCommitment\n      restaurant {\n        id\n        name\n        city\n        daysSinceLive\n        seatedBookingCount\n        isActivationProvisional\n      }\n      reasons {\n        __typename\n        code\n        weight\n        explanation\n        action\n        ... on BookingPaceBelowTrajectoryReason {\n          seatedBookingCount\n          expectedSeatedBookingCount\n          daysIntoWindow\n          activationSeatedBookingThreshold\n          activationWindowDays\n        }\n        ... on ProvisionalActivationLostReason {\n          seatedBookingCount\n          lateNoShowCount\n          activationSeatedBookingThreshold\n        }\n      }\n      isFollowUpOverdue\n      followUps {\n        id\n        type\n        outcome\n        note\n        followedUpAt\n        accountManagerName\n      }\n      similarRestaurants {\n        __typename\n        ... on SimilarRestaurantMedians {\n          area\n          similarRestaurantCount\n          medianPhotoCount\n          medianWeekendSlotCount\n          medianSeatedBookingCount\n        }\n        ... on NotEnoughSimilarRestaurants {\n          area\n          similarRestaurantCount\n        }\n      }\n    }\n  }\n": types.CallListDocument,
    "\n  query DataFreshness {\n    dataFreshness {\n      syncedAt\n      asOfDay\n      isStale\n    }\n  }\n": types.DataFreshnessDocument,
    "\n  query QuarantineCounts {\n    quarantineCounts {\n      source\n      quarantineReason\n      quarantinedRecordCount\n    }\n  }\n": types.QuarantineCountsDocument,
    "\n  query EmailDraft($restaurantId: ID!) {\n    emailDraft(restaurantId: $restaurantId) {\n      __typename\n      ... on EmailDraft {\n        subject\n        body\n      }\n    }\n  }\n": types.EmailDraftDocument,
    "\n  mutation RecordFollowUp($input: RecordFollowUpInput!) {\n    recordFollowUp(input: $input) {\n      __typename\n    }\n  }\n": types.RecordFollowUpDocument,
    "\n  query CurrentPersona {\n    currentPersona {\n      id\n      name\n      role\n    }\n  }\n": types.CurrentPersonaDocument,
    "\n  query Personas {\n    personas {\n      id\n      name\n      role\n    }\n  }\n": types.PersonasDocument,
    "\n  query Portfolio {\n    portfolio {\n      id\n      name\n      city\n      wentLiveOn\n      seatedBookingCount\n      activationState\n      isActivationProvisional\n      isChurned\n    }\n  }\n": types.PortfolioDocument,
    "\n  query Cohorts {\n    cohorts {\n      cohortMonth\n      liveRestaurantCount\n      activationRate\n      isProvisional\n      thresholdValidation {\n        activatedCount\n        activatedChurnedCount\n        activatedChurnRate\n        notActivatedCount\n        notActivatedChurnedCount\n        notActivatedChurnRate\n        churnRateGap\n        isFinal\n      }\n    }\n  }\n": types.CohortsDocument,
    "\n  query OverdueRestaurants($accountManagerId: ID!) {\n    overdueRestaurants(accountManagerId: $accountManagerId) {\n      __typename\n      ... on OverdueRestaurants {\n        restaurants {\n          activationScore\n          daysLeftInCommitment\n          restaurant {\n            id\n            name\n            city\n          }\n          followUps {\n            id\n            type\n            outcome\n            followedUpAt\n            accountManagerName\n          }\n        }\n      }\n    }\n  }\n": types.OverdueRestaurantsDocument,
    "\n  query Teams {\n    teams {\n      teamLead {\n        id\n        name\n      }\n      accountManagers {\n        accountManager {\n          id\n          name\n        }\n        atRiskRestaurantCount\n        followedUpWithin7DaysCount\n        overdueRestaurantCount\n      }\n    }\n  }\n": types.TeamsDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query BlockedRestaurants {\n    blockedRestaurants {\n      id\n      name\n      city\n      signedOn\n      daysSinceSignature\n      missingItems\n    }\n  }\n"): typeof import('./graphql').BlockedRestaurantsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query CallList {\n    callList {\n      activationScore\n      commitmentEndsOn\n      daysLeftInCommitment\n      restaurant {\n        id\n        name\n        city\n        daysSinceLive\n        seatedBookingCount\n        isActivationProvisional\n      }\n      reasons {\n        __typename\n        code\n        weight\n        explanation\n        action\n        ... on BookingPaceBelowTrajectoryReason {\n          seatedBookingCount\n          expectedSeatedBookingCount\n          daysIntoWindow\n          activationSeatedBookingThreshold\n          activationWindowDays\n        }\n        ... on ProvisionalActivationLostReason {\n          seatedBookingCount\n          lateNoShowCount\n          activationSeatedBookingThreshold\n        }\n      }\n      isFollowUpOverdue\n      followUps {\n        id\n        type\n        outcome\n        note\n        followedUpAt\n        accountManagerName\n      }\n      similarRestaurants {\n        __typename\n        ... on SimilarRestaurantMedians {\n          area\n          similarRestaurantCount\n          medianPhotoCount\n          medianWeekendSlotCount\n          medianSeatedBookingCount\n        }\n        ... on NotEnoughSimilarRestaurants {\n          area\n          similarRestaurantCount\n        }\n      }\n    }\n  }\n"): typeof import('./graphql').CallListDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query DataFreshness {\n    dataFreshness {\n      syncedAt\n      asOfDay\n      isStale\n    }\n  }\n"): typeof import('./graphql').DataFreshnessDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query QuarantineCounts {\n    quarantineCounts {\n      source\n      quarantineReason\n      quarantinedRecordCount\n    }\n  }\n"): typeof import('./graphql').QuarantineCountsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query EmailDraft($restaurantId: ID!) {\n    emailDraft(restaurantId: $restaurantId) {\n      __typename\n      ... on EmailDraft {\n        subject\n        body\n      }\n    }\n  }\n"): typeof import('./graphql').EmailDraftDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RecordFollowUp($input: RecordFollowUpInput!) {\n    recordFollowUp(input: $input) {\n      __typename\n    }\n  }\n"): typeof import('./graphql').RecordFollowUpDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query CurrentPersona {\n    currentPersona {\n      id\n      name\n      role\n    }\n  }\n"): typeof import('./graphql').CurrentPersonaDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Personas {\n    personas {\n      id\n      name\n      role\n    }\n  }\n"): typeof import('./graphql').PersonasDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Portfolio {\n    portfolio {\n      id\n      name\n      city\n      wentLiveOn\n      seatedBookingCount\n      activationState\n      isActivationProvisional\n      isChurned\n    }\n  }\n"): typeof import('./graphql').PortfolioDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Cohorts {\n    cohorts {\n      cohortMonth\n      liveRestaurantCount\n      activationRate\n      isProvisional\n      thresholdValidation {\n        activatedCount\n        activatedChurnedCount\n        activatedChurnRate\n        notActivatedCount\n        notActivatedChurnedCount\n        notActivatedChurnRate\n        churnRateGap\n        isFinal\n      }\n    }\n  }\n"): typeof import('./graphql').CohortsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query OverdueRestaurants($accountManagerId: ID!) {\n    overdueRestaurants(accountManagerId: $accountManagerId) {\n      __typename\n      ... on OverdueRestaurants {\n        restaurants {\n          activationScore\n          daysLeftInCommitment\n          restaurant {\n            id\n            name\n            city\n          }\n          followUps {\n            id\n            type\n            outcome\n            followedUpAt\n            accountManagerName\n          }\n        }\n      }\n    }\n  }\n"): typeof import('./graphql').OverdueRestaurantsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Teams {\n    teams {\n      teamLead {\n        id\n        name\n      }\n      accountManagers {\n        accountManager {\n          id\n          name\n        }\n        atRiskRestaurantCount\n        followedUpWithin7DaysCount\n        overdueRestaurantCount\n      }\n    }\n  }\n"): typeof import('./graphql').TeamsDocument;


export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}
