import { expect, test } from "@playwright/test";

test("landing presents cycling imagery, product proof, and stable responsive layout", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Entrená ciclismo");
  const hero = page.getByRole("img", { name: "Ciclista amateur pedaleando en una ruta abierta" });
  await expect(hero).toBeVisible();
  await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  await expect(page.getByText("Ejemplo sintético", { exact: true })).toBeVisible();

  const supporting = page.getByRole("img", { name: "Ciclista preparándose para una salida de entrenamiento" });
  await supporting.scrollIntoViewIfNeeded();
  await expect.poll(() => supporting.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("landing.png"), fullPage: true });
});
