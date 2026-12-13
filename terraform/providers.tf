# Credentials come from the environment, never from the code:
# NEON_API_KEY, RENDER_API_KEY and RENDER_OWNER_ID.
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
