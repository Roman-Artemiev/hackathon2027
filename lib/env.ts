// Single place that decides which integrations are live. Server-only.
// A source is "live" only when all its credentials are present; otherwise it uses the mock.
// DATA_MODE=mock forces every source to the mock (safe mode for the pitch).

const read = (k: string) => {
  const v = process.env[k]?.trim();
  return v ? v : undefined;
};

const forceMock = read("DATA_MODE") === "mock";

export const env = {
  xai: {
    apiKey: read("XAI_API_KEY"),
    model: read("XAI_MODEL") ?? "grok-4.3",
  },
  betterstack: {
    token: read("BETTERSTACK_API_TOKEN"),
  },
  ipf: {
    url: read("IPF_URL")?.replace(/\/+$/, ""),
    token: read("IPF_TOKEN"),
  },
};

export const live = {
  xai: !!env.xai.apiKey,
  betterstack: !forceMock && !!env.betterstack.token,
  ipf: !forceMock && !!env.ipf.url && !!env.ipf.token,
};
