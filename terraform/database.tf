# The API connects with its own role, which owns only its own database.
# Its password is a regular value: Render needs it in DATABASE_URL, and Render stores
# environment variables in the state anyway. HCP Terraform encrypts the state at rest.
resource "random_password" "api" {
  length  = 32
  special = false
}

resource "postgresql_role" "api" {
  name     = "restaurant_activation_cockpit"
  login    = true
  password = random_password.api.result
}

resource "postgresql_database" "api" {
  name  = "restaurant_activation_cockpit"
  owner = postgresql_role.api.name
}

locals {
  database_url = format(
    "postgres://%s:%s@%s/%s?sslmode=verify-full",
    postgresql_role.api.name,
    random_password.api.result,
    neon_project.this.primary_compute.host,
    postgresql_database.api.name,
  )
}
