import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelCallBudget } from "@/lib/ai/budget";
import { createAgentDeadline, throwIfAgentAborted } from "@/lib/ai/deadline";
import { AgentDeadlineError, OllamaError, RequestAbortedError } from "@/lib/errors";

afterEach(() => {
  vi.useRealTimers();
});

describe("agent runtime bounds", () => {
  it("aborts at the overall deadline and can be cleaned up", () => {
    vi.useFakeTimers();
    const deadline = createAgentDeadline(1000);
    vi.advanceTimersByTime(999);
    expect(deadline.signal.aborted).toBe(false);
    vi.advanceTimersByTime(1);
    expect(deadline.signal.aborted).toBe(true);
    expect(deadline.signal.reason).toBeInstanceOf(AgentDeadlineError);
    expect(() => throwIfAgentAborted(deadline.signal)).toThrow(AgentDeadlineError);
    deadline.cleanup();
  });

  it("forwards request cancellation and removes the upstream listener", () => {
    const upstream = new AbortController();
    const removeListener = vi.spyOn(upstream.signal, "removeEventListener");
    const deadline = createAgentDeadline(1000, upstream.signal);
    upstream.abort();
    expect(deadline.signal.reason).toBeInstanceOf(RequestAbortedError);
    deadline.cleanup();
    expect(removeListener).toHaveBeenCalled();
  });

  it("caps total model calls", () => {
    const budget = new ModelCallBudget(2);
    budget.consume();
    budget.consume();
    expect(budget.available).toBe(0);
    expect(() => budget.consume()).toThrow(OllamaError);
  });
});
