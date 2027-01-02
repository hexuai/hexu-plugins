# ChatJimmy

Text-only Llama 3.1 8B provider via chatjimmy.ai with 6144-token context budgeting and a Go/TinyGo WebAssembly protocol engine.

![ChatJimmy settings and diagnostics screen](media/screenshot-settings.png)

## What it does

- Registers `chatjimmy` as a public, unauthenticated text-only model provider advertising `llama3.1-8B` with a 6144-token total context ceiling.
- Runs request framing, system prompt hoisting, automatic history trimming, byte-boundary-safe `<|stats|>` stream parsing, error classification, and redacted headless `manager.summary` generation inside `chatjimmy.wasm` (compiled from pure Go using TinyGo targeting `wasm-unknown`, bounded 32-bit memory `<= 64` pages / 4 MiB, 128 KiB static I/O buffer, no start function, zero imports).
- Includes a Settings and Diagnostics screen for configuring base URL overrides, default model, `topK`, output token reserve, auto-trimming, connection probing (`/api/health`), model catalog refresh (`/api/models`), and last turn telemetry.

## Install

```sh
hexu plugin add maci0/chatjimmy
```

Or open in Hexu: `hexu://plugin/install/maci0/chatjimmy`

## Permissions

- `filesystem`: Reads the bundled `chatjimmy.wasm` module from the plugin directory.
- `network`: Calls `GET /api/health`, `GET /api/models`, and `POST /api/chat` on the configured `baseUrl` (default `https://chatjimmy.ai`).
- `settings`: Stores non-secret provider configuration (`baseUrl`, `model`, `topK`, `contextWindow`, `reserveOutputTokens`, `streamIdleTimeoutMs`, `autoTrim`).
- `wasm`: Executes the bundled `chatjimmy.wasm` Go/TinyGo protocol module.
