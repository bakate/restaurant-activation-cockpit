/* eslint-disable */
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** Activated at 10 seated bookings within 30 days of going live (ADR 0001). */
export type ActivationState =
  | 'ACTIVATED'
  | 'NOT_ACTIVATED';

/** Whether the account manager reached the restaurant. Either way, it is a follow-up. */
export type FollowUpOutcome =
  | 'NOT_REACHED'
  | 'REACHED';

/** How the account manager contacted the restaurant. */
export type FollowUpType =
  | 'CALL'
  | 'EMAIL';

/** What a blocked restaurant's profile can miss before it goes live. Bank details are only known as given or not. */
export type OnboardingItem =
  | 'BANK_DETAILS'
  | 'MENU'
  | 'PHOTOS';

/** What a persona may read and write. */
export type PersonaRole =
  | 'ACCOUNT_MANAGER'
  | 'HEAD_OF_SALES'
  | 'ONBOARDING_TEAM'
  | 'TEAM_LEAD';

export type RecordFollowUpInput = {
  /** A short note, 500 characters at most. Never names or personal data. */
  note: string;
  outcome: FollowUpOutcome;
  restaurantId: string | number;
  type: FollowUpType;
};

export type BlockedRestaurantsQueryVariables = Exact<{ [key: string]: never; }>;


export type BlockedRestaurantsQuery = { blockedRestaurants: Array<{ id: string, name: string, city: string, signedOn: string, daysSinceSignature: number, missingItems: Array<OnboardingItem> }> };

export type CallListQueryVariables = Exact<{ [key: string]: never; }>;


export type CallListQuery = { callList: Array<{ activationScore: number, commitmentEndsOn: string, daysLeftInCommitment: number, isFollowUpOverdue: boolean, restaurant: { id: string, name: string, city: string, daysSinceLive: number, seatedBookingCount: number, isActivationProvisional: boolean }, reasons: Array<
      | { __typename: 'BookingPaceBelowTrajectoryReason', seatedBookingCount: number, expectedSeatedBookingCount: number, daysIntoWindow: number, activationSeatedBookingThreshold: number, activationWindowDays: number, code: string, weight: number, explanation: string, action: string }
      | { __typename: 'NoFollowUpYetReason', code: string, weight: number, explanation: string, action: string }
      | { __typename: 'NoMenuReason', code: string, weight: number, explanation: string, action: string }
      | { __typename: 'NoPhotosReason', code: string, weight: number, explanation: string, action: string }
      | { __typename: 'NoWeekendSlotsOpenReason', code: string, weight: number, explanation: string, action: string }
      | { __typename: 'OtherReason', code: string, weight: number, explanation: string, action: string }
      | { __typename: 'ProvisionalActivationLostReason', seatedBookingCount: number, lateNoShowCount: number, activationSeatedBookingThreshold: number, code: string, weight: number, explanation: string, action: string }
    >, followUps: Array<{ id: string, type: FollowUpType, outcome: FollowUpOutcome, note: string, followedUpAt: string, accountManagerName: string }>, similarRestaurants:
      | { __typename: 'NotEnoughSimilarRestaurants', area: string, similarRestaurantCount: number }
      | { __typename: 'SimilarRestaurantMedians', area: string, similarRestaurantCount: number, medianPhotoCount: number, medianWeekendSlotCount: number, medianSeatedBookingCount: number }
     }> };

export type DataFreshnessQueryVariables = Exact<{ [key: string]: never; }>;


export type DataFreshnessQuery = { dataFreshness: { syncedAt: string, asOfDay: string | null, isStale: boolean } | null };

export type QuarantineCountsQueryVariables = Exact<{ [key: string]: never; }>;


export type QuarantineCountsQuery = { quarantineCounts: Array<{ source: string, quarantineReason: string, quarantinedRecordCount: number }> };

export type EmailDraftQueryVariables = Exact<{
  restaurantId: string | number;
}>;


