import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isUtf8 } from "node:buffer";

export const commitPattern = /^[0-9a-f]{40}$/;
export const remotePattern = /^https:\/\/github\.com\/[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MiB = 1024 * 1024;

export function check(ok, message) {
  if (!ok) throw new Error(message);
}

export function hashTree(files) {
  const hash = createHash("sha256");
  const paths = [...files.keys()].map(p => Buffer.from(p)).sort(Buffer.compare);
  for (const path of paths) {
    const bytes = files.get(path.toString());
    hash.update(path).update("\0").update(String(bytes.length)).update("\0").update(bytes);
  }
  return hash.digest("hex");
}

// No checkout, hooks, credential helpers, submodule traversal, filters or package installs.
function git(cwd, args, input) {
  return execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "http.followRedirects=false",
    "-c", "fetch.fsckObjects=true", ...args], {
    cwd, input, timeout: 90_000, maxBuffer: 160 * MiB, stdio: ["pipe", "pipe", "pipe"],
    env: {
      PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_ALLOW_PROTOCOL: "https", GIT_TERMINAL_PROMPT: "0", GIT_NO_REPLACE_OBJECTS: "1",
    },
  });
}

// A documentation alias is hashed as its Git blob. Never resolve a link on disk.
export function validateLinks(files, modes, registry) {
  const doc = /^[a-zA-Z0-9_-]+\.md$/;
  for (const [path, mode] of modes) {
    if (mode !== "120000") continue;
    const target = files.get(path).toString();
    check(!registry && doc.test(path) && doc.test(target) && modes.get(target) === "100644",
      "Only root Markdown aliases to regular sibling documents are allowed in plugin sources");
  }
}

export function readTree(cwd, commit, registry = false) {
  check(commitPattern.test(commit), "Expected a full lower-case commit SHA");
  check(git(cwd, ["cat-file", "-t", commit]).toString().trim() === "commit", "Not a commit");
  const tree = git(cwd, ["ls-tree", "-rlz", commit]);
  check(isUtf8(tree), "Tree paths must be UTF-8");
  const entries = tree.toString().split("\0").slice(0, -1);
  check(entries.length <= (registry ? 15000 : 4000), "Too many files");
  let total = 0;
  const seen = new Set();
  const rows = entries.map(line => {
    const parsed = /^(100644|100755|120000) blob ([a-f0-9]{40}) +(\d+)\t(.+)$/u.exec(line);
    check(parsed, "Unsupported Git object or submodule");
    const [, mode, oid, size, path] = parsed;
    const key = path.normalize("NFC").toLowerCase();
    check(!seen.has(key) && !/[\p{Cc}\p{Cf}\\:]/u.test(path) &&
      !key.split("/").some(p => !p || p === ".git" || p === "." || p === ".."), "Unsafe or ambiguous path");
    seen.add(key);
    total += Number(size);
    check(Number(size) <= 8 * MiB && total <= (registry ? 128 : 48) * MiB, "Tree exceeds size limits");
    return { oid, size: Number(size), path, mode };
  });
  const blobs = git(cwd, ["cat-file", "--batch"], rows.map(r => r.oid + "\n").join(""));
  const files = new Map();
  const modes = new Map();
  let start = 0;
  for (const { oid, size, path, mode } of rows) {
    const header = blobs.indexOf(10, start);
    check(blobs.toString("ascii", start, header) === `${oid} blob ${size}`, "Missing Git object");
    const bytes = blobs.subarray(header + 1, header + 1 + size);
    start = header + 2 + size;
    check(bytes.length === size && blobs[start - 1] === 10, "Truncated Git object");
    check(!bytes.subarray(0, 45).toString().startsWith("version https://git-lfs.github.com/spec/"), "LFS pointer");
    files.set(path, bytes);
    modes.set(path, mode);
  }
  validateLinks(files, modes, registry);
  return { files, total, modes };
}

export function fetchTree(remote, commit, registry = false) {
  check(typeof remote === "string" && remotePattern.test(remote), "Expected https://github.com/owner/repo");
  check(typeof commit === "string" && commitPattern.test(commit), "Expected a full lower-case commit SHA");
  const dir = mkdtempSync(join(tmpdir(), "hexu-tree-"));
  try {
    git(dir, ["init", "--quiet", "--bare", "--template="]);
    git(dir, ["fetch", "--quiet", "--depth=1", "--no-tags", "--no-recurse-submodules", remote, commit]);
    check(git(dir, ["rev-parse", "FETCH_HEAD"]).toString().trim() === commit, "Fetched another revision");
    return readTree(dir, commit, registry);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const [, , remote, commit] = process.argv;
  console.log(hashTree(fetchTree(remote, commit).files));
}
