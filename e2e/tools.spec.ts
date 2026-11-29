import { expect, test } from "@playwright/test";

test("tools workspace calculates locally and renders reusable artifacts", async ({ page }, testInfo) => {
  const errors: string[] = [];
  const sourceKeys: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/plans/save")) {
      const body = request.postDataJSON() as { sourceKey?: string };
      if (body.sourceKey) sourceKeys.push(body.sourceKey);
    }
  });

  await page.goto("/e2e-preview?view=tools");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Herramientas de entrenamiento" })).toBeVisible();
  await page.getByLabel("FTP en vatios").fill("250");
  await page.getByRole("button", { name: "Calcular y visualizar" }).click();
  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible();
  await expect(page.getByText("Tu FTP de referencia")).toBeVisible();
  await expect(page.getByRole("img", { name: "Techo de potencia por zona" })).toBeVisible();

  await page.getByRole("tab", { name: "Plan semanal" }).click();
  await page.getByLabel("Inicio de la semana").fill("2026-11-23");
  await page.getByRole("button", { name: "Calcular y visualizar" }).click();
  await expect(page.getByText("Plan de la semana")).toBeVisible();
  await page.getByRole("button", { name: "Guardar en calendario" }).click();
  await expect(page.getByRole("button", { name: "Plan guardado" })).toBeVisible();

  await page.getByRole("tab", { name: "Zonas de potencia" }).click();
  await page.getByRole("tab", { name: "Plan semanal" }).click();
  await page.getByRole("button", { name: "Calcular y visualizar" }).click();
  await page.getByRole("button", { name: "Guardar en calendario" }).click();
  await expect(page.getByRole("button", { name: "Plan guardado" })).toBeVisible();

  await page.reload();
  await page.waitForLoadState("networkidle");
  await page.getByRole("tab", { name: "Plan semanal" }).click();
  await page.getByLabel("Inicio de la semana").fill("2026-11-23");
  await page.getByRole("button", { name: "Calcular y visualizar" }).click();
  await page.getByRole("button", { name: "Guardar en calendario" }).click();
  await expect(page.getByRole("button", { name: "Plan guardado" })).toBeVisible();

  expect(sourceKeys).toHaveLength(3);
  expect(new Set(sourceKeys).size).toBe(1);
  expect(sourceKeys[0]).toMatch(/^tool:[a-z0-9]+$/);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("tools.png"), fullPage: true });
});
