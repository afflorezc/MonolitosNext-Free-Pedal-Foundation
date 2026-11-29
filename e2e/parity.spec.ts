import { expect, test } from "@playwright/test";
import { testAdminUser, testAssistantSettings, testRiderProfile, testStats, testTestProfile } from "./fixtures";

test("onboarding posts a complete rider profile and opens profile preview", async ({ page }) => {
  let payload: Record<string, unknown> | null = null;
  await page.route("**/api/profile/me/onboarding", async (route) => {
    payload = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ profile: testRiderProfile }) });
  });
  await page.goto("/e2e-preview?view=onboarding");
  await page.getByLabel("Objetivo").selectOption("potencia");
  await page.getByLabel("Potenciómetro").check();
  await page.getByRole("button", { name: "Completar onboarding" }).click();
  await expect(page).toHaveURL(/view=profile/);
  expect(payload).toMatchObject({ goal: "potencia", availableDays: 3, equipment: { has_power_meter: true } });
});

test("profile editor saves FTP and equipment changes", async ({ page }) => {
  let payload: Record<string, unknown> | null = null;
  await page.route("**/api/profile/me", async (route) => {
    payload = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ profile: { ...testRiderProfile, ftpWatts: 240 } }) });
  });
  await page.goto("/e2e-preview?view=profile");
  await page.getByLabel("FTP medido (W)").fill("240");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  const confirmation = page.getByRole("dialog", { name: "Confianza del FTP" });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "Sí, confianza alta" }).click();
  await expect(page.getByRole("status")).toContainText("Perfil actualizado");
  expect(payload).toMatchObject({ ftpWatts: 240, trainingBasis: "power", ftpConfidence: "high", ftpStatus: "measured" });
});

test("admin can create and duplicate owned test profiles", async ({ page }) => {
  const created = { ...testTestProfile, id: "dddddddd-1111-4ddd-8ddd-dddddddddddd", label: "Nuevo perfil" };
  const duplicate = { ...created, id: "eeeeeeee-1111-4eee-8eee-eeeeeeeeeeee", label: "Nuevo perfil (copia)" };
  let profiles = [testTestProfile];
  await page.route("**/api/admin/test-profiles", async (route) => {
    if (route.request().method() === "POST") {
      profiles = [...profiles, created];
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ profile: created }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ profiles }) });
  });
  await page.route("**/api/admin/test-profiles/*/duplicate", async (route) => {
    profiles = [...profiles, duplicate];
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ profile: duplicate }) });
  });
  await page.goto("/e2e-preview?view=admin-test-profiles");
  await page.getByPlaceholder("Nombre").fill("Nuevo perfil");
  await page.getByRole("button", { name: "Nuevo perfil" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Crear perfil" }).click();
  await expect(page.getByRole("heading", { name: "Nuevo perfil" })).toBeVisible();
  await page.getByRole("button", { name: "Duplicar" }).last().click();
  await expect(page.getByRole("heading", { name: "Nuevo perfil (copia)" })).toBeVisible();
});

test("admin user role changes and password reset use protected APIs", async ({ page }) => {
  const patched = { ...testAdminUser, role: "USER" as const };
  await page.route("**/api/admin/users/*/reset-password", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true }) });
  });
  await page.route("**/api/admin/users/*", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: patched }) });
  });
  await page.goto("/e2e-preview?view=admin-users");
  await page.getByLabel("Rol de Admin de prueba").selectOption("USER");
  await expect(page.getByLabel("Rol de Admin de prueba")).toHaveValue("USER");
  await page.getByRole("button", { name: "Restablecer contraseña" }).click();
  await page.getByPlaceholder("Nueva contraseña").fill("NewPassword123");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByPlaceholder("Nueva contraseña")).not.toBeVisible();
});

test("admin assistant settings and aggregate stats render without remote calls", async ({ page }, testInfo) => {
  let settingsPayload: Record<string, unknown> | null = null;
  await page.route("**/api/admin/assistant", async (route) => {
    if (route.request().method() === "PUT") settingsPayload = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: { ...testAssistantSettings, ...(settingsPayload ?? {}) } }) });
  });
  await page.route("**/api/admin/stats/users?*", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ stats: testStats }) });
  });
  await page.goto("/e2e-preview?view=admin-assistant");
  await expect(page.getByLabel("Proveedor")).toHaveValue("ollama");
  await page.getByLabel("Proveedor").selectOption("deepseek");
  await expect(page.getByLabel("Modelo")).toHaveValue("llama3.1");
  await page.getByRole("button", { name: "Usar deepseek-flash" }).click();
  await expect(page.getByLabel("Modelo")).toHaveValue("deepseek-flash");
  await page.getByLabel("Temperatura").fill("0.4");
  await page.getByRole("button", { name: "Guardar configuración" }).click();
  await expect(page.getByRole("status")).toContainText("Configuración guardada");
  expect(settingsPayload).toMatchObject({ provider: "deepseek", model: "deepseek-flash", temperature: 0.4 });
  await page.screenshot({ path: testInfo.outputPath("admin-assistant.png"), fullPage: true });
  await page.goto("/e2e-preview?view=admin-stats");
  await page.getByRole("button", { name: "Usuarios", exact: true }).click();
  await expect(page.getByText("Total de Usuarios", { exact: true })).toBeVisible();
  await expect(page.getByText("3", { exact: true }).first()).toBeVisible();
  await page.goto("/e2e-preview?view=admin-audit");
  await expect(page.getByText("Perfil de Prueba Creado", { exact: true })).toBeVisible();
});
