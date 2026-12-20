# Domain Packages Workspace

A standards-driven workspace for creating formal domain packages. The template ships no
business package by design; it carries the generator, schemas, OpenSpec directory, documentation
workspace, practice pack, and agent skills needed to create one correctly.

## Repository layout

```text
openspec/               # root specification workspace (no runtime dependency)
apps/<package-id>/      # generated domain package root
apps/<package-id>/web/  # ignored build staging
apps/docs/              # documentation workspace
apps/web/               # generated package Web source
tools/                  # generators and workspace checks
```

For a generated product, follow the catalog entry and open its PRODUCT.md. Capture the service, likely users, how they use it, and the question the preview should answer. Ship 0.1.0 to users with a visible Preview label and feedback entry. At 1.0.0 record the confirmed core behavior and its upgrade and regression checks.

## Create the first package in an empty workspace

Interactive humans can run the generator directly:

```bash
pnpm create:package
```

The generator asks for the package id and intent, offers a display-name default derived from the id,
and defaults owner to `@product-team`. Agent and CI workflows keep the deterministic file contract:

```bash
cat > package-spec.json <<'JSON'
{
  "id": "example-domain",
  "displayName": "Example Domain",
  "intent": "Help the user complete one concrete domain outcome with a reviewable artifact.",
  "owner": "@team",
  "lifecycle": "active",
  "repositoryClass": "product",
  "hasWeb": true
}
JSON

pnpm create:package --spec package-spec.json
pnpm install
pnpm check
```

The generator creates the package declarations under `apps/<package-id>/`, package-local agent
context, machine-readable package and Web surfaces, capability catalog, roadmap, and a Web project under
`apps/web/` (default template: `web-tanstackstart`). Generated declarations target domain-package
spec `>=2.0.0 <3.0.0` and protocol `=2.0.0`, including the v2 surface, caller-based Web
authorization, structured capability errors, and the multi-skill index.

Use `--profile 3.0` with the same inputs to generate a stable `>=3.0.0 <4.0.0` contract and its release lock.
The default remains 2.0. Profile 3.0 needs a Web workspace. Bind the page and compile the
route graph before testing installation. The source scaffold alone does not produce a release.

## Web design preflight

The generated Web includes the `domain-package-web-design` Codex/Claude skill. Before UI work, use it
with `astryx-web-design` to establish audience, information hierarchy, visual direction, page grammar,
typography, color, spacing, interaction, and hidden-by-default behavior. Record package-level rules in
`apps/web/DESIGN.md`.

Every new page also needs a row under `## Page briefs` before `pnpm --filter web page:new` runs. The
row names the page's core function, primary action, above-the-fold content, hidden-by-default content,
and Astryx archetype. This is a preflight decision, not a post-generation screenshot gate.

## Commands

```bash
pnpm create:package --spec package-spec.json
pnpm check
pnpm test
```

After a package exists, the generator also adds:

```bash
pnpm dev:<package-id>
pnpm check:<package-id>
pnpm build:<package-id>-package
pnpm smoke:<package-id>-package
```

The generated package Web commands target its directory:

```bash
pnpm --dir apps/web dev
pnpm --dir apps/web check
```

A generated package also exposes `start:web`, which launches the installed `apps/web` production server. The public template's `apps/<package-id>/web/` directory is release staging, and the build command assembles a standalone loopback preview by default. To build for a platform, set `DOMAIN_PACKAGE_ADAPTER` to its trusted module during both creation and build. The module supplies `packageName`, `injectSources`, `copyHostedRuntimeOutputs` and `healthPath`. Check `build.json` for `runtimeMode` before delivery. Preview builds cannot start inside a host. Call `pnpm smoke:<package-id>-package` when the staged artifact needs an independent readiness check.

## Source and artifact boundary

The source repository contains package content and Web source only. `apps/<package-id>/web/` and generated
seed databases are ignored build staging. The build tool rewrites known build-machine paths and fails if
packaged text still contains an absolute build path. A release pipeline must build them from a clean source clone
and include them in an immutable artifact with checksum and metadata. The build fails unless the staged runtime
starts and its health endpoint returns `200` with `status: ready`. The local preview uses `/healthz`.

