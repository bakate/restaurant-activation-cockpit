output "api_url" {
  description = "Public URL of the API on Render."
  value       = render_web_service.api.url
}

output "api_health_url" {
  description = "Readiness of the API, database included."
  value       = "${render_web_service.api.url}/api/health"
}

output "neon_project_id" {
  description = "Neon project that hosts the database."
  value       = neon_project.this.id
}

output "otlp_endpoint" {
  description = "Grafana Cloud's OTLP gateway: the OTEL_EXPORTER_OTLP_ENDPOINT variable of the production environment on GitHub."
  value       = local.otlp_endpoint
}

output "otlp_headers" {
  description = "Credentials of the OTLP gateway: the OTEL_EXPORTER_OTLP_HEADERS secret of the production environment on GitHub."
  value       = local.otlp_headers
  sensitive   = true
}

output "nightly_batch_dashboard_url" {
  description = "The nightly batch's dashboard in Grafana Cloud."
  value       = grafana_dashboard.nightly_batch.url
}
