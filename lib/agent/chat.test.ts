import { readUIMessageStream, type UIMessage } from "ai";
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

beforeEach(() => {
  process.env.REPLAY_DELAY_MS = "0";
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
});
