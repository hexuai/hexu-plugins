# Feynman

Research agent workflows, literature search, citation provenance, and evidence-first review for Hexu and Paseo.

![Feynman Research Workbench showing workflow launcher, research runs, citation provenance ledger, and source curator toggle](media/screenshot-feynman.png)

## What it does

- Runs a bounded Rust WebAssembly core (`feynman.wasm`, `wasm32-unknown-unknown`, `<= 64` memory pages / 4 MiB, 128 KiB input buffer, no start function) conforming to Hexu `WasmServerHost` ABI v1 on both JS and native `hexu-paseo-wasm` hosts.
- Provides eleven active research workflows: `/deepresearch`, `/lit`, `/audit`, `/review`, `/review-loop`, `/replicate`, `/recipe`, `/compare`, `/draft`, `/summarize`, and `/log`.
- Exposes four research role protocols (`researcher`, `reviewer`, `verifier`, `writer`) and sixteen research skills.
- Maintains a persistent citation and retraction provenance ledger in WASM KV with Crossref and OpenAlex retraction/correction checks, plus a source curator toggle (`/feynman curator [on|off|status]`).
- Connects to OpenAlex, arXiv, Semantic Scholar, PubMed, Europe PMC, Crossref, bioRxiv/medRxiv, and read-only Hugging Face Hub over strict allowlisted HTTPS with secret redaction.
- Exposes a redacted headless `manager.summary` RPC capped at `<= 8 KiB` and maintains two-way compatibility with both Hexu and stock Paseo.

## Install

```sh
hexu plugin add maci0/feynman
```

Or open in Hexu: `hexu://plugin/install/maci0/feynman`

## Permissions

- `wasm`, `commands`, `settings`, `agents`, `network`, `filesystem`
