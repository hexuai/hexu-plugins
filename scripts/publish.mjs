import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  PluginRegistryIndexSchema, PublishedPluginDetailSchema, PublishedPluginSchema,
  PluginRegistryArtifactSchema,
} from "@getpaseo/protocol/plugin-registry";
import { check } from "./hash-plugin.mjs";
import { previousRevision } from "./validate.mjs";

export const base = "https://hexuai.github.io/hexu-plugins";
export const repo = "https://github.com/hexuai/hexu-plugins";
const policyUrl = repo + "/blob/main/SECURITY.md";
const esc = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function listing(m) {
  const { id, name, description, license, author, categories, requirements, artifact, runtime,
    permissions, submittedAt, updatedAt, readme } = m;
  const { status, reviewedAt, reviewUrl, reviewedCommit } = m.review;
  const notes = m.review.notes.map((summary, i) => ({ id: String(i + 1), summary }));
  const score = { passed: 4, passed_with_notes: 3, unreviewed: 1 }[status];
  const summary = {
    id, name, description, license, categories, requirements, author,
    repository: { url: artifact.remote, commit: artifact.commit }, artifact,
    runtime, permissions, media: m.media.map(p => `${base}/media/${id}/${p.slice(6)}`),
    links: [{ label: "Source", url: `${artifact.remote}/tree/${artifact.commit}`, icon: "code" }],
    submittedAt, reviewedAt: reviewedAt ?? "", updatedAt, publishedAt: updatedAt,
    scorecardSummary: { review: { status, score, noteCount: notes.length } },
  };
  const review = {
    status, score, reviewedAt, reviewedCommit, reviewUrl, policyUrl, notes,
    passed: [{ id: "source", summary: "Git commit and tree digest verified" }],
    capabilities: permissions.map(p => ({ id: p, summary: p })),
  };
  const history = [previousRevision(m), ...m.history].map(rev => ({
    ...rev, label: rev.commit.slice(0, 10), kind: "git", url: `${artifact.remote}/commit/${rev.commit}`,
  }));
  return { summary, detail: { ...summary, readme, review, history } };
}

export function documents(registry, generatedAt) {
  const { plugins, categories, revoked } = registry;
  const index = {
    schemaVersion: 1, registry: { name: "Hexu Plugins", url: base, reviewPolicyUrl: policyUrl },
    categories, plugins: [], featured: [], generatedAt,
  };
  const details = [];
  for (const m of plugins.values()) {
    if (revoked.some(r => r.id === m.id)) continue;
    const { summary, detail } = listing(m);
    PublishedPluginSchema.parse(summary);
    PublishedPluginDetailSchema.parse(detail);
    PluginRegistryArtifactSchema.parse(detail.artifact);
    check(summary.id === detail.id, "Detail ID mismatch");
    index.plugins.push(summary);
    details.push(detail);
  }
  // Validate the actual wire representation. Zod strips registry extensions in its return value.
  PluginRegistryIndexSchema.parse(JSON.parse(JSON.stringify(index)));
  return { index, details };
}

function card(p, categories) {
  const { commit, remote, contentSha256 } = p.artifact;
  const status = { passed: "Reviewed", passed_with_notes: "Reviewed with notes", unreviewed: "Awaiting review" }[p.review.status];
  const labels = p.categories.map(slug => esc(categories.find(c => c.slug === slug).label));
  const distinct = p.permissions.includes("auto-approve");
  const media = p.media.map((src, i) => `<a href=".${src.slice(base.length)}"><img src=".${src.slice(base.length)}"
    alt="${esc(p.name)} screenshot ${i + 1}" loading="lazy" decoding="async"></a>`);
  return `<article data-categories="${p.categories.join(" ")}">
    <div class="shot">${media[0]}</div>
    <div class="body">
      <div class="line"><span>${labels.join(" / ")}</span><span class="badge ${p.review.status}">${status}</span></div>
      <h2><a href="${remote}/tree/${commit}">${esc(p.name)} <span aria-hidden="true">↗</span></a></h2>
      <small>${p.id} · ${p.runtime.toUpperCase()} · ${esc(p.license)}</small>
      <p>${esc(p.description)}</p>
      <div class="tags">${p.permissions.map(perm =>
        `<span class="${distinct && perm === "auto-approve" ? "risk" : ""}">${perm}</span>`).join("") || "No permissions declared"}</div>
      <div class="pin"><a href="${remote}/commit/${commit}">Git <code>${commit.slice(0, 10)}</code></a>
        <a href="plugins/${p.id}.json">JSON ↗</a></div>
      <details><summary>Source pins${media.length > 1 ? " and screenshots" : ""}</summary>
        <p>Git commit<code>${commit}</code>SHA-256<code>${contentSha256}</code></p>
        ${p.review.notes.map(n => `<p>${esc(n.summary)}</p>`).join("")}
        ${media.slice(1).join("")}
      </details>
    </div></article>`;
}

export function render({ index, details }) {
  const categories = index.categories.filter(c => details.some(p => p.categories.includes(c.slug)));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'">
<title>Plugin registry · Hexu</title><link rel="stylesheet" href="registry.css"><script defer src="filter.js"></script></head>
<body><header><div class="wrap"><strong><svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true"><path fill="currentColor" d="M0 9 9 4v11h11V6l9-5v23l-9 5V19H9v10l-9 5z"/></svg>Hexu</strong>
<nav><a href="${policyUrl}">Review policy</a><a class="submit" href="${repo}/blob/main/CONTRIBUTING.md">Submit plugin ↗</a></nav></div></header>
<main class="wrap"><h1>Plugin registry</h1><p class="intro">Community plugins for Hexu. Check the source and permissions before installing.</p>
${details.length ? `<div class="filters" hidden><label>Category<select><option value="">All categories</option>
${categories.map(c => `<option value="${c.slug}">${esc(c.label)}</option>`).join("")}</select></label>
<input type="search" aria-label="Search plugins" placeholder="Search plugins or authors">
<output aria-live="polite">${details.length} results</output></div>` : "<p class='empty'>No plugins are published yet. <a href='" + repo + "/pulls'>View submissions ↗</a></p>"}
<section aria-label="Plugins">${details.map(p => card(p, categories)).join("")}</section></main>
<footer class="wrap"><a href="index.json">Registry JSON</a><a href="revoked.json">Revocations</a><a href="${repo}">GitHub ↗</a></footer></body></html>`;
}

export function publish(registry, generatedAt, dir = "dist") {
  const docs = documents(registry, generatedAt);
  // Always start from an empty output so a revoked detail cannot survive a rebuild.
  rmSync(dir, { recursive: true, force: true });
  function put(path, bytes) {
    const target = join(dir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
  const encode = value => JSON.stringify(value, null, 2) + "\n";
  put("index.json", encode(docs.index));
  put("revoked.json", encode(registry.revoked));
  put("index.html", render(docs));
  for (const file of ["registry.css", "filter.js"]) put(file, readFileSync(new URL("../site/" + file, import.meta.url)));
  for (const p of docs.details) {
    const detail = encode(p);
    PublishedPluginDetailSchema.parse(JSON.parse(detail));
    put(`plugins/${p.id}.json`, detail);
    for (const path of registry.plugins.get(p.id).media) {
      put(`media/${p.id}/${path.slice(6)}`, registry.files.get(`plugins/${p.id}/${path}`));
    }
  }
}
