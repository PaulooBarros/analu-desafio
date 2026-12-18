// Comportamento do combobox select-only do W3C (WAI-ARIA APG):
// https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { Select, type SelectOption } from "./select";

const STATUS: SelectOption<string>[] = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Aguardando confirmação" },
  { value: "confirmed", label: "Confirmadas" },
  { value: "done", label: "Realizadas" },
  { value: "cancelled", label: "Canceladas" },
  { value: "no_show", label: "Não compareceu" },
];

interface HarnessProps {
  initial?: string;
  options?: SelectOption<string>[];
  onChange?: (value: string) => void;
}

/** Select controlado de verdade (com useState), mais um botão depois dele para testar o Tab. */
function Harness({ initial = "all", options = STATUS, onChange }: HarnessProps) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <Select
        label="Status"
        value={value}
        options={options}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
      <button type="button">Depois</button>
    </>
  );
}

function setup(props: HarnessProps = {}) {
  const user = userEvent.setup();
  render(<Harness {...props} />);
  return { user, combobox: screen.getByRole("combobox", { name: "Status" }) };
}

/** Opção com o foco visual: a que o aria-activedescendant do combobox aponta. */
function activeOption(combobox: HTMLElement): HTMLElement | null {
  const id = combobox.getAttribute("aria-activedescendant");
  return id ? document.getElementById(id) : null;
}

