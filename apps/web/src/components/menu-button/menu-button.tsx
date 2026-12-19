"use client";

// Menu de ações (⋯) feito do zero, no padrão Menu Button do W3C (WAI-ARIA APG):
// https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/
// Sem nenhuma lib de dropdown nem de posicionamento (regra do desafio).
import { MoreHorizontal } from "lucide-react";
import { createPortal } from "react-dom";
import { useMenuButton } from "./use-menu-button";
import { useMenuPosition } from "./use-menu-position";

/** Item do menu. Desabilitado sempre traz o motivo (o mesmo formato do getMenuActions). */
export type MenuItem<T extends string> = { id: T; label: string; danger?: boolean } & (
  { disabled: false; reasonIfDisabled: null } | { disabled: true; reasonIfDisabled: string }
);

interface MenuButtonProps<T extends string> {
  /** Nome do botão para o leitor de tela, ex.: "Ações da consulta de Ana Souza às 09:00". */
  label: string;
  items: MenuItem<T>[];
  onSelect: (id: T) => void;
}

export function MenuButton<T extends string>({ label, items, onSelect }: MenuButtonProps<T>) {
  // Desestruturado de propósito: o lint do React Compiler trata um objeto que contém refs como
  // se fosse uma ref inteira (e proíbe lê-lo durante o render). Separados, só as refs são refs.
  const {
    open,
    buttonId,
    menuId,
    buttonRef,
    menuRef,
    setItemRef,
    onButtonClick,
    onButtonKeyDown,
    onMenuKeyDown,
    onItemClick,
    onItemFocus,
    onItemPointerMove,
  } = useMenuButton({
    disabled: items.map((item) => item.disabled),
    onSelect: (index) => onSelect(items[index]!.id),
  });
  useMenuPosition(open, buttonRef, menuRef);

  return (
    <>
      <button
        ref={buttonRef}
        id={buttonId}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        // Só com o menu aberto: fechado, ele não existe no DOM.
        aria-controls={open ? menuId : undefined}
        onClick={onButtonClick}
        onKeyDown={onButtonKeyDown}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 aria-expanded:bg-slate-100 aria-expanded:text-slate-900 sm:size-10"
      >
        <MoreHorizontal aria-hidden className="size-5" />
      </button>

      {/* Portal no body: o menu fica fora de qualquer container que poderia cortá-lo
          (overflow, z-index), como a última consulta da lista ou a borda da tela. */}
      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            tabIndex={-1}
            aria-labelledby={buttonId}
            onKeyDown={onMenuKeyDown}
            className="fixed top-0 left-0 z-50 w-64 rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
          >
            {items.map((item, index) => {
              const labelId = `${menuId}-${index}-label`;
              const reasonId = `${menuId}-${index}-reason`;
              return (
                <div
                  key={item.id}
                  ref={setItemRef(index)}
                  role="menuitem"
                  tabIndex={-1}
                  // Nome = só o rótulo; o motivo do bloqueio vira a descrição do item.
                  aria-labelledby={labelId}
                  aria-disabled={item.disabled || undefined}
                  aria-describedby={item.disabled ? reasonId : undefined}
                  onClick={() => onItemClick(index)}
                  onFocus={() => onItemFocus(index)}
                  onPointerMove={() => onItemPointerMove(index)}
                  className={`flex flex-col gap-0.5 rounded-md px-3 py-2 text-sm focus-visible:-outline-offset-2 ${itemStyle(item)}`}
                >
                  <span id={labelId}>{item.label}</span>
                  {item.disabled && (
                    <span id={reasonId} className="text-xs text-slate-500">
                      {item.reasonIfDisabled}
                    </span>
                  )}
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}

function itemStyle(item: { disabled: boolean; danger?: boolean }): string {
  if (item.disabled) return "cursor-not-allowed text-slate-400";
  if (item.danger) {
    return "cursor-pointer text-rose-700 focus:bg-rose-50 focus:text-rose-800 focus-visible:outline-rose-700";
  }
  return "cursor-pointer text-slate-800 focus:bg-teal-50 focus:text-teal-900";
}
