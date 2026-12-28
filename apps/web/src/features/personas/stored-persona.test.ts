import { afterEach, describe, expect, it, vi } from "vitest";

import { readStoredPersonaId, storePersonaId } from "./stored-persona";

const storageOf = (entries: Map<string, string>) => ({
  getItem: (key: string) => entries.get(key) ?? null,
  setItem: (key: string, value: string) => {
    entries.set(key, value);
  },
  removeItem: (key: string) => {
    entries.delete(key);
  },
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Picked persona", () => {
  it("Given a picked persona, when the page reloads, then its id is remembered, and only its id", () => {
    const entries = new Map<string, string>();
    vi.stubGlobal("localStorage", storageOf(entries));

    storePersonaId("account-manager-12");

    expect(readStoredPersonaId()).toBe("account-manager-12");
    expect([...entries.values()]).toEqual(["account-manager-12"]);
  });

  it("Given a visitor who switched persona, when the page reloads, then no persona is remembered", () => {
    vi.stubGlobal("localStorage", storageOf(new Map()));
    storePersonaId("account-manager-12");

    storePersonaId(undefined);

    expect(readStoredPersonaId()).toBeUndefined();
  });

  it("Given a browser that blocks storage, when the page loads, then no persona is remembered and nothing breaks", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    });

    expect(() => storePersonaId("account-manager-12")).not.toThrow();
    expect(readStoredPersonaId()).toBeUndefined();
  });
});
