import { describe, expect, test } from "vitest";
import { STATUS_FILTER_OPTIONS, isStatusFilter } from "./labels";

describe("isStatusFilter", () => {
  test("aceita 'all' e os status das consultas", () => {
    expect(isStatusFilter("all")).toBe(true);
    expect(isStatusFilter("pending")).toBe(true);
    expect(isStatusFilter("no_show")).toBe(true);
  });

  test("recusa qualquer outro texto", () => {
    expect(isStatusFilter("cancelada")).toBe(false);
    expect(isStatusFilter("")).toBe(false);
  });
});

describe("STATUS_FILTER_OPTIONS", () => {
  test("tem as opções do enunciado, na ordem", () => {
    expect(STATUS_FILTER_OPTIONS.map((option) => option.label)).toEqual([
      "Todos",
      "Aguardando confirmação",
      "Confirmadas",
      "Realizadas",
      "Canceladas",
      "Não compareceu",
    ]);
  });
});
