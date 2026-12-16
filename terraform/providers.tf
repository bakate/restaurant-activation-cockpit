# Credentials come from the environment, never from the code:
# NEON_API_KEY, RENDER_API_KEY, RENDER_OWNER_ID and GRAFANA_CLOUD_ACCESS_POLICY_TOKEN.
provider "neon" {}

provider "render" {}

# Connects to Neon as the project owner to create the application role and database.
# The owner password is ephemeral: Terraform reads it at each run and never stores it in the state.
provider "postgresql" {
  host      = neon_project.this.primary_compute.host
  port      = 5432
  database  = neon_project.this.database_name
  username  = neon_project.this.database_user
  password  = ephemeral.neon_role.owner.password
  sslmode   = "require"
  superuser = false
}

# Grafana Cloud's API: the stack, its access policies and service accounts.
provider "grafana" {
  alias = "cloud"
}

# The stack's own API, with the service account's token: dashboards, folders and alerting.
provider "grafana" {
  alias = "stack"
  url   = grafana_cloud_stack.this.url
  auth  = grafana_cloud_stack_service_account_token.terraform.key
}
