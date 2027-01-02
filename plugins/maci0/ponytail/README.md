# Ponytail

Lazy senior dev mode for Hexu and Paseo with an AssemblyScript WASM core (`ponytail.wasm`), 6 bundled skills, a mode-filtered anti-over-engineering ruleset, `/ponytail` slash command, `ponytail` agent tool, settings card, and composer chip.

![Ponytail settings card, live ruleset preview, bundled skills, and composer chip](media/screenshot-ponytail.png)

## What it does

- **Mode-filtered ladder ruleset**: enforces YAGNI -> repo -> stdlib -> native -> dependency -> one line across `lite`, `full` (default), `ultra`, and session-only `review`.
- **Zero injection when `off`**: setting `/ponytail off` (or typing `stop ponytail` / `normal mode`) drops system prompt injection to 0 bytes.
- **Six bundled skills**: `/ponytail`, `/ponytail-review`, `/ponytail-audit`, `/ponytail-debt`, `/ponytail-gain`, and `/ponytail-help`.
- **AssemblyScript WASM ABI v1**: strictly bounded 32-bit memory (`<= 64` pages / 4 MiB max for both JS and native hosts, 128 KiB static input buffer), zero WASM start section, zero idle timers (`0.00 Hz`), and redacted `manager.summary` (`<= 8 KiB`).

## Install

```sh
hexu plugin add maci0/ponytail
```

Or open in Hexu: `hexu://plugin/install/maci0/ponytail`

## Permissions

- `wasm`, `filesystem`, `commands`, `settings`, `agents`

## Attribution

MIT license. Skill methodology and mode semantics adapted from DietrichGebert/ponytail (MIT).
