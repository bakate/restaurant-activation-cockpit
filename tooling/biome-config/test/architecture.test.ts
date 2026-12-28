import { describe, expect, it } from "vitest";

import { createSystemUnderTest } from "./create-system-under-test";

const accepted = "Checked 1 file";
const refused = "Found 1 error.";

const domainFile = "src/modules/todos/domain/todo.ts";
const applicationFile =
  "src/modules/todos/application/use-cases/create-todo.use-case.ts";
const infrastructureFile =
  "src/modules/todos/infrastructure/persistence/todo.repository.ts";
const presentationFile =
  "src/modules/todos/presentation/http/todos.controller.ts";
const testFile = "src/modules/todos/application/todos.test.ts";

const webDomainFile = "src/features/todos/domain/todo.ts";
const webMachineFile =
  "src/features/todos/application/machines/todo-list.machine.ts";
const webGatewayFile =
  "src/features/todos/infrastructure/http/todo-http-gateway.ts";

const webViewFile = "src/features/todos/todo-list.tsx";

const importing = (source: string) => `import { x } from "${source}";\nx();\n`;

describe("Architecture rules: refused code", () => {
  it.each([
    [domainFile, "#src/modules/todos/application/ports/x", "ADR 0002"],
    [domainFile, "#src/modules/todos/infrastructure/x", "ADR 0002"],
    [domainFile, "#src/shared/presentation/x", "ADR 0002"],
    [domainFile, "@nestjs/common", "ADR 0002"],
    [domainFile, "drizzle-orm", "ADR 0002"],
    [domainFile, "node:crypto", "ADR 0002"],
    [applicationFile, "#src/modules/todos/infrastructure/x", "ADR 0002"],
    [applicationFile, "#src/modules/todos/presentation/x", "ADR 0002"],
    [applicationFile, "@nestjs/common", "ADR 0002"],
    [applicationFile, "drizzle-orm/pg-core", "ADR 0002"],
    [infrastructureFile, "#src/modules/todos/presentation/x", "ADR 0002"],
    [presentationFile, "#src/modules/todos/infrastructure/x", "ADR 0002"],
    [presentationFile, "drizzle-orm", "ADR 0002"],
    ["src/shared/result.ts", "#src/modules/todos/domain/todo", "ADR 0013"],
    [domainFile, "#src/modules/billing/domain/invoice", "ADR 0013"],
    [domainFile, "../todo", "ADR 0004"],
    [webDomainFile, "react", "ADR 0002"],
    [webDomainFile, "xstate", "ADR 0002"],
    [webDomainFile, "#src/features/todos/application/ports/x", "ADR 0002"],
    [webMachineFile, "react", "ADR 0002"],
    [webMachineFile, "@xstate/react", "ADR 0002"],
    [webMachineFile, "@mantine/core", "ADR 0002"],
    [webMachineFile, "#src/features/todos/infrastructure/x", "ADR 0002"],
    [webGatewayFile, "#src/features/billing/domain/invoice", "ADR 0013"],
  ])(
    "Given %s, when it imports %s, then it is refused with %s",
    (path, source, adr) => {
      const report = createSystemUnderTest().lint({
        path,
        code: importing(source),
      });

      expect(report).toContain(adr);
      expect(report).toContain(refused);
    },
  );

  it.each([
    [domainFile, "throw new Error();", "ADR 0003"],
    [applicationFile, "throw new Error();", "ADR 0003"],
    [domainFile, "export const now = new Date();", "Clock"],
    [applicationFile, "export const now = Date.now();", "Clock"],
    [applicationFile, "export const id = crypto.randomUUID();", "IdGenerator"],
    [
      infrastructureFile,
      "async function save(): Promise<void> {}\nsave();",
      "noFloatingPromises",
    ],
    [presentationFile, "export const x = {} as Todo;", "ADR 0005"],
    [presentationFile, "export const x = <Todo>{};", "ADR 0005"],
    [webMachineFile, 'export const x = { a: "b" } as Todo;', "ADR 0005"],
    [webGatewayFile, "export const x = {} as Todo;", "ADR 0005"],
    [
      webViewFile,
      "const ready = true;\nexport const x = <p>{ready && <b />}</p>;",
      "ternary",
    ],
    [
      webViewFile,
      "const ready = true;\nexport const x = <>{ready && <b />}</>;",
      "ternary",
    ],
    [
      webViewFile,
      "const ready = true;\nexport const x = <p>{(ready && <b />)}</p>;",
      "ternary",
    ],
    [webViewFile, "export const x = date.toLocaleString();", "Intl"],
    [webViewFile, 'export const x = date.toLocaleString("en");', "Intl"],
    [webViewFile, "export const x = date?.toLocaleDateString();", "Intl"],
    [webViewFile, "export const x = date.toLocaleTimeString();", "Intl"],
    [testFile, 'it("creates a todo", () => {});', "ADR 0011"],
    [testFile, 'it("creates a todo", () => {}, 500);', "ADR 0011"],
    [testFile, 'it.each([1])("creates %s", () => {});', "ADR 0011"],
    [testFile, 'test("creates a todo", async () => {});', "ADR 0011"],
  ])(
    "Given %s, when it contains `%s`, then it is refused with %s",
    (path, code, message) => {
      const report = createSystemUnderTest().lint({ path, code: `${code}\n` });

      expect(report).toContain(message);
      expect(report).toContain(refused);
    },
  );
});

