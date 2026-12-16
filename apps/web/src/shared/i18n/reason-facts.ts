// The facts each reason's words need, as the API types them (ADR 0006). The catalogs take these,
// not the query types, so a component can ask for more fields without touching a catalog.
export type ReasonText = {
  readonly explanation: string;
  readonly action: string;
};

export type BookingPaceFacts = {
  readonly seatedBookingCount: number;
  readonly expectedSeatedBookingCount: number;
  readonly daysIntoWindow: number;
  readonly activationSeatedBookingThreshold: number;
  readonly activationWindowDays: number;
};

export type ProvisionalActivationLostFacts = {
  readonly seatedBookingCount: number;
  readonly lateNoShowCount: number;
  readonly activationSeatedBookingThreshold: number;
};
