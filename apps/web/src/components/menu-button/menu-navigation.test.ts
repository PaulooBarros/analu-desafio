import { describe, expect, test } from "vitest";
import { findEnabledIndex, firstEnabledIndex, lastEnabledIndex } from "./menu-navigation";

// true = desabilitado. Só os itens 1 e 3 estão habilitados.
const DISABLED = [true, false, true, false, true];

describe("firstEnabledIndex / lastEnabledIndex", () => {
  test("pulam os desabilitados das pontas", () => {
    expect(firstEnabledIndex(DISABLED)).toBe(1);
    expect(lastEnabledIndex(DISABLED)).toBe(3);
  });

  test("todos desabilitados (ou lista vazia): null", () => {
    expect(firstEnabledIndex([true, true])).toBeNull();
    expect(lastEnabledIndex([true, true])).toBeNull();
    expect(firstEnabledIndex([])).toBeNull();
  });
});

describe("findEnabledIndex", () => {
  test("para baixo: pula os desabilitados", () => {
    expect(findEnabledIndex(DISABLED, 1, 1)).toBe(3);
  });

  test("para baixo no fim: volta ao começo, pulando os desabilitados", () => {
    expect(findEnabledIndex(DISABLED, 3, 1)).toBe(1);
  });

  test("para cima: pula os desabilitados", () => {
    expect(findEnabledIndex(DISABLED, 3, -1)).toBe(1);
  });

  test("para cima no começo: volta ao fim, pulando os desabilitados", () => {
    expect(findEnabledIndex(DISABLED, 1, -1)).toBe(3);
  });

  test("um só habilitado: fica nele", () => {
    expect(findEnabledIndex([true, false, true], 1, 1)).toBe(1);
    expect(findEnabledIndex([true, false, true], 1, -1)).toBe(1);
  });

  test("nenhum habilitado: null", () => {
    expect(findEnabledIndex([true, true, true], 0, 1)).toBeNull();
  });
});
