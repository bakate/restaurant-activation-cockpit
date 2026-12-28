import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const biomeBinary = createRequire(import.meta.url).resolve(
  "@biomejs/biome/bin/biome",
);
const configPath = (name: string) =>
  fileURLToPath(new URL(`../${name}`, import.meta.url));

type SourceFile = {
  readonly path: string;
  readonly code: string;
};

export function createSystemUnderTest() {
  return {
    lint({ path, code }: SourceFile): string {
      const project = mkdtempSync(join(tmpdir(), "biome-config-"));

      try {
        const app = join(project, "apps/api");
        const file = join(app, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, code);
        writeFileSync(
          join(project, "biome.json"),
          JSON.stringify({
            extends: [configPath("biome.json")],
            vcs: { enabled: false },
            linter: { rules: { preset: "none" } },
          }),
        );
        writeFileSync(
          join(app, "biome.json"),
          JSON.stringify({
            root: false,
            vcs: { enabled: false },
            extends: [
              configPath("biome.json"),
              configPath("architecture.json"),
            ],
          }),
        );

        const { stdout, stderr } = spawnSync(
          process.execPath,
          [biomeBinary, "lint", "--colors=off", "apps/api/src"],
          { cwd: project, encoding: "utf8" },
        );

        return `${stdout}${stderr}`;
      } finally {
        rmSync(project, { recursive: true, force: true });
      }
    },
  };
}
