// Gerador pseudoaleatório com seed: a mesma seed produz sempre a mesma sequência de números.
// Por isso os dados fictícios são iguais em toda execução (e nos testes), ao contrário de
// Math.random(), que não aceita seed.

/** Função que devolve um número em [0, 1), como Math.random(). */
export type Random = () => number;

/**
 * Mulberry32: um gerador de 32 bits pequeno e conhecido. Não serve para criptografia, só para
 * dados de teste. Cada chamada embaralha o estado com multiplicações e deslocamentos de bits.
 */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sorteia um item da lista. */
export function pick<T>(random: Random, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)]!;
}
