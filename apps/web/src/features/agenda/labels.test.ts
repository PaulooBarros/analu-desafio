import { describe, expect, test } from "vitest";
import { STATUS_FILTER_OPTIONS } from "./labels";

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
