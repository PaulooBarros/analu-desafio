// API fake da agenda: guarda as consultas em memória (no navegador) e responde como um servidor,
// com latência e falhas sorteadas. Serve para avaliar o front sem subir a API real.
//
// Cada createFakeApi() tem os próprios dados: testes ficam isolados, e cada aba do navegador
// tem a sua agenda. A interface é a mesma que a API real vai implementar (etapa I1).
import {
  getMenuActions,
  type Appointment,
  type AppointmentStatus,
  type MenuActionId,
  type Service,
} from "@analu/shared";
import { DateTime } from "luxon";
import { CLINIC_TIMEZONE } from "../clinic";
import { SERVICES, generateFakeData, type ProfessionalSummary } from "./fake-data";
import type { Random } from "./random";

/** Erro devolvido pela API fake: falha simulada de rede ou regra que recusou a operação. */
export class FakeApiError extends Error {
  override name = "FakeApiError";
}

export interface FakeApiOptions {
  /** Seed dos dados fictícios. Mesma seed = mesmas consultas. */
  seed?: number;
  /** De onde vem o "agora" (regras do menu e datas dos dados). Padrão: relógio do navegador. */
  now?: () => string;
  /** Espera antes de cada resposta, sorteada entre min e max (ms). Padrão: 200–800. */
  latency?: { min: number; max: number };
  /** Chance de cada chamada falhar, de 0 a 1. Padrão: NEXT_PUBLIC_FAKE_API_FAILURE_RATE ou 0,15. */
  failureRate?: number;
  /** Sorteio da latência e das falhas. Padrão: Math.random (os testes passam um fixo). */
  random?: Random;
}

/** Mudanças de status que o menu ⋯ oferece (voltar para "pendente" não é uma delas). */
export type StatusChange = Exclude<AppointmentStatus, "pending">;

/** Qual ação do menu cada mudança de status representa (para reaproveitar as regras do menu). */
const ACTION_FOR_STATUS = {
  confirmed: "confirm",
  done: "mark_done",
  no_show: "mark_no_show",
  cancelled: "cancel",
} as const satisfies Record<StatusChange, MenuActionId>;

const DEFAULT_SEED = 2027;
const DEFAULT_FAILURE_RATE = 0.15;

export type FakeApi = ReturnType<typeof createFakeApi>;

export function createFakeApi(options: FakeApiOptions = {}) {
  const now = options.now ?? (() => DateTime.now().toISO());
  const latency = options.latency ?? { min: 200, max: 800 };
  const failureRate = options.failureRate ?? failureRateFromEnv();
  const random = options.random ?? Math.random;

  // Os dados em memória. Só as funções abaixo mexem neles.
  const data = generateFakeData({ seed: options.seed ?? DEFAULT_SEED, now: now() });
  let appointments = data.appointments;

  /** Simula a ida ao servidor: espera a latência e, às vezes, falha. Antes de ler ou gravar. */
  async function simulateNetwork() {
    const delay = latency.min + random() * (latency.max - latency.min);
    await new Promise((resolve) => setTimeout(resolve, delay));
    if (random() < failureRate) {
      throw new FakeApiError("Falha simulada de comunicação com o servidor");
    }
  }

  function findOrFail(id: string): Appointment {
    const appointment = appointments.find((a) => a.id === id);
    if (!appointment) throw new FakeApiError("Consulta não encontrada");
    return appointment;
  }

  /** Recusa a operação se a ação correspondente estiver desabilitada no menu ⋯. */
  function assertActionAllowed(appointment: Appointment, actionId: MenuActionId) {
    const action = getMenuActions(appointment, now()).find((a) => a.id === actionId);
    if (action && action.disabled) throw new FakeApiError(action.reasonIfDisabled);
  }

  function save(updated: Appointment): Appointment {
    appointments = appointments.map((a) => (a.id === updated.id ? updated : a));
    return { ...updated };
  }

  return {
    async listProfessionals(): Promise<ProfessionalSummary[]> {
      await simulateNetwork();
      return data.professionals.map((professional) => ({ ...professional }));
    },

    async listServices(): Promise<Service[]> {
      await simulateNetwork();
      return SERVICES.map((service) => ({ ...service }));
    },

    /** Consultas que começam na semana de `weekStart` (segunda, "YYYY-MM-DD", fuso da clínica). */
    async listAppointments(filter: {
      weekStart: string;
      professionalId?: string;
    }): Promise<Appointment[]> {
      await simulateNetwork();
      const from = DateTime.fromISO(filter.weekStart, { zone: CLINIC_TIMEZONE }).toMillis();
      const to = DateTime.fromISO(filter.weekStart, { zone: CLINIC_TIMEZONE })
        .plus({ weeks: 1 })
        .toMillis();

      return (
        appointments
          .filter((a) => {
            const start = toMillis(a.startsAt);
            const inWeek = start >= from && start < to;
            const ofProfessional =
              filter.professionalId === undefined || a.professionalId === filter.professionalId;
            return inWeek && ofProfessional;
          })
          .sort((a, b) => toMillis(a.startsAt) - toMillis(b.startsAt))
          // Cópias: quem recebe pode mexer à vontade sem alterar os dados da "API".
          .map((a) => ({ ...a }))
      );
    },

    async updateStatus(id: string, status: StatusChange): Promise<Appointment> {
      await simulateNetwork();
      const appointment = findOrFail(id);
      assertActionAllowed(appointment, ACTION_FOR_STATUS[status]);
      return save({ ...appointment, status });
    },

    /** Move a consulta mantendo a duração. Volta para pendente: o novo horário precisa ser confirmado. */
    async reschedule(id: string, startsAt: string): Promise<Appointment> {
      await simulateNetwork();
      const appointment = findOrFail(id);
      assertActionAllowed(appointment, "reschedule");

      const durationMs = toMillis(appointment.endsAt) - toMillis(appointment.startsAt);
      const start = parseInstant(startsAt);
      const end = start.plus({ milliseconds: durationMs });

      const conflict = appointments.some(
        (other) =>
          other.id !== id &&
          other.professionalId === appointment.professionalId &&
          other.status !== "cancelled" &&
          // Intervalos semiabertos [início, fim): encostar não é sobrepor.
          start.toMillis() < toMillis(other.endsAt) &&
          toMillis(other.startsAt) < end.toMillis(),
      );
      if (conflict) throw new FakeApiError("horário já ocupado");

      return save({
        ...appointment,
        startsAt: start.toUTC().toISO(),
        endsAt: end.toUTC().toISO(),
        status: "pending",
      });
    },
  };
}

function parseInstant(iso: string): DateTime<true> {
  const instant = DateTime.fromISO(iso);
  if (!instant.isValid) throw new FakeApiError(`instante inválido: ${iso}`);
  return instant;
}

function toMillis(iso: string): number {
  return parseInstant(iso).toMillis();
}

/** Taxa de falha da variável de ambiente (ex.: 0 nos testes e2e), ou o padrão de 15%. */
function failureRateFromEnv(): number {
  const fromEnv = Number(process.env.NEXT_PUBLIC_FAKE_API_FAILURE_RATE);
  return process.env.NEXT_PUBLIC_FAKE_API_FAILURE_RATE !== undefined && !Number.isNaN(fromEnv)
    ? fromEnv
    : DEFAULT_FAILURE_RATE;
}
