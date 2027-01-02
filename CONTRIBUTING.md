# Publish or update a hexu plugin

## Summary

Use this guide to submit a new plugin to `hexuai/hexu-plugins`, publish a new pinned revision for an existing listing, or reproduce the deterministic SHA-256 tree digest enforced by CI. If you have not built your plugin yet, start with [docs/authoring-plugins.md](docs/authoring-plugins.md). For review standards, maintainer stamping, and incident takedowns, see [SECURITY.md](SECURITY.md).

## Table of Contents

- [First submission](#first-submission)
- [Update an existing plugin](#update-an-existing-plugin)
- [Manifest and submission rules](#manifest-and-submission-rules)
- [Runtime and permissions](#runtime-and-permissions)
- [Reproduce the tree digest](#reproduce-the-tree-digest)

## First submission

1. **Publish a public GitHub repository** with `paseo-plugin.json` at the repository root.
   - Use lowercase letters, digits, and single interior hyphens for both `<owner>` and `<slug>`.
   - Omit any `paseo-` prefix from the registry slug. The validator accepts GitHub remotes named `<owner>/<slug>`, `<owner>/paseo-<slug>`, `<owner>/hexu-<slug>`, or `<owner>/hexu-plugin-<slug>`.
   - Submit from the `<owner>` GitHub account. For an organization repository, coordinate with a registry maintainer after verifying repository ownership.
2. **Choose an immutable commit** on the target branch and verify your license and screenshot redistribution rights. Copy the full 40-character lowercase commit SHA.
3. **Compute the tree digest** from a clone of this repository (requires Node.js 22.18+ and Git; no `npm install` needed):

   ```sh
   node scripts/hash-plugin.mjs https://github.com/owner/slug FULL_COMMIT_SHA
   ```

4. **Create the submission directory** with only three kinds of files under `plugins/<owner>/<slug>/`:
   - `manifest.json` (valid UTF-8 JSON, `<= 256 KiB`, no duplicate keys)
   - `README.md` (valid UTF-8 Markdown, `<= 128 KiB`, with a `#` top-level heading and at least one embedded local `media/...` screenshot; no HTML `<script>`, `<iframe>`, `<object>`, `<embed>`, or remote `http(s)://` images)
   - `media/<filename>.(png|jpg|webp)` (1 to 6 real screenshots in display order, lowercase filenames matching `^[a-z0-9][a-z0-9_-]{0,79}\.(png|jpg|webp)$`, dimensions `640x360` to `4096x4096` px, `<= 2 MiB` each, valid container framing and PNG CRCs; remove secrets and personal data)

   External media URLs, symlinks, Git LFS pointers, and unlisted files under `plugins/<owner>/<slug>/` fail validation.

5. **Write `plugins/<owner>/<slug>/manifest.json`** by adapting this template. Replace both pins, timestamps, and metadata so they match `paseo-plugin.json` and `package.json`:

   ```json
   {
     "id": "owner/slug",
     "name": "Example",
     "description": "Save a favorite command.",
     "author": { "github": "owner" },
     "categories": ["productivity"],
     "license": "MIT",
     "runtime": "ts",
     "permissions": ["commands", "settings"],
     "requirements": { "paseo": ">=0.23.3" },
     "artifact": {
       "kind": "git",
       "remote": "https://github.com/owner/slug",
       "commit": "0000000000000000000000000000000000000000",
       "contentSha256": "0000000000000000000000000000000000000000000000000000000000000000"
     },
     "media": ["media/settings.png"],
     "readme": "Open Settings to choose the command you want to save.",
     "submittedAt": "2026-01-01T00:00:00Z",
     "updatedAt": "2026-01-01T00:00:00Z",
     "review": { "status": "unreviewed", "reviewedCommit": null, "notes": [] },
     "history": []
   }
   ```

6. **Open a pull request against `main`.**
   - Include only files under `plugins/` in a plugin PR. Registry scripts, documentation, `categories.json`, and `revoked.json` must be changed in separate PRs.
   - In the PR description, include the full GitHub commit URL and explain every sensitive permission, network destination, external dependency, binary build step, and scanner warning.
   - Inspect the automated bot review comment and download the `registry-preview` artifact to verify the rendered catalog card.

## Update an existing plugin

1. Start from the latest `main`. Keep `id`, `artifact.remote`, and `submittedAt` unchanged.
2. Update `artifact.commit` and `artifact.contentSha256` to the new commit and its recomputed tree digest, advance `updatedAt` to a newer UTC timestamp (`YYYY-MM-DDTHH:MM:SSZ`), and refresh `media/`, `README.md`, and permission declarations as needed.
3. Prepend one object to `history` containing the previous `commit`, previous `contentSha256`, and `publishedAt` equal to the previous `updatedAt`. Keep all older `history` entries untouched, and do not include the new revision in `history` (the publisher prepends the active revision when generating `plugins/<owner>/<slug>.json`).
4. Reset `review` to `{"status":"unreviewed","reviewedCommit":null,"notes":[]}` and open a fresh PR.
5. Keep the prior pinned commit reachable in the source repository so CI can fetch both commits, verify both digests, and diff file changes and scanner signals.

The only allowed same-pin change on an existing listing is a maintainer PR that updates `review` (via `scripts/stamp-review.mjs`) or corrects `author` metadata without modifying `media/` or `README.md`. Deleting a plugin listing is rejected by CI; removals go through `revoked.json` (see [SECURITY.md](SECURITY.md#takedown-and-recovery)).

## Manifest and submission rules

`scripts/validate.mjs` and [schema/manifest.schema.json](schema/manifest.schema.json) enforce these checks on every submission:

- **Identity parity:** `paseo-plugin.json` at the pinned commit must have `id` matching `<slug>`, `paseo-<slug>`, `hexu-<slug>`, or `hexu-plugin-<slug>`; `name` matching `manifest.name`, `Paseo <name>`, or `Hexu <name>`; and exact matches for `description`, `requirements`, and (when declared in `paseo-plugin.json`) `runtime`. If `package.json` declares `license`, it must match `manifest.license`.
- **Categories and license:** Choose 1 to 4 unique slugs from [categories.json](categories.json) (`productivity`, `automation`, `accounts`, `developer-tools`, `interface`, `integrations`) and a valid [SPDX license identifier](https://spdx.org/licenses/).
- **Plain-text overview:** `manifest.readme` must be non-empty plain text (`<= 5000` characters) with no `<`, `>`, Markdown images (`![`), or `http(s)://` URLs. Rich formatted docs and screenshots belong in `plugins/<owner>/<slug>/README.md`.
- **Dates:** `submittedAt`, `updatedAt`, `history[*].publishedAt`, and `review.reviewedAt` must be valid UTC timestamps formatted as `YYYY-MM-DDTHH:MM:SSZ`, with `updatedAt >= submittedAt` and strictly descending `history[*].publishedAt < updatedAt`.
- **Revoked listings:** A plugin ID present in [revoked.json](revoked.json) cannot be modified in a plugin PR until a maintainer removes the revocation after independent review.

## Runtime and permissions

Keep catalog disclosures here. In the package, follow the [daemon permission rules](docs/authoring-plugins.md#manifest-constraints).

Set `runtime` to match your plugin's primary executable artifact, verified by `scripts/validate.mjs`:

| `runtime` | Required entry in pinned source tree | Required permission |
| --- | --- | --- |
| `ts` | Root `index.client.ts(x)` or `index.server.ts(x)` | None required by runtime alone |
| `wasm` | At least one `.wasm` module in the repository tree | Must include `wasm` |
| `native` | At least one `.node`, `.dll`, `.so`, `.dylib`, or `.exe` binary | Must include `native` |

A TypeScript plugin that also loads WebAssembly or native binaries must declare `wasm` or `native` in `permissions`. An empty `permissions` array (`[]`) is valid when no listed capabilities are used.

| Permission | What to explain in your PR |
| --- | --- |
| `agents`, `commands`, `settings` | Agent sessions or prompts touched, slash commands added, and settings keys persisted |
| `auto-approve` | Permission-request auto-approval behavior and the exact scope of affected sessions |
| `filesystem`, `environment` | File paths read or written and environment variables read |
| `process`, `dynamic-code` | Spawned executables and arguments, or dynamically evaluated code inputs |
| `network`, `credentials` | Remote hosts contacted, payload contents, and credential stores or accounts accessed |
| `native`, `wasm` | Binary purpose, bounded limits, and reproducible source-to-binary build steps |

The static scanner (`scripts/security-scan.mjs`) blocks any submission containing `preinstall`, `install`, `postinstall`, or `prepare` scripts in `package.json`, packed archives (`.zip`, `.tar`, `.tgz`, `.7z`, `.jar`, `.rar`, `.gz`), or undeclared capabilities detected in non-documentation files.

## Reproduce the tree digest

`scripts/hash-plugin.mjs` computes `artifact.contentSha256` directly from Git objects at the pinned commit without checking out files, running Git hooks, or applying smudge/export filters:

1. Enumerate every blob in the root Git tree (`git ls-tree -rlz <commit>`), including dotfiles, tests, assets, lockfiles, and docs, while excluding `.git` metadata and untracked files.
2. Sort relative `/`-delimited UTF-8 paths in unsigned byte order (`Buffer.compare`).
3. Concatenate each entry with no delimiter between entries:

   ```text
   UTF8(path) + 0x00 + ASCII(decimal byte length) + 0x00 + raw blob bytes
   ```

4. Hash the full stream once with SHA-256 and encode as 64 lowercase hex characters.

Tree verification rejects submodules, Git LFS pointers, non-UTF-8 paths, control characters, case- or NFC-colliding paths, and symlinks, with one exception: a source repository may include a root Markdown symlink (`^[a-zA-Z0-9_-]+\.md$`) targeting a regular sibling Markdown file, in which case the raw link target bytes are hashed without following the link. Registry PRs themselves cannot contain any symlinks.

Plugin source trees are capped at **4,000 files**, **8 MiB per blob**, and **48 MiB total**. Remote dependency downloads are not part of the tree digest; pin dependencies and commit reviewable lockfiles.
