import { appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { check, fetchTree, readTree } from "./hash-plugin.mjs";
import { parseRegistry, validateChange, verifySource } from "./validate.mjs";
import { diffTrees, scan } from "./security-scan.mjs";
import { publish, repo } from "./publish.mjs";
import { report, section } from "./report.mjs";

const { PR_HEAD, BASE_SHA, PR_AUTHOR } = process.env;
const parts = [], errors = [];
function logError(e, id = "") {
  const message = id + " " + e.message;
  errors.push(message);
  console.error("Validation failure", JSON.stringify(message.slice(0, 800)));
}

function audit(m, old, kind) {
  const tree = fetchTree(m.artifact.remote, m.artifact.commit);
  verifySource(m, tree.files);
  const findings = scan(tree.files, m.permissions);
  let diff;
  if (kind === "update") {
    const prior = fetchTree(old.artifact.remote, old.artifact.commit);
    verifySource(old, prior.files);
    diff = diffTrees(prior, tree, scan(prior.files, old.permissions), findings);
    console.log("Change set", JSON.stringify(diff));
  }
  console.log("Verified", m.id, m.artifact.commit, m.artifact.contentSha256, tree.files.size, tree.total);
  for (const finding of findings) console.log("Signal", JSON.stringify(finding));
  parts.push(section({ m, kind, tree, findings, diff }));
  check(!findings.some(f => f.severity === "blocker"), "Resolve scanner blockers");
}

function run() {
  const cwd = process.cwd();
  const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const current = PR_HEAD ? fetchTree(repo, PR_HEAD, true) : readTree(cwd, head, true);
  const baseline = BASE_SHA && !/^0+$/.test(BASE_SHA) ? readTree(cwd, BASE_SHA, true) : null;
  const registry = parseRegistry(current.files);
  const base = baseline && parseRegistry(baseline.files);
  const changes = baseline ? [...new Set([...baseline.files.keys(), ...current.files.keys()])].filter(path =>
    !baseline.files.get(path)?.equals(current.files.get(path) ?? Buffer.alloc(0)) ||
    current.modes.get(path) !== baseline.modes.get(path)) : [];
  const maintainer = !PR_AUTHOR || PR_AUTHOR === "maci0";
  if (changes.some(p => p.startsWith("plugins/"))) {
    check(changes.every(p => p.startsWith("plugins/")), "Submit plugins separately from registry changes");
  }
  if (base) {
    for (const [id, oldEntry] of base.plugins) {
      const renamedId = id.replace(/\/paseo-/, "/");
      const keptRenamed = maintainer && renamedId !== id &&
        registry.plugins.get(renamedId)?.artifact.commit === oldEntry.artifact.commit &&
        registry.plugins.get(renamedId)?.artifact.contentSha256 === oldEntry.artifact.contentSha256;
      check(registry.plugins.has(id) || keptRenamed, "Use revoked.json instead of deleting plugin history");
    }
    if (changes.includes("revoked.json")) {
      check(maintainer && changes.length === 1, "Revocations require a dedicated maintainer PR");
      parts.push("Revocation policy changed. Check the affected IDs before merging.");
    }
  }
  for (const [id, m] of registry.plugins) {
    try {
      const paths = changes.filter(p => p.startsWith(`plugins/${id}/`));
      const revoked = registry.revoked.some(r => r.id === id);
      if (revoked) {
        check(!paths.length, "Revoked listing cannot be modified");
        continue;
      }
      const restored = base?.revoked.some(r => r.id === id);
      if (base && !paths.length && !restored) continue;
      const old = base?.plugins.get(id);
      const kind = !base ? "snapshot" : restored ? "reinstatement" :
        validateChange(m, old, paths.some(p => p.includes("/media/") || p.endsWith("/README.md")), maintainer);
      if (PR_HEAD && !maintainer) {
        check(PR_AUTHOR?.toLowerCase() === m.author.github, "Repository owner or maintainer submission required");
      }
      audit(m, old, kind);
    } catch (e) {
      logError(e, id);
    }
  }
  if (errors.length) return;
  publish(registry, new Date().toISOString());
  if (!parts.length) parts.push("No plugin pins changed. Registry structure and published documents validated.");
  console.log("Native registry schemas passed.", registry.plugins.size, "listings,", registry.revoked.length, "revocations.");
}

try {
  run();
} catch (e) {
  logError(e);
}
if (PR_HEAD && process.env.GITHUB_OUTPUT) {
  const summary = report(parts, errors);
  appendFileSync(process.env.GITHUB_OUTPUT, "summary=" + Buffer.from(summary).toString("base64") + "\n");
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
}
if (errors.length) process.exitCode = 1;
