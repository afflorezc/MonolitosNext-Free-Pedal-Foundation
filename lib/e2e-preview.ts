export const E2E_PREVIEW_SECRET_HEADER = "x-e2e-preview-secret";

export function isE2EPreviewRequest(request: Request | null | undefined): boolean {
  if (!request) return false;
  const enabled = process.env.E2E_PREVIEW === "true";
  const secret = process.env.E2E_PREVIEW_SECRET;
  if (!enabled || !secret) return false;
  return request.headers.get(E2E_PREVIEW_SECRET_HEADER) === secret;
}
