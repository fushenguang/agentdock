## ADDED Requirements

### Requirement: Opt-in package contract

The generator MUST retain 2.0 by default, accept an explicit 3.0 profile and reject unknown profiles.

#### Scenario: Candidate generation

- **WHEN** a caller requests profile 3.0
- **THEN** the generator writes the matching contract and lock without legacy Web flags
