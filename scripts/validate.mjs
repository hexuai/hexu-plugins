import { isUtf8 } from "node:buffer";
import { isDeepStrictEqual as equal } from "node:util";
import { crc32 } from "node:zlib";
import Ajv from "ajv";
import { imageSize } from "image-size";
import { createRequire } from "node:module";
import schema from "../schema/manifest.schema.json" with { type: "json" };
import { check, hashTree } from "./hash-plugin.mjs";

const licenses = createRequire(import.meta.url)("spdx-license-ids");
const validate = new Ajv({ strict: true, ownProperties: true }).compile(schema);
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const text = s => typeof s === "string" && s.trim().length && s.length <= 400;
const utc = s => Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s.replace("Z", ".000Z");

export function json(bytes, name) {
  check(bytes && bytes.length <= 256 * 1024 && isUtf8(bytes), `Missing, oversized or invalid UTF-8: ${name}`);
  const source = bytes.toString();
  // Count every object key before and after parsing so duplicate keys cannot disappear.
  const keys = s => (s.match(/"(?:[^"\\]|\\.)*"\s*:/g) || []).length;
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error(`Invalid JSON: ${name}`);
  }
  check(keys(source) === keys(JSON.stringify(value)), `Duplicate JSON keys: ${name}`);
  return value;
}

export function validateImage(name, bytes) {
  check(bytes && bytes.length > 0 && bytes.length <= 2 * 1024 * 1024, `Missing or oversized image: ${name}`);
  const ext = name.split(".").pop();
  const magic = bytes.subarray(0, 12).toString("hex");
  const bad = `Invalid ${ext} image: ${name}`;
  if (ext === "png") {
    check(magic === "89504e470d0a1a0a0000000d" && bytes.toString("latin1", 12, 16) === "IHDR", bad);
    let data = 0, end = false;
    for (let pos = 8; pos < bytes.length;) {
      check(!end && pos + 12 <= bytes.length, bad);
      const size = bytes.readUInt32BE(pos);
      const type = bytes.toString("latin1", pos + 4, pos + 8);
      const offset = pos + 8 + size;
      check(offset + 4 <= bytes.length && bytes.readUInt32BE(offset) === crc32(bytes.subarray(pos + 4, offset)), bad);
      if (type === "IDAT") data += size;
      if (type === "IEND") end = size === 0;
      pos = offset + 4;
    }
    check(data && end, bad);
  } else if (ext === "webp") {
    check(magic.startsWith("52494646") && magic.endsWith("57454250") &&
      bytes.readUInt32LE(4) + 8 === bytes.length && bytes.includes("VP8"), bad);
  } else {
    check(ext === "jpg" && magic.startsWith("ffd8ff") && bytes.subarray(-2).toString("hex") === "ffd9" &&
      bytes.includes(Buffer.from([255, 218])), bad);
  }
  const { type, width, height } = imageSize(bytes);
  check(type === ext && width >= 640 && width <= 4096 && height >= 360 && height <= 4096,
    `Require 640x360 to 4096x4096 ${ext}: ${name} (${width}x${height})`);
  return { width, height };
}

export function validateReadme(id, bytes, media) {
  check(bytes && bytes.length > 0 && bytes.length <= 128 * 1024 && isUtf8(bytes), `Missing, oversized or invalid UTF-8 README.md: ${id}`);
  const md = bytes.toString();
  check(/^#\s+\S/m.test(md), `README.md must include a top-level heading: ${id}`);
  check(!/<(?:script|iframe|object|embed)\b/i.test(md) && !/<img\b[^>]*\bsrc\s*=\s*["']?https?:/i.test(md) &&
    !/!\[[^\]]*\]\(\s*https?:/i.test(md), `README.md must reference local media/ screenshots only: ${id}`);
  const refs = [...md.matchAll(/!\[[^\]]*\]\(\s*(?:\.\/)?(media\/[^)\s]+)\s*\)/g)].map(m => m[1]);
  check(refs.length > 0, `README.md must embed at least one screenshot from media/: ${id}`);
  check(refs.every(ref => media.includes(ref)), `README.md image must be listed in manifest media: ${id}`);
}

