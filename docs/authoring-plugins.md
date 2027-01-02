# Authoring hexu plugins

## Summary

Use this guide to design, build, test, and package plugins for [hexu](https://hexu.ai) and compatible Paseo daemons. You can author plugins in TypeScript (`@getpaseo/plugin` and `hexu/plugin`) or compile bounded WebAssembly (`server.wasm` and `ui.wasm`) from Rust, Zig, C11, Go (TinyGo), or AssemblyScript, render rich native visualizations with `hexu.ui.elements@1`, maintain compatibility with stock Paseo and mobile clients, and prepare a SHA-256 pinned submission for `hexuai/hexu-plugins`.

For step-by-step registry submission and manifest schema details, see [CONTRIBUTING.md](../CONTRIBUTING.md). For review and takedown policy, see [SECURITY.md](../SECURITY.md).

## Table of Contents

- [Choose a plugin architecture](#choose-a-plugin-architecture)
- [Package manifest (`paseo-plugin.json`)](#package-manifest-paseo-pluginjson)
- [TypeScript plugins](#typescript-plugins)
- [WebAssembly plugins (`server.wasm` and `ui.wasm`)](#webassembly-plugins-serverwasm-and-uiwasm)
- [5-language WebAssembly build guide](#5-language-webassembly-build-guide)
- [Native declarative UI (`hexu.ui.elements@1`)](#native-declarative-ui-hexuuielements1)
- [Stock Paseo and mobile compatibility](#stock-paseo-and-mobile-compatibility)
- [Pre-submission verification checklist](#pre-submission-verification-checklist)

## Choose a plugin architecture

Pick the runtime that matches your plugin's trust boundary, host access, and target clients:

| Architecture | Runtime value | Where it runs | Best fit |
| --- | --- | --- | --- |
| **TypeScript (`index.server.ts` + `index.client.tsx` / `index.hexu.tsx`)** | `"ts"` | Server runs in daemon Node process with daemon user privileges; client runs in `hexu-ui` (compiled) and Paseo web/mobile | Deep daemon integration (custom providers, agent hooks, process spawning, full React Native mobile screens) |
| **WebAssembly (`server.wasm` and/or `ui.wasm`)** | `"wasm"` | `server.wasm` runs in a disposable per-plugin child process (`WasmServerHost` or `hexu-paseo-wasm`); `ui.wasm` runs in fuel-metered Wasmi inside `hexu-ui` | Sandboxed tools, stateful workflows, bounded loopback proxies, portable cross-platform logic with zero runtime npm dependencies |
| **Hybrid (WASM core + TypeScript wrapper)** | `"wasm"` | `server.wasm` / `ui.wasm` handles core logic; optional `index.client.tsx` or `index.server.ts` bridges stock Paseo or rich UI | Plugins that want a bounded WASM engine while still offering a stock Paseo / mobile client |

## Package manifest (`paseo-plugin.json`)

Place `paseo-plugin.json` at the root of your plugin repository. `hexu-paseo` validates this file before loading the plugin (`packages/server/src/server/plugins/manifest.ts`), and `hexuai/hexu-plugins` verifies identity parity against your registry `manifest.json` (`scripts/validate.mjs`).

```json
{
  "id": "example",
  "name": "Example",
  "description": "Concise single-sentence summary of what the plugin does.",
  "requirements": {
    "paseo": ">=0.23.3"
  },
  "wasm": {
    "abi": 1,
    "server": "server.wasm",
    "ui": "ui.wasm"
  },
  "managerActions": {
    "status": {
      "rpc": true,
      "title": "Check status",
      "description": "Return sanitized plugin status without secrets.",
      "effect": "read",
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      }
    }
  }
}
```

### Manifest constraints

The catalog lists capabilities for people reviewing the plugin. The optional top-level `permissions` in `paseo-plugin.json` requests daemon capabilities. Omit it unless needed. The daemon accepts only `network` and `loopback_http` (up to 16 entries). Both require `network` in the catalog. A loopback listener also needs an explicit host grant. Keep RPC permissions on their RPC contracts and list filesystem, settings and WASM use in the catalog.

- **`id`:** Must match your registry slug (`<slug>`, `paseo-<slug>`, `hexu-<slug>`, or `hexu-plugin-<slug>`). Registry slugs omit any `paseo-` prefix.
- **`name`, `description`, `requirements`:** Must match your registry submission `manifest.json` (`name` may optionally be prefixed with `Hexu ` or `Paseo ` in `paseo-plugin.json`).
- **Asset paths (`icon`, `media`, `wasm.server`, `wasm.ui`):** Relative forward-slash paths inside the plugin directory only. Leading `/`, `..`, backslashes, query/fragment characters, and control characters are rejected. `icon` must be a `.png`; WASM paths must end in `.wasm`.
- **`wasm` vs `build`:** `paseo-plugin.json` forbids declaring both `wasm` and `build`. Prebuilt reproducible `.wasm` artifacts require no install-time build commands.
- **`managerActions`:** Optional metadata consumed by Hexu Manager (`title`, `description`, `effect: "read" | "change"`, `input` JSON Schema, `hidden: true` to hide secret- or image-returning actions, and `rpc: true` to expose server-only RPCs). Stock Paseo ignores unknown manifest keys safely.

## TypeScript plugins

TypeScript plugins split cleanly into three zones with strict import boundaries enforced by `@getpaseo/plugin`:

| Path | Role | Allowed imports |
| --- | --- | --- |
| `shared/` | Plain data types, `defineRpc`, `defineSettings`, Zod schemas | `@getpaseo/plugin` root, `zod` (no React, no Node built-ins, no server/client types) |
| `index.server.ts` | Daemon RPC handlers, agent tools, lifecycle hooks, settings registration | `@getpaseo/plugin/server`, `shared/`, Node built-ins, server dependencies |
| `index.client.tsx` | Stock Paseo and mobile React Native UI (also compiled by `hexu-ui`) | `@getpaseo/plugin/client`, `shared/`, React / React Native UI primitives |
| `index.hexu.tsx` | Optional `hexu-ui`-native entry preferred by `hexu-ui` when present | `hexu/plugin`, `shared/` |

### Key authoring rules for TypeScript plugins

- **Keep import boundaries strict:** A type-only import still counts as a dependency. Never import React or client hooks from `shared/` or `index.server.ts`, and never import Node APIs from `shared/` or client entries.
- **Define typed RPCs and settings once:** Share `defineRpc` and versioned `defineSettings` contracts from `shared/`. Always validate inputs on the server even when the client validates forms. Undeclared RPC permissions default to owner `daemon.manage`.
- **Avoid lifecycle deadlocks:** Never `await` an outbound notification or a write back to the same agent inside an agent mutation or `agent.open.before` hook.
- **Clean up resources:** Track timers, child processes, and subscriptions per session and release them on session close and plugin unload.
- **Declare exact permissions and keep lockfiles clean:** Any filesystem, network, process, environment, credential, or dynamic-code usage must be declared in your registry `manifest.json` `permissions`. Never include `preinstall`, `install`, `postinstall`, or `prepare` scripts in `package.json`.

## WebAssembly plugins (`server.wasm` and `ui.wasm`)

Hexu's WebAssembly plugin ABI v1 lets you write portable, sandboxed server and UI modules in any language targeting core `wasm32` without shipping npm runtime dependencies or per-OS native binaries.

### Core ABI v1 contract

Both `server.wasm` and `ui.wasm` use synchronous, serial, non-reentrant UTF-8 JSON message exchange over a guest-owned buffer in a single linear memory:

| Export | Signature | Requirement |
| --- | --- | --- |
| `memory` | `WebAssembly.Memory` | Required. Single 32-bit linear memory with an explicit declared maximum (`<= 256` pages / 16 MiB). |
| `hexu_input_v1` | `() -> i32` | Required. Returns a writable byte offset inside `memory` where the host writes the UTF-8 JSON request (no NUL terminator). |
| `hexu_eval_v1` | `(len: i32) -> i64` | Required. Processes `len` input bytes and returns packed `(u64(ptr) << 32) \| u32(len)` pointing to the UTF-8 JSON response. Output bytes must stay valid until the next call. |
| `hexu_server_shutdown` | `() -> ()` | Optional (`server.wasm` only). Invoked once before graceful child teardown. |

### Bounded resource and host-import limits

Both hosts validate module binaries before instantiation and reject non-compliant modules fail-closed without falling back to native or TypeScript execution.

| Constraint | `server.wasm` (`WasmServerHost` / `hexu-paseo-wasm`) | `ui.wasm` (`hexu-ui` Wasmi host) |
| --- | --- | --- |
| **Module binary size** | `<= 512 KiB` | `<= 512 KiB` |
| **Start function** | Forbidden (WASM section 8 rejected) | Forbidden (`allow_start_fn(false)`) |
| **Linear memory** | Exactly 1 memory, declared max `<= 256` pages (16 MiB); `<= 64` pages (4 MiB) recommended | Exactly 1 memory, max `16 MiB`; growth past limit traps |
| **Function tables** | `<= 1` `funcref` table, declared max `<= 4,096` entries | `<= 1` table, `<= 4,096` entries |
| **Message size** | `<= 512 KiB` UTF-8 JSON request or response | `<= 512 KiB` UTF-8 JSON request or response (16 KiB guest input buffer suffices for small screens) |
| **Allowed imports** | Only 4 functions in `"env"` (listed below); `<= 128` host calls per evaluation; zero WASI | **Zero imports** (strictly import-free; zero WASI) |
| **Execution bounds** | Disposable per-plugin child process; 3 s cold start / 1 s subsequent call timeout; max 32 queued calls; JSON nesting depth `<= 32` | Fuel-metered (`4,000,000` fuel per standard screen evaluation; traps on exhaustion) |

### Server host imports (`env` module, `server.wasm` only)

| Import | Signature | Behavior and limits |
| --- | --- | --- |
| `hexu_host_log` | `(level: i32, ptr: i32, len: i32) -> ()` | Logs UTF-8 message (`level` 0..3, `<= 1,024` bytes, max 8 logs per evaluation) |
| `hexu_host_kv_get` | `(key_ptr: i32, key_len: i32, out_ptr: i32, out_cap: i32) -> i32` | Reads key (1..128 bytes) into `out_ptr`; returns bytes written, `-1` if absent, `-2` if `out_cap` is too small |
| `hexu_host_kv_set` | `(key_ptr: i32, key_len: i32, val_ptr: i32, val_len: i32) -> i32` | Sets key (1..128 bytes) to UTF-8 value (`<= 4,096` bytes); store capped at 64 keys and 65,536 serialized bytes; atomically persisted to `wasm-kv.json` (mode `0600`) after the call succeeds |
| `hexu_host_now_ms` | `() -> i64` | Returns current Unix epoch time in milliseconds |

### Server discovery, settings, and host capabilities

1. **Manifest discovery (`{"method":"hexu.manifest"}`):**
   - Respond with `{"output":{"methods":[...],"tools":[...],"stringMap":{...}}}` (or `{"error":"..."}` when sharing a UI-only module whose RPCs come from `paseo-plugin.json` `managerActions`).
   - `methods`: up to 32 names matching `^[a-z][a-zA-Z0-9_.-]*$` (cannot start with `hexu.`).
   - `tools`: up to 32 agent tools, each binding `name`, `method`, `description` (1..256 chars), and a flat strict object `inputSchema` (`type: "object"`, `additionalProperties: false`, property types restricted to `string`, `integer`, `number`, `boolean` with optional `description`, `minimum`, `maximum`, `maxLength`).
   - `stringMap` (optional): `{ "id": "<setting-id>", "watch": "<subscription-name>" }` registers a host-managed versioned string-map setting (`<= 256` entries, `<= 512 KiB`) with automatic read/write/reset RPCs and live subscriptions.
2. **Method invocation (`{"method":"<name>","input":{...}}`):**
   - Respond with a single-key JSON object: `{"output": <value>}` or `{"error": "<1..1024 char message>"}`.
   - `WasmServerHost` validates inputs against each method's JSON Schema before invoking the child, rejects non-finite numbers or output nesting deeper than 32, and kills/restarts the disposable child on any trap or timeout.
3. **Optional loopback HTTP capability (`{"method":"hexu.capabilities"}`):**
   - Respond with `{"output":{"loopbackHttp":{"configMethod":"...","requestMethod":"...","continueMethod":"..."}}}` referencing three registered methods.
   - The daemon binds strictly to `127.0.0.1:<port>` when `configMethod` returns `{"enabled":true,"port":<1..65535>,"envKeys":[...]}`, enforces loopback remote addresses and a `256 KiB` request body cap, passes up to 4 explicitly named environment variables (`^[A-Z_][A-Z0-9_]*$`), and mediates up to 16 `provider_turn` steps per HTTP request (with SSE/chunk streaming and abort propagation) without granting the WASM guest raw network sockets.
   - Plugins using `loopbackHttp` must default to disabled (`enabled: false`), validate `Host` headers against DNS rebinding, and declare `network` alongside `wasm` in registry `manifest.json`.

### UI guest contract (`ui.wasm`)

`ui.wasm` is strictly import-free and pure. On each render or event (`{}` or `{"event":{"kind":"press","id":"...","gen":0}}` / `{"event":{"kind":"input","id":"...","value":"...","gen":0}}`), return:

```json
{
  "gen": 0,
  "screens": [
    {
      "id": "main",
      "title": "My Plugin",
      "tree": {
        "kind": "vstack",
        "children": [
          { "kind": "text", "text": "Ready" },
          { "kind": "button", "label": "Refresh", "actionId": "refresh" }
        ]
      }
    }
  ]
}
```

The screen tree allows `vstack`, `hstack`, `text`, `button`, and `input` nodes with at most 128 nodes and nesting depth 8. Ignore events whose `gen` does not match the current generation so stale clicks cannot replay across renders.

## 5-language WebAssembly build guide

Any toolchain that emits core `wasm32` without WASI imports or a start section works. Commit the source code, lockfiles, and a deterministic `build.sh` (or `Makefile` / `build.zig`) alongside your prebuilt `.wasm` so reviewers can reproduce the exact binary.

| Language | Target & compiler | Flags to enforce ABI v1 bounds | Watch-outs |
| --- | --- | --- | --- |
| **Rust** | `wasm32-unknown-unknown` (`rustc` / `cargo`) | `crate-type = ["cdylib"]`, `opt-level = "z"`, `lto = true`, `panic = "abort"`, `RUSTFLAGS="-C link-arg=--max-memory=4194304"` (or up to `16777216`), `#[no_mangle] pub extern "C" fn ...` | Prefer `#![no_std]` or minimal `alloc` without `wasm-bindgen`; never pull crates that import JS/WASI symbols; commit `Cargo.lock` |
| **Zig** | `wasm32-freestanding` (`zig build --release=small`) | `exe.entry = .disabled`, `exe.rdynamic = true`, `exe.export_memory = true`, `exe.max_memory = 4 * 1024 * 1024`, `export fn hexu_input_v1() i32` | Avoid `wasm32-wasi`; pin Zig version in README build notes and verify zero imports for `ui.wasm` |
| **C11** | `clang --target=wasm32` + `wasm-ld` | `-nostdlib -Os -Wl,--no-entry -Wl,--export-memory -Wl,--export=hexu_input_v1 -Wl,--export=hexu_eval_v1 -Wl,--max-memory=4194304` | Use fixed static buffers for input/output and explicit bounds checks; declare host imports with `__attribute__((import_module("env"), import_name("...")))` |
| **Go (TinyGo)** | `tinygo build -target=wasm-unknown` | `-no-debug -opt=z -scheduler=none -gc=leaking` (or bounded heap), `//export hexu_input_v1`, `//export hexu_eval_v1` | Do **not** use `-target=wasi` or standard `GOOS=js GOARCH=wasm` (both inject forbidden WASI/JS imports); inspect imports and ensure no start section or unbounded memory is emitted (use `wasm-opt` / `wasm-tools` if post-processing is needed) |
| **AssemblyScript** | `asc` (`assemblyscript`) | `--target release --runtime stub --exportMemory --maximumMemory 64 --noAssert --optimizeLevel 3 --shrinkLevel 2 --use abort=` | `--use abort=` removes the default `env.abort` import so `ui.wasm` remains import-free; `--maximumMemory` is in 64 KiB pages (`64` = 4 MiB, max `256` = 16 MiB); never import WASI bindings |

### Verify your `.wasm` binary before submitting

Inspect every built module before committing:

```sh
# 1. Confirm file size is <= 512 KiB (524,288 bytes)
ls -la server.wasm ui.wasm

# 2. Validate WASM structure and inspect sections (wasm-tools or wabt)
wasm-tools validate server.wasm
wasm-tools dump server.wasm | grep -E "start|import|export|memory|table"
```

Confirm all five invariants before opening a PR:

1. File size is `<= 524,288` bytes (`512 KiB`).
2. No `start` section is present.
3. Exactly one `memory` is declared with an explicit maximum `<= 256` pages (`16 MiB`), and at most one `funcref` table with an explicit maximum `<= 4,096` entries.
4. `ui.wasm` has **zero** imports; `server.wasm` imports only from `"env"` within the four `hexu_host_*` functions with exact ABI v1 signatures.
5. `hexu_input_v1`, `hexu_eval_v1`, and `memory` are exported with exact ABI v1 signatures.

## Native declarative UI (`hexu.ui.elements@1`)

When plugins surface charts, metrics, tables, or structured progress views inside `hexu-ui`, emit declarative specs conforming to `hexu.ui.elements@1` (`hexu-ui/src/ui/elements/model.rs`). `hexu-ui` renders these elements natively without WebViews or HTML frames and sanitizes untrusted payloads fail-closed.

### Supported element kinds

| Category | Element `kind` values (camelCase aliases accepted) | Highlights |
| --- | --- | --- |
| **Charts & plots** | `line_plot`, `scatter_plot`, `bar_chart`, `histogram`, `heatmap`, `sparkline` | Linear or `log10` axes, confidence bands, vertical/horizontal/waterfall bars, `viridis` / `cividis` / `diverging` / `accent_scale` colormaps, point statuses (`normal`, `kept`, `reverted`, `error`) |
| **Metrics & tables** | `metric_card`, `metric_grid`, `data_table`, `key_value_grid` | Semantic tones (`neutral`, `accent`, `success`, `warning`, `danger`, `info`), column alignment, optional sparklines |
| **Workflow & layout** | `callout`, `stepper`, `diff_strip`, tabs, splits | Step statuses (`pending`, `active`, `done`, `error`, `skipped`), interactive action callbacks |

### Fail-closed validation limits

`hexu-ui` enforces hard bounds on every `hexu.ui.elements@1` payload and records dropped/clamped items in a `ValidationReport` (never crashing or hanging the frame loop):

- **Tree & structure:** Max depth `32`, max `24` tabs, max `32` steps, max `128` key-value items, max `24` metric grid cards
- **Series & plots:** Max `32` series, max `100,000` input points per series (downsampled to `1,024` render points), max `256` bar items, max `100,000` histogram values / `128` bins, max `128x128` heatmap (`16,384` cells), plot height clamped to `80..960` px
- **Tables & strings:** Max `5,000` rows and `32` columns, labels clamped to `256` UTF-8 bytes, annotations clamped to `512` UTF-8 bytes
- **Numeric hygiene:** Non-finite numbers (`NaN`, `Infinity`) are dropped; values `<= 0` are dropped on `log10` axes

## Stock Paseo and mobile compatibility

Plugins published to `hexuai/hexu-plugins` are often installed by users who run `hexu-ui` on desktop, stock Paseo on web/desktop, or Paseo's native iOS/Android apps. Follow these rules to stay compatible across all clients:

1. **Provide a React Native `index.client.tsx` for web and mobile:** `hexu-ui` prefers `index.hexu.tsx` (or `ui.wasm`) when present and falls back to compiling `index.client.tsx`. Stock Paseo web, iOS, and Android load `index.client.tsx` using `@getpaseo/plugin/client` and React Native primitives. Design screens with `theme.colors`, single-column narrow layouts for phones, and readable touch targets.
2. **Use backwards-compatible UI slot IDs:** Register native `hexu-ui` placement slots through `client.addComposerPillItem` using IDs of the form `hexu.slot.v1.<slot>.<key>` where `<slot>` is `message`, `new_session`, or `model_selector`. Stock Paseo clients that do not implement slot routing still render the contribution cleanly as an ordinary composer item.
3. **Declare accurate `requirements`:** If your plugin requires `WasmServerHost` or `loopbackHttp`, set `"requirements": { "paseo": ">=0.23.3" }` in both `paseo-plugin.json` and your registry `manifest.json`. If you also provide an `index.server.ts` fallback for older Paseo daemons, keep the RPC surface identical and document which features require Hexu's `0.23.3-hexu` backend.
4. **Support headless Manager visibility:** Expose a redacted `manager.summary` RPC capped at `<= 8 KiB` with zero raw secrets, tokens, or prompt dumps, and annotate `managerActions` in `paseo-plugin.json` so Manager enforces confirmation on `effect: "change"` actions and omits `hidden: true` endpoints.
5. **Respect context budgets:** `hexu-paseo` measures each plugin's `contextStats` (system prompt bytes and tool schema bytes/tokens across measured agents). Keep tool descriptions, schemas, and appended system prompts concise so your plugin does not bloat agent context windows.

## Pre-submission verification checklist

Before opening a PR in `hexuai/hexu-plugins`:

1. **Pin and verify your source tree:** Commit all changes, push the target commit to your public GitHub repository, and compute `contentSha256` with `node scripts/hash-plugin.mjs <remote> <commit>`.
2. **Run the static scanner locally:**

   ```sh
   node scripts/security-scan.mjs https://github.com/owner/slug FULL_COMMIT_SHA perm1 perm2
   ```

   Fix every `blocker` (lifecycle scripts, packed archives, or undeclared capabilities) and document every `warning` in your PR description.
3. **Capture clean screenshots:** Add 1 to 6 real screenshots (`640x360` to `4096x4096` px, `<= 2 MiB`, `.png`/`.webp`/`.jpg`) under `plugins/<owner>/<slug>/media/` using invented data (no secrets, real accounts, or private paths) and embed at least one in `plugins/<owner>/<slug>/README.md`.
4. **Validate the registry snapshot locally:** Commit your `plugins/<owner>/<slug>/` files on a branch of `hexuai/hexu-plugins`, then run `npm test && npm run build` to verify JSON schemas, image integrity, source parity, and catalog rendering before opening the PR.
