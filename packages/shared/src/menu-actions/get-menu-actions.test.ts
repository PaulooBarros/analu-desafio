import { describe, expect, test } from "bun:test";
import type { AppointmentStatus } from "../types";
import { getMenuActions, type MenuActionId } from "./get-menu-actions";

// "Agora" fixo: qua 03/02/2027 09:00 em São Paulo (12:00 UTC).
const NOW = "2027-02-03T12:00:00Z";

const START = {
  past: "2027-02-03T11:30:00Z", // 30 min atrás
  now: "2027-02-03T12:00:00Z", // exatamente agora: conta como "já passou" (startsAt <= now)
  future: "2027-02-03T12:30:00Z", // daqui a 30 min
} as const;

type Moment = keyof typeof START;

// Motivos esperados (escritos à mão, não importados do código testado).
const CANCELLED = "Consulta cancelada";
const DONE = "Consulta já realizada";
const NO_SHOW = "Paciente não compareceu";
const ALREADY_CONFIRMED = "Consulta já confirmada";
const TIME_PASSED = "Horário já passou";
const NOT_YET = "Horário ainda não chegou";

/** null = ação habilitada; texto = desabilitada com esse motivo. */
type Expected = Record<MenuActionId, string | null>;

const ALL_ENABLED_BUT_CONFIRM_PASSED: Expected = {
  confirm: TIME_PASSED,
  reschedule: null,
  cancel: null,
  mark_done: null,
  mark_no_show: null,
};

const CASES: { status: AppointmentStatus; moment: Moment; expected: Expected }[] = [
  // pendente
  {
    status: "pending",
    moment: "future",
    expected: {
      confirm: null,
      reschedule: null,
      cancel: null,
      mark_done: NOT_YET,
      mark_no_show: NOT_YET,
    },
  },
  { status: "pending", moment: "now", expected: ALL_ENABLED_BUT_CONFIRM_PASSED },
  { status: "pending", moment: "past", expected: ALL_ENABLED_BUT_CONFIRM_PASSED },
  // confirmada
  {
    status: "confirmed",
    moment: "future",
    expected: {
      confirm: ALREADY_CONFIRMED,
      reschedule: null,
      cancel: null,
      mark_done: NOT_YET,
      mark_no_show: NOT_YET,
    },
  },
  ...(["now", "past"] as const).map((moment) => ({
    status: "confirmed" as const,
    moment,
    expected: {
      confirm: ALREADY_CONFIRMED,
      reschedule: null,
      cancel: null,
      mark_done: null,
      mark_no_show: null,
    },
  })),
  // realizada: tudo desabilitado
  ...(["future", "now", "past"] as const).map((moment) => ({
    status: "done" as const,
    moment,
    expected: {
      confirm: DONE,
      reschedule: DONE,
      cancel: DONE,
      mark_done: DONE,
      mark_no_show: DONE,
    },
  })),
  // cancelada: tudo desabilitado
  ...(["future", "now", "past"] as const).map((moment) => ({
    status: "cancelled" as const,
    moment,
    expected: {
      confirm: CANCELLED,
      reschedule: CANCELLED,
      cancel: CANCELLED,
      mark_done: CANCELLED,
      mark_no_show: CANCELLED,
    },
  })),
  // não compareceu: ainda dá para remarcar ou cancelar
  ...(["future", "now", "past"] as const).map((moment) => ({
    status: "no_show" as const,
    moment,
    expected: {
      confirm: NO_SHOW,
      reschedule: null,
      cancel: null,
      mark_done: NO_SHOW,
      mark_no_show: NO_SHOW,
    },
  })),
];

describe("getMenuActions — todas as combinações de status × momento", () => {
  test("a tabela cobre os 5 status × 3 momentos", () => {
    expect(CASES).toHaveLength(15);
  });

  test.each(CASES)("$status com horário $moment", ({ status, moment, expected }) => {
    const actions = getMenuActions({ status, startsAt: START[moment] }, NOW);

    const reasons = Object.fromEntries(
      actions.map((action) => [action.id, action.reasonIfDisabled]),
    );
    expect(reasons).toEqual(expected);
  });
});

describe("getMenuActions — formato", () => {
  test("sempre devolve as 5 ações, na mesma ordem e com os rótulos da interface", () => {
    const actions = getMenuActions({ status: "cancelled", startsAt: START.past }, NOW);

    expect(actions.map(({ id, label }) => [id, label])).toEqual([
      ["confirm", "Confirmar"],
      ["reschedule", "Remarcar"],
      ["cancel", "Cancelar"],
      ["mark_done", "Marcar como realizada"],
      ["mark_no_show", "Marcar como não compareceu"],
    ]);
  });

  test("disabled é true exatamente quando há motivo", () => {
    const actions = getMenuActions({ status: "pending", startsAt: START.future }, NOW);

    expect(actions.map(({ id, disabled }) => [id, disabled])).toEqual([
      ["confirm", false],
      ["reschedule", false],
      ["cancel", false],
      ["mark_done", true],
      ["mark_no_show", true],
    ]);
  });

  test("compara instantes, não textos: 09:00-03:00 é o mesmo instante que 12:00Z", () => {
    const actions = getMenuActions(
      { status: "pending", startsAt: "2027-02-03T09:00:00-03:00" },
      NOW,
    );

    expect(actions.find((action) => action.id === "confirm")?.reasonIfDisabled).toBe(TIME_PASSED);
  });

  test("lança erro quando o horário não é um instante ISO válido", () => {
    expect(() => getMenuActions({ status: "pending", startsAt: "amanhã" }, NOW)).toThrow(
      "instante inválido",
    );
  });
});
