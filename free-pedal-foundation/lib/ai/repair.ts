export function buildStructuredRepairPrompt(rawResponse: string, validationError: string): string {
  return `JSON inválido:\n${rawResponse || "(sin respuesta)"}\n\nError de validación:\n${validationError}\n\nConserva los hechos y corrige solo el formato.`;
}
