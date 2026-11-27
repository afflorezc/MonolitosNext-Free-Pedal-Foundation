import { describe, expect, it } from "vitest";
import { z } from "zod";
import { MAX_JSON_BODY_BYTES, readJson } from "@/lib/api/http";

const schema = z.strictObject({ value: z.string() });

function streamedRequest(body: string): Request {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const midpoint = Math.floor(body.length / 2);
      controller.enqueue(new TextEncoder().encode(body.slice(0, midpoint)));
      controller.enqueue(new TextEncoder().encode(body.slice(midpoint)));
      controller.close();
    },
  });
  return new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: stream,
    duplex: "half",
  } as RequestInit & { duplex: "half" });
}

describe("JSON request byte limits", () => {
  it("rejects an oversized Content-Length before reading the body", async () => {
    const request = new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-length": String(MAX_JSON_BODY_BYTES + 1) },
      body: "{}",
    });
    await expect(readJson(request, schema)).rejects.toMatchObject({ status: 413, code: "PAYLOAD_TOO_LARGE" });
  });

  it("rejects chunked bodies without Content-Length when actual bytes exceed the cap", async () => {
    const request = streamedRequest(JSON.stringify({ value: "x".repeat(MAX_JSON_BODY_BYTES) }));
    expect(request.headers.get("content-length")).toBeNull();
    await expect(readJson(request, schema)).rejects.toMatchObject({ status: 413, code: "PAYLOAD_TOO_LARGE" });
  });

  it("parses valid streamed JSON and preserves schema validation", async () => {
    await expect(readJson(streamedRequest('{"value":"ok"}'), schema)).resolves.toEqual({ value: "ok" });
    await expect(readJson(streamedRequest('{"value":1}'), schema)).rejects.toMatchObject({ status: 400 });
  });
});
