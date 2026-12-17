resource "render_web_service" "api" {
  name   = "${var.project_name}-api"
  plan   = "free"
  region = var.render_region

  # Liveness only: a probe on /api/health would query Neon every few seconds,
  # keep its compute awake and spend the free plan's compute hours.
  health_check_path = "/api/health/live"

  runtime_source = {
    docker = {
      repo_url        = var.repository_url
      branch          = var.repository_branch
      dockerfile_path = "./apps/api/Dockerfile"
      context         = "."
      auto_deploy     = true

      # Only the API and its workspace dependencies trigger a new build.
      build_filter = {
        paths = [
          "apps/api/**",
          "packages/**",
          "tooling/**",
          "package.json",
          "pnpm-lock.yaml",
          "pnpm-workspace.yaml",
        ]
      }
    }
  }

  env_vars = {
    DATABASE_URL = { value = local.database_url }
  }

  # The provider (1.9.2) cannot update a free-plan service (see the environment group below), and
  # it now marks env_vars as sensitive, which Terraform plans as an update of an unchanged value.
  # Ignored until render-oss/terraform-provider-render#80 is fixed: a new DATABASE_URL then needs
  # to be set in Render's dashboard by hand.
  lifecycle {
    ignore_changes = [env_vars]
  }
}

# The Mistral key reaches the API through an environment group, not env_vars above: the provider
# (1.9.2) cannot update a free-plan service, it sends maintenance_mode, which Render refuses
# (render-oss/terraform-provider-render#80). A group and its link change without touching the
# service. Without a key, there is no group and the API drafts with its deterministic writer.
resource "render_env_group" "drafts" {
  count = var.mistral_api_key == "" ? 0 : 1

  name = "${var.project_name}-drafts"

  env_vars = {
    MISTRAL_API_KEY = { value = var.mistral_api_key }
  }
}

resource "render_env_group_link" "drafts" {
  count = var.mistral_api_key == "" ? 0 : 1

  env_group_id = render_env_group.drafts[0].id
  service_ids  = [render_web_service.api.id]
}

# Traces and metrics to Grafana Cloud, through a group for the same reason as the Mistral key.
resource "render_env_group" "telemetry" {
  name = "${var.project_name}-telemetry"

  env_vars = {
    OTEL_EXPORTER_OTLP_ENDPOINT = { value = local.otlp_endpoint }
    OTEL_EXPORTER_OTLP_HEADERS  = { value = local.otlp_headers }
  }
}

resource "render_env_group_link" "telemetry" {
  env_group_id = render_env_group.telemetry.id
  service_ids  = [render_web_service.api.id]
}
