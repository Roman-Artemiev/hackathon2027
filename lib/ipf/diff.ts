// Line diff for config text (LCS). Used by the client to turn two config versions into a change.

export type DiffLine = { line: number; op: " " | "+" | "-"; text: string };

/** Lines that change on every save and would drown the real change. */
const VOLATILE = [/^! Last configuration change/, /^! NVRAM config last updated/, /^ntp clock-period/, /^# config hash/];

export function diffLines(before: string, after: string, context = 2): DiffLine[] {
  const a = before.replace(/\n$/, "").split("\n");
  const b = after.replace(/\n$/, "").split("\n");
  const n = a.length;
  const m = b.length;
  // LCS table (configs are a few hundred lines, so O(n*m) is fine).
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);

  const all: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      all.push({ line: j + 1, op: " ", text: b[j] });
      i++;
      j++;
    } else if (j < m && (i >= n || L[i][j + 1] > L[i + 1][j])) {
      all.push({ line: j + 1, op: "+", text: b[j] });
      j++;
    } else {
      all.push({ line: j + 1, op: "-", text: a[i] });
      i++;
    }
  }
  const real = (l: DiffLine) => l.op !== " " && !VOLATILE.some((re) => re.test(l.text));
  const keep = new Set<number>();
  all.forEach((l, k) => {
    if (!real(l)) return;
    for (let x = Math.max(0, k - context); x <= Math.min(all.length - 1, k + context); x++) keep.add(x);
  });
  return all.filter((l, k) => keep.has(k) && (l.op === " " || real(l)));
}

/** Config section of a line: nearest preceding top-level line, or "global" for top-level lines. */
export function sectionOf(config: string, lineNo: number): string {
  const lines = config.split("\n");
  const own = lines[lineNo - 1];
  if (own !== undefined && !/^[\s!#]/.test(own)) return "global";
  for (let k = Math.min(lineNo, lines.length) - 1; k >= 0; k--) {
    const l = lines[k];
    if (l && !/^[\s!#]/.test(l)) return l.trim();
  }
  return "global";
}
