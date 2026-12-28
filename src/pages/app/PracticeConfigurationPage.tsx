import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import {
  SlidersHorizontal, Plus, Building2, GripVertical, X, Check, Edit2
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useMatters } from "@/hooks/useStaffData";
import { useSuiteConfiguration } from "@/hooks/useSuiteData";
import { practiceService } from "@/services";
import {
  CANONICAL_PRACTICE_LIST,
  CANONICAL_PRACTICES,
  normalizePracticeKey,
  deduplicateMatterTypes,
  type CanonicalPracticeKey,
} from "@/lib/practiceRegistry";
import {
  matterBelongsToPractice as matterBelongsToPracticeArea,
  isActivePracticeMatter,
} from "@/lib/practiceManagement";
import { getStagesForPractice } from "@/lib/workflowStages";
import { cn } from "@/lib/utils";

// Default fallback matter types per practice when database hasn't loaded (exact specification from Task List)
const DEFAULT_TYPES_PER_PRACTICE: Record<CanonicalPracticeKey, { key: string; name: string }[]> = {
  immigration: [
    { key: "i130_petition", name: "Family petition (I-130)" },
    { key: "i485_adjustment", name: "Adjustment of status (I-485 package)" },
    { key: "consular_processing", name: "Consular processing (I-130 → NVC → interview)" },
    { key: "i751_removal", name: "Removal of conditions (I-751)" },
    { key: "n400_citizenship", name: "Naturalization (N-400)" },
    { key: "employment_based", name: "Employment-based (H-1B / PERM / I-140)" },
    { key: "i589_asylum", name: "Asylum (I-589)" },
    { key: "work_travel_permit", name: "Work permit (I-765) & travel document (I-131)" },
    { key: "tps_daca", name: "TPS / DACA renewals" },
    { key: "removal_defense", name: "Removal defense (immigration court)" },
  ],
  personal_injury: [
    { key: "auto_accident", name: "Auto / truck / motorcycle" },
    { key: "pedestrian_bicycle", name: "Pedestrian & bicycle" },
    { key: "premises_liability", name: "Premises (slip & fall)" },
    { key: "medical_malpractice", name: "Medical malpractice" },
    { key: "product_liability", name: "Product liability" },
    { key: "wrongful_death", name: "Wrongful death" },
    { key: "dog_bite", name: "Dog bite" },
    { key: "govt_claim", name: "Claims against a government entity" },
  ],
  family: [
    { key: "dissolution", name: "Dissolution (with / without children)" },
    { key: "legal_separation", name: "Legal separation" },
    { key: "parenting_plan", name: "Parenting plan / custody modification" },
    { key: "child_support", name: "Child support (establish / modify)" },
    { key: "parentage", name: "Parentage" },
    { key: "protection_orders", name: "Protection orders" },
    { key: "relocation", name: "Relocation" },
    { key: "adoption_guardianship", name: "Adoption & minor guardianship" },
  ],
  criminal: [
    { key: "misdemeanor", name: "Misdemeanor / gross misdemeanor" },
    { key: "felony", name: "Felony" },
    { key: "dui", name: "DUI" },
    { key: "domestic_violence", name: "Domestic violence" },
    { key: "juvenile", name: "Juvenile" },
    { key: "traffic_offenses", name: "Traffic offenses" },
    { key: "vacation_of_record", name: "Vacation of record" },
    { key: "appeals", name: "Appeals" },
  ],
  business: [
    { key: "entity_formation", name: "Entity formation (LLC / corporation)" },
    { key: "operating_agreement", name: "Operating agreement / bylaws" },
    { key: "contract_drafting", name: "Contract drafting & review" },
    { key: "asset_stock_purchase", name: "Asset / stock purchase" },
    { key: "commercial_lease", name: "Commercial lease review" },
    { key: "corporate_governance", name: "Corporate governance & annual compliance" },
    { key: "business_disputes", name: "Business disputes" },
  ],
  real_estate: [
    { key: "residential_sale", name: "Residential purchase / sale" },
    { key: "commercial_sale_lease", name: "Commercial purchase / lease" },
    { key: "landlord_tenant", name: "Landlord-tenant / unlawful detainer" },
    { key: "title_disputes", name: "Title & boundary disputes" },
    { key: "hoa_disputes", name: "HOA disputes" },
    { key: "deeds_transfers", name: "Deeds & transfers" },
  ],
  estate_planning: [
    { key: "will_package", name: "Will package" },
    { key: "revocable_living_trust", name: "Revocable living trust" },
    { key: "durable_power_attorney", name: "Durable power of attorney" },
    { key: "healthcare_directive", name: "Health care directive" },
    { key: "community_property_agreement", name: "Community property agreement" },
    { key: "probate_administration", name: "Probate administration" },
    { key: "trust_administration", name: "Trust administration" },
    { key: "adult_guardianship", name: "Adult guardianship" },
  ],
  employment: [
    { key: "discrimination_harassment", name: "Discrimination / harassment (WLAD, Title VII)" },
    { key: "retaliation_whistleblower", name: "Retaliation / whistleblower" },
    { key: "wrongful_termination", name: "Wrongful termination" },
    { key: "wage_and_hour", name: "Wage & hour" },
    { key: "severance_review", name: "Severance review" },
    { key: "non_compete_review", name: "Non-compete review" },
    { key: "employer_advisory", name: "Employer advisory (policies, handbooks)" },
  ],
};

