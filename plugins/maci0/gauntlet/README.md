# Gauntlet

Native Hexu UI, live measured token telemetry, and runtime controls for `maci0/gauntlet`, compiled from Go to a bounded WebAssembly module (`gauntlet.wasm`, <= 64 pages / 4 MiB linear memory, zero start function) with stock Paseo fallback UI and redacted `manager.summary`.

![Gauntlet Live Run Dashboard](media/gauntlet-dashboard.png)

## What It Covers

- **Configure & Launcher**: Browse all 17 review sets and 74 bundled reviews with semantic search, preview file-signal suggestions and composed prompts, select installed agent CLIs with model/effort pins, configure concurrency, budgets, git publishing, and safeguards, preview validated shell-quoted argv, run dry runs, and confirm high-impact launches (`>30` reviews, `--no-sandbox`, `--yolo`, `--push`, `--stacked-prs`).
- **Live Run Dashboard**: Track run state, progress, elapsed duration, loop count, measured-only tokens, smoothed live tok/s, think %, active workers, activity throughput, split pass/fail progress, per-lane timeout budgets, the 74-review status matrix, and the normalized streaming feed.
- **Runtime Controls**: Pause/Resume, Finish current then stop, Stop now (2-step confirm), Run again, plus live Reviews, Review sets, Agents, Workers, Settings, and 64-entry History tabs.
- **Zero-Subprocess Run History & Doctor**: Reads `~/.local/state/gauntlet/index.jsonl` and dated run journals directly on disk with zero subprocesses; runs `gauntlet doctor --json` on demand.

![Gauntlet Configure Launcher](media/gauntlet-configure.png)

## Power & Security Hygiene

- **0.00 Hz Idle**: Starts `gauntlet web --port 0 --json` lazily on demand only when an interactive configure, launch, or live control call runs, and tears down cleanly when idle or unloaded.
- **Loopback & Redaction**: Enforces loopback-only `http://` URLs, sends `Idempotency-Key` on state-changing `POST` requests, and strips bearer tokens, query tokens, and API keys from UI snapshots, logs, and `manager.summary`.
