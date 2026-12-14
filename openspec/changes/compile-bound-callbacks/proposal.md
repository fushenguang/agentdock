---
roadmap-id: domain-packages-template
---

## Why

An attribute on a component cannot disambiguate backdrop behavior from open-state changes. Menu callbacks also live in options outside JSX.

## What Changes

Read literal callback bindings, open-state changes and menu options in the existing TypeScript walk. Keep the existing static element syntax.

## Impact

Use a named imported bindInteraction function with a literal identifier and a real callback. Reject missing and conflicting sources. The existing declaration and permission checks still run for every discovered site.

## Non-goals

Changing runtime permission checks, automatically approving interactions, adding dependencies to generated workspaces and publishing the CLI are outside this change.
