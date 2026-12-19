import { describe, expect, test } from "vitest";
import { STATUS_FILTER_OPTIONS, statusChangeFailure, statusChangeLeftList } from "./labels";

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

describe("statusChangeFailure", () => {
  test.each([
    ["confirmed", "Não foi possível confirmar a consulta de Ana Rocha. A mudança foi desfeita."],
    ["cancelled", "Não foi possível cancelar a consulta de Ana Rocha. A mudança foi desfeita."],
    [
      "done",
      "Não foi possível marcar a consulta de Ana Rocha como realizada. A mudança foi desfeita.",
    ],
    ["no_show", "Não foi possível registrar a falta de Ana Rocha. A mudança foi desfeita."],
  ] as const)("%s: diz o que falhou, com quem, e que a tela voltou ao que era", (status, text) => {
    expect(statusChangeFailure("Ana Rocha", status)).toBe(text);
  });
});

describe("statusChangeLeftList", () => {
  const LEFT = "A consulta saiu da lista por causa do filtro de status.";

  test.each([
    ["confirmed", `Consulta de Ana Rocha confirmada. ${LEFT}`],
    ["cancelled", `Consulta de Ana Rocha cancelada. ${LEFT}`],
    ["done", `Consulta de Ana Rocha marcada como realizada. ${LEFT}`],
    ["no_show", `Falta de Ana Rocha registrada. ${LEFT}`],
  ] as const)("%s: diz o que mudou, com quem, e por que a consulta sumiu", (status, text) => {
    expect(statusChangeLeftList("Ana Rocha", status)).toBe(text);
  });
});
