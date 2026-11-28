# Web starter

The default implementation uses React, TanStack Start, Vite, Astryx and StyleX. The starter includes optional Drizzle integration for SQLite and Supabase. Product pages can use a different framework, backend, database or styling system. Keep the public entry points and hosted contracts in `AGENTS.md` working.

| Entry               | Purpose                                                                  |
| ------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`          | Start the local Web                                                      |
| `pnpm check`        | Run the project's source checks, tests and production build              |
| `pnpm build`        | Produce the production Web                                               |
| `pnpm check:astryx` | Opt into Astryx page provenance, skill synchronization and design checks |

For the initial implementation, file routes live in `src/routes`, shared controls in `src/components`, and database adapters in `src/infra`. The README describes the available commands. Teams using Astryx can consult the supplied design skill for tokens, components and page recipes.
