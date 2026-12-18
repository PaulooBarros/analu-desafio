import { describe, expect, test } from "vitest";
import { normalizeText } from "./text";

describe("normalizeText", () => {
  test("ignora acento, caixa e espaços nas pontas", () => {
    expect(normalizeText("João")).toBe("joao");
    expect(normalizeText("  CONCEIÇÃO ")).toBe("conceicao");
  });
});
