import { create } from "zustand";

type Theme = "light" | "dark";

interface UIState {
  theme: Theme;
  searchModalOpen: boolean;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  setSearchModalOpen: (open: boolean) => void;
}

const getInitialTheme = (): Theme => {
  try {
    const saved = localStorage.getItem("serawit_admin_theme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // ignore storage errors
  }
  return "light";
};

export const useUIStore = create<UIState>((set) => ({
  theme: getInitialTheme(),
  searchModalOpen: false,
  toggleTheme: () =>
    set((state) => {
      const next: Theme = state.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem("serawit_admin_theme", next);
      } catch {
        // ignore
      }
      return { theme: next };
    }),
  setTheme: (theme) => {
    try {
      localStorage.setItem("serawit_admin_theme", theme);
    } catch {
      // ignore
    }
    set({ theme });
  },
  setSearchModalOpen: (open) => set({ searchModalOpen: open }),
}));

