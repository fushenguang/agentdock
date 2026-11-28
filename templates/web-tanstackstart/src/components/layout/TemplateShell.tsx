/**
 * The application shell.
 *
 * The same Web runs in the mobile App, the desktop App (as the main surface), and a standalone
 * browser. Phone and desktop are both first-class, and touch is a normal input. So:
 *
 * 1. **Width is measured by the container, not the viewport.** The shell root is a
 *    `container-type: inline-size` container and everything inside branches on `@container` queries,
 *    which stay correct whether the Web is a native view, an iframe, or a split pane.
 * 2. **No top bar.** Navigation is the bottom pill (`BottomNav`) and global preference lives on the
 *    settings route, so no page spends a row of viewport height repeating the shell.
 * 3. **Vertical first, density follows the width.** Narrow containers use 12px inline padding with a
 *    16px section gap, ≥420px uses 20px/24px; the bottom reserves only the real height of the
 *    floating navigation.
 *
 * The document scrolls. Main reserves clearance for the fixed navigation.
 */
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { BottomNav } from "./BottomNav";

const styles = stylex.create({
  shell: {
    display: "flex",
    flexDirection: "column",
    minHeight: "100dvh",
    backgroundColor: "var(--color-background-surface)",
    // Breakpoint container: every @container query below resolves against the panel width.
    containerType: "inline-size",
  },
  main: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    width: "100%",
    paddingInline: "0.75rem",
    paddingBlockStart: "0.75rem",
    // Bottom navigation ≈44px + safe area + gap: reserve that much rather than a fixed 6rem.
    paddingBlockEnd: "calc(4.5rem + env(safe-area-inset-bottom))",
    "@container (min-width: 420px)": {
      paddingInline: "1.25rem",
      paddingBlockStart: "1.25rem",
    },
    /** Printing: no shell padding; the page's own `@page` margins take over. */
    "@media print": { paddingInline: 0, paddingBlockStart: 0, paddingBlockEnd: 0 },
  },
});

interface TemplateShellProps {
  readonly children: ReactNode;
}

export function TemplateShell({ children }: TemplateShellProps) {
  return (
    <div {...stylex.props(styles.shell)}>
      <main {...stylex.props(styles.main)}>{children}</main>
      <BottomNav />
    </div>
  );
}
