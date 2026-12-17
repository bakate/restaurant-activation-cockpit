variable "project_name" {
  description = "Prefix of the resource names."
  type        = string
  default     = "restaurant-activation-cockpit"
}

variable "repository_url" {
  description = "Public Git repository that Render builds the API from."
  type        = string
  default     = "https://github.com/bakate/restaurant-activation-cockpit"
}

variable "repository_branch" {
  description = "Branch that Render builds and deploys on each push."
  type        = string
  default     = "main"
}

variable "neon_region" {
  description = "Neon region, close to the Render region."
  type        = string
  default     = "aws-eu-central-1"
}

variable "render_region" {
  description = "Render region, close to the Neon region."
  type        = string
  default     = "frankfurt"
}

variable "mistral_api_key" {
  description = "Mistral API key the drafts are written with (pay-as-you-go: left empty in production). Empty: the API drafts with its deterministic writer."
  type        = string
  default     = ""
  sensitive   = true
}

variable "grafana_stack_slug" {
  description = "Grafana Cloud stack slug, the one Grafana created at sign-up: its URL is https://<slug>.grafana.net."
  type        = string
  default     = "sunnyfrog905"
}

variable "grafana_region" {
  description = "Grafana Cloud region of the stack (AWS Paris). Changing it replaces the stack."
  type        = string
  default     = "aws-eu-west-3-0"
}

variable "alert_email" {
  description = "Where the nightly batch alerts are sent: the address of a member of the Grafana Cloud organization, which refuses any other. Set it in the environment (TF_VAR_alert_email), never in the repository."
  type        = string
  sensitive   = true
}
