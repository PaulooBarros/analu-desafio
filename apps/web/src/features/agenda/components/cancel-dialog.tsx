"use client";

// Confirmação antes de cancelar uma consulta: é a única ação do menu ⋯ que não se desfaz.
// Segue o padrão "alert dialog" do W3C: role="alertdialog", e o foco começa na opção segura.
import type { Appointment } from "@analu/shared";
import * as Dialog from "@radix-ui/react-dialog";
import type { RefObject } from "react";
import { CLINIC_TIMEZONE } from "@/lib/clinic";
import { formatDayName, formatTime } from "../format";
import { localDateOf } from "../week";
import { dangerButton, secondaryButton } from "./styles";
import { useReturnFocus } from "./use-return-focus";

interface CancelDialogProps {
  appointment: Appointment;
  /** A pessoa confirmou o cancelamento. */
  onConfirm: () => void;
  onClose: () => void;
  /** Para onde o foco vai ao fechar, se o botão que abriu o modal saiu da tela. */
  fallbackFocusRef: RefObject<HTMLElement | null>;
}

export function CancelDialog({
  appointment,
  onConfirm,
  onClose,
  fallbackFocusRef,
}: CancelDialogProps) {
  const time = formatTime(appointment.startsAt, CLINIC_TIMEZONE);
  const day = formatDayName(localDateOf(appointment.startsAt, CLINIC_TIMEZONE));
  const focus = useReturnFocus(fallbackFocusRef);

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
          role="alertdialog"
          onOpenAutoFocus={focus.rememberOpener}
          onCloseAutoFocus={focus.returnFocus}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-6 shadow-xl"
        >
          <Dialog.Title className="text-lg font-semibold text-slate-900">
            Cancelar a consulta de {appointment.patientName} às {time}?
          </Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-slate-600">
            Consulta de {day}. Essa ação não pode ser desfeita.
          </Dialog.Description>

          {/* "Voltar" vem primeiro: o Radix foca o primeiro botão ao abrir, então um Enter apressado
              não cancela a consulta. */}
          <div className="mt-6 flex justify-end gap-2">
            <Dialog.Close asChild>
              <button type="button" className={secondaryButton}>
                Voltar
              </button>
            </Dialog.Close>
            <button type="button" onClick={onConfirm} className={dangerButton}>
              Cancelar consulta
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
