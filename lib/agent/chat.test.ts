import { APICallError, readUIMessageStream, type UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";

const doStream = vi.fn();
vi.mock("@ai-sdk/xai", () => ({
  createXai: () => () => new MockLanguageModelV4({ doStream: (...args) => doStream(...args) }),
}));

const { liveStream, replayStream } = await import("./chat");

const user: UIMessage[] = [{ id: "u1", role: "user", parts: [{ type: "text", text: "Find the Grinch" }] }];

async function finalMessage(stream: ReadableStream<never> | ReturnType<typeof replayStream>) {
  let last: UIMessage | undefined;
  for await (const m of readUIMessageStream({ stream })) last = m;
  return last!;
}

const toolNames = (m: UIMessage) => m.parts.flatMap((p) => (p.type.startsWith("tool-") ? [p.type.slice(5)] : []));
const text = (m: UIMessage) => m.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("");

const finishChunk = {
  type: "finish",
  finishReason: { unified: "stop", raw: "stop" },
  usage: {
    inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 1, text: 1, reasoning: 0 },
  },
};

/** Model stream that waits `firstMs` before its first chunk (honours abort), then `restMs` before finishing. */
function delayedStream(firstMs: number, restMs = 0) {
  return async ({ abortSignal }: { abortSignal?: AbortSignal }) => {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(resolve, firstMs);
      abortSignal?.addEventListener("abort", () => {
        clearTimeout(t);
        reject(abortSignal.reason ?? new Error("aborted"));
      });
    });
    return {
      stream: new ReadableStream({
        async start(c) {
          c.enqueue({ type: "text-start", id: "t" });
          c.enqueue({ type: "text-delta", id: "t", delta: "slow but alive" });
          await new Promise((r) => setTimeout(r, restMs));
          c.enqueue({ type: "text-end", id: "t" });
          c.enqueue(finishChunk);
          c.close();
        },
      }),
    };
  };
}

beforeEach(() => {
  process.env.REPLAY_DELAY_MS = "0";
  process.env.GROK_FIRST_CHUNK_MS = "60";
  doStream.mockReset();
});

describe("chat streams (client view)", () => {
  it("replay renders 5 completed tool parts and the answer", async () => {
    const m = await finalMessage(replayStream());
    expect(toolNames(m)).toEqual(["bstack_incident", "ipf_compare", "score_changes", "ipf_path", "ipf_path"]);
    for (const p of m.parts) if (p.type.startsWith("tool-")) expect((p as { state: string }).state).toBe("output-available");
    expect(text(m)).toMatch(/^500 alerts → 3 causes\./);
    expect(text(m)).toContain("Recommend: roll back");
  });

  it("live Grok failure falls back to replay instead of erroring", async () => {
    doStream.mockRejectedValue(new Error("429 rate limited"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const m = await finalMessage(liveStream(user));
    expect(doStream).toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(toolNames(m)).toHaveLength(5);
    expect(text(m)).toContain("switched to replay");
    expect(text(m)).toContain("Recommend: roll back");
    warn.mockRestore();
  });

  it("live Grok success is passed through untouched", async () => {
    doStream.mockResolvedValue({
      stream: new ReadableStream({
        start(c) {
          c.enqueue({ type: "text-start", id: "t" });
          c.enqueue({ type: "text-delta", id: "t", delta: "hello from grok" });
          c.enqueue({ type: "text-end", id: "t" });
          c.enqueue({
            type: "finish",
            finishReason: { unified: "stop", raw: "stop" },
            usage: {
              inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 1, text: 1, reasoning: 0 },
            },
          });
          c.close();
        },
      }),
    });
    const m = await finalMessage(liveStream(user));
    expect(text(m)).toBe("hello from grok");
    expect(toolNames(m)).toHaveLength(0);
  });

  it("watchdog: Grok silent past GROK_FIRST_CHUNK_MS aborts the call and replays", async () => {
    doStream.mockImplementation(delayedStream(2000));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const t0 = Date.now();
    const m = await finalMessage(liveStream(user));
    expect(Date.now() - t0).toBeLessThan(1500);
    const { abortSignal } = doStream.mock.calls[0][0] as { abortSignal: AbortSignal };
    expect(abortSignal.aborted).toBe(true);
    expect(String(warn.mock.calls[0]?.[1])).toMatch(/Grok sent nothing within 60 ms/);
    expect(toolNames(m)).toHaveLength(5);
    expect(text(m)).toContain("switched to replay");
    expect(text(m)).not.toContain("slow but alive");
    warn.mockRestore();
  });

  it("watchdog: first chunk in time disarms it, a slow rest of the answer is not cut", async () => {
    doStream.mockImplementation(delayedStream(10, 150));
    const m = await finalMessage(liveStream(user));
    expect(text(m)).toBe("slow but alive");
    expect(toolNames(m)).toHaveLength(0);
  });

  it("user abort is not turned into a replay", async () => {
    doStream.mockImplementation(delayedStream(2000));
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 10);
    const m = await finalMessage(liveStream(user, ac.signal));
    expect(text(m)).not.toContain("switched to replay");
  });

  it("retries a retryable Grok error once (maxRetries: 1), then replays", async () => {
    process.env.GROK_FIRST_CHUNK_MS = "5000";
    doStream.mockRejectedValue(
      new APICallError({ message: "503", url: "x", requestBodyValues: {}, statusCode: 503, isRetryable: true }),
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const m = await finalMessage(liveStream(user));
    expect(doStream).toHaveBeenCalledTimes(2);
    expect(text(m)).toContain("switched to replay");
    warn.mockRestore();
  }, 10_000);
});
