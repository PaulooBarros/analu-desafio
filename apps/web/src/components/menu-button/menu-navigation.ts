// Navegação pelas setas no menu: os itens desabilitados são pulados e a lista dá a volta.
// Funções puras; `disabled[i]` diz se o item i está desabilitado.

/**
 * Próximo item habilitado a partir de `from`, andando `step` (+1 = para baixo, -1 = para cima)
 * e dando a volta nas pontas. Se só `from` estiver habilitado, volta para ele. null = nenhum.
 */
export function findEnabledIndex(disabled: boolean[], from: number, step: 1 | -1): number | null {
  const count = disabled.length;
  for (let distance = 1; distance <= count; distance++) {
    // O "+ count" e o segundo "% count" evitam índice negativo quando se anda para cima.
    const index = (((from + step * distance) % count) + count) % count;
    if (!disabled[index]) return index;
  }
  return null;
}

/** Primeiro item habilitado (começa "antes" do índice 0 e anda para baixo). */
export function firstEnabledIndex(disabled: boolean[]): number | null {
  return findEnabledIndex(disabled, -1, 1);
}

/** Último item habilitado (começa "depois" do último e anda para cima). */
export function lastEnabledIndex(disabled: boolean[]): number | null {
  return findEnabledIndex(disabled, disabled.length, -1);
}
