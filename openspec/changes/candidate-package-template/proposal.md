---
roadmap-id: domain-packages-template
---

## Why

Template users need a way to generate a 3.0 contract without changing the default for existing users.

## What Changes

Forward an explicit contract profile from the CLI through the shared generator for spec, brief and terminal inputs. Bind each contract to the matching standard.

## Non-goals

No automatic publication, host selection, remote changes or existing package upgrades.

## Capabilities

### New Capabilities

- `candidate-package-template` — Opt-in package contract.

### Modified Capabilities

None.

## Impact

The generator MUST retain 2.0 by default, accept an explicit 3.0 profile and reject unknown profiles.
