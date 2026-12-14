export type SeededRandom = {
  readonly next: () => number;
  readonly integerBetween: (minimum: number, maximum: number) => number;
  readonly pick: <TValue>(values: ReadonlyArray<TValue>) => TValue;
  readonly identifier: (length: number) => string;
};

const identifierCharacters = [..."0123456789ABCDEFGHJKLMNPQRSTUVWXYZ"];

// cyrb53 then mulberry32: small, public-domain algorithms whose output never changes with a
// library upgrade, so a seed and a day give the same records forever.
const hashText = (text: string): number => {
  let first = 0xdeadbeef;
  let second = 0x41c6ce57;

  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    first = Math.imul(first ^ code, 2654435761);
    second = Math.imul(second ^ code, 1597334677);
  }

  first =
    Math.imul(first ^ (first >>> 16), 2246822507) ^
    Math.imul(second ^ (second >>> 13), 3266489909);
  second =
    Math.imul(second ^ (second >>> 16), 2246822507) ^
    Math.imul(first ^ (first >>> 13), 3266489909);

  return (second ^ first) >>> 0;
};

export const createSeededRandom = (seedText: string): SeededRandom => {
  let state = hashText(seedText);

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };

  const integerBetween = (minimum: number, maximum: number): number =>
    minimum + Math.floor(next() * (maximum - minimum + 1));

  const pick = <TValue>(values: ReadonlyArray<TValue>): TValue => {
    const value = values[integerBetween(0, values.length - 1)];

    if (value === undefined) {
      throw new Error("Cannot pick from an empty list.");
    }

    return value;
  };

  const identifier = (length: number): string =>
    Array.from({ length }, () => pick(identifierCharacters)).join("");

  return { next, integerBetween, pick, identifier };
};
