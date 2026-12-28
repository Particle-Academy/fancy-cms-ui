import type { ReactElement, ReactNode } from "react";
import type { BreakpointMode } from "../render/css";

/** The one element around a page whose breakpoints follow its own width (PAGE_CONTAINER_CSS); otherwise nothing. */
export function PageContainer({ mode, children }: { mode: BreakpointMode; children: ReactNode }): ReactElement {
  return mode === "container" ? <div data-cms-page="">{children}</div> : <>{children}</>;
}
