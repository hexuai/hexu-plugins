import test from "node:test";
import assert from "node:assert/strict";
import { scan, diffTrees } from "./security-scan.mjs";

const tree = content => ({ files: new Map([["main.ts", Buffer.from(content)]]), modes: new Map() });

test("process, dynamic code, network, secrets and sensitive hooks must be declared", () => {
  for (const [rule, samples] of Object.entries({
    process: ["node:child_process", "exec(x)", "spawn(x)", "Deno.Command(x)", "Bun.spawn(x)"],
    "dynamic-code": ["eval(x)", "new Function(x)"],
    network: ["fetch(url)", "new WebSocket(url)", "http.request(x)"],
    credentials: ["~/.ssh", "~/.aws", '".env"', "cookies", "keychain"],
    environment: ["process.env.SECRET"], filesystem: ["readFileSync(x)"],
    "auto-approve": ["agent.permission.before", "agent.respondToPermission(x)"],
  })) {
    for (const sample of samples) {
      const { files } = tree(sample);
      assert.ok(scan(files).some(f => f.rule === rule && f.severity === "blocker"), sample);
      assert.ok(scan(files, [rule]).some(f => f.rule === rule && f.severity === "warning"), sample);
    }
  }
  assert.deepEqual(scan(tree("const x = 1").files), []);
});

test("lifecycle scripts and hidden archives block, opaque files and long lines surface", () => {
  const files = new Map([
    ["pkg/package.json", Buffer.from('{"scripts":{"install":"x","preinstall":"x","postinstall":"x"}}')],
    ["exec", Buffer.from("7f454c4600", "hex")], ["archive", Buffer.from("504b030400", "hex")],
    ["unknown", Buffer.from([0, 1, 2])], ["main.js", Buffer.from("http://192.0.2.1\n" + "x".repeat(2000))],
  ]);
  const findings = scan(files);
  for (const rule of ["install", "preinstall", "postinstall", "native", "opaque-archive"]) {
    assert.ok(findings.some(f => f.rule === rule && f.severity === "blocker"), rule);
  }
  for (const rule of ["hardcoded-ip", "suspicious-url", "long-line", "obfuscation", "blob"]) {
    assert.ok(findings.some(f => f.rule === rule && f.severity === "warning"), rule);
  }
});

test("diff reports new signals, additions, deletions and modified files", () => {
  const before = tree("const ok = true");
  const after = tree("fetch(url)");
  before.files.set("old", Buffer.alloc(1));
  after.files.set("new", Buffer.alloc(1));
  const diff = diffTrees(before, after, scan(before.files), scan(after.files));
  assert.deepEqual(diff.added, ["new"]);
  assert.deepEqual(diff.removed, ["old"]);
  assert.deepEqual(diff.modified, ["main.ts"]);
  assert.equal(diff.introduced[0].rule, "network");
});
