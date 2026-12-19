// Comportamento do Menu Button do W3C (WAI-ARIA APG) com as regras do desafio:
// https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { MenuButton, type MenuItem } from "./menu-button";

const LABEL = "Ações da consulta de Ana Souza às 09:00";

// Só "Remarcar" e "Marcar como realizada" estão habilitados: há desabilitado no começo,
// no meio e no fim, para testar os pulos e a volta.
const ITEMS: MenuItem<string>[] = [
  { id: "confirm", label: "Confirmar", disabled: true, reasonIfDisabled: "Horário já passou" },
  { id: "reschedule", label: "Remarcar", disabled: false, reasonIfDisabled: null },
  { id: "cancel", label: "Cancelar", disabled: true, reasonIfDisabled: "Consulta cancelada" },
  { id: "mark_done", label: "Marcar como realizada", disabled: false, reasonIfDisabled: null },
  {
    id: "mark_no_show",
    label: "Marcar como não compareceu",
    disabled: true,
    reasonIfDisabled: "Paciente não compareceu",
  },
];

function setup(items: MenuItem<string>[] = ITEMS) {
  const onSelect = vi.fn();
  const user = userEvent.setup();
  render(
    <>
      <button type="button">Antes</button>
      <MenuButton label={LABEL} items={items} onSelect={onSelect} />
      <button type="button">Depois</button>
      <p>Fora do menu</p>
    </>,
  );
  const button = screen.getByRole("button", { name: LABEL });
  const focusButton = () => act(() => button.focus());
  return { user, onSelect, button, focusButton };
}

const menu = () => screen.getByRole("menu");
const item = (name: string) => screen.getByRole("menuitem", { name });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("MenuButton: atributos ARIA", () => {
  test("fechado: botão com nome, aria-haspopup e aria-expanded=false; o menu não existe", () => {
    const { button } = setup();

    expect(button).toHaveAttribute("aria-haspopup", "menu");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).not.toHaveAttribute("aria-controls");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  test("aberto: menu ligado ao botão, com os 5 itens e os desabilitados marcados", async () => {
    const { user, button } = setup();

    await user.click(button);

    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-controls", menu().id);
    expect(screen.getByRole("menu", { name: LABEL })).toBeInTheDocument();
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "Confirmar Horário já passou",
      "Remarcar",
      "Cancelar Consulta cancelada",
      "Marcar como realizada",
      "Marcar como não compareceu Paciente não compareceu",
    ]);
    // Desabilitado continua visível e lido. O nome é tudo o que está escrito no item, motivo
    // incluído (WCAG 2.5.3: o texto visível faz parte do nome).
    expect(item("Confirmar Horário já passou")).toHaveAttribute("aria-disabled", "true");
    expect(item("Remarcar")).toHaveAccessibleName("Remarcar");
    expect(item("Remarcar")).not.toHaveAttribute("aria-disabled");
  });

  test("o menu é renderizado num portal no body (não é cortado por quem envolve o botão)", async () => {
    const { user, button } = setup();

    await user.click(button);

    expect(menu().parentElement).toBe(document.body);
  });
});

describe("MenuButton: abrir pelo teclado", () => {
  test.each([
    ["Enter", "{Enter}"],
    ["Espaço", " "],
    ["↓", "{ArrowDown}"],
  ])("%s abre e foca o primeiro item habilitado", async (_name, keys) => {
    const { user, button, focusButton } = setup();
    focusButton();

    await user.keyboard(keys);

    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(item("Remarcar")).toHaveFocus();
  });

  test("clique (mouse ou leitor de tela) abre e também foca o primeiro item habilitado", async () => {
    const { user, button } = setup();

    await user.click(button);

    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(item("Remarcar")).toHaveFocus();
  });

  test("↑ abre e foca o último item habilitado", async () => {
    const { user, focusButton } = setup();
    focusButton();

    await user.keyboard("{ArrowUp}");

    expect(item("Marcar como realizada")).toHaveFocus();
  });
});

describe("MenuButton: navegar no menu", () => {
  test("↓ pula os desabilitados e dá a volta no fim", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.keyboard("{ArrowDown}");
    expect(item("Marcar como realizada")).toHaveFocus();

    await user.keyboard("{ArrowDown}");
    expect(item("Remarcar")).toHaveFocus();
  });

  test("↑ pula os desabilitados e dá a volta no começo", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.keyboard("{ArrowUp}");
    expect(item("Marcar como realizada")).toHaveFocus();

    await user.keyboard("{ArrowUp}");
    expect(item("Remarcar")).toHaveFocus();
  });

  test("Home e End vão para o primeiro e o último item habilitado", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.keyboard("{End}");
    expect(item("Marcar como realizada")).toHaveFocus();

    await user.keyboard("{Home}");
    expect(item("Remarcar")).toHaveFocus();
  });

  test("passar o mouse num item habilitado leva o foco até ele; num desabilitado, não", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.hover(item("Marcar como realizada"));
    expect(item("Marcar como realizada")).toHaveFocus();

    await user.hover(item("Cancelar Consulta cancelada"));
    expect(item("Marcar como realizada")).toHaveFocus();
  });
});

