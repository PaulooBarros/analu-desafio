// No celular a faixa de dias rola de lado. Esta conta diz quanto rolar para o dia selecionado
// aparecer inteiro. Função pura: recebe as medidas, devolve o novo scrollLeft.

/** Um trecho na horizontal, em px: onde começa e quanto mede. */
interface Span {
  start: number;
  size: number;
}

/**
 * Novo scrollLeft da faixa para o item aparecer inteiro, com `margin` px de folga de cada lado
 * (o espaço do anel de foco). Se o item já aparece, a rolagem fica onde está.
 *
 * @param item posição do item dentro da faixa (offsetLeft e offsetWidth)
 * @param view parte visível da faixa (scrollLeft e clientWidth)
 */
export function scrollLeftToReveal(item: Span, view: Span, margin: number): number {
  const itemStart = item.start - margin;
  const itemEnd = item.start + item.size + margin;

  if (itemStart < view.start) return Math.max(itemStart, 0); // escondido à esquerda
  if (itemEnd > view.start + view.size) return itemEnd - view.size; // escondido à direita
  return view.start;
}
