---
roadmap-id: domain-packages-template
---

## Why

Manual action inventories drift from route handlers and leave dynamic controls unaccounted for.

## What Changes

Compile route interactions in the workspace template. Keep current installations unchanged. Expose generic callbacks and generated data, with no platform endpoints or credentials.

## Impact

Add isolated source and boundary tests. No production release or installation profile switch.

The default scaffold serves a loopback preview. Move platform-specific assembly behind an
explicit developer-provided adapter. Record the build mode so a preview cannot be mistaken
for a hosted artifact.

## Non-goals

This change does not migrate existing workspaces, implement platform policy, or grant production
access. Only explicit build configuration can select a deployment adapter.
