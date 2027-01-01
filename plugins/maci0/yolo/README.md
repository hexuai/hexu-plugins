# YOLO mode

Auto-approve agent permission requests across all workspaces on a daemon while leaving interactive questions for you.

> High risk: while armed, agents can run shell commands and edit or delete files without prompting. Disarm when unattended access is not appropriate.

![YOLO mode popover](media/screenshot-popover.png)

## Screen and mobile views

![YOLO mode screen](media/screenshot-screen.png)

![YOLO mode mobile view](media/screenshot-mobile.png)

## What it does

- Automatically approves pending and incoming permission requests across active workspaces.
- Keeps interactive questions pending for human review.
- Supports a countdown timer, persistent armed state, and a session approval log.

## Install

```sh
hexu plugin add maci0/yolo
```

Or open in Hexu: `hexu://plugin/install/maci0/yolo`

## Permissions

- `auto-approve`, `agents`, `commands`, `environment`, `filesystem`
