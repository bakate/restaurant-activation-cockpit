import type { ActivationReadModel } from "#src/modules/activation/application/ports/activation-read-model.port";
import {
  type DataFreshness,
  describeDataFreshness,
} from "#src/modules/activation/domain/data-freshness";
import type { Clock } from "#src/shared/application/ports/clock";

// The date of the data every view shows: the last successful sync, stale past 36 hours.
// Undefined before the first sync.
export class GetDataFreshnessUseCase {
  constructor(
    private readonly dependencies: {
      readonly activationReadModel: ActivationReadModel;
      readonly clock: Clock;
    },
  ) {}

  async execute(): Promise<DataFreshness | undefined> {
    const { activationReadModel, clock } = this.dependencies;
    const lastSync = await activationReadModel.lastSync();

    return lastSync && describeDataFreshness({ lastSync, now: clock.now() });
  }
}
