import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { E2E_PREVIEW_SECRET_HEADER, isE2EPreviewRequest } from "@/lib/e2e-preview";

const originalPreview = process.env.E2E_PREVIEW;
const originalSecret = process.env.E2E_PREVIEW_SECRET;

afterEach(() => {
  if (originalPreview === undefined) delete process.env.E2E_PREVIEW;
  else process.env.E2E_PREVIEW = originalPreview;
  if (originalSecret === undefined) delete process.env.E2E_PREVIEW_SECRET;
  else process.env.E2E_PREVIEW_SECRET = originalSecret;
});

describe("E2E preview guard", () => {
  it("requires enablement, a configured secret, and a matching request header", () => {
    process.env.E2E_PREVIEW = "true";
    process.env.E2E_PREVIEW_SECRET = "secret";
    expect(isE2EPreviewRequest(new Request("http://localhost/e2e-preview"))).toBe(false);
    expect(isE2EPreviewRequest(new Request("http://localhost/e2e-preview", {
      headers: { [E2E_PREVIEW_SECRET_HEADER]: "wrong" },
    }))).toBe(false);
    expect(isE2EPreviewRequest(new Request("http://localhost/e2e-preview", {
      headers: { [E2E_PREVIEW_SECRET_HEADER]: "secret" },
    }))).toBe(true);
  });

  it("returns a real 404 from the proxy when preview is disabled", async () => {
    process.env.E2E_PREVIEW = "false";
    process.env.E2E_PREVIEW_SECRET = "";
    const response = await proxy(new NextRequest("http://localhost/e2e-preview"));
    expect(response.status).toBe(404);
  });
});
