## ADDED Requirements

### Requirement: Explicit callback bindings

The candidate compiler SHALL validate all declared interaction sites against route permissions.

#### Scenario: Resolve interactions in the source graph

- **WHEN** a bound callback in JSX or a menu is compiled
- **THEN** the compiler SHALL require a static id and a real handler, and resolve it against the route without bypassing declaration or access checks.
