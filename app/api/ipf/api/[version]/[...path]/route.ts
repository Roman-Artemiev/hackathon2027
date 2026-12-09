import { handleIpf } from "@/lib/ipf/api";

// Mock IP Fabric instance. Set IPF_URL=http://localhost:3000/api/ipf and the client in
// lib/sources/ipfabric.ts talks to this exactly as to a real box: /api/ipf/api/v7.0/tables/...
// If IPF_MOCK_TOKEN is set, requests must carry it in the X-API-Token header.

type Ctx = { params: Promise<{ version: string; path: string[] }> };

async function handle(req: Request, ctx: Ctx) {
  const expected = process.env.IPF_MOCK_TOKEN?.trim();
  const given = req.headers.get("x-api-token");
  if (expected && given !== expected) {
    return Response.json({ code: "API_INVALID_TOKEN", message: "Invalid or missing X-API-Token" }, { status: 401 });
  }
  const { version, path } = await ctx.params;
  if (!/^v\d+(\.\d+)?$/.test(version)) {
    return Response.json({ code: "NOT_FOUND", message: `Unknown API version ${version}` }, { status: 404 });
  }

  let body: unknown;
  if (req.method === "POST") {
    try {
      const raw = await req.text();
      body = raw ? JSON.parse(raw) : {};
    } catch {
      return Response.json({ code: "VALIDATION_ERROR", message: "Body must be JSON" }, { status: 400 });
    }
  }

  const res = handleIpf({ method: req.method, path, body, search: new URL(req.url).searchParams });
  if (res.text !== undefined) {
    return new Response(res.text, { status: res.status, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  return Response.json(res.json, { status: res.status });
}

export const GET = handle;
export const POST = handle;
