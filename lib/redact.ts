// Server-side diagnostics must never include configured credentials, even when
// providers echo request headers or URLs. Read at call time to cover key rotation.
export function redact(message: string, extraSecrets: readonly string[] = []): string {
  const secrets = new Set(extraSecrets);
  for (const [name, value] of Object.entries(process.env)) {
    if (/(?:TOKEN|SECRET|PASSWORD|API_KEY|PRIVATE_KEY|QUERY_USER)/i.test(name) && value?.trim()) {
      secrets.add(value.trim());
    }
  }
  const user = process.env.BETTERSTACK_QUERY_USER?.trim();
  const password = process.env.BETTERSTACK_QUERY_PASSWORD?.trim();
  if (user && password) secrets.add(Buffer.from(`${user}:${password}`).toString("base64"));

  const variants = [...secrets].filter(Boolean).flatMap((value) => [value, encodeURIComponent(value)]);
  let out = message;
  for (const value of [...new Set(variants)].sort((a, b) => b.length - a.length)) {
    out = out.split(value).join("***");
  }
  return out
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+\/-]+=*/gi, "$1 ***")
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, "$1***@")
    .replace(/(api\.telegram\.org\/bot)[^\s/?]+/gi, "$1***");
}
