module.exports = {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-enum": [
      2,
      "always",
      [
        "api",
        "cockpit",
        "analytics",
        "ingestion",
        "simulation",
        "reverse-etl",
        "drafts",
        "terraform",
        "tooling",
        "deps",
      ],
    ],
  },
};
