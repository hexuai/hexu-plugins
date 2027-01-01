# Security and review policy

## Report a suspicious plugin

[Report privately to the registry maintainers](https://github.com/hexuai/hexu-plugins/security/advisories/new). Include the ID, full commit, digest, affected platforms, observed behavior and sanitized evidence. Keep tokens, private data and exploit details out of public issues. Disable the plugin on affected daemons and isolate affected systems while investigating.

## Takedown and recovery

1. A maintainer can immediately submit a dedicated change to [revoked.json](revoked.json). Append an object such as `{"id":"owner/slug","reason":"Suspended pending security review"}`. Preserve prior records and the listing for investigation.
2. Prioritize review and merge. For urgent containment a repository administrator can use the audited emergency bypass. Push to main rebuilds a clean site without fetching the affected repository. The ID disappears from the index, detail endpoint, media and browse page. The public revocation list retains the reason.
3. Check the Pages deployment, the live list and the detail URL for a 404. Account for caches. If deployment is blocked during an active incident, suspend Pages and warn users. Notify affected users to disable or remove existing installs, inspect activity and rotate exposed credentials. Removing a listing cannot disable installed plugins or prevent direct Git installs.
4. Preserve the pins and evidence in the advisory. Reinstate only after a fresh independent review finds the exact pinned tree safe. Removing a revocation reruns verification and scanning. Never reinstate a known compromised revision. Keep its ID blocked and review a replacement under a new ID if necessary.

## Review every submission and update

`@maci0` owns the registry. Require the **Registry policy** status, **Unit tests and registry build** check and a code owner review on main. Dismiss stale approvals. A PR author cannot approve their own changes. For maintainer-authored submissions, arrange independent review and document any administrator override. Never treat the bot as a reviewer.

- Verify repository control, license, screenshot rights and truthful descriptions. Inspect the full pinned source and compare both pins on updates. Verify runtime support in the target Hexu version.
- Trace preparation commands, dependencies, lockfiles, permissions, network destinations, credential handling, persisted data and destructive actions. Investigate every warning and confirm the screenshots match real behavior. Refuse unexplained access, opaque payloads or misleading claims.
- The scanner looks for process execution, evaluation, network and IP indicators, secret paths, environment and filesystem access, sensitive hooks, lifecycle scripts, binaries, blobs and obfuscation. Undeclared detected capabilities, installation hooks and packed archives block validation. Declaring access calls for review. The scanner uses patterns across the tree, so tests and documentation can produce signals, and indirect behavior can escape detection. Review all code including binaries and dependency changes.
- CI reads Git objects without installing, preparing or executing submitted plugins. Policy validation uses the base branch in a read-only job. A separate job writes the comment and commit status. Preview builds use read-only permissions. Only main deploys. Keep actions pinned and review workflow changes separately. See [GitHub's secure use guidance](https://docs.github.com/en/actions/reference/security/secure-use).

## Record a completed review

New submissions and updates stay `unreviewed` until a maintainer records the decision. The listing review badge is distinct from the required GitHub merge review. After the reviewed pin lands, use a separate maintainer PR that changes only the review fields.

```sh
node scripts/stamp-review.mjs owner/slug FULL_COMMIT_SHA REVIEW_PR_NUMBER "Optional caveat"
```

Check that the linked merged PR covers exactly this commit. Omit the final argument for a clean review or pass one argument per caveat. A stamp binds the commit, time, PR and notes. Do not issue a passing stamp when material risks remain unresolved. An update must reset the review and preserve revision history.
