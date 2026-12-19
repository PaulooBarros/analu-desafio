import type { Appointment } from "@analu/shared";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { RescheduleDialog } from "./reschedule-dialog";

// qua 03/02/2027 12:00 em São Paulo.
const NOW = "2027-02-03T15:00:00Z";

/** Consulta de qua 03/02/2027 às 10:00 (São Paulo). */
const APPOINTMENT: Appointment = {
  id: "natalia",
  professionalId: "prof-rafael",
  serviceId: "retorno",
  patientName: "Natália Lima",
  startsAt: "2027-02-03T13:00:00.000Z",
  endsAt: "2027-02-03T13:15:00.000Z",
  status: "pending",
  isOverride: false,
};

/** Um botão "Abrir" faz o papel do ⋯: o modal só existe depois de clicar nele. */
function Harness({
  onSubmit,
  pending = false,
  error = null,
}: {
  onSubmit: (startsAt: string) => void;
  pending?: boolean;
  error?: string | null;
}) {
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
        <RescheduleDialog
          appointment={APPOINTMENT}
          now={NOW}
          pending={pending}
          error={error}
          onSubmit={onSubmit}
          onClose={() => setOpen(false)}
          fallbackFocusRef={fallbackRef}
        />
      )}
    </>
  );
}

async function setup(props: { pending?: boolean; error?: string | null } = {}) {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<Harness onSubmit={onSubmit} {...props} />);
  await user.click(screen.getByRole("button", { name: "Abrir" }));
  return {
    user,
    onSubmit,
    dateField: screen.getByLabelText("Nova data"),
    timeField: screen.getByLabelText("Novo horário"),
  };
}

describe("RescheduleDialog", () => {
  test("abre com o nome do paciente, o horário atual e os campos já preenchidos", async () => {
    const { dateField, timeField } = await setup();

    const dialog = screen.getByRole("dialog", { name: "Remarcar consulta de Natália Lima" });
    expect(dialog).toHaveAccessibleDescription(
      "Horário atual: quarta-feira, 3 de fevereiro, às 10:00 (fuso da clínica, São Paulo).",
    );
    expect(dateField).toHaveValue("2027-02-03");
    expect(timeField).toHaveValue("10:00");
  });

  test("o foco vai para dentro do modal, no primeiro campo", async () => {
    const { dateField } = await setup();

    expect(dateField).toHaveFocus();
  });

  test("remarcar envia o novo horário convertido do fuso da clínica para UTC", async () => {
    const { user, onSubmit, dateField, timeField } = await setup();

    await user.clear(dateField);
    await user.type(dateField, "2027-02-10");
    await user.clear(timeField);
    await user.type(timeField, "14:30");
    await user.click(screen.getByRole("button", { name: "Remarcar" }));

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("2027-02-10T17:30:00.000Z");
  });

  test("horário que já passou mostra o motivo e não envia", async () => {
    const { user, onSubmit, timeField } = await setup();

    await user.clear(timeField);
    await user.type(timeField, "11:00");
    await user.click(screen.getByRole("button", { name: "Remarcar" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Escolha um horário que ainda não passou.");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test("o erro do servidor aparece dentro do modal", async () => {
    await setup({ error: "horário já ocupado" });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível remarcar: horário já ocupado",
    );
  });

  test("enquanto salva, o botão de remarcar fica desabilitado", async () => {
    await setup({ pending: true });

    expect(screen.getByRole("button", { name: "Remarcando…" })).toBeDisabled();
  });

  test.each([
    ["Esc", async (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Escape}")],
    [
      "o botão Voltar",
      async (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole("button", { name: "Voltar" })),
    ],
  ])("%s fecha sem enviar e devolve o foco a quem abriu", async (_name, close) => {
    const { user, onSubmit } = await setup();

    await close(user);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir" })).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
