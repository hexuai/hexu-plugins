import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchTree, hashTree, validateLinks } from "./hash-plugin.mjs";
import {
  json, parseRegistry, previousRevision, validateChange, validateImage, validateManifest, validateReadme, verifySource,
} from "./validate.mjs";
import { base, documents, publish, render } from "./publish.mjs";
import { PluginRegistryIndexSchema, PublishedPluginDetailSchema, parsePluginRegistryReference } from "@getpaseo/protocol/plugin-registry";

const id = "alice/hello";
const date = "2026-01-01T00:00:00Z";
const categories = [{ slug: "productivity", label: "Productivity" }];
const data = value => Buffer.from(JSON.stringify(value));
const source = () => new Map([
  ["paseo-plugin.json", data({ id: "hello", name: "Hello", description: "A greeting" })],
  ["index.server.ts", Buffer.from("export default function hello() {}")],
]);
function example() {
  return {
    id, name: "Hello", description: "A greeting", readme: "Say hello.", author: { github: "alice" },
    license: "MIT", categories: ["productivity"], runtime: "ts", permissions: [],
    artifact: { kind: "git", remote: "https://github.com/" + id, commit: "a".repeat(40), contentSha256: hashTree(source()) },
    submittedAt: date, updatedAt: date, history: [], media: ["media/hello.png"],
    review: { status: "unreviewed", reviewedCommit: null, notes: [] },
  };
}

