export function buildStructuredRepairPrompt(rawResponse: string, validationError: string): string {
  return `JSON inválido:\n${rawResponse || "(sin respuesta)"}\n\nError de validación:\n${validationError}\n\nConservá los hechos y corregí solo el formato.`;
}
