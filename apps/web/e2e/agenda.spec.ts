// E2E da agenda: navegador em Tóquio (playwright.config.ts), relógio parado e só teclado.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DateTime } from "luxon";

// "Agora" fixo: quarta 03/02/2027, 15:00 em São Paulo. Em Tóquio já é quinta, 03:00: se a tela
// usasse o fuso do navegador, "hoje" seria quinta. A API fake gera as consultas a partir deste
// instante (sempre as mesmas), por isso o teste sabe quem está em cada dia.
const NOW = DateTime.fromISO("2027-02-03T15:00:00", { zone: "America/Sao_Paulo" });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW.toMillis());
  await page.goto("/agenda");
  // A API fake responde depois de 200 a 800 ms.
  await expect(menuButtons(page).first()).toBeVisible();
});

/** Os botões ⋯ da lista, na ordem da lista. */
function menuButtons(page: Page) {
  return page.getByRole("button", { name: /^Ações da consulta de / });
}

/**
 * Aperta a tecla até o foco chegar no elemento, como alguém andando pela página com Tab.
 * Para depois de `limit` toques, para um caminho errado não virar um laço sem fim.
 */
async function pressUntilFocused(page: Page, key: "Tab" | "Shift+Tab", target: Locator) {
  const limit = 30;
  for (let presses = 0; presses < limit; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

/** Escolhe uma opção do filtro de status só com teclado: vai até ele, abre e desce até ela. */
async function chooseStatus(page: Page, option: string) {
  const status = page.getByRole("combobox", { name: "Status" });
  await pressUntilFocused(page, "Shift+Tab", status);
  await page.keyboard.press("Enter"); // abre a lista
  await page.keyboard.press("Home"); // "Todos", a primeira opção
  // Desce até a opção ficar ativa: o combobox aponta para ela com aria-activedescendant.
  const optionId = await page.getByRole("option", { name: option }).getAttribute("id");
  for (let presses = 0; presses < 6; presses++) {
    if ((await status.getAttribute("aria-activedescendant")) === optionId) break;
    await page.keyboard.press("ArrowDown");
  }
  await page.keyboard.press("Enter"); // escolhe e fecha
  await expect(status).toHaveText(option);
}

test("só com teclado: semana, dia, filtro, ação pelo ⋯ e Esc em outro menu", async ({ page }) => {
  const dayTitle = page.getByRole("heading", { level: 2 });

  await test.step("hoje é quarta no fuso da clínica, mesmo com o navegador já na quinta", async () => {
    await expect(dayTitle).toHaveText("quarta-feira, 3 de fevereiro");
    await expect(page.getByRole("button", { name: /^qua 3\b/ })).toHaveAttribute(
      "aria-current",
      "date",
    );
  });

  await test.step("Tab até a navegação e volta uma semana", async () => {
    await pressUntilFocused(page, "Tab", page.getByRole("button", { name: "Semana anterior" }));
    await page.keyboard.press("Enter");
    await expect(page.getByText("25 a 31 de janeiro de 2027")).toBeVisible();
  });

  await test.step("escolhe a segunda, 25 de janeiro, na faixa de dias", async () => {
    const monday = page.getByRole("button", { name: /^seg 25\b/ });
    await pressUntilFocused(page, "Tab", monday);
    await page.keyboard.press("Enter");
    await expect(monday).toHaveAttribute("aria-pressed", "true");
    await expect(dayTitle).toHaveText("segunda-feira, 25 de janeiro");
  });

  await test.step("volta ao filtro de status e escolhe Confirmadas", async () => {
    await chooseStatus(page, "Confirmadas");
    await expect(menuButtons(page)).toHaveCount(2);
    await expect(menuButtons(page).last()).toHaveAccessibleName(
      "Ações da consulta de Marcos Barros às 15:00",
    );
  });

  await test.step("abre o ⋯ da última consulta com Enter; as setas pulam o item desabilitado", async () => {
    await pressUntilFocused(page, "Tab", menuButtons(page).last());
    await page.keyboard.press("Enter");

    const menu = page.getByRole("menu");
    // Confirmada e já passou: Confirmar está desabilitado, à vista, e o Enter foca o próximo.
    await expect(menu.getByRole("menuitem", { name: /^Confirmar / })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(menu.getByRole("menuitem", { name: "Remarcar" })).toBeFocused();
    // ↑ no primeiro habilitado pula o Confirmar e dá a volta até o último.
    await page.keyboard.press("ArrowUp");
    await expect(menu.getByRole("menuitem", { name: "Marcar como não compareceu" })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(menu.getByRole("menuitem", { name: "Marcar como realizada" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toHaveCount(0);
  });

  await test.step("realizada, a consulta sai da lista de confirmadas; o foco vai ao título do dia", async () => {
    await expect(
      page.getByText(
        "Consulta de Marcos Barros marcada como realizada. A consulta saiu da lista por causa do filtro de status.",
      ),
    ).toBeVisible();
    await expect(menuButtons(page)).toHaveCount(1);
    // O ⋯ do Marcos sumiu junto com a consulta: o foco não pode ficar perdido no body.
    await expect(dayTitle).toBeFocused();
  });

  await test.step("de volta a Todos, Marcos Barros aparece como Realizada", async () => {
    await chooseStatus(page, "Todos");
    const marcos = page.getByRole("listitem").filter({ hasText: "Marcos Barros" });
    await expect(marcos.getByText("Realizada")).toBeVisible();
  });

  const gabrielaMenu = page.getByRole("button", {
    name: "Ações da consulta de Gabriela Souza às 10:00",
  });

  await test.step("Esc fecha outro menu e devolve o foco ao ⋯ dele", async () => {
    await pressUntilFocused(page, "Tab", gabrielaMenu);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(gabrielaMenu).toBeFocused();
  });

  await test.step("sem filtro, a ação muda o status e o foco volta ao ⋯", async () => {
    // ↑ no botão abre o menu já no último item habilitado.
    await page.keyboard.press("ArrowUp");
    await expect(page.getByRole("menuitem", { name: "Marcar como não compareceu" })).toBeFocused();
    await page.keyboard.press("Enter");

    const gabriela = page.getByRole("listitem").filter({ hasText: "Gabriela Souza" });
    await expect(gabriela.getByText("Não compareceu")).toBeVisible();
    await expect(gabrielaMenu).toBeFocused();
  });
});

test("sem violações sérias de acessibilidade (axe): tela, menu ⋯ e os dois modais", async ({
  page,
}) => {
  /** Violações sérias ou críticas, resumidas para a mensagem de erro ficar legível. */
  async function seriousViolations() {
    const results = await new AxeBuilder({ page }).analyze();
    return results.violations
      .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
      .map((violation) => ({
        rule: violation.id,
        help: violation.help,
        where: violation.nodes.map((node) => node.target.join(" ")),
      }));
  }

  /** Abre o ⋯ da última consulta de hoje (Ana Barros, 16:30, ainda vai acontecer). */
  async function openLastMenu() {
    await menuButtons(page).last().focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
  }

  await test.step("tela carregada", async () => {
    expect(await seriousViolations()).toEqual([]);
  });

  await test.step("menu ⋯ aberto", async () => {
    await openLastMenu();
    expect(await seriousViolations()).toEqual([]);
  });

  await test.step("confirmação de cancelar", async () => {
    await page.getByRole("menuitem", { name: "Cancelar" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alertdialog")).toBeVisible();
    expect(await seriousViolations()).toEqual([]);
    await page.keyboard.press("Escape");
  });

  await test.step("modal de remarcar", async () => {
    await openLastMenu();
    await page.getByRole("menuitem", { name: "Remarcar" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await seriousViolations()).toEqual([]);
  });
});