describe("Select: atributos ARIA", () => {
  test("fechado: combobox com nome, valor atual e aria-expanded=false", () => {
    const { combobox } = setup();

    expect(combobox).toHaveTextContent("Todos");
    expect(combobox).toHaveAttribute("tabindex", "0");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(combobox).not.toHaveAttribute("aria-activedescendant");
    // aria-controls aponta para a lista, que existe no DOM mesmo fechada (escondida).
    const listbox = document.getElementById(combobox.getAttribute("aria-controls")!);
    expect(listbox).toHaveAttribute("role", "listbox");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  test("aberto: lista com as opções; a escolhida tem aria-selected e o foco visual", async () => {
    const { user, combobox } = setup({ initial: "done" });

    await user.click(combobox);

    expect(combobox).toHaveAttribute("aria-expanded", "true");
    const listbox = screen.getByRole("listbox", { name: "Status" });
    const options = within(listbox).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(STATUS.map((s) => s.label));
    expect(screen.getByRole("option", { name: "Realizadas" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("option", { name: "Todos" })).toHaveAttribute("aria-selected", "false");
    expect(activeOption(combobox)).toHaveTextContent("Realizadas");
    // O foco de verdade continua no combobox; as opções nunca recebem foco.
    expect(combobox).toHaveFocus();
  });

  test("navegar com as setas move só o foco visual: aria-selected e o valor não mudam", async () => {
    const onChange = vi.fn();
    const { user, combobox } = setup({ onChange });
    await user.click(combobox);

    await user.keyboard("{ArrowDown}{ArrowDown}");

    expect(activeOption(combobox)).toHaveTextContent("Confirmadas");
    expect(screen.getByRole("option", { name: "Todos" })).toHaveAttribute("aria-selected", "true");
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("Select: mouse", () => {
  test("clicar numa opção escolhe, fecha e deixa o foco no combobox", async () => {
    const { user, combobox } = setup();

    await user.click(combobox);
    await user.click(screen.getByRole("option", { name: "Canceladas" }));

    expect(combobox).toHaveTextContent("Canceladas");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(combobox).toHaveFocus();
  });

  test("clicar no combobox aberto fecha sem mudar o valor", async () => {
    const { user, combobox } = setup();
    await user.click(combobox);
    await user.keyboard("{ArrowDown}");

    await user.click(combobox);

    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(combobox).toHaveTextContent("Todos");
  });

  test("clicar no rótulo leva o foco ao combobox", async () => {
    const { user, combobox } = setup();

    await user.click(screen.getByText("Status"));

    expect(combobox).toHaveFocus();
  });

  test("sair do combobox com a lista aberta escolhe a opção com o foco visual", async () => {
    const { user, combobox } = setup();
    await user.click(combobox);
    await user.keyboard("{ArrowDown}");

    await user.click(screen.getByRole("button", { name: "Depois" }));

    expect(combobox).toHaveTextContent("Aguardando confirmação");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
  });
});

describe("Select: teclado com a lista fechada", () => {
  test.each([
    ["Enter", "{Enter}"],
    ["Espaço", " "],
    ["↓", "{ArrowDown}"],
    ["Alt+↓", "{Alt>}{ArrowDown}{/Alt}"],
  ])("%s abre sem mudar o valor nem o foco visual", async (_name, keys) => {
    const { user, combobox } = setup({ initial: "done" });
    await user.tab();

    await user.keyboard(keys);

    expect(combobox).toHaveAttribute("aria-expanded", "true");
    expect(activeOption(combobox)).toHaveTextContent("Realizadas");
    expect(combobox).toHaveTextContent("Realizadas");
  });

  test("↑ e Home abrem com o foco visual na primeira opção", async () => {
    const { user, combobox } = setup({ initial: "done" });
    await user.tab();

    await user.keyboard("{ArrowUp}");
    expect(activeOption(combobox)).toHaveTextContent("Todos");

    await user.keyboard("{Escape}{Home}");
    expect(combobox).toHaveAttribute("aria-expanded", "true");
    expect(activeOption(combobox)).toHaveTextContent("Todos");
  });

  test("End abre com o foco visual na última opção", async () => {
    const { user, combobox } = setup();
    await user.tab();

    await user.keyboard("{End}");

    expect(combobox).toHaveAttribute("aria-expanded", "true");
    expect(activeOption(combobox)).toHaveTextContent("Não compareceu");
  });

  test("uma letra abre a lista na primeira opção que começa com ela", async () => {
    const { user, combobox } = setup();
    await user.tab();

    await user.keyboard("c");

    expect(combobox).toHaveAttribute("aria-expanded", "true");
    expect(activeOption(combobox)).toHaveTextContent("Confirmadas");
  });
});

describe("Select: teclado com a lista aberta", () => {
  test("↓ e ↑ andam uma opção por vez e param nas pontas (sem dar a volta)", async () => {
    const { user, combobox } = setup();
    await user.click(combobox);

    await user.keyboard("{ArrowUp}");
    expect(activeOption(combobox)).toHaveTextContent("Todos");

    await user.keyboard("{ArrowDown}");
    expect(activeOption(combobox)).toHaveTextContent("Aguardando confirmação");

    await user.keyboard("{End}{ArrowDown}");
    expect(activeOption(combobox)).toHaveTextContent("Não compareceu");
  });

  test("Home e End vão para a primeira e a última opção", async () => {
    const { user, combobox } = setup();
    await user.click(combobox);

    await user.keyboard("{End}");
    expect(activeOption(combobox)).toHaveTextContent("Não compareceu");

    await user.keyboard("{Home}");
    expect(activeOption(combobox)).toHaveTextContent("Todos");
  });

  test("PageDown e PageUp pulam 10 opções, ou até a ponta", async () => {
    const many = Array.from({ length: 15 }, (_, i) => ({
      value: `op-${i + 1}`,
      label: `Opção ${i + 1}`,
    }));
    const { user, combobox } = setup({ options: many, initial: "op-1" });
    await user.click(combobox);

    await user.keyboard("{PageDown}");
    expect(activeOption(combobox)).toHaveTextContent("Opção 11");
    await user.keyboard("{PageDown}");
    expect(activeOption(combobox)).toHaveTextContent("Opção 15");
    await user.keyboard("{PageUp}");
    expect(activeOption(combobox)).toHaveTextContent("Opção 5");
    await user.keyboard("{PageUp}");
    expect(activeOption(combobox)).toHaveTextContent("Opção 1");
  });

  test.each([
    ["Enter", "{Enter}"],
    ["Espaço", " "],
    ["Alt+↑", "{Alt>}{ArrowUp}{/Alt}"],
  ])("%s escolhe a opção com o foco visual e fecha", async (_name, keys) => {
    const onChange = vi.fn();
    const { user, combobox } = setup({ onChange });
    await user.click(combobox);
    await user.keyboard("{ArrowDown}{ArrowDown}");

    await user.keyboard(keys);

    expect(onChange).toHaveBeenCalledExactlyOnceWith("confirmed");
    expect(combobox).toHaveTextContent("Confirmadas");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(combobox).toHaveFocus();
  });

  test("Esc fecha sem mudar o valor e o foco fica no combobox", async () => {
    const onChange = vi.fn();
    const { user, combobox } = setup({ onChange });
    await user.click(combobox);
    await user.keyboard("{ArrowDown}");

    await user.keyboard("{Escape}");

    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(combobox).toHaveTextContent("Todos");
    expect(onChange).not.toHaveBeenCalled();
    expect(combobox).toHaveFocus();
  });

  test("Tab escolhe a opção com o foco visual, fecha e segue para o próximo elemento", async () => {
    const onChange = vi.fn();
    const { user, combobox } = setup({ onChange });
    await user.click(combobox);
    await user.keyboard("{ArrowDown}");

    await user.tab();

    expect(onChange).toHaveBeenCalledExactlyOnceWith("pending");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Depois" })).toHaveFocus();
  });

  test("letras digitadas em sequência formam uma busca só", async () => {
    const { user, combobox } = setup();
    await user.click(combobox);

    await user.keyboard("re");

    expect(activeOption(combobox)).toHaveTextContent("Realizadas");
  });

  test("a mesma letra repetida passa para a próxima opção que começa com ela", async () => {
    const { user, combobox } = setup();
    await user.click(combobox);

    await user.keyboard("c");
    expect(activeOption(combobox)).toHaveTextContent("Confirmadas");

    await user.keyboard("c");
    expect(activeOption(combobox)).toHaveTextContent("Canceladas");
  });
});
