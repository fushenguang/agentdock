# Working on the Web

Start with the primary scenario in `PRODUCT.md`. Identify who opens the page, what they bring and what they can take away in five minutes. For a page change, record the primary action and its visible result in `DESIGN.md`.

Choose the framework, UI, backend and data layer that fit the package. The initial setup and available commands are documented in `LLM.md`. Keep the development, check and production build entries usable when replacing the implementation. Record the reason for a change that affects maintainers.

## Hosted package contracts

- The App Agent owns model calls, permissions, memory and user confirmation. Expose package behavior through declared capabilities and keep their index and Web surface aligned.
- Negotiate host capabilities. Use the package root for installed assets and the data root for user state. Keep credentials out of the repository and built artifact.
- Follow the App appearance in hosted mode. Standalone users can set local preferences.
- You can patch or vendor the hosted runtime. Verify the resulting artifact starts on its own and supports the declared protocol.

Verify source checks, startup from the built artifact, a real App-hosted interaction and the visible result on phone and desktop. Record which layers were exercised. Obtain approval for destructive production operations, keep secrets out of commits and preserve repository hooks.