## Readiness and delivery truths

Before creating or migrating a package, confirm the released AgentDock CLI and the template pin
include the current design-direction and page-provenance workflow. Then keep these independent
proof layers:

1. **Source and contract** — template checks, package tests and the consumer contract pass.
2. **Built artifact** — the production build starts from its extracted directory; never infer this
   from `pnpm dev`.
3. **App host** — the isolated App can perform the core task under its CSP, download, permission,
   persistence and Agent boundaries.
4. **Visible UX** — controls and canvas output are visible and operable at phone and desktop sizes,
   not merely present in the DOM.

For recreations, a fixed upstream commit plus copied source is still only the starting point. Keep
a source-parity matrix and record every host, visual and runtime adaptation. For migrations,
inventory existing pages and decide whether each is preserved or rebuilt from an Astryx archetype;
changing the theme alone is not a migration.

## AgentDock version

This template records the tested AgentDock CLI version in `standards-lock.json`. Package creation uses
that exact version rather than floating to `latest`.

## Alternative Web implementations

`webTemplate` in the spec selects a registered workspace-capable AgentDock template. The default is `web-tanstackstart`. For a team-maintained stack set `AGENTDOCK_WEB_SCAFFOLD` in your shell to a trusted executable. The generator calls it from the new workspace with `--dir <absolute-web-directory> --id <package-id>`. Supply a package.json with dev, check, build and start scripts. The workspace runs these from apps/web independently of the member’s name.

The framework and backend are product decisions. You may patch or vendor the hosted runtime while keeping the platform protocol and evidence requirements. A build emits static files under `dist/client` and an ES module default export with a fetch handler under `dist/server/server.js`. Emit a standalone `dist/server/assets/capability-service.mjs` exporting executeCapability, or set `domainPackage.capabilityEntry` in the Web manifest to a package-relative service. A standalone .mjs is copied and a TypeScript entry is bundled with the Web's Vite. The default discovery order is src/server/capability-service.ts then .mjs. Include runtime dependencies required by the built artifact.

The stock Web offers `pnpm check:astryx` for Astryx-specific design and provenance checks. To exercise viewport scrolling, start the generated Web and run `pnpm --dir apps/web check:browser` with `CHROME_PATH` pointing to Chrome.

### Build a route graph

Use `tools/entity/build.mjs` in the developer build. Supply the application's TypeScript
instance, schema converter, route declarations, interaction sites as TSX sources (including
lazy branches), command definitions, service declarations, standard descriptors and a fresh
staging directory. Run `buildEntity` twice into separate roots and call `assertRepeatable`
before promotion. Keep the returned source locations in the build environment.

Use `mountRoute` from `tools/entity/mount.mjs` in each route lifecycle. Register its
tools through the platform callback, send tool requests to the authorized dispatcher,
and dispose the registration when the route or parameters change. Calls from UI handlers
use `human`. Keep `authorized` private to the transport. Subscribe only after negotiation,
release the subscription when the transport closes, and mount conditional controls only
while available. Never send a service implementation to the browser.

### Binding more than one callback

Use a named import of your application's `bindInteraction` adapter for handlers
with distinct roles, including keyboard shortcuts and menu options.

```tsx
import { bindInteraction } from './page-actions'

const options = [{ onClick: bindInteraction('draft.restore', restoreDraft) }]
const panel = (
  <Dialog
    onClick={bindInteraction('draft.backdrop', keepEditing)}
    onOpenChange={bindInteraction('draft.close', changeVisibility)}
  />
)
```

Use literal IDs and supply the real callback at the same site. The adapter
connects the callback to its local implementation or shared operation. It
cannot grant permission. Resolve each ID against the route and its declarations
before building. The compiler rejects computed IDs, missing callbacks and
conflicts with a static element ID. Static `data-agent-id` remains useful on
a native submit button paired with a bound form. Verify rejection by removing
one binding and inspecting the reported route, file, line and column.
