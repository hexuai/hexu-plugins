# Hexu Plugins

[Browse plugins](https://hexuai.github.io/hexu-plugins/) · [Submit or update a plugin](CONTRIBUTING.md) · [Review policy and incident reporting](SECURITY.md)

Each listing identifies one GitHub repository, one commit and the SHA-256 of its complete file tree. A submission includes screenshots in this repository. Every new pin goes through source verification, automated scanning and maintainer review.

## Use the registry

Set this variable in the environment of the **Hexu daemon** and restart it.

```sh
export PASEO_PLUGIN_REGISTRY=https://hexuai.github.io/hexu-plugins
```

After a plugin is published, install it by its listed ID. For example, run `hexu plugin add maci0/alias` against the configured daemon. Read the source, plugin `README.md` and permissions first. Plugin server code runs with the daemon's access.

The current default is `https://plugins.paseo.sh`. The environment override preserves the Pages project path. The explicit `host/owner/slug` syntax supports a host only, so it cannot select this project path. The daemon's `pluginRegistries` map supplies optional authorization headers by host. Leave it unset for this public registry. Never attach private credentials to a shared Pages host.

## Registry contract

The base URL is **https://hexuai.github.io/hexu-plugins**.

| Resource | Contents |
| --- | --- |
| [index.json](https://hexuai.github.io/hexu-plugins/index.json) | Registry identity, category list, active plugins and featured IDs |
| `plugins/<owner>/<slug>.json` | Full listing, overview, review and revision history, newest first |
| `media/<owner>/<slug>/<filename>` | Screenshots copied from the reviewed submission |
| [revoked.json](https://hexuai.github.io/hexu-plugins/revoked.json) | Blocked IDs and public reasons |

The build imports the published index, listing, detail and artifact schemas from `@getpaseo/protocol/plugin-registry` 0.23.0. It keeps `artifact.contentSha256`, `permissions`, `runtime` and `review.reviewedCommit` as extra fields in the JSON. Current clients parse the Git commit and strip unknown fields. CI checks the tree digest. The daemon does not yet enforce that digest at install time.

A Hexu follow-up can change `DEFAULT_PLUGIN_REGISTRY_URL` to this base once it is ready for default use. The existing loader already joins a path-bearing base correctly. Enforcing the second pin on clients also requires carrying the digest through the protocol and installer, verifying the Git tree before preparation and checking revocations before install or update.

## Development

Use Node 24 and Git. Run `npm ci --ignore-scripts`, then `npm test`. Run `npm run build` on a committed snapshot to verify all active sources and write `dist/`. This reads Git objects at HEAD, so commit changes first. Generated files stay out of Git.

- [Manifest schema](schema/manifest.schema.json) and [categories](categories.json) define submission data.
- [Validate PR](.github/workflows/validate-pr.yml) runs after the PR preview completes, even on failure. It resolves the current PR through GitHub, rechecks the head with default branch policy and posts one review summary per PR. It never reads untrusted preview artifacts.
- [Publish registry](.github/workflows/publish-registry.yml) runs tests, builds a PR preview and deploys main through GitHub Pages. Dispatch manually on main for a full recheck.
- [Inspect a pin](.github/workflows/inspect-source.yml) computes a digest, image dimensions and scanner signals on a hosted runner.