export type EmailDraftQuery = { emailDraft:
    | { __typename: 'DraftUnavailable' }
    | { __typename: 'EmailDraft', subject: string, body: string }
    | { __typename: 'RestaurantNotInCallList' }
   };

export type RecordFollowUpMutationVariables = Exact<{
  input: RecordFollowUpInput;
}>;


export type RecordFollowUpMutation = { recordFollowUp:
    | { __typename: 'FollowUp' }
    | { __typename: 'RestaurantNotInPortfolio' }
   };

export type CurrentPersonaQueryVariables = Exact<{ [key: string]: never; }>;


export type CurrentPersonaQuery = { currentPersona: { id: string, name: string, role: PersonaRole } | null };

export type PersonasQueryVariables = Exact<{ [key: string]: never; }>;


export type PersonasQuery = { personas: Array<{ id: string, name: string, role: PersonaRole }> };

export type PortfolioQueryVariables = Exact<{ [key: string]: never; }>;


export type PortfolioQuery = { portfolio: Array<{ id: string, name: string, city: string, wentLiveOn: string, seatedBookingCount: number, activationState: ActivationState, isActivationProvisional: boolean, isChurned: boolean }> };

export type CohortsQueryVariables = Exact<{ [key: string]: never; }>;


export type CohortsQuery = { cohorts: Array<{ cohortMonth: string, liveRestaurantCount: number, activationRate: number, isProvisional: boolean, thresholdValidation: { activatedCount: number, activatedChurnedCount: number, activatedChurnRate: number | null, notActivatedCount: number, notActivatedChurnedCount: number, notActivatedChurnRate: number | null, churnRateGap: number | null, isFinal: boolean } }> };

export type OverdueRestaurantsQueryVariables = Exact<{
  accountManagerId: string | number;
}>;


export type OverdueRestaurantsQuery = { overdueRestaurants:
    | { __typename: 'AccountManagerNotInTeam' }
    | { __typename: 'OverdueRestaurants', restaurants: Array<{ activationScore: number, daysLeftInCommitment: number, restaurant: { id: string, name: string, city: string }, followUps: Array<{ id: string, type: FollowUpType, outcome: FollowUpOutcome, followedUpAt: string, accountManagerName: string }> }> }
   };

export type TeamsQueryVariables = Exact<{ [key: string]: never; }>;


export type TeamsQuery = { teams: Array<{ teamLead: { id: string, name: string }, accountManagers: Array<{ atRiskRestaurantCount: number, followedUpWithin7DaysCount: number, overdueRestaurantCount: number, accountManager: { id: string, name: string } }> }> };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}

export const BlockedRestaurantsDocument = new TypedDocumentString(`
    query BlockedRestaurants {
  blockedRestaurants {
    id
    name
    city
    signedOn
    daysSinceSignature
    missingItems
  }
}
    `) as unknown as TypedDocumentString<BlockedRestaurantsQuery, BlockedRestaurantsQueryVariables>;
export const CallListDocument = new TypedDocumentString(`
    query CallList {
  callList {
    activationScore
    commitmentEndsOn
    daysLeftInCommitment
    restaurant {
      id
      name
      city
      daysSinceLive
      seatedBookingCount
      isActivationProvisional
    }
    reasons {
      __typename
      code
      weight
      explanation
      action
      ... on BookingPaceBelowTrajectoryReason {
        seatedBookingCount
        expectedSeatedBookingCount
        daysIntoWindow
        activationSeatedBookingThreshold
        activationWindowDays
      }
      ... on ProvisionalActivationLostReason {
        seatedBookingCount
        lateNoShowCount
        activationSeatedBookingThreshold
      }
    }
    isFollowUpOverdue
    followUps {
      id
      type
      outcome
      note
      followedUpAt
      accountManagerName
    }
    similarRestaurants {
      __typename
      ... on SimilarRestaurantMedians {
        area
        similarRestaurantCount
        medianPhotoCount
        medianWeekendSlotCount
        medianSeatedBookingCount
      }
      ... on NotEnoughSimilarRestaurants {
        area
        similarRestaurantCount
      }
    }
  }
}
    `) as unknown as TypedDocumentString<CallListQuery, CallListQueryVariables>;
