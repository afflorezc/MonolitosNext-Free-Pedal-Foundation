import { expect, test } from "@playwright/test";

test("chat room keeps document scroll locked to the viewport", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/e2e-preview?view=chat");
  await page.waitForLoadState("networkidle");

  const metrics = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
  }));
  expect(metrics.scrollHeight).toBe(metrics.clientHeight);
  expect(errors).toEqual([]);
});

test("chat pending state shows an animated sending indicator", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));

  await page.route("**/api/conversations/*/messages", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        userMessage: {
          id: "99999999-9999-4999-8999-999999999999",
          conversationId: "22222222-2222-4222-8222-222222222222",
          clientMessageId: null,
          sequence: 99,
          role: "user",
          content: "Nueva consulta de prueba",
          structured: null,
          scope: null,
          toolCalls: null,
          usage: null,
          createdAt: "2026-11-27T12:00:00.000Z",
          metadata: null,
        },
        assistantMessage: {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          conversationId: "22222222-2222-4222-8222-222222222222",
          clientMessageId: null,
          sequence: 100,
          role: "assistant",
          content: "Respuesta de prueba.",
          structured: null,
          scope: null,
          toolCalls: null,
          usage: null,
          createdAt: "2026-11-27T12:00:01.000Z",
          metadata: null,
        },
      }),
    });
  });

  await page.goto("/e2e-preview?view=chat");
  await page.waitForLoadState("networkidle");

  await page.getByLabel("Mensaje para el coach").fill("Nueva consulta de prueba");
  await page.getByRole("button", { name: "Enviar", exact: true }).click();

  await expect(page.getByTestId("sending-indicator")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enviar", exact: true })).not.toBeVisible();

  await expect(page.getByTestId("sending-indicator")).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Enviar", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});