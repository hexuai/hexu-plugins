# hexu plugins

## Summary

Use this registry to discover, verify, install, and publish community plugins for [hexu](https://hexu.ai) and compatible Paseo daemons. Every listing pins a public GitHub repository to one full 40-character commit SHA and one SHA-256 digest of its entire file tree, bundles reviewed local screenshots, and passes automated source scanning and maintainer review before receiving a review badge.

- [Browse published plugins](https://hexuai.github.io/hexu-plugins/)
- [Authoring guide](docs/authoring-plugins.md) (TypeScript, 5-language WebAssembly, `hexu.ui.elements@1`, and compatibility)
- [Publish or update a plugin](CONTRIBUTING.md)
- [Security, review policy, and incident reporting](SECURITY.md)

## Use the registry

Configure `PASEO_PLUGIN_REGISTRY` in the environment of your hexu daemon (`hexu-server` / `hexu-paseo`), then restart the daemon:

```sh
export PASEO_PLUGIN_REGISTRY=https://hexuai.github.io/hexu-plugins
```

After restarting, install any published plugin by its registry ID:

```sh
hexu plugin add maci0/alias
```

Read the pinned source code, plugin `README.md`, and declared permissions before installing. TypeScript plugin server code runs with the daemon user's privileges; WebAssembly server plugins (`server.wasm`) execute inside an isolated per-plugin child host with strictly bounded memory and host imports (see [docs/authoring-plugins.md](docs/authoring-plugins.md)).

### Registry override behavior

The current upstream protocol default (`DEFAULT_PLUGIN_REGISTRY_URL`) is `https://plugins.paseo.sh`. Setting `PASEO_PLUGIN_REGISTRY` preserves the GitHub Pages project path (`/hexu-plugins`), whereas explicit `host/owner/slug` syntax accepts a bare host only and cannot target a subpath. Leave `pluginRegistries` authorization headers unset for this public registry, and never attach private credentials to a shared Pages host.

## Registry contract

The published base URL is `https://hexuai.github.io/hexu-plugins`.

| Resource | Contents |
| --- | --- |
| [index.json](https://hexuai.github.io/hexu-plugins/index.json) | Registry metadata, categories, active plugin summaries, and featured IDs |
| `plugins/<owner>/<slug>.json` | Full listing, plain-text overview, review metadata, and revision history (newest first) |
| `media/<owner>/<slug>/<filename>` | Local screenshots copied from the reviewed submission |
| [revoked.json](https://hexuai.github.io/hexu-plugins/revoked.json) | Blocked plugin IDs and public reasons |

The build validates generated JSON against `@getpaseo/protocol/plugin-registry` `0.23.0` (`PluginRegistryIndexSchema`, `PublishedPluginSchema`, `PublishedPluginDetailSchema`, and `PluginRegistryArtifactSchema`). Published JSON preserves `artifact.contentSha256`, `permissions`, `runtime`, and `review.reviewedCommit` as extension fields; clients that do not recognize those fields ignore them while pinning the Git commit. CI verifies every tree digest before publication; client-side enforcement of `contentSha256` and `revoked.json` at install time requires daemon installer support.

## Repository layout

| Path | Ownership |
| --- | --- |
| [plugins/](plugins/) | Per-plugin submissions (`manifest.json`, `README.md`, and `media/*`) |
| [schema/manifest.schema.json](schema/manifest.schema.json) | JSON Schema (Draft 07) for submission manifests |
| [categories.json](categories.json) | Allowed category slugs, labels, and descriptions |
| [revoked.json](revoked.json) | Maintainer-managed list of revoked plugin IDs |
| [scripts/](scripts/) | Tree hashing, manifest validation, static security scanner, review stamping, and Pages builder |
| [site/](site/) | Static stylesheet and search/category filter script for the published catalog |
| [docs/authoring-plugins.md](docs/authoring-plugins.md) | Developer guide for building TypeScript and WebAssembly plugins |

## Local verification and CI

Requires Node.js 22.18 or newer (CI runs Node 24) and Git.

```sh
npm ci --ignore-scripts
npm test
npm run build
```

`npm run build` reads Git objects directly from `HEAD` (never from untracked working-tree files), fetches and verifies every active plugin pin, runs the security scanner, and writes the static site to `dist/`. Commit local edits before running `npm run build`, and keep `dist/` out of Git.

| Workflow | Purpose |
| --- | --- |
| [.github/workflows/publish-registry.yml](.github/workflows/publish-registry.yml) | Runs unit tests, validates changed pins, uploads a `registry-preview` artifact on PRs, and deploys `main` to GitHub Pages (also supports manual `workflow_dispatch` for a full recheck) |
| [.github/workflows/validate-pr.yml](.github/workflows/validate-pr.yml) | Runs after `Publish registry` finishes on a PR, re-verifies the PR head using base-branch validation scripts in a read-only audit job, and posts one security summary comment and commit status |
| [.github/workflows/inspect-source.yml](.github/workflows/inspect-source.yml) | Manually dispatched workflow to compute a commit's `contentSha256`, image dimensions, and scanner signals on a hosted runner |
