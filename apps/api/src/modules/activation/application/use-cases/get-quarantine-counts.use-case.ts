import type { ActivationReadModel } from "#src/modules/activation/application/ports/activation-read-model.port";
import {
  byMostQuarantinedFirst,
  type QuarantineCount,
} from "#src/modules/activation/domain/quarantine";

// The records quarantined per source and reason, the most quarantined first: the restaurants
// missing from the cockpit, as a visible gap. Empty before the first sync, since the mart lists
// every reason even at zero. The date of the data is the data freshness's, shown on every view.
export class GetQuarantineCountsUseCase {
  constructor(
    private readonly dependencies: {
      readonly activationReadModel: ActivationReadModel;
    },
  ) {}

  async execute(): Promise<Array<QuarantineCount>> {
    const quarantineCounts =
      await this.dependencies.activationReadModel.quarantineCounts();

    return quarantineCounts.toSorted(byMostQuarantinedFirst);
  }
}
