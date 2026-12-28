import * as React from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, LogOut, Moon, Sun } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useUIStore } from "@/stores/useUIStore";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import type { StaffNavGroup } from "./staff-nav-config";

export function CommandMenu({ navGroups }: { navGroups: StaffNavGroup[] }) {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { searchModalOpen: open, setSearchModalOpen: setOpen, theme, toggleTheme } = useUIStore();

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(!useUIStore.getState().searchModalOpen);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [setOpen]);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Type a command or search pages…" />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        {navGroups.map((group) => (
          <CommandGroup key={group.label} heading={group.label}>
            {group.items.map((item) => (
              <CommandItem key={item.url} onSelect={() => run(() => navigate(item.url))}>
                <item.icon className="mr-2 h-4 w-4" />
                <span>{item.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        <CommandSeparator />
        <CommandGroup heading="Actions & Preferences">
          <CommandItem onSelect={() => run(() => navigate("/"))}>
            <ExternalLink className="mr-2 h-4 w-4" />
            <span>View Public Website</span>
          </CommandItem>
          <CommandItem onSelect={() => run(toggleTheme)}>
            {theme === "dark" ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />}
            <span>Toggle {theme === "dark" ? "light" : "dark"} mode</span>
          </CommandItem>
          <CommandItem
            onSelect={() =>
              run(async () => {
                await signOut();
                navigate("/firm-login");
              })
            }
          >
            <LogOut className="mr-2 h-4 w-4" />
            <span>Log out</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

