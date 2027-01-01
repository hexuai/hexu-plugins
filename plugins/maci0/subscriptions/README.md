# Subscriptions

Manage subscriptions, track usage and reset windows, and switch or route sessions across accounts.

![Subscriptions dashboard](media/dashboard.png)

## Dark and compact views

![Subscriptions dark dashboard](media/dashboard-dark.png)

![Subscriptions compact dashboard](media/dashboard-compact.png)

## What it does

- Tracks plan usage and quota reset timers across configured accounts.
- Lets you pick an account directly in the composer and route or switch sessions between accounts.
- Stores account settings and backups locally. Review routing and paid fallback settings before enabling them.

## Install

```sh
hexu plugin add maci0/subscriptions
```

Or open in Hexu: `hexu://plugin/install/maci0/subscriptions`

## Permissions

- `agents`, `commands`, `settings`, `filesystem`, `process`, `network`, `credentials`, `environment`, `dynamic-code`
