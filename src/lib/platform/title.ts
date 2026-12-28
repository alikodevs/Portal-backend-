import { useEffect } from "react";

/**
 * Sets the browser tab title. When the dashboard runs inside another app that
 * also writes document.title (for example a tenant loader), the title is put
 * back, a few times at most.
 */
export function usePageTitle(title: string, maxRestores = 5) {
  useEffect(() => {
    document.title = title;
    let restores = 0;
    const mo = new MutationObserver(() => {
      if (document.title !== title && restores < maxRestores) { restores += 1; document.title = title; }
    });
    mo.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => mo.disconnect();
  }, [title, maxRestores]);
}
