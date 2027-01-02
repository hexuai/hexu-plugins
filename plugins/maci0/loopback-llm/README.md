# Loopback LLM Proxy

Opt-in loopback OpenAI-compatible `/v1` LLM proxy with an ordered fallback provider chain, written in Zig and compiled to Hexu WebAssembly (WASM) ABI v1 modules (`server.wasm` and import-free `ui.wasm`).

![Loopback LLM Proxy configuration and telemetry screen](media/screenshot-proxy.png)

## What it does

- Exposes `GET /v1/models` and `POST /v1/chat/completions` (non-streaming JSON and SSE streaming) strictly on `127.0.0.1` (default port `17922`, disabled by default).
- Enforces strict `Host` header DNS-rebinding protection (only `127.0.0.1`, `localhost`, or `[::1]` at the exact listen port) and optional constant-time Bearer token authentication via `tokenEnv` without ever storing or logging raw tokens.
- Automatically advances through an ordered `fallbackChain` of `provider/model` targets on `429`, quota exhaustion, transient `5xx`, or upstream connection failures before the first output token, attaching `X-Hexu-Provider` and `X-Hexu-Fallback-Count` headers while never failing over mid-stream.
- Provides plugin RPCs (`status`, `enable`, `disable`, `setConfig`, `stats`), agent tools, and an interactive `/loopback-llm` screen with live request, streaming, fallback, and error counters.

## Install

```sh
hexu plugin add maci0/loopback-llm
```

Or open in Hexu: `hexu://plugin/install/maci0/loopback-llm`

## Permissions

- `wasm`: Prebuilt reproducible `server.wasm` (50 KiB) and import-free `ui.wasm` (26 KiB) compiled from Zig `0.17.1` (`zig build --release=small`).
- `network`: Opt-in loopback-only HTTP listener on `127.0.0.1:<port>` forwarding chat completions to configured Hexu providers.
- `settings`: Persists non-secret proxy configuration (`enabled`, `port`, `tokenEnv` name, `aliases`, `fallbackChain`) and sanitized telemetry counters in plugin KV storage.
