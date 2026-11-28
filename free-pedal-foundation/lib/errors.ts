export class AppError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class ConfigurationError extends AppError {
  constructor(service: string) {
    super(
      `${service} no tiene configuración en el servidor.`,
      503,
      "SERVICE_NOT_CONFIGURED",
    );
    this.name = "ConfigurationError";
  }
}

export class OllamaError extends AppError {
  constructor(message = "No se pudo obtener una respuesta del asistente.") {
    super(message, 502, "OLLAMA_UNAVAILABLE");
    this.name = "OllamaError";
  }
}

export class DeepSeekError extends AppError {
  constructor(
    message = "No se pudo obtener una respuesta de DeepSeek.",
    status = 502,
    code = "DEEPSEEK_UNAVAILABLE",
    details?: unknown,
  ) {
    super(message, status, code, details);
    this.name = "DeepSeekError";
  }
}

export class AgentDeadlineError extends AppError {
  constructor() {
    super("El asistente tardó demasiado en responder.", 504, "AGENT_TIMEOUT");
    this.name = "AgentDeadlineError";
  }
}

export class RequestAbortedError extends AppError {
  constructor() {
    super("La solicitud fue cancelada.", 499, "REQUEST_ABORTED");
    this.name = "RequestAbortedError";
  }
}
