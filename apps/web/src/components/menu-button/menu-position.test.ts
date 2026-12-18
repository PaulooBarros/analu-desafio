import { describe, expect, test } from "vitest";
import { MENU_GAP, VIEWPORT_MARGIN, computeMenuPosition, type Rect } from "./menu-position";

const VIEWPORT = { width: 1000, height: 800 };
const MENU = { width: 220, height: 200 };

/** Botão ⋯ de 40×40 com o canto superior esquerdo em (left, top). */
function trigger(left: number, top: number): Rect {
  return { left, top, right: left + 40, bottom: top + 40 };
}

describe("computeMenuPosition", () => {
  test("abre embaixo do botão, com a borda direita alinhada à do botão", () => {
    const button = trigger(600, 100);

    expect(computeMenuPosition(button, MENU, VIEWPORT)).toEqual({
      top: button.bottom + MENU_GAP,
      left: button.right - MENU.width,
    });
  });

  test("vira para cima quando não cabe embaixo", () => {
    const button = trigger(600, 700); // sobram 60 px embaixo; o menu tem 200

    expect(computeMenuPosition(button, MENU, VIEWPORT).top).toBe(
      button.top - MENU_GAP - MENU.height,
    );
  });

  test("continua embaixo quando também não cabe em cima, mas embaixo tem mais espaço", () => {
    const smallViewport = { width: 1000, height: 300 };
    const button = trigger(600, 100); // 148 px livres embaixo, 88 em cima; o menu tem 260
    const tallMenu = { width: 220, height: 260 };

    // Fica do lado com mais espaço e encosta na margem, para aparecer inteiro na tela.
    expect(computeMenuPosition(button, tallMenu, smallViewport).top).toBe(
      smallViewport.height - VIEWPORT_MARGIN - tallMenu.height,
    );
  });

  test("borda direita: nunca passa da margem direita da tela", () => {
    const button = trigger(980, 100); // botão parcialmente fora da tela

    expect(computeMenuPosition(button, MENU, VIEWPORT).left).toBe(
      VIEWPORT.width - VIEWPORT_MARGIN - MENU.width,
    );
  });

  test("borda esquerda: sairia pela esquerda, então alinha pela borda esquerda do botão", () => {
    const button = trigger(20, 100);

    expect(computeMenuPosition(button, MENU, VIEWPORT).left).toBe(button.left);
  });

  test("botão colado na borda esquerda: respeita a margem da tela", () => {
    const button = trigger(2, 100);

    expect(computeMenuPosition(button, MENU, VIEWPORT).left).toBe(VIEWPORT_MARGIN);
  });
});
