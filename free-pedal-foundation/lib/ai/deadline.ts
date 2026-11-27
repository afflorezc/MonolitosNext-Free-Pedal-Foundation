import { AgentDeadlineError, AppError, RequestAbortedError } from "@/lib/errors";

export interface AgentDeadline {
  signal: AbortSignal;
  cleanup: () => void;
}

export function createAgentDeadline(timeoutMs: number, upstreamSignal?: AbortSignal): AgentDeadline {
  const controller = new AbortController();
  let cleaned = false;

  const timeout = setTimeout(() => {
    if (!controller.signal.aborted) controller.abort(new AgentDeadlineError());
  }, timeoutMs);

  const forwardAbort = () => {
    if (!controller.signal.aborted) controller.abort(new RequestAbortedError());
  };

  if (upstreamSignal?.aborted) {
    forwardAbort();
  } else {
    upstreamSignal?.addEventListener("abort", forwardAbort, { once: true });
  }

  return {
    signal: controller.signal,
    cleanup() {
      if (cleaned) return;
      cleaned = true;
      clearTimeout(timeout);
      upstreamSignal?.removeEventListener("abort", forwardAbort);
    },
  };
}

export function throwIfAgentAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  if (signal.reason instanceof AppError) throw signal.reason;
  throw new RequestAbortedError();
}