export function validateManifest(m, id, categories) {
  check(validate(m), `${id}: ${validate.errors?.[0]?.instancePath} ${validate.errors?.[0]?.message}`);
  const [owner, slugPart] = id.split("/");
  check(!slugPart.startsWith("paseo-"), "Omit the paseo- prefix from the plugin slug");
  const validRemotes = [
    `https://github.com/${owner}/${slugPart}`,
    `https://github.com/${owner}/paseo-${slugPart}`,
    `https://github.com/${owner}/hexu-${slugPart}`,
    `https://github.com/${owner}/hexu-plugin-${slugPart}`,
  ];
  check(m.id === id && m.author.github === owner && validRemotes.includes(m.artifact.remote),
    "Path, ID, author and repository must agree");
  check(licenses.includes(m.license), "Expected a current SPDX license identifier");
  check(m.categories.every(c => categories.some(x => x.slug === c)), "Unknown category");
  check(m.runtime === "ts" || m.permissions.includes(m.runtime), "Declare runtime permission");
  check(utc(m.submittedAt) && utc(m.updatedAt) && m.updatedAt >= m.submittedAt, "Invalid listing dates");
  check(!/[\p{Cc}\p{Cf}]/u.test(m.name + m.description) && !/[\p{Cf}]/u.test(m.readme), "Unsafe listing text");
  check(!/[<>]|\!\[|https?:\/\//i.test(m.readme), "Use plain text for the overview");
  let time = m.updatedAt;
  const seen = new Set([m.artifact.commit]);
  for (const past of m.history) {
    check(utc(past.publishedAt) && past.publishedAt < time && !seen.has(past.commit), "Invalid revision history");
    seen.add(past.commit);
    time = past.publishedAt;
  }
  const r = m.review;
  if (r.status === "unreviewed") {
    check(equal(r, { status: "unreviewed", reviewedCommit: null, notes: [] }), "Reset the entire review");
  } else {
    check(r.reviewedCommit === m.artifact.commit && r.reviewUrl && r.reviewedAt &&
      utc(r.reviewedAt) && r.reviewedAt >= m.updatedAt &&
      (r.status === "passed_with_notes") === Boolean(r.notes.length), "Review does not match this pin");
  }
  return m;
}

export function parseRegistry(files) {
  const categories = json(files.get("categories.json"), "categories.json");
  const revoked = json(files.get("revoked.json"), "revoked.json");
  check(Array.isArray(categories) && categories.length > 0 && categories.every(c =>
    c && typeof c.slug === "string" && slug.test(c.slug) && text(c.label) &&
    (c.description === undefined || text(c.description)) &&
    Object.keys(c).every(k => ["slug", "label", "description"].includes(k))) &&
    new Set(categories.map(c => c.slug)).size === categories.length, "Invalid or duplicate categories");
  check(Array.isArray(revoked) && revoked.every(r => r && typeof r.id === "string" &&
    idPattern.test(r.id) && text(r.reason) && Object.keys(r).length === 2) &&
    new Set(revoked.map(r => r.id)).size === revoked.length, "Invalid or duplicate revocation");
  const plugins = new Map();
  const expected = new Set();
  const paths = [...files.keys()].filter(p => p.startsWith("plugins/")).sort();
  for (const path of paths) {
    const match = /^plugins\/([^/]+\/[^/]+)\/manifest\.json$/.exec(path);
    if (!match) continue;
    const id = match[1];
    const m = validateManifest(json(files.get(path), path), id, categories);
    plugins.set(id, m);
    expected.add(path);
    for (const name of m.media) {
      const key = `plugins/${id}/${name}`;
      validateImage(name, files.get(key));
      expected.add(key);
    }
    const readmeKey = `plugins/${id}/README.md`;
    validateReadme(id, files.get(readmeKey), m.media);
    expected.add(readmeKey);
  }
  check(paths.every(p => expected.has(p)), "Only manifest.json, README.md and listed local media belong under plugins/");
  return { plugins, categories, revoked, files };
}

export function previousRevision(m) {
  const { commit, contentSha256 } = m.artifact;
  return { commit, contentSha256, publishedAt: m.updatedAt };
}

export function validateChange(m, old, mediaChanged, maintainer) {
  if (!old) {
    check(!m.history.length && m.review.status === "unreviewed", "New submissions start unreviewed with empty history");
    return "new";
  }
  if (m.artifact.commit === old.artifact.commit) {
    if (maintainer && mediaChanged && equal(m, old)) {
      return "media";
    }
    check(maintainer && !mediaChanged && equal({ ...m, review: old.review, author: old.author }, old) &&
      (!equal(m.review, old.review) || !equal(m.author, old.author)),
      "Only a maintainer review stamp, author metadata fix, or listing media refresh may change without new pins");
    return "review";
  }
  check(m.artifact.contentSha256 !== old.artifact.contentSha256 && m.review.status === "unreviewed" &&
    m.submittedAt === old.submittedAt && m.updatedAt > old.updatedAt &&
    equal(m.history, [previousRevision(old), ...old.history]), "Bump both pins, advance updatedAt, reset review and prepend the previous revision");
  return "update";
}

export function verifySource(m, files) {
  check(hashTree(files) === m.artifact.contentSha256, "contentSha256 mismatch");
  const plugin = json(files.get("paseo-plugin.json"), "paseo-plugin.json");
  const slugPart = m.id.split("/")[1];
  const idMatch = plugin.id === slugPart || plugin.id === `paseo-${slugPart}` || plugin.id === `hexu-${slugPart}` || plugin.id === `hexu-plugin-${slugPart}`;
  const nameMatch = plugin.name === m.name || plugin.name === `Paseo ${m.name}` || plugin.name === `Hexu ${m.name}`;
  check(idMatch && nameMatch && plugin.description === m.description &&
    equal(plugin.requirements, m.requirements), "paseo-plugin.json identity, description or requirements mismatch");
  if (plugin.runtime !== undefined) check(plugin.runtime === m.runtime, "Plugin runtime mismatch");
  // The daemon interprets these as capability requests. Catalog disclosures
  // also cover other code paths, including the TypeScript adapter.
  if (plugin.permissions !== undefined) {
    const grants = plugin.permissions;
    check(Array.isArray(grants) && grants.length <= 16 &&
      grants.every(p => p === "network" || p === "loopback_http"),
      "paseo-plugin.json permissions may only request network or loopback_http. Put capability labels in the registry manifest.");
    check(!grants.length || m.permissions.includes("network"),
      "Disclose network in the registry manifest for daemon network or loopback_http requests");
  }
  const paths = [...files.keys()];
  const entry = {
    ts: /^index\.(client|server)\.tsx?$/,
    wasm: /\.wasm$/,
    native: /\.(node|dll|so|dylib|exe)$/,
  }[m.runtime];
  check(paths.some(path => entry.test(path)), "No matching runtime entry");
  if (files.has("package.json")) {
    const pkg = json(files.get("package.json"), "package.json");
    if (pkg.license) check(pkg.license === m.license, "package.json license mismatch");
  }
}