export const DataFreshnessDocument = new TypedDocumentString(`
    query DataFreshness {
  dataFreshness {
    syncedAt
    asOfDay
    isStale
  }
}
    `) as unknown as TypedDocumentString<DataFreshnessQuery, DataFreshnessQueryVariables>;
export const QuarantineCountsDocument = new TypedDocumentString(`
    query QuarantineCounts {
  quarantineCounts {
    source
    quarantineReason
    quarantinedRecordCount
  }
}
    `) as unknown as TypedDocumentString<QuarantineCountsQuery, QuarantineCountsQueryVariables>;
export const EmailDraftDocument = new TypedDocumentString(`
    query EmailDraft($restaurantId: ID!) {
  emailDraft(restaurantId: $restaurantId) {
    __typename
    ... on EmailDraft {
      subject
      body
    }
  }
}
    `) as unknown as TypedDocumentString<EmailDraftQuery, EmailDraftQueryVariables>;
export const RecordFollowUpDocument = new TypedDocumentString(`
    mutation RecordFollowUp($input: RecordFollowUpInput!) {
  recordFollowUp(input: $input) {
    __typename
  }
}
    `) as unknown as TypedDocumentString<RecordFollowUpMutation, RecordFollowUpMutationVariables>;
export const CurrentPersonaDocument = new TypedDocumentString(`
    query CurrentPersona {
  currentPersona {
    id
    name
    role
  }
}
    `) as unknown as TypedDocumentString<CurrentPersonaQuery, CurrentPersonaQueryVariables>;
export const PersonasDocument = new TypedDocumentString(`
    query Personas {
  personas {
    id
    name
    role
  }
}
    `) as unknown as TypedDocumentString<PersonasQuery, PersonasQueryVariables>;
export const PortfolioDocument = new TypedDocumentString(`
    query Portfolio {
  portfolio {
    id
    name
    city
    wentLiveOn
    seatedBookingCount
    activationState
    isActivationProvisional
    isChurned
  }
}
    `) as unknown as TypedDocumentString<PortfolioQuery, PortfolioQueryVariables>;
export const CohortsDocument = new TypedDocumentString(`
    query Cohorts {
  cohorts {
    cohortMonth
    liveRestaurantCount
    activationRate
    isProvisional
    thresholdValidation {
      activatedCount
      activatedChurnedCount
      activatedChurnRate
      notActivatedCount
      notActivatedChurnedCount
      notActivatedChurnRate
      churnRateGap
      isFinal
    }
  }
}
    `) as unknown as TypedDocumentString<CohortsQuery, CohortsQueryVariables>;
export const OverdueRestaurantsDocument = new TypedDocumentString(`
    query OverdueRestaurants($accountManagerId: ID!) {
  overdueRestaurants(accountManagerId: $accountManagerId) {
    __typename
    ... on OverdueRestaurants {
      restaurants {
        activationScore
        daysLeftInCommitment
        restaurant {
          id
          name
          city
        }
        followUps {
          id
          type
          outcome
          followedUpAt
          accountManagerName
        }
      }
    }
  }
}
    `) as unknown as TypedDocumentString<OverdueRestaurantsQuery, OverdueRestaurantsQueryVariables>;
export const TeamsDocument = new TypedDocumentString(`
    query Teams {
  teams {
    teamLead {
      id
      name
    }
    accountManagers {
      accountManager {
        id
        name
      }
      atRiskRestaurantCount
      followedUpWithin7DaysCount
      overdueRestaurantCount
    }
  }
}
    `) as unknown as TypedDocumentString<TeamsQuery, TeamsQueryVariables>;