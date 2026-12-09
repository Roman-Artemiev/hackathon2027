import { handleWebhook } from "@/lib/betterstack/webhook";

// Better Stack outgoing incident webhook receiver.
// Configure in Better Stack: POST https://<host>/api/betterstack/webhook?token=$BETTERSTACK_WEBHOOK_SECRET
export async function POST(req: Request) {
  const { status, body } = await handleWebhook(req);
  return Response.json(body, { status });
}
