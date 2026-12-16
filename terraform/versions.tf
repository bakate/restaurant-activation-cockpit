terraform {
  # Ephemeral resources (the Neon owner password) need Terraform 1.10 or later.
  required_version = ">= 1.10"

  # The state lives in HCP Terraform (free plan: encrypted, versioned, locked).
  # The workspace runs in local execution mode: plan and apply run on this machine.
  cloud {
    organization = "teranga_pulse"

    workspaces {
      name = "restaurant-activation-cockpit"
    }
  }

  required_providers {
    grafana = {
      source  = "grafana/grafana"
      version = "~> 5.3"
    }

    neon = {
      source = "neondatabase/neon"
      # Beta provider: Terraform installs a pre-release only when it is pinned exactly.
      version = "0.19.0-beta.5"
    }

    postgresql = {
      source  = "cyrilgdn/postgresql"
      version = "~> 1.27"
    }

    random = {
      source  = "hashicorp/random"
      version = "~> 3.7"
    }

    render = {
      source  = "render-oss/render"
      version = "~> 1.9"
    }
  }
}
