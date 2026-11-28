---
name: prepare-domain-package-release
description: Prepare a reproducible source-only release without committing build output.
---

# Prepare a release

1. Run checks from a clean clone.
2. Build the package artifact through the package's release command.
3. Record package id/version, template standards versions, build entry, and checksum.
4. Leave generated output out of Git.
5. For 0.x, verify the visible Preview label, one usable task and feedback entry in the distributed package.
6. For 1.0.0, set the catalog releaseStage to stable, remove the bilingual Preview prefix from the package description, and record the agreed core behavior and verify upgrades of existing user work.
7. Require human approval before publishing.
