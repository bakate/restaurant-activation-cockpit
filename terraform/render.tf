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

  # Without a Mistral key, the API drafts with its deterministic writer.
  env_vars = merge(
    { DATABASE_URL = { value = local.database_url } },
    var.mistral_api_key == "" ? {} : { MISTRAL_API_KEY = { value = var.mistral_api_key } },
  )
}
