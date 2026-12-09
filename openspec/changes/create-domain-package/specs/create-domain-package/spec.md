## ADDED Requirements

### Requirement: Non-interactive package creation

AgentDock SHALL create and verify a standalone domain package from a local JSON file or HTTPS URL.

#### Scenario: Create from a spec

- **WHEN** an agent supplies a valid spec
- **THEN** the command generates the workspace and package, preserves localized metadata, runs its checks, and returns the result without prompting

#### Scenario: Invalid spec

- **WHEN** the spec is malformed or unsupported
- **THEN** the command fails without creating a remote repository

### Requirement: Safe Gitee delivery

The command SHALL support creating and pushing to a Gitee enterprise repository and verifying its initial ref.

#### Scenario: Deliver a verified package

- **WHEN** local verification passes and the requested repository is absent
- **THEN** the command creates an empty private repository, pushes normally, and verifies the remote commit

#### Scenario: Existing unrelated repository

- **WHEN** the target already exists and cannot be tied to this creation
- **THEN** the command fails without modifying it

#### Scenario: Renamed enterprise

- **WHEN** Gitee reports a current enterprise path that differs from the requested one
- **THEN** the command creates, verifies and pushes to the repository under the current path

#### Scenario: Delivery fails after creation

- **WHEN** delivery fails after this operation created the repository
- **THEN** the command removes that repository and its local remote only while it is still empty, and otherwise reports the repository address and a removal command

#### Scenario: Repository cannot be confirmed

- **WHEN** the repository is missing, or its identity, visibility or ownership cannot be confirmed
- **THEN** the command reports which of those failed and names the repository it found

### Requirement: Product brief and terminal creation

The CLI SHALL accept a product brief or collect the service, likely users, usage and preview question in an interactive terminal. Both paths SHALL validate the generated spec and use the same local and Gitee delivery workflow as file-based creation.

#### Scenario: Agent supplies a brief

- **WHEN** an agent supplies a brief and an enterprise namespace for a dry run
- **THEN** the command returns a deterministic package id and remote target without creating either repository

#### Scenario: Package created with references

- **WHEN** a spec includes referenceProjects or referenceMaterials
- **THEN** the package product brief preserves the supplied project references and articles or papers
