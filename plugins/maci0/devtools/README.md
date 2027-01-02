# DevTools

Opt-in local debugging and persistent Python and Bun evaluation for Hexu agents.

![DevTools settings and active process manager](media/devtools.png)

## Features

- **DAP Debugger Bridge (disabled by default):** Launch and control local stdio Debug Adapter Protocol servers (`lldb-dap`, `debugpy`, `dlv`, or a custom command) with breakpoints, stepping, stack inspection, variables, and expression evaluation.
- **Persistent Eval Kernels (disabled by default):** Run session-scoped Python or Bun evaluation kernels where state persists across calls and child processes are cleaned up automatically on session close or reset.
- **Process Controls:** Inspect active debug adapters and kernels, reset state, or terminate processes from the DevTools screen.
