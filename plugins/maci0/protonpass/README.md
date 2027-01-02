# Proton Pass

Isolated Proton Pass Agent Vaults for Hexu and Paseo agents with dual `pass-cli` 2.8+ and Proton Pass API backends, a bounded Rust WebAssembly policy core, and native `hexu.ui.elements@1` UI.

![Proton Pass Hexu Plugin showing isolated Agent Vaults, managed agents, masked pass:// SecretRefs, and redacted audit log](media/screenshot-protonpass.png)

## What it does

- Runs an import-free, bounded Rust WebAssembly core (`protonpass.wasm`, `wasm32-unknown-unknown`, `<= 64` linear memory pages / 4 MiB, `64 KiB` input buffer, no start function) conforming to Hexu `WasmServerHost` ABI v1.
- Enforces strict fail-closed Agent Vault isolation: default allowlist is empty, and every agent request referencing a personal vault or another agent's vault is blocked inside WASM before touching `pass-cli` or the Proton Pass API.
- Persists zero plaintext secrets: stores only non-secret metadata, opaque `pass://<vault>/<item>/<field>` SecretRefs, and opaque host environment variable reference names.
- Supports both Proton Pass CLI 2.8+ (`pass-cli info`, `agent {create,list,delete,monitor,access,renew}`, `vault {list,create}`, `item {list,view,create,totp}`, `run` with masking forced ON, `inject` within workspace bounds, and `ssh-agent daemon status`) and the Proton Pass HTTP API (HTTPS or explicit opt-in localhost bridge).
- Exposes safe-by-default agent tools (`protonpass_list_items`, `protonpass_search`, `protonpass_run`, `protonpass_inject`, plus opt-in gated `protonpass_get_totp` and `protonpass_store_item`), native `hexu.ui.elements@1` views with stock Paseo fallback, redacted headless `manager.summary` (`<= 8 KiB`), and `0.00 Hz` idle hygiene.

## Install

```sh
hexu plugin add maci0/protonpass
```

Or open in Hexu: `hexu://plugin/install/maci0/protonpass`

## Permissions

- `wasm`, `process`, `network`, `credentials`, `environment`, `filesystem`, `commands`, `settings`, `agents`
