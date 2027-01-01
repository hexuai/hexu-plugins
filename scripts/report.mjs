import { repo } from "./publish.mjs";

const plain = s => String(s).replace(/[^\p{L}\p{N} .,/_:+()-]/gu, " ").slice(0, 200);
const code = s => "`" + plain(s) + "`";
const marker = { green: "🟢", warning: "🟠", blocker: "🔴" };

export function section({ m, kind, tree, findings, diff }) {
  const { remote, commit, contentSha256 } = m.artifact;
  const link = remote + "/blob/" + commit + "/";
  const lines = [
    `### ${plain(m.name)} · ${code(m.id)} · ${kind}`,
    `${plain(m.description)}`, "",
    `${m.runtime} · ${m.license} · ${m.categories.join(", ")} · ${tree.files.size} files · ${tree.total.toLocaleString("en-US")} bytes`,
    `[${commit}](${remote}/commit/${commit}) · SHA-256 verified ${code(contentSha256)}`,
    "", `Declared: ${m.permissions.map(code).join(", ") || "none"}`,
  ];
  if (diff) {
    const url = `${remote}/compare/${m.history[0].commit}...${commit}`;
    lines.push("", `[Compare revisions](${url}) · ${diff.added.length} added · ${diff.modified.length} modified · ${diff.removed.length} deleted`,
      `New signals by file: ${[...new Set(diff.introduced.map(f => f.rule))].join(", ") || "none"}`);
  }
  lines.push("", "| Result | Signal | Files | First location |", "|---|---|---:|---|");
  const groups = Map.groupBy(findings, f => f.severity + "/" + f.rule);
  if (!groups.size) lines.push("| 🟢 green | No matches | 0 | |");
  for (const group of groups.values()) {
    const { rule, severity, path, line } = group[0];
    const loc = path.split("/").map(p => encodeURIComponent(p).replaceAll("(", "%28").replaceAll(")", "%29")).join("/");
    const location = loc.length < 350 ? `[${code(path + ":" + line)}](${link}${loc}#L${line})` : "See audit log";
    const reason = severity === "blocker" && !m.permissions.includes(rule) ? " (prohibited or undeclared)" : "";
    lines.push(`| ${marker[severity]} ${severity} | ${rule}${reason} | ${group.length} | ${location} |`);
  }
  lines.push("", `Review: ${m.review.status.replaceAll("_", " ")}. Static checks cannot establish safety.`, "");
  for (const path of m.media) {
    const url = `https://raw.githubusercontent.com/hexuai/hexu-plugins/${process.env.PR_HEAD}/plugins/${m.id}/${path}`;
    lines.push(`<a href="${url}"><img src="${url}" alt="${m.id} preview" width="210"></a>`);
  }
  return lines.join("\n");
}

export function report(parts, errors) {
  const head = process.env.PR_HEAD;
  const run = repo + "/actions/runs/" + process.env.GITHUB_RUN_ID;
  const body = parts.join("\n\n");
  return [
    "<!-- hexu-security-v1 -->",
    "## Security & Review Summary",
    `${errors.length ? "🔴 Blocked" : "🟢 Automated checks passed"} · [Audit log](${run}) · ${code(head)}`,
    "Check the exact source, permission scope and screenshots before approval. 🟠 indicates a manual review item.",
    ...errors.slice(0, 8).map(e => "🔴 " + code(e)),
    body.length > 44000 ? body.slice(0, 44000).split("\n").slice(0, -1).join("\n") + "\n\nSee the audit log for all results." : body,
  ].join("\n\n");
}
