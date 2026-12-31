/** Where each role lands after sign-in. These are served by the existing app. */
export const APP_HOME = { firm: "/app", client: "/client" } as const;

export const PATHS = {
  home: "/",
  product: "/product",
  practices: "/practice-areas",
  practice: (slug: string) => `/practice-areas/${slug}`,
  portal: "/client-portal",
  pricing: "/pricing",
  security: "/security",
  about: "/about",
  demo: "/demo",
  salesRegister: "/platform/sales/register",
  signIn: "/sign-in",
  createAccount: "/create-account",
  pilot: "/sign-up",
  forgot: "/forgot-password",
  terms: "/terms",
  privacy: "/privacy",
} as const;

export function portalAuthPath(path: typeof PATHS.signIn | typeof PATHS.forgot, portal: "firm" | "client", tenant: string | null) {
  const query = new URLSearchParams({ tab: portal === "firm" ? "staff" : "client" });
  if (tenant) query.set("tenant", tenant);
  return `${path}?${query}`;
}

/** Leaves the marketing app with a full page load, so the server hands the request to the existing app. */
export const goToApp = (path: string) => window.location.assign(path);
