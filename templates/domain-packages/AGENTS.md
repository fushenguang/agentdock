# Domain Packages Workspace — Agent Execution Boundaries

Start with `catalog.json`. If it lists a package, open its `contextEntry` and
package-local `PRODUCT.md` (create the brief for older packages if missing).
For an empty catalog, follow the create-domain-package skill once.

## Working agreements

- Read prior decisions first. Ask when missing information changes the outcome.
  State a reversible assumption and continue for minor details.
- Before a consequential change, identify the main failure mode and how to check it.
- Prioritize correctness and safety, then explicit task constraints. Explain material tradeoffs.
- For handoffs, record the change, verification and remaining unknowns. Use the declared schema for machine consumers.
- For decisions that change product direction, weigh evidence for and against.
- When the goal rests on a questionable premise, explain it and agree on any change of goal.

## Package work

1. Begin with the primary scenario in package-local `PRODUCT.md` (and the Web brief if present). Identify the person, opening moment, input, five-minute output, current alternative and excluded use. Add this section to older briefs when missing. Ask “At what moment would this person be stuck without the feature?” before scheduling it. Review scenario → features → boundaries → design. Record the reviewed scenario first in `contract.json` scopeBoundary.in.
   The default design skills are available for projects using the supplied UI stack. Other stacks can replace the Web implementation or vendor the hosted runtime while preserving package contracts and acceptance evidence.
2. Before creating or structurally changing a page, resolve its core function and primary action from product decisions or ask the owner, then
   record the page brief in `apps/web/DESIGN.md`.
3. Finish with `pnpm check` and the generated package-specific commands.
4. Before delivery, prove the package at four separate layers: source checks, built artifact
   startup, App-hosted interaction, and visible UI acceptance. A dev server or mounted DOM is
   not delivery evidence.

## Hard boundaries

- The App Agent owns LLM calls, agent loops, conversation context, memory, and tool policy.
- A package MUST NOT call an LLM or implement a second agent runtime.
- Package Web interaction MUST use intent-level routes, actions, elements, and capabilities.
- Do not automate a Web through DOM selectors or coordinates.
- Do not write feature pages before `PRODUCT.md` exists and `DESIGN.md` is approved.
- Do not put every package capability on a page. Identify the page's core function first; hide or
  move secondary and auxiliary functionality according to the approved information hierarchy.
- A copied upstream source tree still requires a parity matrix and explicit adaptations for CSP,
  downloads, permissions, SSR, assets, coordinates/hit testing, styles and data roots.
- `apps/<package-id>/web/` and generated seed databases are build staging, never source.
- Product roadmaps belong under `apps/<package-id>/roadmap.yaml`, not the workspace root or `apps/docs/`.
- Do not copy another package implementation. Extract a minimal pattern into the practice pack.
