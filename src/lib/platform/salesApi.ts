import { api, type ApiOptions } from "@/lib/platform/api";

/** Sales endpoints are scoped by the server to the authenticated sales user. */
export function salesApi<T = unknown>(path: string, options: Omit<ApiOptions, "audience"> = {}) {
  return api<T>(path, { ...options, audience: "sales" });
}
