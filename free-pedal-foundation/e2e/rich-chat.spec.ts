import { expect, test } from "@playwright/test";
import { calendarSessions, richMessages } from "./fixtures";

test("rich chat renders artifacts, accessible chart data, follow-ups, and save actions", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.route("**/api/conversations/*/messages", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        userMessage: {
          ...richMessages[0],
          id: "99999999-9999-4999-8999-999999999999",
          content: "Nueva consulta de prueba",
        },
        assistantMessage: {
          ...richMessages[1],
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          content: "Respuesta de prueba con artefactos.",
        },
      }),
    });
  });

  await page.goto("/e2e-preview?view=chat");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Plan de base y métricas" })).toBeVisible();
  await expect(page.getByText("Tu FTP de referencia")).toBeVisible();
  await expect(page.getByText("Detalle de zonas")).toBeVisible();
  await expect(page.getByText("Ajustes antes de empezar")).toBeVisible();
  await expect(page.getByText("Plan de la semana")).toBeVisible();
  await expect(page.getByText("Este es un mensaje antiguo sin artefactos.", { exact: false })).toBeVisible();
  await expect(page.getByText("Ollama / fixture", { exact: true })).toBeVisible();

  const chart = page.getByRole("img", { name: "Techo de potencia por zona" });
  await expect(chart).toBeVisible();
  await page.getByRole("button", { name: "Ver tabla" }).first().click();
  await expect(page.getByRole("table", { name: "Techo de potencia por zona: datos equivalentes al gráfico" })).toBeVisible();

  await page.getByRole("button", { name: "¿Querés que adapte el plan a cuatro días?" }).click();
  await expect(page.getByLabel("Mensaje para el coach")).toHaveValue("¿Querés que adapte el plan a cuatro días?");
  await page.getByLabel("Mensaje para el coach").fill("Nueva consulta de prueba");
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByText("Nueva consulta de prueba", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Guardar en calendario" }).first().click();
  await expect(page.getByRole("button", { name: "Plan guardado" }).first()).toBeVisible();

  if ((page.viewportSize()?.width ?? 0) < 768) {
    await page.getByRole("button", { name: "Abrir navegación" }).click();
    await expect(page.getByRole("dialog", { name: "Navegación" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Navegación" })).not.toBeVisible();
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("rich-chat.png"), fullPage: true });
});

test("calendar preview exposes real session editing without remote services", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/e2e-preview?view=calendar");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Calendario", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Resistencia aeróbica/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Editar entrenamiento" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Estado").selectOption("completed");
  await dialog.getByLabel("Notas").fill("Actualizado desde Playwright.");
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText("Completada", { exact: true }).filter({ visible: true }).first()).toBeVisible();

  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    await expect(page.getByRole("table", { name: /Sesiones de la semana/ })).toBeVisible();
  } else {
    await expect(page.getByRole("heading", { name: /martes/i })).toBeVisible();
  }

  expect(calendarSessions).toHaveLength(3);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("calendar.png"), fullPage: true });
});
