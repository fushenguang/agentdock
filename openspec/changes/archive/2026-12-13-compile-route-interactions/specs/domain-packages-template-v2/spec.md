## ADDED Requirements

### Requirement: Compile route interactions

The workspace template SHALL resolve source bindings to validated commands and register only permitted handlers for the mounted route.

#### Scenario: The active route changes

- **WHEN** a different document becomes active
- **THEN** the previous document cannot supply an active command

#### Scenario: No platform adapter was configured

- **WHEN** the generator builds a local preview
- **THEN** the output declares preview mode and refuses hosted execution
