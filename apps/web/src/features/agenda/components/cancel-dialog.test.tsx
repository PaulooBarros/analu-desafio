import type { Appointment } from "@analu/shared";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { CancelDialog } from "./cancel-dialog";

/** Consulta de qua 03/02/2027 às 14:30 (São Paulo). */
const APPOINTMENT: Appointment = {
  id: "natalia",
  professionalId: "prof-rafael",
  serviceId: "consulta",
  patientName: "Natália Lima",
  startsAt: "2027-02-03T17:30:00.000Z",
  endsAt: "2027-02-03T18:00:00.000Z",
  status: "confirmed",
  isOverride: false,
};

/** Um botão "Abrir" faz o papel do ⋯: o modal só existe depois de clicar nele. */
function Harness({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  const fallbackRef = useRef<HTMLHeadingElement>(null);
  return (
    <>
      <h2 ref={fallbackRef} tabIndex={-1}>
        Título da página
      </h2>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      {open && (
        <CancelDialog
          appointment={APPOINTMENT}
          onConfirm={() => {
            onConfirm();
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
          fallbackFocusRef={fallbackRef}
        />
      )}
    </>
  );
}

async function setup() {
  const user = userEvent.setup();
  const onConfirm = vi.fn();
  render(<Harness onConfirm={onConfirm} />);
  await user.click(screen.getByRole("button", { name: "Abrir" }));
  return { user, onConfirm };
}

describe("CancelDialog", () => {
  test("pergunta com o nome e o horário e avisa que não dá para desfazer", async () => {
    await setup();

    // alertdialog: um modal que interrompe para pedir confirmação de algo importante.
    const dialog = screen.getByRole("alertdialog", {
      name: "Cancelar a consulta de Natália Lima às 14:30?",
    });
    expect(dialog).toHaveAccessibleDescription(
      "Consulta de quarta-feira, 3 de fevereiro. Essa ação não pode ser desfeita.",
    );
  });

  test("o foco começa em Voltar, a opção que não cancela nada", async () => {
    await setup();

    expect(screen.getByRole("button", { name: "Voltar" })).toHaveFocus();
  });

  test("Enter logo depois de abrir não cancela a consulta", async () => {
    const { user, onConfirm } = await setup();

    await user.keyboard("{Enter}");

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  test("Cancelar consulta confirma uma vez e devolve o foco a quem abriu", async () => {
    const { user, onConfirm } = await setup();

    await user.click(screen.getByRole("button", { name: "Cancelar consulta" }));

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir" })).toHaveFocus();
  });

  test.each([
    ["Esc", async (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Escape}")],
    [
      "o botão Voltar",
      async (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole("button", { name: "Voltar" })),
    ],
  ])("%s fecha sem cancelar e devolve o foco a quem abriu", async (_name, close) => {
    const { user, onConfirm } = await setup();

    await close(user);

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir" })).toHaveFocus();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
