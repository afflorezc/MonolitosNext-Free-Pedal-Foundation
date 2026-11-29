import { expect, test, type Locator } from "@playwright/test";
import { longTableUnbroken, longUnbroken } from "./fixtures";

async function expectWrappedInsideContainer(locator: Locator) {
  await expect(locator).toBeVisible();
  const metrics = await locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const rects = Array.from(range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0);
    return {
      lineRects: rects.length,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    };
  });
  expect(metrics.lineRects).toBeGreaterThan(1);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
}

test("schema-valid long strings wrap without clipping at every viewport", async ({ page }, testInfo) => {
  await page.goto("/e2e-preview?view=stress");
  await page.waitForLoadState("networkidle");

  await expectWrappedInsideContainer(page.getByRole("button", { name: longUnbroken, exact: true }));
  await expectWrappedInsideContainer(page.locator('[data-artifact-type="metric_grid"] dt'));
  const tableArtifact = page.locator('[data-artifact-type="data_table"]');
  const tableRegion = tableArtifact.getByRole("region", { name: "Celda sin espacios de 1000 caracteres" });
  const tableCell = tableRegion.locator("tbody td");
  await expect(tableCell).toHaveText(longTableUnbroken);
  await expectWrappedInsideContainer(tableCell);
  const tableBounds = await tableRegion.evaluate((region) => {
    const table = region.querySelector("table");
    const cell = region.querySelector("tbody td");
    return {
      regionClientWidth: region.clientWidth,
      regionScrollWidth: region.scrollWidth,
      tableWidth: table?.getBoundingClientRect().width ?? 0,
      cellWidth: cell?.getBoundingClientRect().width ?? 0,
    };
  });
  expect(tableBounds.tableWidth).toBeLessThanOrEqual(Math.max(tableBounds.regionClientWidth, 640) + 1);
  expect(tableBounds.cellWidth).toBeLessThanOrEqual(tableBounds.tableWidth + 1);
  expect(tableBounds.regionScrollWidth).toBeLessThanOrEqual(Math.max(tableBounds.regionClientWidth, 640) + 1);
  await expectWrappedInsideContainer(page.locator('[data-artifact-type="checklist"] label'));
  await expectWrappedInsideContainer(page.locator('[data-artifact-type="calendar_plan"] h3'));
  await expectWrappedInsideContainer(page.locator('[data-artifact-type="calendar_plan"] li p').first());
  await expectWrappedInsideContainer(page.locator('[data-session-title="true"]').filter({ visible: true }).first());

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("long-strings.png"), fullPage: true });
});
