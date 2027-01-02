# Sortie

Browse remote Sortie VM sessions, live resource stats, saved run logs, and workspace terminals directly in Hexu or Paseo.

![Sortie showing resource charts and controls for a running release VM](media/screenshot-sessions.png)

![Launch a session with a workspace, backend and profile](media/screenshot-launch.png)

## Features

- **Fleet overview and search:** Inspect running and stopped Sortie sessions by name, ID, state, backend, profile, repository, or branch, with saved `sortie libvirt` hardware details.
- **Live resource stats:** Opt-in 2-minute CPU, memory, disk, and network charts for up to 12 running machines via `sortie stats` streams (auto-stops 15 seconds after the last panel closes).
- **Saved run logs:** Preview up to 200 local saved log lines (capped at 16,000 characters) without attaching to a running machine.
- **Workspace Explorer and terminals:** Filter sessions to the active Git workspace and branch, and open explicit terminals to launch, sync, open SSH shell, attach, follow logs, stop, resume, or release machines.
- **Sortie Manager:** Start `sortie manager` on a local loopback port (`127.0.0.1`) and open its private sign-in link on the daemon host.
- **Manager integration:** Provides a read-only `manager.summary` RPC for session counts by machine state, backend, and profile.

## Requirements

- Hexu or Paseo daemon `>=0.22.4`
- `sortie` CLI available on the daemon host `PATH`
