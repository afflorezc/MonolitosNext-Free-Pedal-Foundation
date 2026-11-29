import { expect, test } from "@playwright/test";

const disabledBaseURL = "http://127.0.0.1:3101";
const enabledBaseURL = "http://127.0.0.1:3100";

test("preview page and fixture APIs stay closed without the explicit secret", async ({ request, browser }) => {
  expect((await request.get(`${disabledBaseURL}/e2e-preview`)).status()).toBe(404);
  expect((await request.get(`${disabledBaseURL}/api/calendar?week=2026-11-23`)).status()).toBe(401);
  expect((await request.post(`${disabledBaseURL}/api/tools/calculate`, {
    data: { tool: "power_zones", input: { ftpWatts: 250 } },
  })).status()).toBe(401);
  expect((await request.post(`${disabledBaseURL}/api/plans/save`, {
    data: {
      sourceKey: "tool:test",
      timeZone: "UTC",
      sessions: [{
        sourceKey: "one",
        sessionDate: "2026-11-24",
        title: "Resistencia",
      }],
    },
  })).status()).toBe(401);

  const wrongSecret = await browser.newContext({
    extraHTTPHeaders: { "x-e2e-preview-secret": "wrong" },
  });
  expect((await wrongSecret.request.get(`${enabledBaseURL}/e2e-preview`)).status()).toBe(404);
  expect((await wrongSecret.request.post(`${enabledBaseURL}/api/tools/calculate`, {
    data: { tool: "power_zones", input: { ftpWatts: 250 } },
  })).status()).toBe(401);
  await wrongSecret.close();
});