describe("Architecture rules: accepted code", () => {
  it.each([
    [domainFile, "zod"],
    [domainFile, "./todo-title"],
    [domainFile, "#src/shared/result"],
    [applicationFile, "#src/modules/todos/domain/todo"],
    [applicationFile, "#src/shared/application/ports/clock"],
    [infrastructureFile, "#src/modules/todos/application/ports/x"],
    [infrastructureFile, "drizzle-orm"],
    [presentationFile, "#src/modules/todos/application/use-cases/x"],
    [presentationFile, "@nestjs/common"],
    [webDomainFile, "zod"],
    [webMachineFile, "xstate"],
    [webMachineFile, "#src/features/todos/domain/todo"],
    [webGatewayFile, "#src/generated/api/types.gen"],
    [
      "src/features/todos/use-todo-list-machine.ts",
      "#src/features/todos/infrastructure/http/todo-http-gateway",
    ],
    [
      "src/modules/todos/todos.module.ts",
      "#src/modules/billing/infrastructure/x",
    ],
    [
      "src/shared/infrastructure/database/schema.ts",
      "#src/modules/todos/infrastructure/persistence/todo.table",
    ],
  ])("Given %s, when it imports %s, then it is accepted", (path, source) => {
    const report = createSystemUnderTest().lint({
      path,
      code: importing(source),
    });

    expect(report).toContain(accepted);
    expect(report).not.toContain("Found");
  });

  it.each([
    [domainFile, "export const copy = new Date(0);"],
    [
      "src/shared/formatters.ts",
      "export const x = new Intl.DateTimeFormat().format(0);",
    ],
    [infrastructureFile, "throw new Error();"],
    [webViewFile, "export const x = <p>{ready ? <b /> : null}</p>;"],
    [webViewFile, "export const x = <p>{ready && open ? <b /> : null}</p>;"],
    [webViewFile, "export const x = <input disabled={ready && open} />;"],
    [webMachineFile, "export const x = {} as Todo;"],
    [presentationFile, 'export const x = { a: "b" } as const;'],
    [
      presentationFile,
      'export const x = { a: "b" } as const satisfies Record<string, string>;',
    ],
    [testFile, 'it("Given a, when b, then c", () => {});'],
    [testFile, 'it.each([1])("Given %s, when b, then c", () => {});'],
  ])("Given %s, when it contains `%s`, then it is accepted", (path, code) => {
    const report = createSystemUnderTest().lint({ path, code: `${code}\n` });

    expect(report).toContain(accepted);
    expect(report).not.toContain("Found");
  });
});
