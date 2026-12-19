// Devolve o foco a quem abriu um modal (o botão ⋯ da consulta) quando ele fecha.
// O Radix Dialog só devolve o foco ao Dialog.Trigger, e aqui quem abre os modais é um item do
// menu ⋯; então guardamos quem tinha o foco na abertura e devolvemos no fechamento.
import { useRef, type RefObject } from "react";

export function useReturnFocus(fallbackFocusRef: RefObject<HTMLElement | null>) {
  const openerRef = useRef<HTMLElement | null>(null);

  return {
    /** Para o onOpenAutoFocus do Dialog.Content. */
    rememberOpener() {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    },
    /** Para o onCloseAutoFocus do Dialog.Content. */
    returnFocus(event: Event) {
      event.preventDefault(); // sem isso, o Radix tentaria focar o Trigger, que não existe
      // Se a consulta saiu da lista (mudou de dia ou não passa mais no filtro), o ⋯ dela saiu
      // junto (isConnected = false): o foco vai para um lugar seguro em vez de se perder no body.
      const opener = openerRef.current;
      if (opener?.isConnected) opener.focus();
      else fallbackFocusRef.current?.focus();
    },
  };
}
