---
'@cogito.ai/cli': minor
'@cogito.ai/astryx-web': patch
---

Add `agentdock create-domain-package` for verified scaffolding from terminal prompts, a product brief, or local and HTTPS specs and delivery to Gitee enterprise repositories.

Dry runs validate the same fields as creation. Generated products run their own workspace checks and tests, while the empty-template generator suite runs in AgentDock CI. Approved headless products can pass verification without installing Web dependencies.

Generated packages include a product brief, optional project and reading references, and a preview or stable catalog marker.

Ship the workspace agent guide in each generated package. Use the bundled Web starter for new products, with an overview and responsive appearance and language settings.

Respect App-owned appearance and document scrolling in generated Webs. Make stack-specific design checks optional, support alternative scaffolds and capability entries, and capture the primary user scenario in the product and contract.
