import { describe, expect, test } from "vitest";
import { findTypeaheadIndex } from "./typeahead";

const LABELS = [
  "Todos", // 0
  "Aguardando confirmação", // 1
  "Confirmadas", // 2
  "Realizadas", // 3
  "Canceladas", // 4
  "Não compareceu", // 5
];

describe("findTypeaheadIndex", () => {
  test("acha a primeira opção que começa com o texto digitado", () => {
    expect(findTypeaheadIndex(LABELS, "c", 0)).toBe(2);
    expect(findTypeaheadIndex(LABELS, "r", 0)).toBe(3);
  });

  test("procura a partir de startIndex e dá a volta no fim da lista", () => {
    expect(findTypeaheadIndex(LABELS, "c", 3)).toBe(4);
    expect(findTypeaheadIndex(LABELS, "c", 5)).toBe(2);
    expect(findTypeaheadIndex(LABELS, "t", 6)).toBe(0);
  });

  test("várias letras digitadas em sequência formam um texto só", () => {
    expect(findTypeaheadIndex(LABELS, "ca", 0)).toBe(4);
    expect(findTypeaheadIndex(LABELS, "con", 0)).toBe(2);
  });

  test("a mesma letra repetida passa pelas opções que começam com ela", () => {
    // Ninguém começa com "cc": vale a primeira opção com "c" depois da atual.
    expect(findTypeaheadIndex(LABELS, "cc", 3)).toBe(4);
    expect(findTypeaheadIndex(LABELS, "ccc", 5)).toBe(2);
  });

  test("ignora acento e caixa", () => {
    expect(findTypeaheadIndex(LABELS, "NAO", 0)).toBe(5);
  });

  test("sem opção que combine, devolve -1", () => {
    expect(findTypeaheadIndex(LABELS, "x", 0)).toBe(-1);
    expect(findTypeaheadIndex(LABELS, "cx", 0)).toBe(-1);
    expect(findTypeaheadIndex([], "a", 0)).toBe(-1);
  });
});
