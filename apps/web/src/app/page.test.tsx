import { render, screen } from "@testing-library/react";
import HomePage from "./page";

// Teste de fumaça: prova que Vitest + jsdom + Testing Library estão configurados.
test("mostra o título da agenda", () => {
  render(<HomePage />);

  expect(screen.getByRole("heading", { name: "Agenda da clínica" })).toBeInTheDocument();
});
