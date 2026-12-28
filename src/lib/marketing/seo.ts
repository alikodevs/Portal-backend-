import { useEffect } from "react";

/** Sets the page title and meta description (SPA). */
export function useSeo(title: string, description?: string) {
  useEffect(() => {
    document.title = title;
    if (description) {
      let m = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (!m) { m = document.createElement("meta"); m.name = "description"; document.head.appendChild(m); }
      m.content = description;
      document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.setAttribute("content", title);
      document.querySelector<HTMLMetaElement>('meta[property="og:description"]')?.setAttribute("content", description);
    }
    window.scrollTo(0, 0);
    return keepTitle(title);
  }, [title, description]);
}

/** Puts `title` back if something else overwrites it. Returns a cleanup. */
export function keepTitle(title: string, maxRestores = 5) {
  let restores = 0;
  const restore = () => {
    if (document.title !== title && restores < maxRestores) { restores += 1; document.title = title; }
  };
  const mo = new MutationObserver(restore);
  mo.observe(document.head, { subtree: true, childList: true, characterData: true });
  return () => mo.disconnect();
}
