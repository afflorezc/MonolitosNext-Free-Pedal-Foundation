import { OllamaError } from "@/lib/errors";

export class ModelCallBudget {
  private remaining: number;

  constructor(maxCalls: number) {
    if (!Number.isInteger(maxCalls) || maxCalls < 1) {
      throw new Error("maxCalls must be a positive integer.");
    }
    this.remaining = maxCalls;
  }

  consume(): void {
    if (this.remaining <= 0) {
      throw new OllamaError("El asistente alcanzó su límite interno de trabajo.");
    }
    this.remaining -= 1;
  }

  get available(): number {
    return this.remaining;
  }
}
