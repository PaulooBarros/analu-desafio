// Onde o menu aparece, em coordenadas da tela (as do getBoundingClientRect e do position: fixed).
// Função pura: recebe as medidas e devolve top/left, sem tocar no DOM.

/** Espaço entre o botão e o menu. */
export const MENU_GAP = 4;
/** Distância mínima entre o menu e as bordas da tela. */
export const VIEWPORT_MARGIN = 8;

export interface Rect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface Size {
  width: number;
  height: number;
}

export function computeMenuPosition(
  trigger: Rect,
  menu: Size,
  viewport: Size,
): { top: number; left: number } {
  // Vertical: embaixo se couber; senão em cima se couber; senão, no lado com mais espaço.
  const spaceBelow = viewport.height - trigger.bottom - MENU_GAP - VIEWPORT_MARGIN;
  const spaceAbove = trigger.top - MENU_GAP - VIEWPORT_MARGIN;
  const fitsBelow = menu.height <= spaceBelow;
  const fitsAbove = menu.height <= spaceAbove;
  const below = fitsBelow || (!fitsAbove && spaceBelow >= spaceAbove);
  const top = below ? trigger.bottom + MENU_GAP : trigger.top - MENU_GAP - menu.height;

  // Horizontal: a borda direita do menu alinha com a do botão (o ⋯ fica à direita da linha).
  // Se assim sairia pela esquerda, alinha pela borda esquerda do botão.
  const rightAligned = trigger.right - menu.width;
  const left = rightAligned >= VIEWPORT_MARGIN ? rightAligned : trigger.left;

  // Por fim, nunca passa das margens da tela (se nem assim couber, o menu cobre parte do botão,
  // mas aparece inteiro).
  return {
    top: clamp(top, VIEWPORT_MARGIN, viewport.height - VIEWPORT_MARGIN - menu.height),
    left: clamp(left, VIEWPORT_MARGIN, viewport.width - VIEWPORT_MARGIN - menu.width),
  };
}

/** Prende o valor entre min e max. Se o menu for maior que a tela (max < min), vale o min. */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}
