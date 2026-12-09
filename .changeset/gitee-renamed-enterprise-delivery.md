---
'@cogito.ai/cli': patch
---

Deliver domain packages to the Gitee enterprise path Gitee reports as current, so a renamed enterprise no longer fails after the repository was created. Failures now say whether the repository is missing or its identity, visibility or ownership could not be confirmed, and an empty repository created by the failed run is removed instead of left behind.
