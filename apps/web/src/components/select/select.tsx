"use client";

// Combobox "select-only" feito do zero, seguindo o padrão do W3C (WAI-ARIA APG):
// https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/
//
// Por que não o <select> nativo: a lista aberta do nativo não aceita estilo (no Windows ela
// sai com o visual do sistema). Aqui o foco do DOM fica sempre no combobox; a opção "em foco"
// é só visual e é anunciada ao leitor de tela pelo aria-activedescendant.
import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { findTypeaheadIndex } from "./typeahead";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
}

/** Quantas opções PageUp/PageDown pulam (como no exemplo do W3C). */
const PAGE_SIZE = 10;
/** Letras digitadas dentro deste tempo viram uma busca só ("re" → "Realizadas"). */
const TYPEAHEAD_RESET_MS = 500;

export function Select<T extends string>({ label, value, options, onChange }: SelectProps<T>) {
  const labelId = useId();
  const listboxId = useId();
  const comboboxRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const typeahead = useRef<{ search: string; timer?: ReturnType<typeof setTimeout> }>({
    search: "",
  });

  const [open, setOpen] = useState(false);
  // Opção com o foco visual (a que as setas movem). O foco de verdade fica no combobox.
  const [activeIndex, setActiveIndex] = useState(0);

  const selectedIndex = options.findIndex((option) => option.value === value);
  const lastIndex = options.length - 1;
  const optionId = (index: number) => `${listboxId}-option-${index}`;

  // O navegador não rola a lista sozinho com aria-activedescendant: rolamos até a opção ativa.
  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  // Se o componente sair da tela, cancela o timer da busca por letra.
  useEffect(() => {
    const state = typeahead.current;
    return () => clearTimeout(state.timer);
  }, []);

  function openAt(index: number) {
    setActiveIndex(index);
    setOpen(true);
  }

  /** Abre com o foco visual na opção já escolhida ("sem mudar o foco nem a seleção"). */
  function openAtSelected() {
    openAt(Math.max(selectedIndex, 0));
  }

  /** Escolhe a opção e fecha. Só avisa o onChange se o valor mudou de fato. */
  function choose(index: number) {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    setOpen(false);
  }

  function typeAhead(letter: string) {
    const state = typeahead.current;
    clearTimeout(state.timer);
    state.search += letter;
    state.timer = setTimeout(() => (state.search = ""), TYPEAHEAD_RESET_MS);

    // Procura a partir da opção seguinte à atual, para a mesma letra ir pulando entre opções.
    const current = open ? activeIndex : Math.max(selectedIndex, 0);
    const labels = options.map((option) => option.label);
    const index = findTypeaheadIndex(labels, state.search, current + 1);
    if (index === -1) {
      state.search = "";
      return;
    }
    openAt(index);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const { key, altKey, ctrlKey, metaKey } = event;

    // Um caractere só, sem Ctrl/Alt/Cmd = letra digitada. O Espaço fica de fora: abre e escolhe.
    if (key.length === 1 && key !== " " && !altKey && !ctrlKey && !metaKey) {
      event.preventDefault();
      typeAhead(key);
      return;
    }

    if (!open) {
      switch (key) {
        case "ArrowDown": // com ou sem Alt
        case "Enter":
        case " ":
          event.preventDefault();
          openAtSelected();
          return;
        case "ArrowUp":
        case "Home":
          event.preventDefault();
          openAt(0);
          return;
        case "End":
          event.preventDefault();
          openAt(lastIndex);
          return;
      }
      return;
    }

    switch (key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex(Math.min(activeIndex + 1, lastIndex)); // sem dar a volta
        return;
      case "ArrowUp":
        event.preventDefault();
        if (altKey) choose(activeIndex);
        else setActiveIndex(Math.max(activeIndex - 1, 0));
        return;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        return;
      case "End":
        event.preventDefault();
        setActiveIndex(lastIndex);
        return;
      case "PageDown":
        event.preventDefault();
        setActiveIndex(Math.min(activeIndex + PAGE_SIZE, lastIndex));
        return;
      case "PageUp":
        event.preventDefault();
        setActiveIndex(Math.max(activeIndex - PAGE_SIZE, 0));
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(activeIndex);
        return;
      case "Escape":
        event.preventDefault();
        setOpen(false); // fecha sem mudar o valor
        return;
      case "Tab":
        choose(activeIndex); // sem preventDefault: o foco segue para o próximo elemento
        return;
    }
  }

  return (
    <div className="flex flex-col gap-1">
      {/* O combobox não é um campo nativo: o rótulo se liga a ele por aria-labelledby, e o
          clique no rótulo leva o foco até ele, como no <label> de um campo nativo. */}
      <span
        id={labelId}
        onClick={() => comboboxRef.current?.focus()}
        className="text-sm font-medium text-slate-700"
      >
        {label}
      </span>

      <div className="relative">
        <div
          ref={comboboxRef}
          role="combobox"
          tabIndex={0}
          aria-labelledby={labelId}
          aria-controls={listboxId}
          aria-expanded={open}
          aria-activedescendant={open ? optionId(activeIndex) : undefined}
          onClick={() => (open ? setOpen(false) : openAtSelected())}
          onKeyDown={handleKeyDown}
          // Foco saiu com a lista aberta (Tab já tratado, ou clique fora): o padrão do W3C
          // escolhe a opção com o foco visual.
          onBlur={() => open && choose(activeIndex)}
          className="flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-500 bg-white px-3 text-sm text-slate-900 select-none hover:border-slate-700 aria-expanded:border-teal-700 sm:h-10"
        >
          <span className="truncate">{options[selectedIndex]?.label}</span>
          <ChevronDown
            aria-hidden
            className={`size-4 shrink-0 text-slate-500 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          />
        </div>

        {/* A lista fica sempre no DOM (o aria-controls precisa apontar para algo); fechada,
            o atributo hidden a esconde da tela e do leitor de tela. */}
        <div
          id={listboxId}
          role="listbox"
          aria-labelledby={labelId}
          tabIndex={-1}
          hidden={!open}
          // mousedown não tira o foco do combobox; senão o blur escolheria antes do clique.
          onMouseDown={(event) => event.preventDefault()}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
        >
          {options.map((option, index) => {
            const isActive = index === activeIndex;
            const isSelected = index === selectedIndex;
            return (
              <div
                key={option.value}
                id={optionId(index)}
                ref={(element) => {
                  optionRefs.current[index] = element;
                }}
                role="option"
                aria-selected={isSelected}
                onClick={() => choose(index)}
                // Foco visual com contorno teal-700, o mesmo do anel de foco do resto da tela:
                // só o fundo claro não teria contraste suficiente para quem usa o teclado.
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-sm ${isActive ? "bg-teal-50 text-teal-900 outline-2 -outline-offset-2 outline-teal-700" : "text-slate-700 hover:bg-slate-100"} ${isSelected ? "font-medium" : ""}`}
              >
                <span className="truncate">{option.label}</span>
                {isSelected && <Check aria-hidden className="size-4 shrink-0 text-teal-700" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
