import { describe, expect, test } from "vitest";
import { scrollLeftToReveal } from "./day-strip-scroll";

// Faixa de 300 px de largura visível; cada dia mede 48 px.
const VIEW_SIZE = 300;

describe("scrollLeftToReveal", () => {
  test("dia que já aparece inteiro: a rolagem fica onde está", () => {
    expect(scrollLeftToReveal({ start: 100, size: 48 }, { start: 20, size: VIEW_SIZE }, 4)).toBe(
      20,
    );
  });

  test("dia escondido à direita: rola até ele aparecer, com a folga do anel de foco", () => {
    // O dia termina em 380; com 4 px de folga, a janela precisa ir até 384.
    expect(scrollLeftToReveal({ start: 332, size: 48 }, { start: 0, size: VIEW_SIZE }, 4)).toBe(84);
  });

  test("dia escondido à esquerda: rola de volta até o começo dele, com a folga", () => {
    expect(scrollLeftToReveal({ start: 56, size: 48 }, { start: 84, size: VIEW_SIZE }, 4)).toBe(52);
  });

  test("dia cortado só um pouco à direita também conta como escondido", () => {
    expect(scrollLeftToReveal({ start: 260, size: 48 }, { start: 0, size: VIEW_SIZE }, 4)).toBe(12);
  });

  test("o primeiro dia não rola para antes do começo da faixa", () => {
    expect(scrollLeftToReveal({ start: 2, size: 48 }, { start: 30, size: VIEW_SIZE }, 4)).toBe(0);
  });
});
