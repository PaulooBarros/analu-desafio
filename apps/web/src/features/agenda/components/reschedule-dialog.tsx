"use client";

// Modal de remarcar: escolhe a nova data e hora da consulta, no fuso da clínica.
// O Radix Dialog cuida do que um modal acessível precisa: role="dialog" com título e descrição,
// foco preso dentro dele, Esc fecha e o resto da página fica inerte para o leitor de tela.
import type { Appointment } from "@analu/shared";
import * as Dialog from "@radix-ui/react-dialog";
import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { CLINIC_TIMEZONE } from "@/lib/clinic";
import { formatDayName, formatTime } from "../format";
import { parseReschedule } from "../reschedule";
import { localDateOf } from "../week";
import { fieldControl, fieldLabel, primaryButton, secondaryButton } from "./styles";

interface RescheduleDialogProps {
  appointment: Appointment;
  /** O "agora" (instante ISO), para recusar horário que já passou. */
  now: string;
  /** A remarcação foi enviada e a resposta ainda não chegou. */
  pending: boolean;
  /** Motivo da recusa do servidor (ex.: "horário já ocupado"), ou null. */
  error: string | null;
  /** Chamado com o novo início, já validado e em UTC. */
  onSubmit: (startsAt: string) => void;
  onClose: () => void;
  /** Para onde o foco vai ao fechar, se o botão que abriu o modal saiu da tela. */
  fallbackFocusRef: RefObject<HTMLElement | null>;
}

export function RescheduleDialog({
  appointment,
  now,
  pending,
  error,
  onSubmit,
  onClose,
  fallbackFocusRef,
}: RescheduleDialogProps) {
  const currentDate = localDateOf(appointment.startsAt, CLINIC_TIMEZONE);
  const currentTime = formatTime(appointment.startsAt, CLINIC_TIMEZONE);
  // Os campos começam com o horário atual: quase sempre se muda só a hora ou só o dia.
  const [date, setDate] = useState(currentDate);
  const [time, setTime] = useState(currentTime);
  const [validationError, setValidationError] = useState<string | null>(null);
  const dateId = useId();
  const timeId = useId();

  // Quem tinha o foco quando o modal abriu: o botão ⋯ da consulta. O Radix só devolve o foco
  // ao Dialog.Trigger, e aqui quem abre o modal é um item do menu; então guardamos e devolvemos.
  const openerRef = useRef<HTMLElement | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = parseReschedule(
      { date, time },
      { now, zone: CLINIC_TIMEZONE, currentStartsAt: appointment.startsAt },
    );
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    setValidationError(null);
    onSubmit(result.startsAt);
  }

  // O erro dos campos vem antes: é o que a pessoa acabou de fazer.
  const message = validationError ?? (error ? `Não foi possível remarcar: ${error}.` : null);

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-900/40" />
        <Dialog.Content
          onOpenAutoFocus={() => {
            openerRef.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault(); // sem isso, o Radix tentaria focar o Trigger, que não existe
            // Se a consulta mudou de dia, o ⋯ dela saiu da lista junto com ela (isConnected = false).
            const opener = openerRef.current;
            if (opener?.isConnected) opener.focus();
            else fallbackFocusRef.current?.focus();
          }}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-6 shadow-xl"
        >
          <Dialog.Title className="text-lg font-semibold text-slate-900">
            Remarcar consulta de {appointment.patientName}
          </Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-slate-600">
            Horário atual: {formatDayName(currentDate)}, às {currentTime} (fuso da clínica, São
            Paulo).
          </Dialog.Description>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={dateId} className={fieldLabel}>
                  Nova data
                </label>
                <input
                  id={dateId}
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className={fieldControl}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={timeId} className={fieldLabel}>
                  Novo horário
                </label>
                <input
                  id={timeId}
                  type="time"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                  className={fieldControl}
                />
              </div>
            </div>

            {message && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
              >
                {message}
              </p>
            )}

            <div className="flex justify-end gap-2">
              {/* "Voltar" e não "Cancelar": aqui "cancelar" seria confundido com cancelar a consulta. */}
              <Dialog.Close asChild>
                <button type="button" className={secondaryButton}>
                  Voltar
                </button>
              </Dialog.Close>
              <button type="submit" disabled={pending} className={primaryButton}>
                {pending ? "Remarcando…" : "Remarcar"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
