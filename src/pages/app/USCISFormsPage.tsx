import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { 
  FileText, Search, ExternalLink, Sparkles, BookOpen, AlertTriangle, Edit3, CheckCircle2
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { uscisFormService } from "@/services/uscisFormService";
import { cn } from "@/lib/utils";
import { format, differenceInDays } from "date-fns";

interface DefaultFormItem {
  id: string;
  code: string;
  codeBadgeBg: string;
  fee: string;
  edition: string;
  lastChecked: string;
  name: string;
  description: string;
  categories: string[];
  officialUrl: string;
  instructionsUrl: string;
}

const DEFAULT_FORMS: DefaultFormItem[] = [
  {
    id: "i-130",
    code: "I-130",
    codeBadgeBg: "bg-[#0284c7] text-white",
    fee: "$675",
    edition: "Ed. 2025",
    lastChecked: "2026-11-16",
    name: "Petition for Alien Relative",
    description: "Establish a qualifying family relationship with a U.S. citizen or permanent resident.",
    categories: ["Green Card", "Family"],
    officialUrl: "https://www.uscis.gov/i-130",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-130instr.pdf",
  },
  {
    id: "i-485",
    code: "I-485",
    codeBadgeBg: "bg-[#6366f1] text-white",
    fee: "$1,440",
    edition: "Ed. 2025",
    lastChecked: "2026-11-16",
    name: "Application to Register Permanent Residence or Adjust Status",
    description: "Apply for lawful permanent resident status from within the United States.",
    categories: ["Green Card", "Asylum"],
    officialUrl: "https://www.uscis.gov/i-485",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-485instr.pdf",
  },
  {
    id: "i-765",
    code: "I-765",
    codeBadgeBg: "bg-[#10b981] text-white",
    fee: "$520",
    edition: "Ed. 2025",
    lastChecked: "2026-11-16",
    name: "Application for Employment Authorization",
    description: "Request a work permit (EAD) while an underlying case is pending.",
    categories: ["EAD", "TPS"],
    officialUrl: "https://www.uscis.gov/i-765",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-765instr.pdf",
  },
  {
    id: "n-400",
    code: "N-400",
    codeBadgeBg: "bg-[#f59e0b] text-slate-950",
    fee: "$760",
    edition: "Ed. 2025",
    lastChecked: "2026-11-16",
    name: "Application for Naturalization",
    description: "Apply for U.S. citizenship after meeting residency requirements.",
    categories: ["Citizenship"],
    officialUrl: "https://www.uscis.gov/n-400",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/n-400instr.pdf",
  },
  {
    id: "i-131",
    code: "I-131",
    codeBadgeBg: "bg-[#8b5cf6] text-white",
    fee: "$630",
    edition: "Ed. 2025",
    lastChecked: "2026-11-16",
    name: "Application for Travel Document",
    description: "Advance parole, re-entry permit or refugee travel document.",
    categories: ["Travel"],
    officialUrl: "https://www.uscis.gov/i-131",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-131instr.pdf",
  },
  {
    id: "i-589",
    code: "I-589",
    codeBadgeBg: "bg-[#f43f5e] text-white",
    fee: "$0",
    edition: "Ed. 2025",
    lastChecked: "2026-11-16",
    name: "Application for Asylum and Withholding of Removal",
    description: "Request asylum protection in the United States.",
    categories: ["Asylum"],
    officialUrl: "https://www.uscis.gov/i-589",
    instructionsUrl: "https://www.uscis.gov/sites/default/files/document/forms/i-589instr.pdf",
  },
];

export default function USCISFormsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // Edit Form Dialog State
  const [editingForm, setEditingForm] = useState<any | null>(null);
  const [editFee, setEditFee] = useState("");
  const [editEdition, setEditEdition] = useState("");
  const [editInstructionsUrl, setEditInstructionsUrl] = useState("");

  // 1. Fetch live forms from database
  const { data: dbForms = [] } = useQuery({
    queryKey: ["uscis-forms"],
    queryFn: async () => {
      try {
        const res = await uscisFormService.getForms();
        return Array.isArray(res) ? res : [];
      } catch {
        return [];
      }
    },
  });

  // 2. Merge database forms with default definitions
  const mergedForms = useMemo(() => {
    return DEFAULT_FORMS.map((def) => {
      const match = dbForms.find(
        (db: any) => db.code?.toUpperCase() === def.code.toUpperCase()
      );

      const fee = match?.fee || def.fee;
      const edition = match?.edition_date || def.edition;
      const lastCheckedAt = match?.last_checked_at || def.lastChecked;
      const instructionsUrl = match?.instructions_url || def.instructionsUrl;

      // Check if not checked in > 30 days
      const daysSinceCheck = lastCheckedAt
        ? differenceInDays(new Date(), new Date(lastCheckedAt))
        : 999;
      const needsVerification = daysSinceCheck > 30;

      return {
        ...def,
        dbId: match?.id,
        fee,
        edition,
        lastCheckedAt,
        daysSinceCheck,
        needsVerification,
        instructionsUrl,
      };
    });
  }, [dbForms]);

  const filteredForms = useMemo(() => {
    return mergedForms.filter((form) => {
      const matchesSearch =
        form.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        form.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        form.description.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory =
        categoryFilter === "all" ||
        form.categories.some((c) => c.toLowerCase() === categoryFilter.toLowerCase());

      return matchesSearch && matchesCategory;
    });
  }, [mergedForms, searchQuery, categoryFilter]);

  // Mutation to update USCIS form fee/edition in database
  const updateMutation = useMutation({
    mutationFn: async (payload: { code: string; fee: string; edition_date: string; instructions_url?: string }) => {
      return uscisFormService.updateForm(payload.code, {
        fee: payload.fee,
        edition_date: payload.edition_date,
        instructions_url: payload.instructions_url,
        last_checked_at: new Date().toISOString(),
      } as any);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["uscis-forms"] });
      toast({
        title: "USCIS Form Updated",
        description: `${variables.code} fee updated to ${variables.fee} and verified today.`,
      });
      setEditingForm(null);
    },
    onError: (err: any) => {
      toast({
        title: "Update Failed",
        description: err?.message || "Could not save form updates to database.",
        variant: "destructive",
      });
    },
  });

  const handleOpenEdit = (form: any) => {
    setEditingForm(form);
    setEditFee(form.fee);
    setEditEdition(form.edition);
    setEditInstructionsUrl(form.instructionsUrl || "");
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingForm) return;
    updateMutation.mutate({
      code: editingForm.code,
      fee: editFee.trim(),
      edition_date: editEdition.trim(),
      instructions_url: editInstructionsUrl.trim() || undefined,
    });
  };

  // Find latest verification date across forms
  const latestVerifiedDate = useMemo(() => {
    const dates = mergedForms
      .map((f) => (f.lastCheckedAt ? new Date(f.lastCheckedAt) : null))
      .filter(Boolean) as Date[];
    if (dates.length === 0) return "Nov 16, 2026";
    dates.sort((a, b) => b.getTime() - a.getTime());
    return format(dates[0], "MMM d, yyyy");
  }, [mergedForms]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-[#6366f1] text-white flex items-center justify-center shadow-sm shrink-0">
            <FileText className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              USCIS Forms Library
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Official immigration forms, fees, instructions and current editions
            </p>
          </div>
        </div>

        <Button 
          variant="outline"
          className="rounded-xl border-border/70 bg-raised/50 hover:bg-raised text-foreground font-semibold px-3.5 h-9 text-xs flex items-center gap-1.5 shrink-0"
          onClick={() => window.open("https://www.uscis.gov/forms", "_blank")}
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Visit USCIS.gov
        </Button>
      </div>

      {/* Always the Current Edition Banner (Task 15 requirement) */}
      <Card className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-500/10 via-purple-500/5 to-transparent dark:from-indigo-950/40 dark:via-purple-950/30 shadow-sm">
        <CardContent className="p-4 sm:p-5">
          <div className="flex items-center gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-[#8b5cf6] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="h-5 w-5 stroke-[2.2]" />
            </div>
            <div className="flex-1">
              <p className="font-bold text-foreground text-sm">Always the current edition</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Links open official USCIS pages with the latest PDF, Form G-1055 filing fee schedule, and instructions. Last verified {latestVerifiedDate}.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search by form number or name..."
            className="pl-10 h-10 rounded-xl bg-raised/50 border-border/70 text-xs w-full"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto shrink-0 justify-start md:justify-end pb-1 md:pb-0 scrollbar-none">
          {[
            { id: "all", label: "All" },
            { id: "green card", label: "Green Card" },
            { id: "family", label: "Family" },
            { id: "citizenship", label: "Citizenship" },
            { id: "asylum", label: "Asylum" },
            { id: "ead", label: "EAD" },
          ].map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setCategoryFilter(cat.id)}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all",
                  active
                    ? "bg-[#f59e0b] text-slate-950 shadow-sm"
                    : "bg-raised/70 text-muted-foreground hover:text-foreground border border-border/60"
                )}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-Column Forms Grid with Task 15 Editable Fees & Verification Alert */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredForms.map((form) => (
          <Card
            key={form.id}
            className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div className="space-y-3">
              {/* Top Row: Code Badge, Fee, Edition Badge, and Admin Edit Button */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className={cn("text-xs font-extrabold px-2.5 py-1 rounded-lg shadow-xs", form.codeBadgeBg)}>
                    {form.code}
                  </span>
                  <span className="text-xs font-bold text-foreground">
                    Fee {form.fee}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {form.needsVerification ? (
                    <span 
                      title="Not verified with uscis.gov in the last 30 days"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-500/30"
                    >
                      <AlertTriangle className="size-2.5" />
                      Verify uscis.gov
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border-emerald-500/30">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {form.edition}
                    </span>
                  )}

                  <button
                    onClick={() => handleOpenEdit(form)}
                    className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-raised transition"
                    title="Edit fee / edition"
                  >
                    <Edit3 className="size-3.5" />
                  </button>
                </div>
              </div>

              {/* Title & Description */}
              <div>
                <h3 className="font-bold text-sm text-foreground tracking-tight">
                  {form.name}
                </h3>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                  {form.description}
                </p>
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                {form.categories.map((cat, idx) => (
                  <span
                    key={idx}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-raised text-muted-foreground border border-border/60"
                  >
                    {cat}
                  </span>
                ))}
              </div>
            </div>

            {/* Bottom Row Action Buttons */}
            <div className="grid grid-cols-2 gap-2.5 pt-4 mt-2 border-t border-border/40">
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl border-border/70 bg-raised/40 hover:bg-raised text-xs font-semibold flex items-center justify-center gap-1.5 h-8.5"
                onClick={() => window.open(form.instructionsUrl, "_blank")}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Instructions
              </Button>

              <Button
                size="sm"
                className="rounded-xl bg-[#4f46e5] hover:bg-[#4338ca] text-white text-xs font-semibold flex items-center justify-center gap-1.5 h-8.5 shadow-sm"
                onClick={() => window.open(form.officialUrl, "_blank")}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open form
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {/* Task 15: Edit Form & Fee Dialog */}
      <Dialog open={!!editingForm} onOpenChange={(open) => !open && setEditingForm(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit USCIS Form: {editingForm?.code}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Form Name</Label>
              <Input
                value={editingForm?.name || ""}
                disabled
                className="h-9 rounded-xl bg-raised/50 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Filing Fee *</Label>
                <Input
                  value={editFee}
                  onChange={(e) => setEditFee(e.target.value)}
                  placeholder="e.g. $675"
                  className="h-9 rounded-xl text-xs font-semibold"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Edition Date *</Label>
                <Input
                  value={editEdition}
                  onChange={(e) => setEditEdition(e.target.value)}
                  placeholder="e.g. Ed. 2025"
                  className="h-9 rounded-xl text-xs"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Instructions URL</Label>
              <Input
                value={editInstructionsUrl}
                onChange={(e) => setEditInstructionsUrl(e.target.value)}
                placeholder="https://www.uscis.gov/..."
                className="h-9 rounded-xl text-xs"
              />
            </div>

            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Saving will record verification against uscis.gov as of today.</span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingForm(null)}
                className="rounded-xl h-9 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={updateMutation.isPending}
                className="btn-gold font-bold rounded-xl h-9 text-xs"
              >
                {updateMutation.isPending ? "Saving..." : "Save & Verify"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
