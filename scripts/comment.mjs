// Runs in a fresh job using only the default branch and the trusted audit's output.
import { readFileSync } from "node:fs";

const { GITHUB_EVENT_PATH, GITHUB_REPOSITORY, GH_TOKEN, SUMMARY, RESULT, GITHUB_RUN_ID } = process.env;
const pr = JSON.parse(readFileSync(GITHUB_EVENT_PATH)).pull_request;
const api = "https://api.github.com/repos/" + GITHUB_REPOSITORY;
async function github(path, method = "GET", data) {
  const response = await fetch(api + path, {
    method, redirect: "error", signal: AbortSignal.timeout(20000),
    headers: { Authorization: "Bearer " + GH_TOKEN, "Content-Type": "application/json" },
    body: data && JSON.stringify(data),
  });
  if (!response.ok) throw new Error(`GitHub ${method} ${path}: ${response.status}`);
  return response.json();
}
const latest = await github(`/pulls/${pr.number}`);
if (latest.head.sha !== pr.head.sha || latest.state !== "open") process.exit(0);
const success = RESULT === "success" && Boolean(SUMMARY);
const run = `https://github.com/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`;
const marker = "<!-- hexu-security-v1 -->";
const body = SUMMARY ? Buffer.from(SUMMARY, "base64").toString() :
  `${marker}\n## Security & Review Summary\n🔴 Audit did not finish. [Review log](${run}).`;
const path = `/issues/${pr.number}/comments`;
for (let page = 1; ; page++) {
  const items = await github(path + "?per_page=100&page=" + page);
  const previous = items.find(c => c.user.login === "github-actions[bot]" && c.body.startsWith(marker));
  if (previous) {
    await github("/issues/comments/" + previous.id, "PATCH", { body });
    break;
  }
  if (items.length < 100) {
    await github(path, "POST", { body });
    break;
  }
}
await github("/statuses/" + pr.head.sha, "POST", {
  context: "Registry policy", state: success ? "success" : "failure", target_url: run,
  description: success ? "Source, scanner and registry checks passed" : "Registry validation failed",
});
