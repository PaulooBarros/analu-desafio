"use client";

import { useLayoutEffect, type RefObject } from "react";
import { computeMenuPosition } from "./menu-position";

/**
 * Posiciona o menu (position: fixed) junto ao botão e reposiciona quando a página rola ou a
 * janela muda de tamanho. Escreve direto no style do menu: nada de re-renderizar a cada scroll.
 */
export function useMenuPosition(
  open: boolean,
  buttonRef: RefObject<HTMLElement | null>,
  menuRef: RefObject<HTMLElement | null>,
) {
  // useLayoutEffect: roda com o menu já no DOM (dá para medir) e antes de a tela ser pintada,
  // então ele aparece direto no lugar certo, sem piscar no canto da tela.
  useLayoutEffect(() => {
    if (!open) return;

    function update() {
      const button = buttonRef.current;
      const menu = menuRef.current;
      if (!button || !menu) return;

      const { top, left } = computeMenuPosition(
        button.getBoundingClientRect(),
        { width: menu.offsetWidth, height: menu.offsetHeight },
        // clientWidth/clientHeight: a área visível, sem a barra de rolagem.
        {
          width: document.documentElement.clientWidth,
          height: document.documentElement.clientHeight,
        },
      );
      menu.style.top = `${top}px`;
      menu.style.left = `${left}px`;
    }

    update();
    // capture: true também pega o scroll de elementos roláveis dentro da página.
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, buttonRef, menuRef]);
}
