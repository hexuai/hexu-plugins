# Loop

Repeat a prompt or slash command across settled agent turns with `/loop`, powered by a freestanding C WebAssembly engine (`loop.wasm`) conforming to Hexu `WasmServerHost` ABI v1.

![Loop control panel](media/screenshot-loop.png)

## What it does

- Repeats prompts or slash command chains across settled agent turns (`/loop 10 /perf-review`, `/loop 10 /perf-review && /code-review`, multiline commands).
- Provides `/loop pause`, `/loop resume`, `/loop stop`, and `/loop status` with per-agent isolation and automatic cleanup when an agent closes or archives.
- Supports optional `--until <pattern>` (with `--ignore-case`) to stop automatically when turn output matches, plus `--stop-on-error` to terminate instead of pausing on failed or canceled turns.
- Enforces default 100-turn runaway protection (including `/loop 0 <command>`) with explicit `--cap <N>` (up to 10000) or `--unlimited` override.
- Runs purely event-driven (`0.00 Hz` idle, zero polling timers) and exposes a redacted `manager.summary` RPC strictly capped at 8 KiB with no raw prompt or turn output text.

## Install

```sh
hexu plugin add maci0/loop
```

## Permissions

- `wasm`: Prebuilt reproducible `loop.wasm` compiled from freestanding C (`clang --target=wasm32 -nostdlib`) with bounded 32-bit memory and zero start function.
- `agents`: Dispatches scheduled round prompts to the target agent when the prior round turn settles.
- `commands`: Registers the `/loop` slash command in agent composers.
- `filesystem`: Loads `loop.wasm` and atomically persists loop KV state in plugin data storage.