describe("MenuButton: fechar", () => {
  test("Esc fecha e devolve o foco ao botão", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.keyboard("{Escape}");

    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  test("Tab fecha e o foco segue para o elemento depois do botão", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.tab();

    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Depois" })).toHaveFocus();
  });

  test("Shift+Tab fecha e o foco volta para o elemento antes do botão", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.tab({ shift: true });

    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Antes" })).toHaveFocus();
  });

  test("clicar fora fecha e devolve o foco ao botão", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.click(screen.getByText("Fora do menu"));

    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
  });

  test("clicar fora, num elemento focável, fecha e deixa o foco onde a pessoa clicou", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.click(screen.getByRole("button", { name: "Depois" }));

    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Depois" })).toHaveFocus();
  });

  test("clicar no botão com o menu aberto fecha", async () => {
    const { user, button } = setup();
    await user.click(button);

    await user.click(button);

    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("MenuButton: escolher uma ação", () => {
  test.each([
    ["Enter", "{Enter}"],
    ["Espaço", " "],
  ])("%s no item executa, fecha e devolve o foco ao botão", async (_name, keys) => {
    const { user, onSelect, button } = setup();
    await user.click(button);

    await user.keyboard(keys);

    expect(onSelect).toHaveBeenCalledExactlyOnceWith("reschedule");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
  });

  test("clicar num item habilitado executa e fecha", async () => {
    const { user, onSelect, button } = setup();
    await user.click(button);

    await user.click(item("Marcar como realizada"));

    expect(onSelect).toHaveBeenCalledExactlyOnceWith("mark_done");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
  });

  test("clicar num item desabilitado não executa e o menu continua aberto", async () => {
    const { user, onSelect, button } = setup();
    await user.click(button);

    await user.click(item("Cancelar Consulta cancelada"));

    expect(onSelect).not.toHaveBeenCalled();
    expect(button).toHaveAttribute("aria-expanded", "true");
  });

  test("todos desabilitados: o foco vai para o próprio menu, e Esc fecha", async () => {
    const allDisabled = ITEMS.map((i) => ({
      ...i,
      disabled: true as const,
      reasonIfDisabled: "Consulta cancelada",
    }));
    const { user, button } = setup(allDisabled);

    await user.click(button);
    expect(menu()).toHaveFocus();

    await user.keyboard("{ArrowDown}");
    expect(menu()).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(button).toHaveFocus();
  });
});

describe("MenuButton: só um menu aberto por vez", () => {
  function setupTwo() {
    const user = userEvent.setup();
    render(
      <>
        <MenuButton label="Menu A" items={ITEMS} onSelect={() => {}} />
        <MenuButton label="Menu B" items={ITEMS} onSelect={() => {}} />
      </>,
    );
    return {
      user,
      buttonA: screen.getByRole("button", { name: "Menu A" }),
      buttonB: screen.getByRole("button", { name: "Menu B" }),
    };
  }

  test("abrir o menu B com o mouse fecha o A", async () => {
    const { user, buttonA, buttonB } = setupTwo();
    await user.click(buttonA);

    await user.click(buttonB);

    expect(buttonA).toHaveAttribute("aria-expanded", "false");
    expect(buttonB).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("menu")).toHaveLength(1);
    // O foco fica no menu B: o clique fora do A não pode puxá-lo de volta para o botão A.
    expect(item("Remarcar")).toHaveFocus();
  });

  test("também sem pointerdown (ex.: leitor de tela que só dispara o click)", async () => {
    const { user, buttonA, buttonB } = setupTwo();
    await user.click(buttonA);

    act(() => {
      fireEvent.click(buttonB);
    });

    expect(buttonA).toHaveAttribute("aria-expanded", "false");
    expect(buttonB).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("menu")).toHaveLength(1);
    // O foco fica no menu B: o clique fora do A não pode puxá-lo de volta para o botão A.
    expect(item("Remarcar")).toHaveFocus();
  });
});

describe("MenuButton: posição", () => {
  /** O jsdom não calcula layout: as medidas da tela, do botão e do menu são simuladas. */
  function fakeLayout(button: HTMLElement, buttonTop: number) {
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1000);
    vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(220);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(200);
    const rect = vi.spyOn(button, "getBoundingClientRect");
    const moveButtonTo = (top: number) =>
      rect.mockReturnValue({ top, bottom: top + 40, left: 600, right: 640 } as DOMRect);
    moveButtonTo(buttonTop);
    return { moveButtonTo };
  }

  test("abre com position: fixed embaixo do botão e reposiciona no scroll e no resize", async () => {
    const { user, button } = setup();
    const { moveButtonTo } = fakeLayout(button, 100);

    await user.click(button);
    expect(menu().style.top).toBe("144px"); // 100 + 40 do botão + 4 de espaço
    expect(menu().style.left).toBe("420px"); // 640 - 220: borda direita alinhada

    // A página rolou e o botão foi parar perto do fim da tela: o menu vira para cima.
    moveButtonTo(700);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(menu().style.top).toBe("496px"); // 700 - 4 - 200

    moveButtonTo(300);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(menu().style.top).toBe("344px");
  });
});
