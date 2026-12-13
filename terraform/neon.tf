resource "neon_project" "this" {
  name      = var.project_name
  region_id = var.neon_region

  # Known names, so that the postgresql provider can be configured from them.
  database_name = "neondb"
  database_user = "neondb_owner"

  # The free plan keeps at most 6 hours of restore history.
  history_retention_seconds = 21600
}

# The owner password stays out of the state: it only configures the postgresql provider.
ephemeral "neon_role" "owner" {
  project_id = neon_project.this.id
  branch_id  = neon_project.this.branch.id
  name       = neon_project.this.database_user

  lifecycle {
    postcondition {
      condition     = self.password != ""
      error_message = "Neon returned an empty password for the project owner."
    }
  }
}
