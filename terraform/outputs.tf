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
