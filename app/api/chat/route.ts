import { createUIMessageStreamResponse, type UIMessage } from "ai";
import { chatStream } from "@/lib/agent/chat";
import { isModelId } from "@/lib/agent/models";

export const maxDuration = 60;

export async function POST(req: Request) {
  const { messages, mode, model }: { messages: UIMessage[]; mode?: string; model?: string } = await req.json();
  const replay = mode === "replay" || model === "replay";
  const pick = isModelId(model) && model !== "replay" ? model : undefined;
  return createUIMessageStreamResponse({ stream: chatStream(messages, req.signal, replay, pick) });
}
