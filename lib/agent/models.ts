// Models the chat can switch between. Shared by client (picker) and server (allowlist). No secrets here.

export const MODELS = [
  { id: "grok-4.20-0309-non-reasoning", label: "Grok 4.20 Fast", hint: "no reasoning, ~1s per step" },
  { id: "grok-4.20-0309-reasoning", label: "Grok 4.20", hint: "light reasoning" },
  { id: "grok-4.3", label: "Grok 4.3", hint: "reasoning, slower" },
  { id: "grok-4.7", label: "Grok 4.7", hint: "newest, reasoning" },
  { id: "replay", label: "Replay", hint: "offline, scripted run, no LLM" },
] as const;

export type ModelId = (typeof MODELS)[number]["id"];
export const DEFAULT_MODEL: ModelId = "grok-4.20-0309-non-reasoning";

export const isModelId = (v: unknown): v is ModelId => MODELS.some((m) => m.id === v);
export const modelLabel = (id: string) =>
  MODELS.find((m) => m.id === id)?.label ?? id.replace(/^grok-/i, "Grok ").replace(/-/g, " ");
