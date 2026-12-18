"use client";

// Teclado, foco e abrir/fechar do menu ⋯, no padrão Menu Button do W3C (WAI-ARIA APG).
// O foco do DOM vai de verdade para os itens (element.focus()); veja docs/decisoes.md.
import { useEffect, useEffectEvent, useId, useRef, useState, type KeyboardEvent } from "react";
import { findEnabledIndex, firstEnabledIndex, lastEnabledIndex } from "./menu-navigation";

interface UseMenuButtonOptions {
  /** disabled[i] = o item i está desabilitado (visível, mas pulado pelas setas). */
  disabled: boolean[];
  /** Chamado com o índice do item escolhido. Nunca é chamado para item desabilitado. */
  onSelect: (index: number) => void;
}

export function useMenuButton({ disabled, onSelect }: UseMenuButtonOptions) {
  const buttonId = useId();
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);

  const [open, setOpen] = useState(false);
  // Item com o foco. null com o menu aberto = nenhum item habilitado: o foco fica no menu.
  const [focusIndex, setFocusIndex] = useState<number | null>(null);

  function openAt(target: "first" | "last") {
    setFocusIndex(target === "first" ? firstEnabledIndex(disabled) : lastEnabledIndex(disabled));
    setOpen(true);
  }

  function close({ returnFocus }: { returnFocus: boolean }) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  function choose(index: number) {
    if (disabled[index]) return; // desabilitado não executa
    close({ returnFocus: true });
    onSelect(index);
  }

  // Ao abrir, ou quando o item com foco muda, leva o foco do DOM até ele.
  useEffect(() => {
    if (!open) return;
    const target = focusIndex === null ? menuRef.current : itemRefs.current[focusIndex];
    target?.focus();
  }, [open, focusIndex]);

  // Clique fora fecha. Usa o "click" (e não o "mousedown"): quando ele chega, o navegador já
  // moveu o foco para onde a pessoa clicou. Se foi para um lugar sem foco (o body), o foco
  // volta ao botão ⋯; se foi para outro campo ou botão, fica lá (puxar de volta atrapalharia).
  // É também o que garante "só um menu aberto por vez": clicar no ⋯ de outra consulta é um
  // clique fora deste menu. (Pelo teclado não dá para chegar a outro ⋯ sem fechar este:
  // Tab e Esc fecham.) O leitor de tela, que às vezes dispara só o "click", também cai aqui.
  // useEffectEvent: a função sempre enxerga o estado atual, sem entrar nas dependências do efeito.
  const onDocumentClick = useEffectEvent((event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
    const focusIsNowhere =
      document.activeElement === null || document.activeElement === document.body;
    close({ returnFocus: focusIsNowhere });
  });

  useEffect(() => {
    if (!open) return;
    const listener = (event: MouseEvent) => onDocumentClick(event);
    document.addEventListener("click", listener);
    return () => document.removeEventListener("click", listener);
  }, [open]);

  function onButtonClick() {
    // Clique do mouse, do toque ou do leitor de tela. Teclado é tratado no onButtonKeyDown.
    if (open) close({ returnFocus: true });
    else openAt("first");
  }

  function onButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    switch (event.key) {
      case "Enter":
      case " ":
      case "ArrowDown":
        // preventDefault: Enter e Espaço não viram também um "click" no botão.
        event.preventDefault();
        openAt("first");
        return;
      case "ArrowUp":
        event.preventDefault();
        openAt("last");
        return;
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setFocusIndex(findEnabledIndex(disabled, focusIndex ?? -1, 1));
        return;
      case "ArrowUp":
        event.preventDefault();
        setFocusIndex(findEnabledIndex(disabled, focusIndex ?? disabled.length, -1));
        return;
      case "Home":
        event.preventDefault();
        setFocusIndex(firstEnabledIndex(disabled));
        return;
      case "End":
        event.preventDefault();
        setFocusIndex(lastEnabledIndex(disabled));
        return;
      case "Escape":
        event.preventDefault();
        close({ returnFocus: true });
        return;
      case "Tab":
        // Sem preventDefault: o foco volta ao botão e o Tab do navegador segue a partir dele
        // (o menu está num portal no fim do body; sem isso, o Tab sairia da página).
        close({ returnFocus: true });
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        if (focusIndex !== null) choose(focusIndex);
        return;
    }
  }

  return {
    open,
    buttonId,
    menuId,
    buttonRef,
    menuRef,
    setItemRef: (index: number) => (element: HTMLElement | null) => {
      itemRefs.current[index] = element;
    },
    onButtonClick,
    onButtonKeyDown,
    onMenuKeyDown,
    onItemClick: choose,
    // O foco pode chegar a um item por clique também; o estado acompanha.
    onItemFocus: (index: number) => setFocusIndex(index),
    // Passar o mouse num item habilitado leva o foco até ele (como no exemplo do W3C).
    onItemPointerMove: (index: number) => {
      if (!disabled[index]) setFocusIndex(index);
    },
  };
}