function png(width = 640, height = 360) {
  const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
  function chunk(type, bytes) {
    const payload = Buffer.concat([Buffer.from(type), bytes]);
    return Buffer.concat([u32(bytes.length), payload, u32(crc32(payload))]);
  }
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", Buffer.concat([u32(width), u32(height), Buffer.from([8, 0, 0, 0, 0])])),
    chunk("IDAT", deflateSync(Buffer.alloc((width + 1) * height))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function registry() {
  return new Map([
    ["categories.json", data(categories)], ["revoked.json", data([])],
    [`plugins/${id}/manifest.json`, data(example())],
    [`plugins/${id}/README.md`, Buffer.from("# Hello\n\nSay hello.\n\n![Hello](media/hello.png)\n")],
    [`plugins/${id}/media/hello.png`, png()],
  ]);
}

test("hash uses UTF-8 byte order, raw bytes and explicit length framing", () => {
  const files = new Map([["é", Buffer.from([255])], ["z", Buffer.from("a\0b")]]);
  const expected = createHash("sha256").update("z\0" + "3\0a\0bé\0" + "1\0").update(Buffer.from([255])).digest("hex");
  assert.equal(hashTree(files), expected);
  assert.equal(hashTree(new Map([...files].reverse())), expected);
  files.set("z", Buffer.from("a\0c"));
  assert.notEqual(hashTree(files), expected);
  assert.notEqual(hashTree(new Map([["a", Buffer.from("bc")]])), hashTree(new Map([["ab", Buffer.from("c")]])));
});

test("only internal Markdown aliases to regular files are eligible in source trees", () => {
  const modes = new Map([["Guide.md", "120000"], ["Readme.md", "100644"]]);
  const files = new Map([["Guide.md", Buffer.from("Readme.md")]]);
  validateLinks(files, modes, false);
  assert.throws(() => validateLinks(files, modes, true));
  for (const target of ["../Readme.md", "/Readme.md", "missing.md", "Guide.md", "index.ts"]) {
    files.set("Guide.md", Buffer.from(target));
    assert.throws(() => validateLinks(files, modes, false));
  }
});

test("refuse ambiguous remotes and floating or shortened refs before fetching", () => {
  for (const remote of ["http://github.com/alice/hello", "https://user:pass@github.com/alice/hello",
    "https://github.com.evil.test/alice/hello", "git@github.com:alice/hello", "https://github.com/alice/hello?x"]) {
    assert.throws(() => fetchTree(remote, "a".repeat(40)), /Expected https/);
  }
  for (const ref of ["main", "v1.0.0", "abcdef", "A".repeat(40), "0".repeat(41)]) {
    assert.throws(() => fetchTree(example().artifact.remote, ref), /lower-case/);
  }
});

test("manifest binds ID, path, owner, registry policy, metadata and local screenshots", () => {
  const valid = m => validateManifest(m, id, categories);
  valid(example());
  for (const patch of [
    { id: "alice/other" }, { author: { github: "other" } }, { categories: ["other"] },
    { license: "made-up" }, { permissions: ["admin"] }, { permissions: undefined }, { runtime: "js" },
    { runtime: "wasm" }, { media: [] }, { media: ["https://bad.test/a.png"] }, { media: ["media/../a.png"] },
    { media: ["media/a.svg"] }, { updatedAt: "2026-02-30T00:00:00Z" }, { surprise: true },
  ]) assert.throws(() => valid({ ...example(), ...patch }));
  for (const patch of [{ tag: "latest" }, { remote: "https://github.com/bob/hello" }, { contentSha256: "bad" },
    { commit: "main" }, { kind: "npm" }, { pluginPath: "../" }]) {
    assert.throws(() => valid({ ...example(), artifact: { ...example().artifact, ...patch } }));
  }
  assert.throws(() => json(Buffer.from('{"a":1,"\\u0061":2}'), "duplicate"), /Duplicate/);
});

test("daemon grants use the host vocabulary and require catalog disclosure", () => {
  const files = source();
  const m = example();
  const verify = (permissions, disclosures) => {
    files.set("paseo-plugin.json", data({ id: "hello", name: m.name, description: m.description, permissions }));
    verifySource({ ...m, permissions: disclosures, artifact: { ...m.artifact, contentSha256: hashTree(files) } }, files);
  };
  const catalog = ["filesystem", "network", "settings", "wasm"];
  verify(undefined, catalog);
  verify([], []);
  for (const grant of ["network", "loopback_http"]) {
    verify([grant], catalog);
    assert.throws(() => verify([grant], ["wasm"]), /Disclose network/);
  }
  for (const invalid of [catalog, ["daemon.manage"], ["network", "settings"], null, "network", Array(17).fill("network")]) {
    assert.throws(() => verify(invalid, catalog), /paseo-plugin.json permissions/);
  }
});

test("verification detects a changed file, missing manifest and mismatched identity despite a new digest", () => {
  const files = source();
  const m = example();
  verifySource(m, files);
  files.set("unlisted", Buffer.from("changed"));
  assert.throws(() => verifySource(m, files), /contentSha256/);
  files.delete("paseo-plugin.json");
  m.artifact.contentSha256 = hashTree(files);
  assert.throws(() => verifySource(m, files), /paseo-plugin/);
  files.set("paseo-plugin.json", data({ id: "other", name: m.name, description: m.description }));
  m.artifact.contentSha256 = hashTree(files);
  assert.throws(() => verifySource(m, files), /identity/);
});

test("media checks verify file type, integrity, bounds and exact inclusion", () => {
  const valid = png();
  assert.deepEqual(validateImage("a.png", valid), { width: 640, height: 360 });
  const corrupt = Buffer.from(valid);
  corrupt[20] ^= 1;
  for (const bytes of [png(639), png(640, 359), png(4097), png(640, 4097), corrupt, valid.subarray(0, 33),
    Buffer.alloc(2097153), Buffer.alloc(24), undefined]) assert.throws(() => validateImage("a.png", bytes));
  for (const name of ["a.jpg", "a.webp", "a.gif"]) assert.throws(() => validateImage(name, valid));
  const files = registry();
  files.set(`plugins/${id}/media/unused.png`, valid);
  assert.throws(() => parseRegistry(files), /listed local media/);
  files.delete(`plugins/${id}/media/unused.png`);
  files.set(`plugins/${id}/README.md`, Buffer.from("# Hello\n\nNo screenshot here.\n"));
  assert.throws(() => parseRegistry(files), /embed at least one screenshot/);
  files.set(`plugins/${id}/README.md`, Buffer.from("# Hello\n\n![Ext](https://evil.test/a.png)\n"));
  assert.throws(() => parseRegistry(files), /local media/);
  files.delete(`plugins/${id}/README.md`);
  assert.throws(() => parseRegistry(files), /README\.md/);
  files.set(`plugins/${id}/README.md`, Buffer.from("# Hello\n\n![Hello](media/hello.png)\n"));
  files.delete(`plugins/${id}/media/hello.png`);
  assert.throws(() => parseRegistry(files), /Missing/);
});

test("prefixless slugs match paseo-prefixed upstream repos and reject paseo- slugs", () => {
  const m = example();
  assert.throws(() => validateManifest({ ...m, id: "alice/paseo-hello", artifact: { ...m.artifact, remote: "https://github.com/alice/paseo-hello" } }, "alice/paseo-hello", categories), /paseo- prefix/);
  m.artifact.remote = "https://github.com/alice/paseo-hello";
  validateManifest(m, id, categories);
  m.artifact.remote = "https://github.com/alice/hexu-plugin-hello";
  validateManifest(m, id, categories);
  const files = new Map([
    ["paseo-plugin.json", data({ id: "paseo-hello", name: "Paseo Hello", description: "A greeting" })],
    ["index.server.ts", Buffer.from("export default function hello() {}")],
  ]);
  m.artifact.contentSha256 = hashTree(files);
  verifySource(m, files);
  validateReadme(id, Buffer.from("# Hello\n\n![Preview](media/hello.png)\n"), m.media);
});

test("updates preserve the complete previous pin and cannot reuse approval", () => {
  const old = example();
  const m = example();
  old.review = { status: "passed", reviewedCommit: old.artifact.commit, reviewedAt: date,
    reviewUrl: "https://github.com/hexuai/hexu-plugins/pull/1", notes: [] };
  assert.equal(validateChange(old, example(), false, true), "review");
  assert.throws(() => validateChange(old, example(), false, false));
  assert.throws(() => validateChange(old, example(), true, true));
  assert.equal(validateChange(example(), example(), true, true), "media");
  assert.throws(() => validateChange(example(), example(), true, false));
  assert.throws(() => validateChange(old, null));
  m.artifact.commit = "b".repeat(40);
  m.updatedAt = "2026-02-01T00:00:00Z";
  m.history = [previousRevision(old)];
  assert.throws(() => validateChange(m, old));
  m.artifact.contentSha256 = "1".repeat(64);
  assert.equal(validateChange(m, old), "update");
  assert.throws(() => validateChange({ ...m, history: [] }, old));
  assert.throws(() => validateManifest({ ...m, review: old.review }, id, categories));
  assert.throws(() => validateChange({ ...m, review: old.review }, old));
});

test("wire format round trips through the native schemas and escapes HTML", () => {
  const r = parseRegistry(registry());
  r.plugins.get(id).name = "<script>alert(1)</script>";
  const docs = documents(r, date);
  const { index, details } = docs;
  assert.equal(PluginRegistryIndexSchema.parse(index).plugins[0].id, id);
  const detail = PublishedPluginDetailSchema.parse(details[0]);
  assert.equal(detail.artifact.commit, example().artifact.commit);
  assert.equal(detail.media[0], base + "/media/alice/hello/hello.png");
  assert.equal(detail.review.status, "unreviewed");
  assert.equal(details[0].artifact.contentSha256, example().artifact.contentSha256);
  assert.deepEqual(parsePluginRegistryReference(id, base), { id, url: base });
  assert.ok(!render(docs).includes("<script>alert"));
  assert.ok(render(docs).includes("&lt;script&gt;"));
});

test("revocation removes the index row, detail document and media from a previous deployment", t => {
  const dir = mkdtempSync(join(tmpdir(), "hexu-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = registry();
  publish(parseRegistry(files), date, dir);
  const detail = join(dir, "plugins", id + ".json");
  const media = join(dir, "media", id, "hello.png");
  assert.ok(existsSync(detail) && existsSync(media));
  files.set("revoked.json", data([{ id, reason: "Under investigation" }]));
  publish(parseRegistry(files), date, dir);
  assert.ok(!existsSync(detail) && !existsSync(media));
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "index.json"))).plugins, []);
});
