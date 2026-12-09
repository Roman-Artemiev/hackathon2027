// Deterministic helpers. Every value in the dataset is derived from a string key,
// so any row can be regenerated on demand without storing it.

export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function rngFrom(key: string) {
  let a = hash32(key);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rand = ReturnType<typeof rngFrom>;

export const int = (r: Rand, min: number, max: number) => min + Math.floor(r() * (max - min + 1));
export const pick = <T>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
export const chance = (r: Rand, p: number) => r() < p;

export function hex(key: string, len: number): string {
  let out = "";
  let i = 0;
  while (out.length < len) out += hash32(`${key}#${i++}`).toString(16).padStart(8, "0");
  return out.slice(0, len);
}

/** IP Fabric ids are numeric strings. */
export const numId = (key: string) => String(1_000_000_000 + (hash32(key) % 999_999_999));

export const mac = (key: string) => {
  const h = hex(`mac:${key}`, 12);
  return `${h.slice(0, 4)}.${h.slice(4, 8)}.${h.slice(8, 12)}`;
};

export function uuid(key: string): string {
  const h = hex(`uuid:${key}`, 32);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function ipToInt(ip: string): number {
  return ip.split(".").reduce((acc, o) => ((acc << 8) | Number(o)) >>> 0, 0);
}
export function intToIp(n: number): string {
  return [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");
}
export const ipAdd = (ip: string, n: number) => intToIp(ipToInt(ip) + n);
