## Context

An attribute on a component cannot disambiguate backdrop behavior from open-state changes. Menu callbacks also live in options outside JSX.

## Decisions

Use a named imported bindInteraction function with a literal identifier and a real callback. Reject missing and conflicting sources. The existing declaration and permission checks still run for every discovered site.

## Validation and rollback

Retain negative cases for rejected bindings. Roll back by reverting the change. No production deployment or release is included.
