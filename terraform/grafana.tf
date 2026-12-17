# Grafana Cloud, free plan: the traces and metrics of the API and the nightly batch, the nightly
# batch's dashboard, and the alerts on its runs.
resource "grafana_cloud_stack" "this" {
  provider    = grafana.cloud
  name        = var.project_name
  slug        = var.grafana_stack_slug
  region_slug = var.grafana_region
}

# Writes only: the API and the nightly batch send telemetry, they never read it.
resource "grafana_cloud_access_policy" "telemetry" {
  provider = grafana.cloud
  region   = grafana_cloud_stack.this.region_slug
  name     = "${var.grafana_stack_slug}-telemetry"
  scopes   = ["traces:write", "metrics:write"]

  realm {
    type       = "stack"
    identifier = grafana_cloud_stack.this.id
  }
}

resource "grafana_cloud_access_policy_token" "telemetry" {
  provider         = grafana.cloud
  region           = grafana_cloud_stack.this.region_slug
  access_policy_id = grafana_cloud_access_policy.telemetry.policy_id
  name             = "${var.grafana_stack_slug}-telemetry"
}

# The stack's own provider (dashboards, alerting) signs in with a service account of the stack.
resource "grafana_cloud_stack_service_account" "terraform" {
  provider   = grafana.cloud
  stack_slug = grafana_cloud_stack.this.slug
  name       = "terraform"
  role       = "Admin"
}

resource "grafana_cloud_stack_service_account_token" "terraform" {
  provider           = grafana.cloud
  stack_slug         = grafana_cloud_stack.this.slug
  service_account_id = grafana_cloud_stack_service_account.terraform.id
  name               = "terraform"
}

locals {
  # The OTLP gateway authenticates with the stack's instance ID and a token of the access policy.
  # The standard OTLP variables carry both: the SDK reads them, no code names Grafana. The stack's
  # otlp_url is the gateway's host only: OTLP lives under /otlp, and /v1/traces answers 404.
  otlp_endpoint = "${grafana_cloud_stack.this.otlp_url}/otlp"
  otlp_headers = format(
    "Authorization=Basic%%20%s",
    base64encode("${grafana_cloud_stack.this.id}:${grafana_cloud_access_policy_token.telemetry.token}"),
  )

  # Every stack provisions its data sources under these UIDs.
  prometheus_uid = "grafanacloud-prom"
  tempo_uid      = "grafanacloud-traces"

  # The job label of the nightly batch's metrics: service.namespace/service.name.
  nightly_batch_job = "${var.project_name}/nightly-batch"
  # The nightly batch runs once a day: 26 hours leave room for a late GitHub schedule.
  nightly_window_seconds = 26 * 60 * 60
}

resource "grafana_folder" "cockpit" {
  provider = grafana.stack
  title    = "Restaurant activation cockpit"
}

resource "grafana_dashboard" "nightly_batch" {
  provider = grafana.stack
  folder   = grafana_folder.cockpit.uid
  config_json = templatefile("${path.module}/dashboards/nightly-batch.json.tftpl", {
    job            = local.nightly_batch_job
    prometheus_uid = local.prometheus_uid
    tempo_uid      = local.tempo_uid
  })
}

resource "grafana_apps_notifications_receiver_v1beta1" "email" {
  provider = grafana.stack

  metadata {
    uid = "nightly-batch-email"
  }

  spec {
    title = "${var.project_name} email"

    email_v1 {
      uid       = "nightly-batch-email"
      addresses = [var.alert_email]
    }
  }
}

# Two alerts: the last run failed, or no run reported at all (GitHub disables the schedule of a
# repository without activity for 60 days). Each clears with the next successful run.
resource "grafana_rule_group" "nightly_batch" {
  provider         = grafana.stack
  folder_uid       = grafana_folder.cockpit.uid
  name             = "Nightly batch"
  interval_seconds = 300

  rule {
    name           = "Nightly batch failed"
    condition      = "FAILED"
    no_data_state  = "OK"
    exec_err_state = "Error"

    annotations = {
      summary     = "The last nightly batch failed."
      description = "The cockpit keeps serving the last successful sync. The run, and the \"Nightly batch failed\" issue it opened, say which step failed; rerun the workflow once the cause is fixed."
    }

    data {
      ref_id         = "A"
      datasource_uid = local.prometheus_uid

      relative_time_range {
        from = local.nightly_window_seconds
        to   = 0
      }

      model = jsonencode({
        refId   = "A"
        expr    = "last_over_time(nightly_batch_run_failed{job=\"${local.nightly_batch_job}\"}[26h])"
        instant = true
        range   = false
      })
    }

    data {
      ref_id         = "FAILED"
      datasource_uid = "__expr__"

      relative_time_range {
        from = 0
        to   = 0
      }

      model = jsonencode({
        refId      = "FAILED"
        type       = "threshold"
        expression = "A"
        conditions = [{ evaluator = { type = "gt", params = [0] } }]
      })
    }

    notification_settings {
      contact_point = grafana_apps_notifications_receiver_v1beta1.email.spec.title
    }
  }

  rule {
    name           = "Nightly batch did not report"
    condition      = "MISSING"
    no_data_state  = "OK"
    exec_err_state = "Error"

    annotations = {
      summary     = "No nightly batch has reported for 26 hours."
      description = "Check that the Nightly batch workflow is enabled and ran: a day missed for more than a day is caught up with the backfill workflow."
    }

    data {
      ref_id         = "A"
      datasource_uid = local.prometheus_uid

      relative_time_range {
        from = local.nightly_window_seconds
        to   = 0
      }

      model = jsonencode({
        refId   = "A"
        expr    = "absent_over_time(nightly_batch_run_failed{job=\"${local.nightly_batch_job}\"}[26h])"
        instant = true
        range   = false
      })
    }

    data {
      ref_id         = "MISSING"
      datasource_uid = "__expr__"

      relative_time_range {
        from = 0
        to   = 0
      }

      model = jsonencode({
        refId      = "MISSING"
        type       = "threshold"
        expression = "A"
        conditions = [{ evaluator = { type = "gt", params = [0] } }]
      })
    }

    notification_settings {
      contact_point = grafana_apps_notifications_receiver_v1beta1.email.spec.title
    }
  }
}