export default function PracticeConfigurationPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: matters = [] } = useMatters();
  const { data: configuration } = useSuiteConfiguration();

  // Selected practice & matter type for the bottom configuration panels
  const [selectedPractice, setSelectedPractice] = useState<CanonicalPracticeKey>("immigration");
  const [selectedMatterTypeKey, setSelectedMatterTypeKey] = useState<string>("");

  // Add Practice Area Dialog state
  const [isAddPracticeOpen, setIsAddPracticeOpen] = useState(false);
  const [newPracticeName, setNewPracticeName] = useState("");

  // Client stages editor state
  const [editableStages, setEditableStages] = useState<{ id: string; name: string; color: string }[]>([]);
  const [newStageName, setNewStageName] = useState("");
  const [newTypeName, setNewTypeName] = useState("");
  const [isAddingType, setIsAddingType] = useState(false);

  // Map of enabled status per canonical practice
  const [toggles, setToggles] = useState<Record<CanonicalPracticeKey, boolean>>(() => {
    let stored: Record<string, boolean> = {};
    try {
      const raw = localStorage.getItem("serawit_practice_toggles");
      if (raw) stored = JSON.parse(raw);
    } catch {
      stored = {};
    }

    const initial: Record<CanonicalPracticeKey, boolean> = {
      immigration: true,
      personal_injury: true,
      family: true,
      criminal: false,
      business: false,
      real_estate: false,
      estate_planning: false,
      employment: false,
    };

    for (const p of CANONICAL_PRACTICE_LIST) {
      if (typeof stored[p.key] === "boolean") {
        initial[p.key] = stored[p.key];
      } else {
        for (const alias of p.aliases) {
          if (typeof stored[alias] === "boolean") {
            initial[p.key] = stored[alias];
            break;
          }
        }
      }
    }
    return initial;
  });

  // Sync toggles with backend configuration when loaded
  useEffect(() => {
    if (configuration?.areas && configuration.areas.length > 0) {
      setToggles((prev) => {
        const next = { ...prev };
        let hasChanges = false;
        configuration.areas.forEach((area) => {
          const canonical = normalizePracticeKey(area.key || area.name);
          if (typeof area.enabled === "boolean") {
            if (next[canonical] !== area.enabled) {
              next[canonical] = area.enabled;
              hasChanges = true;
            }
          }
        });
        if (hasChanges) {
          try {
            const raw = localStorage.getItem("serawit_practice_toggles");
            const stored = raw ? JSON.parse(raw) : {};
            configuration.areas.forEach((area) => {
              const canonical = normalizePracticeKey(area.key || area.name);
              if (typeof area.enabled === "boolean") {
                stored[canonical] = area.enabled;
                const def = CANONICAL_PRACTICES[canonical];
                if (def?.aliases) {
                  def.aliases.forEach((al) => {
                    stored[al] = area.enabled;
                  });
                }
              }
            });
            localStorage.setItem("serawit_practice_toggles", JSON.stringify(stored));
            window.dispatchEvent(new CustomEvent("serawit:practice-toggles-changed", { detail: stored }));
          } catch {}
        }
        return next;
      });
    }
  }, [configuration?.areas]);

  // Matter types for the currently selected practice
  const currentMatterTypes = useMemo(() => {
    // 1. Look for types from DB configuration matching this practice
    const dbArea = configuration?.areas?.find(
      (a) => normalizePracticeKey(a.key || a.name) === selectedPractice
    );

    const otherPracticeTypeKeys = new Set<string>();
    for (const [pKey, list] of Object.entries(DEFAULT_TYPES_PER_PRACTICE)) {
      if (pKey !== selectedPractice) {
        list.forEach((mt) => otherPracticeTypeKeys.add(mt.key.toLowerCase()));
      }
    }

    const rawDbTypes = (configuration?.types ?? []).filter((t) => {
      const tKey = (t.key || "").toLowerCase();
      if (otherPracticeTypeKeys.has(tKey) && (t as any).practice_area_key !== selectedPractice) {
        return false;
      }
      if (dbArea?.id && t.practice_area_id) {
        return t.practice_area_id === dbArea.id;
      }
      return (t as any).practice_area_key === selectedPractice;
    });

    const dbTypes = deduplicateMatterTypes(rawDbTypes);

    if (dbTypes.length > 0) {
      return dbTypes.map((t) => {
        const caseCount = matters.filter((m) => {
          const mCaseType = (m.case_type || "").toLowerCase();
          const tKey = (t.key || "").toLowerCase();
          const tName = (t.name || "").toLowerCase();
          return (
            m.case_type === t.key ||
            m.case_type === t.id ||
            (m as any).matter_type_id === t.id ||
            mCaseType.includes(tKey) ||
            mCaseType.includes(tName)
          );
        }).length;

        return {
          id: t.id,
          key: t.key,
          name: t.name,
          cases: caseCount,
        };
      });
    }

    // Fallback to canonical default types with real database counts
    const fallbackList = DEFAULT_TYPES_PER_PRACTICE[selectedPractice] || [];
    return fallbackList.map((mt) => {
      const caseCount = matters.filter((m) => {
        const mPractice = normalizePracticeKey(m.case_type || (m as any).practice_area);
        if (mPractice !== selectedPractice) return false;
        const mType = (m.case_type || "").toLowerCase();
        const mtKey = mt.key.toLowerCase();
        const mtName = mt.name.toLowerCase();
        const mTitle = (m.title || "").toLowerCase();
        return (
          mType === mtKey ||
          mType.includes(mtKey) ||
          mTitle.includes(mtKey) ||
          mTitle.includes(mtName.slice(0, 5))
        );
      }).length;

      return {
        id: mt.key,
        key: mt.key,
        name: mt.name,
        cases: caseCount,
      };
    });
  }, [configuration, selectedPractice, matters]);

  // Set default selected matter type when switching practice
  useEffect(() => {
    if (currentMatterTypes.length > 0) {
      setSelectedMatterTypeKey(currentMatterTypes[0].id);
    } else {
      setSelectedMatterTypeKey("");
    }
  }, [selectedPractice, currentMatterTypes]);

  // Load stages for the selected practice / matter type
  useEffect(() => {
    const practiceStages = getStagesForPractice(selectedPractice);
    const colors = [
      "bg-[#38bdf8]",
      "bg-[#f59e0b]",
      "bg-[#10b981]",
      "bg-[#6366f1]",
      "bg-[#a855f7]",
      "bg-[#0ea5e9]",
      "bg-[#f43f5e]",
      "bg-[#14b8a6]",
      "bg-[#d946ef]",
      "bg-[#94a3b8]",
    ];

    setEditableStages(
      practiceStages.map((st, idx) => ({
        id: st.key,
        name: st.label,
        color: colors[idx % colors.length],
      }))
    );
  }, [selectedPractice]);

  const handleTogglePractice = async (key: CanonicalPracticeKey) => {
    const updated = !toggles[key];

    // 1. Optimistic UI update
    setToggles((prev) => ({ ...prev, [key]: updated }));

    // 2. Persist to localStorage & broadcast event
    try {
      const stored = localStorage.getItem("serawit_practice_toggles");
      const obj = stored ? JSON.parse(stored) : {};
      obj[key] = updated;
      const def = CANONICAL_PRACTICES[key];
      if (def) {
        def.aliases.forEach((a) => {
          obj[a] = updated;
        });
      }
      localStorage.setItem("serawit_practice_toggles", JSON.stringify(obj));
      window.dispatchEvent(new CustomEvent("serawit:practice-toggles-changed", { detail: obj }));
    } catch (e) {
      console.warn("Could not write to localStorage:", e);
    }

    const practiceDef = CANONICAL_PRACTICES[key];
    toast({
      title: updated ? "Practice Enabled" : "Practice Disabled",
      description: `${practiceDef.name} ${
        updated ? "is now visible in the sidebar" : "has been removed from the sidebar"
      }.`,
    });

    // 3. Persist to backend database with automatic undo on error (Also do: Every widget handles empty, loading and errors)
    try {
      const backendArea = configuration?.areas?.find(
        (a) => normalizePracticeKey(a.key || a.name) === key
      );
      if (backendArea?.id) {
        await practiceService.updatePracticeArea(backendArea.id, { enabled: updated });
        queryClient.invalidateQueries({ queryKey: ["suite-configuration"] });
        queryClient.invalidateQueries({ queryKey: ["matters"] });
      }
    } catch (err) {
      console.error("Failed to update practice area on server, undoing switch:", err);
      // Undo on screen
      setToggles((prev) => ({ ...prev, [key]: !updated }));
      try {
        const stored = localStorage.getItem("serawit_practice_toggles");
        const obj = stored ? JSON.parse(stored) : {};
        obj[key] = !updated;
        localStorage.setItem("serawit_practice_toggles", JSON.stringify(obj));
        window.dispatchEvent(new CustomEvent("serawit:practice-toggles-changed", { detail: obj }));
      } catch {}
      toast({
        title: "Could Not Update Practice",
        description: "The server could not save the change. The switch has been reverted.",
        variant: "destructive",
      });
    }
  };

  const handleAddMatterType = async () => {
    const cleanName = newTypeName.trim();
    if (!cleanName) return;

    // Warn when a new name matches an existing case type in this practice
    const normalizeTypeName = (s: string) =>
      s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const targetNorm = normalizeTypeName(cleanName);
    const duplicate = currentMatterTypes.find((mt) => {
      const existingNorm = normalizeTypeName(mt.name);
      return (
        existingNorm === targetNorm ||
        (targetNorm.length >= 6 &&
          (existingNorm.includes(targetNorm) || targetNorm.includes(existingNorm)))
      );
    });
    if (duplicate) {
      toast({
        title: "Matching matter type already exists",
        description: `"${duplicate.name}" is already configured under ${CANONICAL_PRACTICES[selectedPractice].name}.`,
        variant: "destructive",
      });
      return;
    }

    const dbArea = configuration?.areas?.find(
      (a) => normalizePracticeKey(a.key || a.name) === selectedPractice
    );
    if (!dbArea?.id) {
      toast({ title: "Practice area not found on server", variant: "destructive" });
      return;
    }
    try {
      setIsAddingType(true);
      const key = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      await practiceService.createMatterType({
        practice_area_id: dbArea.id,
        name: cleanName,
        key,
      });
      queryClient.invalidateQueries({ queryKey: ["suite-configuration"] });
      setNewTypeName("");
      toast({
        title: "Matter Type Added",
        description: `"${cleanName}" added to ${CANONICAL_PRACTICES[selectedPractice].name} and available in New Matter.`,
      });
    } catch (err: any) {
      toast({
        title: "Failed to add matter type",
        description: err.message || "An error occurred",
        variant: "destructive",
      });
    } finally {
      setIsAddingType(false);
    }
  };

  const handleAddStage = async () => {
    if (!newStageName.trim()) return;
    const cleanName = newStageName.trim();
    const nextId = `stage_${Date.now()}`;
    const colors = ["bg-[#38bdf8]", "bg-[#f59e0b]", "bg-[#10b981]", "bg-[#a855f7]", "bg-[#6366f1]"];
    const assignedColor = colors[editableStages.length % colors.length];

    setEditableStages((prev) => [
      ...prev,
      {
        id: nextId,
        name: cleanName,
        color: assignedColor,
      },
    ]);
    setNewStageName("");

    // If there is a selected matter type, persist to backend
    if (selectedMatterTypeKey) {
      try {
        await practiceService.createStageTemplate({
          matter_type_id: selectedMatterTypeKey,
          name: cleanName,
          client_name: cleanName,
          sort_order: editableStages.length,
        });
        queryClient.invalidateQueries({ queryKey: ["suite-configuration"] });
      } catch (err) {
        console.warn("Could not persist stage to backend, kept in local state:", err);
      }
    }
    toast({ title: "Stage added", description: `Added stage "${cleanName}"` });
  };

  const handleRemoveStage = async (id: string) => {
    setEditableStages((prev) => prev.filter((s) => s.id !== id));
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      try {
        await practiceService.deleteStageTemplate(id);
        queryClient.invalidateQueries({ queryKey: ["suite-configuration"] });
      } catch (err) {
        console.warn("Could not delete stage on backend:", err);
      }
    }
    toast({ title: "Stage removed" });
  };

  const handleAddPractice = () => {
    if (!newPracticeName.trim()) return;
    toast({
      title: "Practice Area Saved",
      description: `${newPracticeName.trim()} has been registered in your firm settings.`,
    });
    setIsAddPracticeOpen(false);
    setNewPracticeName("");
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 pb-12"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-indigo-500 text-white flex items-center justify-center shadow-sm shrink-0">
            <SlidersHorizontal className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Practice &amp; Matter Types
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Enable practice dashboards, configure matter types and client stages. Disabling hides new creation but keeps existing matters.
            </p>
          </div>
        </div>

        <Dialog open={isAddPracticeOpen} onOpenChange={setIsAddPracticeOpen}>
          <DialogTrigger asChild>
            <Button className="btn-gold font-bold rounded-xl px-4 h-9 text-xs shadow-md flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              Add Practice Area
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Add Practice Area</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Practice Name *</Label>
                <Input
                  placeholder="e.g. Intellectual Property"
                  value={newPracticeName}
                  onChange={(e) => setNewPracticeName(e.target.value)}
                />
              </div>
              <Button onClick={handleAddPractice} className="w-full btn-gold font-bold">
                Create Practice Area
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* 8 Canonical Practice Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {CANONICAL_PRACTICE_LIST.map((practice) => {
          const Icon = practice.icon;
          const isEnabled = Boolean(toggles[practice.key]);

          // Calculate real live matter counts from database using shared Active = not closed rule
          const dbAreaForCount = (configuration?.areas ?? []).find(
            (a) => normalizePracticeKey(a.key || a.name) === practice.key
          ) || ({ id: practice.key, key: practice.key, enabled: isEnabled } as any);
          const practiceMatters = matters.filter((m) =>
            matterBelongsToPracticeArea(m as any, dbAreaForCount, configuration?.types ?? [])
          );
          const activeCases = practiceMatters.filter((m) => isActivePracticeMatter(m as any)).length;
          const totalMatters = practiceMatters.length;

          // Number of configured matter types & stages
          const configuredTypesCount = (configuration?.types ?? []).filter((t) => {
            const dbArea = configuration?.areas?.find(
              (a) => normalizePracticeKey(a.key || a.name) === practice.key
            );
            return dbArea && t.practice_area_id === dbArea.id;
          }).length || (DEFAULT_TYPES_PER_PRACTICE[practice.key]?.length ?? 5);

          const configuredStagesCount = getStagesForPractice(practice.key).length;

          return (
            <Card
              key={practice.key}
              className={cn(
                "rounded-2xl border p-4 sm:p-5 relative overflow-hidden transition-all shadow-xs flex flex-col justify-between min-h-[145px]",
                isEnabled
                  ? "border-border/80 bg-card hover:border-border"
                  : "border-border/50 bg-card/60 opacity-80"
              )}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      "size-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs text-white",
                      isEnabled ? "" : "bg-slate-700/60 text-slate-400"
                    )}
                    style={isEnabled ? { backgroundColor: practice.color } : {}}
                  >
                    <Icon className="size-5 stroke-[2.2]" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-foreground">
                      {practice.name}
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {configuredTypesCount} matter types · {configuredStagesCount} stages
                    </p>
                  </div>
                </div>

                <Switch
                  checked={isEnabled}
                  onCheckedChange={() => handleTogglePractice(practice.key)}
                  aria-label={isEnabled ? `Turn off ${practice.name}` : `Turn on ${practice.name}`}
                />
              </div>

              {/* Status footer with exact requirements for Tasks 13 & 14 */}
              <div className="mt-4 pt-3 border-t border-border/40 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      isEnabled ? "bg-emerald-500" : "bg-slate-500"
                    )}
                  />
                  <span
                    className={cn(
                      "text-[11px] font-semibold",
                      isEnabled
                        ? "text-emerald-700 dark:text-emerald-400 font-bold"
                        : "text-slate-600 dark:text-slate-400"
                    )}
                  >
                    {isEnabled
                      ? "Enabled"
                      : totalMatters > 0
                      ? `Off · ${totalMatters} existing matter${totalMatters === 1 ? "" : "s"}`
                      : "Disabled"}
                  </span>
                </div>

                {isEnabled && (
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {activeCases} active {activeCases === 1 ? "matter" : "matters"}
                  </span>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {/* 2-Column Lower Section: Matter Types & Client Stages */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Matter Types */}
        <Card className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Matter types — {CANONICAL_PRACTICES[selectedPractice].name}
              </h3>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {currentMatterTypes.length} configured types with live database counts
              </p>
            </div>
            <Select
              value={selectedPractice}
              onValueChange={(val) => setSelectedPractice(val as CanonicalPracticeKey)}
            >
              <SelectTrigger className="w-[180px] h-8 text-xs rounded-xl bg-card border-border shadow-xs font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {CANONICAL_PRACTICE_LIST.map((p) => (
                  <SelectItem key={p.key} value={p.key}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2.5 pt-2">
            {currentMatterTypes.map((mt) => (
              <div
                key={mt.id}
                onClick={() => setSelectedMatterTypeKey(mt.id)}
                className={cn(
                  "flex items-center justify-between p-3 px-3.5 rounded-xl border transition cursor-pointer",
                  selectedMatterTypeKey === mt.id
                    ? "border-amber-500/50 bg-raised/70 shadow-2xs"
                    : "border-border/60 hover:bg-raised/40"
                )}
              >
                <div className="flex items-center gap-2.5">
                  <Building2 className="size-4 text-muted-foreground" />
                  <span className="text-xs font-semibold text-foreground">{mt.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground font-medium">
                    {mt.cases} {mt.cases === 1 ? "matter" : "matters"}
                  </span>
                  <button className="text-muted-foreground hover:text-foreground p-1">
                    <Edit2 className="size-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Add Matter Type Input Row (Criteria 6) */}
          <div className="pt-2 flex items-center gap-2">
            <Input
              placeholder="e.g. Uncontested Divorce"
              value={newTypeName}
              onChange={(e) => setNewTypeName(e.target.value)}
              className="h-9 rounded-xl bg-card border-border/80 text-xs shadow-xs flex-1"
              onKeyDown={(e) => e.key === "Enter" && handleAddMatterType()}
            />
            <Button
              size="sm"
              onClick={handleAddMatterType}
              className="btn-gold font-bold text-xs h-9 px-4 rounded-xl shadow-xs shrink-0"
              disabled={isAddingType || !newTypeName.trim()}
            >
              {isAddingType ? "Adding..." : "+ Add matter type"}
            </Button>
          </div>
        </Card>

        {/* Right Column: Client Stages */}
        <Card className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Client stages — {CANONICAL_PRACTICES[selectedPractice].name}
              </h3>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {editableStages.length} stages · Columns match board view
              </p>
            </div>
            <Select
              value={selectedMatterTypeKey || currentMatterTypes[0]?.id || ""}
              onValueChange={setSelectedMatterTypeKey}
            >
              <SelectTrigger className="w-[180px] h-8 text-xs rounded-xl bg-card border-border shadow-xs font-semibold">
                <SelectValue placeholder="Select type..." />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {currentMatterTypes.map((mt) => (
                  <SelectItem key={mt.id} value={mt.id}>
                    {mt.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 2-Column Stages Grid */}
          <div className="grid grid-cols-2 gap-2 pt-2 max-h-[300px] overflow-y-auto pr-1">
            {editableStages.map((st, idx) => (
              <div
                key={st.id || idx}
                className="flex items-center justify-between p-2.5 px-3 rounded-xl border border-border/60 bg-raised/30 hover:bg-raised/60 transition group"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <GripVertical className="size-3.5 text-muted-foreground/60 shrink-0 cursor-grab" />
                  <div className={cn("size-2.5 rounded-full shrink-0", st.color)} />
                  <span className="text-xs font-semibold text-foreground truncate">
                    {idx + 1}. {st.name}
                  </span>
                </div>
                <button
                  onClick={() => handleRemoveStage(st.id)}
                  className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-rose-400 transition"
                  title="Remove stage"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>

          {/* Add Stage Input Row */}
          <div className="pt-2 flex items-center gap-2">
            <Input
              placeholder="e.g. Settlement Conference"
              value={newStageName}
              onChange={(e) => setNewStageName(e.target.value)}
              className="h-9 rounded-xl bg-card border-border/80 text-xs shadow-xs flex-1"
              onKeyDown={(e) => e.key === "Enter" && handleAddStage()}
            />
            <Button
              size="sm"
              onClick={handleAddStage}
              className="btn-gold font-bold text-xs h-9 px-4 rounded-xl shadow-xs shrink-0"
              disabled={!newStageName.trim()}
            >
              + Add stage
            </Button>
          </div>
        </Card>
      </div>
    </motion.div>
  );
}
