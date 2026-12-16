import { Field, Int, ObjectType } from "@nestjs/graphql";

@ObjectType("QuarantineCount", {
  description:
    "The records of one source quarantined for one reason: they count in no metric (ADR 0003).",
})
export class QuarantineCountType {
  @Field(() => String, { description: "The source's code, such as crm." })
  source!: string;

  @Field(() => String, {
    description:
      "The reason's code, such as missing_back_office_id. dbt's quarantine_reasons seed lists them.",
  })
  quarantineReason!: string;

  @Field(() => Int, {
    description:
      "Counted over every record received so far; zero when none is quarantined for this reason.",
  })
  quarantinedRecordCount!: number;
}
