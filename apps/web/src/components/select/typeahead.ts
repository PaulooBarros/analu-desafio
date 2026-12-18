// Busca por letra digitada (type-ahead), como no exemplo de combobox select-only do W3C.
import { normalizeText } from "@/lib/text";

/**
 * Índice da opção que começa com o texto digitado, procurando a partir de `startIndex`
 * (normalmente a opção depois da atual) e dando a volta no fim da lista. -1 se nenhuma combinar.
 *
 * Se a pessoa repete a mesma letra ("ccc"), nenhuma opção começa com "ccc"; então a busca usa
 * só a primeira letra, e cada nova tecla pula para a próxima opção que começa com ela.
 */
export function findTypeaheadIndex(labels: string[], search: string, startIndex: number): number {
  const query = normalizeText(search);
  // Ordem de busca: de startIndex até o fim, depois do começo até startIndex.
  const order = labels.map((_, offset) => (startIndex + offset) % labels.length);

  const firstStartingWith = (prefix: string) =>
    order.find((index) => normalizeText(labels[index]!).startsWith(prefix)) ?? -1;

  const match = firstStartingWith(query);
  if (match !== -1) return match;

  const sameLetter = query !== "" && [...query].every((letter) => letter === query[0]);
  return sameLetter ? firstStartingWith(query[0]!) : -1;
}
