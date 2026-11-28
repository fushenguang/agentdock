import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

/**
 * Page content container (the single width/rhythm owner for a page).
 *
 * - Always `width: 100%`: on a phone there is no room for centred gutters;
 * - Section gap follows the **container** width (16px narrow / 24px from 420px);
 * - The width cap only applies once the container is ≥640px, and it is 44rem — not a fixed 1200px
 *   (which is wrong for every host). From 960px it relaxes to 56rem so a full-width
 *   browser row of cards still breathes; body text stays constrained by the card grid.
 *
 * Width is measured from the container in every host, so every breakpoint here is a
 * `@container` query resolved against `TemplateShell`'s `container-type: inline-size` root.
 */
const styles = stylex.create({
  page: {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    marginInline: "auto",
    gap: "1rem",
    "@container (min-width: 420px)": { gap: "1.5rem" },
    "@container (min-width: 640px)": { maxWidth: "44rem" },
    "@container (min-width: 960px)": { maxWidth: "56rem" },
  },
  fullHeight: { flex: 1 },
});

interface PageContainerProps {
  readonly children: ReactNode;
  /** Full-height pages: fill `main`'s remaining height while the document scrolls. */
  readonly isFullHeight?: boolean;
}

export function PageContainer({ children, isFullHeight }: PageContainerProps) {
  return <div {...stylex.props(styles.page, isFullHeight && styles.fullHeight)}>{children}</div>;
}
