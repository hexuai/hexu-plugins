# Alias

Define your own slash commands that expand to another command or a reusable prompt.

![Alias management screen](media/screenshot-aliases.png)

## What it does

- Create and edit custom slash commands in the **Aliases** screen or via `/alias add gm summarize the repository in five bullets`.
- Type `/gm` in the composer to expand and send the command or prompt to the active agent.
- Stores alias definitions in plugin settings.

## Install

```sh
hexu plugin add maci0/alias
```

Or open in Hexu: `hexu://plugin/install/maci0/alias`

## Permissions

- `commands`, `settings`, `agents`
