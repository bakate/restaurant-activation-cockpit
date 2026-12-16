import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const sourceRoot = join(import.meta.dirname, "../..");

const componentFiles = (directory: string): Array<string> =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "generated" ? [] : componentFiles(path);
    }
    // Tests write fixtures, not copy a visitor reads.
    return entry.name.endsWith(".tsx") && !entry.name.endsWith(".test.tsx")
      ? [path]
      : [];
  });

// Words between two tags, and words in the props a visitor reads or hears. The ">" of an arrow
// ("=> Promise<unknown>") closes no tag.
const visibleCopyPatterns = [
  /(?<!=)>\s*([^<>{}();=]*\p{L}{2,}[^<>{}();=]*?)\s*</gu,
  /\b(?:title|label|placeholder|aria-label|alt)="([^"]*\p{L}[^"]*)"/gu,
];

const hardCodedCopyOf = (source: string): Array<string> =>
  visibleCopyPatterns.flatMap((pattern) =>
    [...source.matchAll(pattern)].map(([, copy = ""]) => copy.trim()),
  );

describe("Copy", () => {
  it("Given the components, when their visible copy is read, then every word comes from a catalog (ADR 0006)", () => {
    const hardCodedCopy = componentFiles(sourceRoot).flatMap((file) =>
      hardCodedCopyOf(readFileSync(file, "utf8")).map(
        (copy) => `${relative(sourceRoot, file)}: ${copy}`,
      ),
    );

    expect(hardCodedCopy).toEqual([]);
  });

  it("Given copy written in a component, when scanned, then it is found", () => {
    expect(
      hardCodedCopyOf(
        '<Text c="dimmed">Switch persona</Text><Input placeholder="Search" />',
      ),
    ).toEqual(["Switch persona", "Search"]);
  });

  it("Given a prop typed as a function returning a generic, when scanned, then it is not copy", () => {
    expect(
      hardCodedCopyOf("readonly onRecorded: () => Promise<unknown>;"),
    ).toEqual([]);
  });
});
