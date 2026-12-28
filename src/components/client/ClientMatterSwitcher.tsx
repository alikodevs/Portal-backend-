import { Briefcase } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { caseTypeLabels } from "@/lib/types";

interface ClientMatterSwitcherProps {
  matters?: any[];
  activeMatterId?: string;
  onSelect: (id: string) => void;
}

export function ClientMatterSwitcher({ matters, activeMatterId, onSelect }: ClientMatterSwitcherProps) {
  if (!matters || matters.length <= 1) return null;

  return (
    <div className="flex items-center gap-2">
      <Briefcase className="h-4 w-4 text-muted-foreground shrink-0 hidden sm:block" />
      <Select value={activeMatterId || matters[0]?.id} onValueChange={onSelect}>
        <SelectTrigger className="w-[220px] sm:w-[270px] h-9 text-xs">
          <SelectValue placeholder="Select case" />
        </SelectTrigger>
        <SelectContent>
          {matters.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.title} ({caseTypeLabels[m.case_type as keyof typeof caseTypeLabels] || m.case_type})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export default ClientMatterSwitcher;

