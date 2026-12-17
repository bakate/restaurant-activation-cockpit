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
