import { useCallback, useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useMe } from "./auth";
import { api, type Page } from "./api";

export const PAGE_SIZES = [10, 25, 50, 100];
type Sorts = Record<string, string>;
type Filters = Record<string, string>;
export type ListQuery = { q: string; page: number; pageSize: number; sort: string; direction: "asc" | "desc" };

export function readListQuery(params: URLSearchParams, sorts: Sorts, initialDirection: "asc" | "desc", q: string): ListQuery {
  const page = Number(params.get("page"));
  const size = Number(params.get("pageSize"));
  const sort = params.get("sort") ?? "";
  const direction = params.get("direction");
  return {
    q: q.trim(),
    page: Number.isInteger(page) && page > 0 && page <= 100000 ? page : 1,
    pageSize: PAGE_SIZES.includes(size) ? size : 25,
    sort: Object.prototype.hasOwnProperty.call(sorts, sort) ? sort : Object.keys(sorts)[0],
    direction: direction === "asc" || direction === "desc" ? direction : initialDirection,
  };
}

export function useListState(sorts: Sorts, initialDirection: "asc" | "desc" = "desc") {
  const { id } = useMe();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  // History restores the search on Back without placing names or emails in shared links.
  const q = location.state?.listUser === id ? String(location.state.searchText ?? "") : params.get("q") ?? "";
  const [search, setSearch] = useState(q);
  useEffect(() => setSearch(q), [q]);
  const change = useCallback((values: Filters, text = q) => {
    const next = new URLSearchParams(params);
    next.delete("q");
    if (!("page" in values)) next.delete("page");
    for (const [key, value] of Object.entries(values)) next.set(key, value);
    setParams(next, { replace: true, state: { listUser: id, searchText: text } });
  }, [params, setParams, q, id]);
  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => change({}, search), 300);
    return () => clearTimeout(timer);
  }, [search, q, change]);
  return { id, params, search, setSearch, change, sorts, query: readListQuery(params, sorts, initialDirection, q) };
}

export type ListState = ReturnType<typeof useListState>;

export function usePagedList<T>(
  resource: string, path: string, state: ListState, filters: Filters = {}, enabled = true,
  load?: (query: ListQuery, signal: AbortSignal) => Promise<Page<T>>,
) {
  const query = { ...state.query, ...filters };
  const list = useQuery({
    queryKey: [resource, state.id, query],
    queryFn: ({ signal }) => load ? load(query, signal) : api<Page<T>>(path, { query, signal }),
    enabled,
  });
  const last = Math.max(1, Math.ceil((list.data?.total ?? 0) / query.pageSize));
  useEffect(() => {
    if (enabled && list.data && !list.isFetching && query.page > last) state.change({ page: String(last) });
  }, [enabled, last, list.data, list.isFetching, query.page, state]);
  return list;
}
