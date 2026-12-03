## ADDED Requirements

### Requirement: Author-scoped digital tools
The CLI SHALL submit JSON to the selected hub and expose its schema, HTTP errors and per-target results.

#### Scenario: Repeat an execution
- **WHEN** an agent repeats an execution with the same JSON file
- **THEN** the CLI preserves the request ID and returns the server's stored outcomes

#### Scenario: Select another hub
- **WHEN** the configured hub differs from the saved login origin
- **THEN** the CLI requires credentials for that hub before sending an authenticated request
