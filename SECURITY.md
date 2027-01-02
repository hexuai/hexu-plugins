# Security and review policy

## Summary

Use this policy to report a suspicious or compromised plugin, execute an emergency takedown or reinstatement, audit incoming plugin pull requests, and record completed maintainer reviews in `hexuai/hexu-plugins`.

## Table of Contents

- [Report a suspicious plugin](#report-a-suspicious-plugin)
- [Takedown and recovery](#takedown-and-recovery)
- [Review every submission and update](#review-every-submission-and-update)
- [Record a completed review](#record-a-completed-review)

## Report a suspicious plugin

[Report privately through GitHub Security Advisories](https://github.com/hexuai/hexu-plugins/security/advisories/new). Include:

- Plugin ID (`owner/slug`), full 40-character commit SHA, and `contentSha256` digest
- Affected platforms, hexu or Paseo versions, and observed behavior
- Sanitized evidence (keep tokens, private credentials, and weaponized exploit payloads out of public issues)

Disable the plugin on affected daemons and isolate compromised hosts while the report is investigated.

## Takedown and recovery

1. **Block the listing in `revoked.json`:** A maintainer opens a dedicated single-file PR modifying only [revoked.json](revoked.json) to append `{"id":"owner/slug","reason":"Suspended pending security review"}`. Keep prior revocation records and the `plugins/<owner>/<slug>/` directory intact for forensic analysis (`scripts/build.mjs` forbids deleting plugin history).
2. **Merge and redeploy:** Prioritize review and merge. During active exploitation, a repository administrator may use the audited emergency bypass. Pushing to `main` triggers [Publish registry](.github/workflows/publish-registry.yml), which builds `dist/` from scratch without fetching revoked repositories. The blocked ID is removed from `index.json`, `plugins/<owner>/<slug>.json`, `media/`, and the HTML catalog while remaining listed in `revoked.json`.
3. **Verify containment and notify users:** Confirm `index.json`, `revoked.json`, and `plugins/<owner>/<slug>.json` (expect HTTP 404 for the detail document) after Pages deployment completes, accounting for CDN caches. If Pages deployment is blocked during an active incident, suspend GitHub Pages and publish a warning. Advise affected users to disable or uninstall the plugin, audit daemon activity, and rotate exposed credentials. Delisting cannot uninstall already-installed plugins or block direct Git URL installs.
4. **Preserve evidence and gate reinstatement:** Retain pinned commits, digests, and evidence in the advisory. Reinstate an ID only after a fresh independent review verifies the exact pinned tree is safe; removing an entry from `revoked.json` automatically re-runs full source verification and static scanning in CI. Never reinstate a known compromised revision; keep that ID revoked and review a clean replacement under a new ID if required.

## Review every submission and update

`@maci0` owns the registry. Branch protection on `main` requires the **Registry policy** commit status, the **Unit tests and registry build** check, and a code owner review with stale approvals dismissed. A PR author cannot approve their own changes; maintainer-authored submissions require independent review or a documented administrator override. Never treat the automated bot comment as a human approval.

### Manual review checklist

- **Ownership and accuracy:** Confirm repository ownership, valid SPDX license, screenshot redistribution rights, truthful descriptions, and runtime compatibility with the declared `requirements`. On updates, inspect the full pinned source and review the commit-to-commit diff reported by CI.
- **Behavior and trust surface:** Trace any `build` commands in `paseo-plugin.json`, runtime dependencies, lockfile changes, declared permissions, network hosts, credential access, persisted data, and destructive actions. For `wasm` and `native` plugins, verify reproducible build steps from committed source and inspect binary bounds. Reject unexplained access, opaque payloads, or screenshots that do not match actual behavior.
- **Scanner interpretation:** `scripts/security-scan.mjs` flags `preinstall`/`install`/`postinstall`/`prepare` npm lifecycle scripts, packed archives, and undeclared capabilities in code as **blockers**. Declared sensitive permissions, IP literals, URLs, suspicious domains, obfuscation heuristics, long lines (> 1,500 chars), and unrecognized binary blobs appear as **warnings** for human review. Documentation and lockfile matches are marked informational (`warning`) rather than blockers, and indirect or runtime-constructed behavior can evade regex scanning. Review every file, binary, and dependency diff manually.

### CI isolation guarantees

- CI reads Git objects directly from bare fetches (`git init --bare`, `git fetch --depth=1 --no-tags --no-recurse-submodules`) with hooks disabled, redirects disabled, and `fetch.fsckObjects=true`. It never checks out, installs dependencies for, builds, or executes submitted plugin code.
- [Validate PR](.github/workflows/validate-pr.yml) runs on `workflow_run` after [Publish registry](.github/workflows/publish-registry.yml), resolves the open PR through GitHub, runs `scripts/build.mjs` from the base branch in a read-only `audit` job (`contents: read`, `pull-requests: read`), and never reads untrusted preview artifacts. A separate `report` job writes the PR summary comment and commit status.
- Preview builds run with `contents: read` only; only `main` deploys to GitHub Pages. Keep all GitHub Actions pinned by full commit SHA and review workflow edits in dedicated PRs following [GitHub's secure use guidance](https://docs.github.com/en/actions/reference/security/secure-use).

## Record a completed review

New submissions and updates merge with `review.status` set to `"unreviewed"` because the published review badge is separate from GitHub merge approval. After a reviewed pin merges to `main`, record the review in a separate maintainer PR that modifies only `review` in `plugins/<owner>/<slug>/manifest.json`:

```sh
node scripts/stamp-review.mjs owner/slug FULL_COMMIT_SHA REVIEW_PR_NUMBER "Optional caveat"
```

- Verify that `REVIEW_PR_NUMBER` is the merged PR covering the exact `FULL_COMMIT_SHA`.
- Omit the final argument to record `"status": "passed"` with `notes: []`, or pass one argument per caveat (up to 10) to record `"status": "passed_with_notes"`.
- Do not issue a passing stamp while material security or reliability risks remain unresolved. Any subsequent plugin update must reset `review` to `unreviewed` and prepend the prior pin to `history`.
