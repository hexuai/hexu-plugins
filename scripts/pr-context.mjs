import { appendFileSync, readFileSync } from "node:fs";

// Resolve the triggering run against GitHub. Never consume a PR-provided artifact,
// environment file, comment target or script in the privileged workflow.
export async function currentPull() {
  const { GITHUB_EVENT_PATH, GITHUB_REPOSITORY, GH_TOKEN } = process.env;
  const run = JSON.parse(readFileSync(GITHUB_EVENT_PATH)).workflow_run;
  if (run.event !== "pull_request" || run.path !== ".github/workflows/publish-registry.yml" ||
      !/^[a-f0-9]{40}$/.test(run.head_sha) || !run.head_repository) throw new Error("Unexpected run");
  const api = `https://api.github.com/repos/${GITHUB_REPOSITORY}`;
  const response = await fetch(`${api}/commits/${run.head_sha}/pulls?per_page=100`, {
    headers: { Authorization: "Bearer " + GH_TOKEN }, redirect: "error", signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("Could not resolve the PR for this run");
  const matches = (await response.json()).filter(pr => pr.state === "open" &&
    pr.base.repo.full_name === GITHUB_REPOSITORY && pr.base.ref === "main" &&
    pr.head.sha === run.head_sha && pr.head.repo?.id === run.head_repository.id &&
    pr.head.ref === run.head_branch);
  if (matches.length > 1) throw new Error("Ambiguous PR for head");
  return matches[0];
}

if (import.meta.main) {
  const pr = await currentPull();
  if (pr) {
    if (!/^[a-zA-Z0-9-]+(?:\[bot\])?$/.test(pr.user.login)) throw new Error("Invalid author");
    appendFileSync(process.env.GITHUB_OUTPUT, `author=${pr.user.login}\n`);
    console.log("Auditing PR", pr.number, pr.head.sha);
  } else {
    console.log("Head no longer has a matching open PR");
  }
}
