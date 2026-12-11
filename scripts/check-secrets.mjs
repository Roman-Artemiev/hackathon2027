import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const config = join(root, ".gitleaks.toml");
function scan(args) {
  const result = spawnSync("gitleaks", [...args, "--config", config, "--redact", "--no-banner"], { cwd: root, stdio: "inherit" });
  if (result.error) throw new Error("Install gitleaks v8.30.1 and ensure it is on PATH before running this check.");
  return result.status ?? 1;
}

// Copy tracked and non-ignored source only: local runtime credentials and build
// caches are intentionally excluded. Changed and newly added files are included.
const temp = mkdtempSync(join(tmpdir(), "hackathon-secrets-"));
try {
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
  for (const file of new Set(files)) {
    const source = resolve(root, file);
    try { if (!statSync(source).isFile()) continue; }
    catch (error) { if (error.code === "ENOENT") continue; throw error; }
    const destination = join(temp, file);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(source, destination);
  }
  const history = scan(["git", "--log-opts=--all --reflog --full-history"]);
  const current = scan(["dir", temp]);
  process.exitCode = history || current;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
