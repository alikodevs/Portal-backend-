import { useQuery } from "@tanstack/react-query";
import { loadContent } from "./catalog";

export type PracticeLite = { slug: string; name: string; color: string };

const FALLBACK: PracticeLite[] = [
  ["immigration", "Immigration", "#F59E0B"], ["personal-injury", "Personal injury", "#F43F5E"], ["family-law", "Family law", "#A78BFA"],
  ["criminal-defense", "Criminal defense", "#0EA5E9"], ["business", "Business", "#10B981"], ["real-estate", "Real estate", "#CA8A04"],
  ["estate-planning", "Estate planning", "#6366F1"], ["employment", "Employment", "#14B8A6"],
].map(([slug, name, color]) => ({ slug, name, color }));

/** Practice areas as configured on the Website page (falls back to the launch eight). */
export function usePractices(): PracticeLite[] {
  const q = useQuery({
    queryKey: ["content"], queryFn: loadContent, staleTime: 5 * 60_000, retry: false,
  });
  const entry = q.data?.entries.find((e) => e.key === "practiceAreas");
  const list = (entry?.published ?? entry?.draft) as PracticeLite[] | undefined;
  return Array.isArray(list) && list.length ? list : FALLBACK;
}

export function practiceName(slug: string, list: PracticeLite[]) {
  return list.find((p) => p.slug === slug)?.name ?? slug;
}
