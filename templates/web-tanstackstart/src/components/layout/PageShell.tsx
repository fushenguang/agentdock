import { Heading } from "@astryxdesign/core/Heading";
import { VisuallyHidden } from "@astryxdesign/core/VisuallyHidden";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { PageContainer } from "./PageContainer";
import { PageTopBar } from "./PageTopBar";

/** Secondary pages share the document scrollbar and bottom navigation clearance. */
const styles = stylex.create({
  column: {
    display: "flex",
    flexDirection: "column",
    /** top bar ↔ content container: fixed 32px. */
    gap: "2rem",
    flex: 1,
    minHeight: 0,
    width: "100%",
  },
  body: { width: "100%" },
});

export interface PageShellProps {
  readonly title: string;
  readonly backHref: string;
  readonly backLabel: string;
  /** Right-hand side of the top bar: this page's actions (button group or page tabs). */
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

export function PageShell({ title, backHref, backLabel, actions, children }: PageShellProps) {
  return (
    <PageContainer isFullHeight>
      <VisuallyHidden>
        <Heading level={1}>{title}</Heading>
      </VisuallyHidden>
      <div {...stylex.props(styles.column)}>
        <PageTopBar backHref={backHref} backLabel={backLabel}>
          {actions}
        </PageTopBar>
        <div data-page-body {...stylex.props(styles.body)}>
          {children}
        </div>
      </div>
    </PageContainer>
  );
}
