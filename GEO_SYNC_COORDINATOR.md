# AutoMate Geo Sync Coordinator (Windows)

Geo Sync profiles in AliasMode keep separate extension storage. This helper provides one shared reservation registry for all AutoMate profiles running under the same Windows user account.

## Install once

1. Download the repository ZIP and extract it to a folder.
2. Run Install-GeoSyncCoordinator.bat.
3. Allow the PowerShell script to run if Windows asks.
4. Reload AutoMate in AliasMode's extension manager in each profile.

The installer copies the coordinator to %LOCALAPPDATA%\AutoMate\GeoSync, starts it, and registers it to start automatically when you sign in to Windows. It listens only on 127.0.0.1:32189; it does not expose a network listener to other computers.

## How uniqueness works

- Each browser profile receives its own persistent profile ID.
- Before testing a candidate, Geo Sync reserves its proxy endpoint in the shared registry.
- After IP verification, it also reserves the exit IP. This prevents two different proxy endpoints that lead to the same public IP from being assigned to different profiles.
- Reservations are renewed by the extension every minute. If a profile closes unexpectedly, its lease expires after three minutes.
- Restoring or cancelling Geo Sync releases that profile's reservations.

The helper must remain running while Geo Sync profiles are using proxies. If it is unavailable, Geo Sync fails closed instead of assigning an uncoordinated proxy.

## Scope and limitations

This coordinates profiles running under the same Windows user account on this computer. It does not guarantee that a public proxy remains online or that its IP remains unchanged forever. The extension rechecks the exit IP before applying a proxy. Free public proxy lists can be unstable.
