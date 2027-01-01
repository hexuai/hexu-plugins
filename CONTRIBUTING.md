# Publish a Hexu plugin

## First submission

1. Publish a public GitHub repository containing the plugin at the root. Use lowercase letters, digits and single interior hyphens for the owner and slug. Omit any `paseo-` prefix from the registry slug (a repository named `paseo-slug` or `hexu-slug` maps cleanly to `owner/slug`). Submit from the owner account. For an organization, arrange a maintainer submission after verifying ownership.
2. Choose a full commit on the intended branch. Copy the GitHub commit URL into your PR. Check the license and the right to redistribute each screenshot.
3. In a clone of this registry, run the following command with the real remote and 40-character commit. It needs Node 24 and Git, with no package installation.

```sh
node scripts/hash-plugin.mjs https://github.com/owner/slug FULL_COMMIT_SHA
```

4. Create `plugins/owner/slug/manifest.json`, `plugins/owner/slug/README.md` and `plugins/owner/slug/media/`. Copy one to six real screenshots into `media/` and embed at least one of them in `README.md` using a relative `media/...` link so humans browsing GitHub see what the plugin does. List every image once in display order. Use lowercase filenames with digits, hyphens or underscores and a `.png`, `.webp` or `.jpg` extension. Each image must be 640 to 4096 pixels wide, 360 to 4096 pixels high and at most 2 MiB. Remove secrets and private information. External media, symlinks and LFS pointers are rejected.
5. Adapt this example. Replace both sample pins and the timestamps. Match `paseo-plugin.json` exactly for the slug in `id`, the name, description and any requirements. Use plain text for the overview. Choose current [SPDX identifiers](https://spdx.org/licenses/) and [category slugs](categories.json). Use UTC seconds for all dates.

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
  "requirements": { "paseo": ">=0.23.0" },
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

6. Commit `manifest.json`, `README.md` and screenshots only. Open a PR against `main`. Explain sensitive access, destinations, dependencies and every warning. Review the bot comment and the downloadable `registry-preview` artifact. Registry tooling, categories and revocations belong in separate PRs.

## Update an existing plugin

1. Start from current main. Keep the ID, origin and `submittedAt`. Set both pins to the new source revision and its recomputed tree digest. Advance `updatedAt` and refresh screenshots and declarations.
2. Prepend an object to `history` with the previous `commit`, previous `contentSha256` and `publishedAt` equal to the old `updatedAt`. Retain every older record unchanged. Do not add the new revision here. The generator adds it to the published history.
3. Replace the entire review with `{"status":"unreviewed","reviewedCommit":null,"notes":[]}`. Open a fresh PR. Keep the prior commit reachable so the audit can verify both trees and compare their files and findings. The only same-pin edit allowed is a separate maintainer review stamp.

## Runtime and permissions

The [schema](schema/manifest.schema.json) lists accepted values. Use `ts` for TypeScript with a root client or server entry. Use `wasm` or `native` for those runtimes and declare the corresponding permission. A TypeScript plugin loading either kind of code must also disclose it. Include any runtime and permission fields declared by the plugin itself. An empty array is valid when no capabilities are needed.

| Permission | Access to explain |
| --- | --- |
| `agents`, `commands`, `settings` | Agent sessions or prompts, slash commands, saved preferences |
| `auto-approve` | Responding to permission requests, including the scope of affected sessions |
| `filesystem`, `environment` | Paths read or written, environment variables consulted |
| `process`, `dynamic-code` | Executables, arguments, dynamically evaluated input |
| `network`, `credentials` | Destinations, data sent, accounts and credential stores accessed |
| `native`, `wasm` | Binary components and reproducible source/build instructions |

## Reproduce the digest

The input consists of **all Git blobs** in the repository root tree at that commit. Include dotfiles, tests, assets, lockfiles and documentation. Exclude Git metadata and untracked files. Read raw blobs without line-ending conversion, export filters or checkout. Sort relative slash-delimited UTF-8 paths by unsigned byte order. For each path concatenate these bytes, with no extra bytes between files.

```text
UTF8(path) + 0x00 + ASCII(decimal byte length) + 0x00 + file bytes
```

Hash the concatenation once with SHA-256 and encode as lowercase hex. File modes belong to the Git pin and are compared on updates. Reject submodules, LFS pointers, ambiguous names and non-UTF-8 paths. The only permitted source symlink is a root Markdown alias pointing directly to a regular sibling Markdown file. Hash the link's raw target name and hash the sibling separately. Never follow links. Registry submissions themselves cannot contain symlinks.

Plugin limits are 4,000 files, 8 MiB per blob and 48 MiB total. No remote dependency downloads are included in this digest. Pin dependencies and supply reviewable lockfiles.
