import { createUIMessageStreamResponse, type UIMessage } from "ai";
import { chatStream } from "@/lib/agent/chat";

export const maxDuration = 60;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();
  return createUIMessageStreamResponse({ stream: chatStream(messages, req.signal) });
}
