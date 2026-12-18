/**
 * Texto comparável: sem acento, minúsculo e sem espaço nas pontas.
 * NFD separa a letra do acento ("ã" vira "a" + "~"); o replace apaga os acentos soltos.
 */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
