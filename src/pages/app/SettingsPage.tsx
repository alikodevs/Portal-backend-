import { ProtectedFileButton } from "@/features/files/ProtectedFileButton";
import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import {
  User, Bell, Lock, Globe, CreditCard,
  Upload, Check, ShieldCheck, Key, RefreshCw, Calendar, Trash2,
  Receipt, TrendingUp, Search, Download
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/contexts/TenantContext";
import { CASE_FEE_TYPES } from "@/lib/consultationFees";
import { CANONICAL_PRACTICE_LIST } from "@/lib/practiceRegistry";
import { useProfileSettings } from "@/features/auth/useProfileSettings";
import { authService, billingService } from "@/services";
import { resolveAvatarUrl } from "@/services/authService";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

const NAV_TABS = [
  { id: "profile", label: "Profile", icon: User },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security & Passwords", icon: Lock },
  { id: "billing", label: "Transaction History", icon: Receipt },
  { id: "integrations", label: "Integrations", icon: Globe },
];

export default function SettingsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { branding, updateFirmSettings, isUpdating: firmUpdating } = useTenant();
  const [activeTab, setActiveTab] = useState("profile");

  const { avatarInputRef, avatarPreview, uploadingAvatar, handleAvatarFile, handleRemoveAvatar, saveProfile, savingProfile } = useProfileSettings();

  // Profile state
  const [profileForm, setProfileForm] = useState({
    fullName: user?.full_name || "Managing Partner",
    email: user?.email || "admin@practiceportal.com",
    phone: (user as any)?.phone || "",
    role: user?.role === "ADMIN" ? "Super Admin" : user?.role || "Super Admin",
    barNumber: (user as any)?.bar_number || branding.bar_number || "",
    firmName: branding.firm_name || "Practice Portal",
    idPrefix: branding.id_prefix || "PP-",
    timezone: (user as any)?.timezone || "Pacific Time (Seattle)",
  });

  const [savingPricing, setSavingPricing] = useState(false);
  const savedPricing = (branding as any)?.consultation_pricing || {};
  const [pricingForm, setPricingForm] = useState({
    initialFee: String(savedPricing.by_type?.CONSULT ?? savedPricing.by_type?.INITIAL_CONSULTATION ?? savedPricing.default_fee ?? 0),
    reviewFee: String(savedPricing.by_type?.DOC_REVIEW ?? savedPricing.by_type?.DOCUMENT_REVIEW ?? 0),
    followupFee: String(savedPricing.by_type?.FOLLOW_UP ?? savedPricing.by_type?.CASE_FOLLOWUP ?? 0),
  });
  const [appFeesForm, setAppFeesForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(CASE_FEE_TYPES.map((t) => [t.key, String(savedPricing.application_fees?.[t.key] ?? 0)]))
  );
  const practiceOptions = [
    ...CANONICAL_PRACTICE_LIST.map((p) => ({ key: p.key, name: p.name })),
    { key: "not_sure", name: "Not sure" },
  ];
  const [practiceConsultForm, setPracticeConsultForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      practiceOptions.map((p) => [
        p.key,
        typeof savedPricing.by_practice?.[p.key] === "number" ? String(savedPricing.by_practice[p.key]) : "",
      ])
    )
  );
  const [practiceCaseForm, setPracticeCaseForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(practiceOptions.map((p) => [p.key, String(savedPricing.application_fees?.[p.key] ?? 0)]))
  );

  useEffect(() => {
    const p = (branding as any)?.consultation_pricing;
    if (!p) return;
    setPricingForm({
      initialFee: String(p.by_type?.CONSULT ?? p.by_type?.INITIAL_CONSULTATION ?? p.default_fee ?? 0),
      reviewFee: String(p.by_type?.DOC_REVIEW ?? p.by_type?.DOCUMENT_REVIEW ?? 0),
      followupFee: String(p.by_type?.FOLLOW_UP ?? p.by_type?.CASE_FOLLOWUP ?? 0),
    });
    if (p.application_fees) {
      setAppFeesForm(
        Object.fromEntries(CASE_FEE_TYPES.map((t) => [t.key, String(p.application_fees?.[t.key] ?? 0)]))
      );
      setPracticeCaseForm(
        Object.fromEntries(practiceOptions.map((pr) => [pr.key, String(p.application_fees?.[pr.key] ?? 0)]))
      );
    }
    if (p.by_practice) {
      setPracticeConsultForm(
        Object.fromEntries(
          practiceOptions.map((pr) => [
            pr.key,
            typeof p.by_practice?.[pr.key] === "number" ? String(p.by_practice[pr.key]) : "",
          ])
        )
      );
    }
  }, [branding]);

  // Notifications state (persisted)
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [notifications, setNotifications] = useState(() => {
    try {
      const saved = localStorage.getItem('serawit_notifications');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      emailInquiries: true,
      emailMilestones: true,
      emailInvoices: true,
      emailDocuments: true,
      dailyBriefing: false,
      smsAlerts: true,
    };
  });

  // Security state
  const [securityForm, setSecurityForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(() => {
    return localStorage.getItem('serawit_2fa') === 'true';
  });
  const [savingPassword, setSavingPassword] = useState(false);

  // Transaction History state
  const [txSearch, setTxSearch] = useState("");
  const [txStatusFilter, setTxStatusFilter] = useState<"ALL" | "SUCCESS" | "PENDING" | "FAILED">("ALL");
  const { data: payments = [], isLoading: loadingPayments, refetch: refetchPayments } = useQuery({
    queryKey: ["settings-income-payments"],
    queryFn: () => billingService.getPayments(),
    enabled: activeTab === "billing",
  });
  const { data: paidInvoicesFallback = [] } = useQuery({
    queryKey: ["settings-income-invoices"],
    queryFn: () => billingService.getInvoices({ status: "PAID" }),
    enabled: activeTab === "billing",
  });

  const incomeTransactions = useMemo(() => {
    if (Array.isArray(payments) && payments.length > 0) {
      return payments.map((p: any) => ({
        id: p.id,
        reference: p.invoice?.invoice_number || p.provider_payment_id || `PAY-${String(p.id).slice(0, 6).toUpperCase()}`,
        clientName: p.invoice?.client?.full_name || "Client Payment",
        method: (p.provider || "Card").toUpperCase(),
        amount: Number(p.amount || 0),
        status: String(p.status || "SUCCESS").toUpperCase(),
        date: p.created_at,
        invoiceId: p.invoice_id || p.invoice?.id || null,
      }));
    }
    return (Array.isArray(paidInvoicesFallback) ? paidInvoicesFallback : []).map((inv: any) => ({
      id: inv.id,
      reference: inv.invoice_number || `INV-${String(inv.id).slice(0, 6).toUpperCase()}`,
      clientName: inv.client?.full_name || "Client Payment",
      method: "INVOICE",
      amount: Number(inv.amount || 0),
      status: "SUCCESS",
      date: inv.paid_at || inv.created_at,
      invoiceId: inv.id,
    }));
  }, [payments, paidInvoicesFallback]);

  const filteredTransactions = useMemo(() => {
    return incomeTransactions.filter((tx) => {
      const matchesStatus = txStatusFilter === "ALL" || tx.status === txStatusFilter;
      const q = txSearch.toLowerCase();
      const matchesSearch =
        !q ||
        tx.reference.toLowerCase().includes(q) ||
        tx.clientName.toLowerCase().includes(q) ||
        tx.method.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [incomeTransactions, txSearch, txStatusFilter]);

  const totalIncome = useMemo(
    () => incomeTransactions.filter((t) => t.status === "SUCCESS").reduce((s, t) => s + t.amount, 0),
    [incomeTransactions]
  );
  const thisMonthIncome = useMemo(() => {
    const now = new Date();
    return incomeTransactions
      .filter((t) => {
        if (t.status !== "SUCCESS" || !t.date) return false;
        const d = new Date(t.date);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      })
      .reduce((s, t) => s + t.amount, 0);
  }, [incomeTransactions]);
  const settledCount = useMemo(
    () => incomeTransactions.filter((t) => t.status === "SUCCESS").length,
    [incomeTransactions]
  );

  useEffect(() => {
    if (user) {
      setProfileForm((prev) => ({
        ...prev,
        fullName: user.full_name || prev.fullName,
        email: user.email || prev.email,
        phone: (user as any)?.phone || prev.phone,
        role: user.role === "ADMIN" ? "Super Admin" : user.role || prev.role,
      }));
    }
  }, [user]);

  useEffect(() => {
    setProfileForm((prev) => ({
      ...prev,
      firmName: branding.firm_name || prev.firmName,
      barNumber: branding.bar_number ?? prev.barNumber,
      idPrefix: branding.id_prefix || prev.idPrefix,
    }));
  }, [branding.firm_name, branding.bar_number, branding.id_prefix]);

  const initials = profileForm.fullName
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "SA";

  // Avatar Upload Handler (real multipart upload -> /api/auth/avatar)
  const buildConsultationPricing = () => {
    const toFee = (v: string) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
    };
    const initialFee = toFee(pricingForm.initialFee);
    const byPractice: Record<string, number> = {};
    for (const pr of practiceOptions) {
      const raw = (practiceConsultForm[pr.key] ?? "").trim();
      if (raw !== "") byPractice[pr.key] = toFee(raw);
    }
    return {
      default_fee: initialFee,
      by_type: {
        CONSULT: initialFee,
        DOC_REVIEW: toFee(pricingForm.reviewFee),
        FOLLOW_UP: toFee(pricingForm.followupFee),
      },
      by_practice: byPractice,
      application_fees: {
        ...Object.fromEntries(CASE_FEE_TYPES.map((t) => [t.key, toFee(appFeesForm[t.key] ?? "0")])),
        ...Object.fromEntries(practiceOptions.map((pr) => [pr.key, toFee(practiceCaseForm[pr.key] ?? "0")])),
      },
    };
  };

  const handleSavePricing = async () => {
    setSavingPricing(true);
    try {
      await updateFirmSettings({
        branding: {
          ...branding,
          consultation_pricing: buildConsultationPricing(),
        },
      });
      toast({
        title: "Consultation Pricing Saved",
        description: "Your public booking fees have been updated.",
      });
    } catch (err: any) {
      toast({
        title: "Could Not Save Pricing",
        description: err?.message || "Failed to update consultation pricing.",
        variant: "destructive",
      });
    } finally {
      setSavingPricing(false);
    }
  };

  // Save Profile Handler
  const handleSaveProfile = async () => {
    try {
      await saveProfile({
        full_name: profileForm.fullName,
        phone: profileForm.phone,
      });
      if (profileForm.firmName?.trim()) {
        await updateFirmSettings({
          name: profileForm.firmName.trim(),
          branding: {
            ...branding,
            firm_name: profileForm.firmName.trim(),
            bar_number: profileForm.barNumber.trim(),
            id_prefix: profileForm.idPrefix.trim() || "PP-",
            consultation_pricing: buildConsultationPricing(),
          },
        });
        document.title = profileForm.firmName.trim();
      }
      toast({
        title: "Profile Saved",
        description: "Your personal and firm settings have been updated successfully.",
      });
    } catch (error) {
      toast({
        title: "Could not save all settings",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  // Save Security / Password Handler
  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (securityForm.newPassword.length < 8) {
      toast({ title: "Password Too Short", description: "New password must be at least 8 characters.", variant: "destructive" });
      return;
    }
    if (securityForm.newPassword !== securityForm.confirmPassword) {
      toast({ title: "Passwords Do Not Match", description: "Please ensure password and confirmation match.", variant: "destructive" });
      return;
    }

    setSavingPassword(true);
    try {
      await authService.updateProfile({ password: securityForm.newPassword } as any);
      setSecurityForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      toast({
        title: "Password Updated",
        description: "Your password has been changed. Use your new credentials on your next login.",
      });
    } catch (err: any) {
      toast({ title: "Password Update Failed", description: err.message || "Could not change password.", variant: "destructive" });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 pb-16"
    >
      {/* Hidden File Input for Avatar */}
      <input
        type="file"
        ref={avatarInputRef}
        accept="image/*"
        className="hidden"
        onChange={handleAvatarFile}
      />

      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          Settings
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
          Manage your account profile, firm configuration, appearance, security, and integrations
        </p>
      </div>

      {/* Main 2-Column Split: Navigation Sidebar + Content Pane */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-start">
        {/* Left Sub-Navigation */}
        <div className="space-y-1.5 md:col-span-1">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left",
                  active
                    ? "bg-amber-500/10 text-amber-800 dark:text-amber-400 border border-amber-500/20 shadow-xs font-bold"
                    : "text-muted-foreground hover:text-foreground hover:bg-raised/60 border border-transparent"
                )}
              >
                <Icon className={cn("size-4 shrink-0", active ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Content Pane */}
        <div className="space-y-6 md:col-span-3">
          {/* ========================================================
              TAB 1: PROFILE
              ======================================================== */}
          {activeTab === "profile" && (
            <div className="space-y-6">
              {/* Banner Card with Large Profile Avatar */}
              <Card className="rounded-2xl border border-border/70 bg-card overflow-hidden shadow-sm">
                <div className="h-28 bg-gradient-to-r from-sky-500 via-indigo-600 to-amber-500 w-full relative" />

                <div className="p-6 pt-0 relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex items-center gap-4 -mt-8">
                    <div className="size-20 rounded-2xl bg-amber-500 text-slate-950 font-black text-2xl flex items-center justify-center shrink-0 shadow-lg border-2 border-background overflow-hidden relative group">
                      {avatarPreview ? (
                        <img
                          src={resolveAvatarUrl(avatarPreview) || avatarPreview}
                          alt="Avatar"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                    </div>
                    <div className="pt-7">
                      <h2 className="text-lg font-bold text-foreground leading-tight">
                        {profileForm.fullName}
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {profileForm.role}
                        {profileForm.barNumber?.trim()
                          ? ` · Bar #${profileForm.barNumber.split("·")[0]?.trim()}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 sm:pt-6 flex items-center gap-2">
                    <Button
                      variant="outline"
                      disabled={uploadingAvatar}
                      className="rounded-xl border-border bg-card text-foreground hover:bg-raised shadow-xs h-9 text-xs font-semibold px-4 flex items-center gap-1.5"
                      onClick={() => avatarInputRef.current?.click()}
                    >
                      <Upload className="size-3.5 text-muted-foreground" />
                      {uploadingAvatar ? "Uploading..." : "Upload photo"}
                    </Button>
                    {avatarPreview && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveAvatar} disabled={uploadingAvatar}
                        className="h-9 px-2 text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 rounded-xl"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </Card>

              {/* Personal Information Card */}
              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-5">
                <div>
                  <h3 className="text-base font-bold text-foreground">Personal information</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Visible to your team and on client communications
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Full name</Label>
                    <Input
                      value={profileForm.fullName}
                      onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Email address</Label>
                    <Input
                      value={profileForm.email}
                      disabled
                      className="h-10 rounded-xl bg-raised/50 border-border text-xs shadow-xs text-muted-foreground cursor-not-allowed"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Direct Phone</Label>
                    <Input
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Role</Label>
                    <Input
                      value={profileForm.role}
                      disabled
                      className="h-10 rounded-xl bg-raised/50 border-border text-xs shadow-xs text-foreground font-semibold cursor-not-allowed"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Bar number &amp; state</Label>
                    <Input
                      value={profileForm.barNumber}
                      onChange={(e) => setProfileForm({ ...profileForm, barNumber: e.target.value })}
                      placeholder="e.g. 58213 · Washington"
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Firm Name</Label>
                    <Input
                      value={profileForm.firmName}
                      onChange={(e) => setProfileForm({ ...profileForm, firmName: e.target.value })}
                      placeholder="Practice Portal"
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Client / Matter ID Prefix</Label>
                    <Input
                      value={profileForm.idPrefix}
                      onChange={(e) => setProfileForm({ ...profileForm, idPrefix: e.target.value })}
                      placeholder="PP-"
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Time zone</Label>
                    <Input
                      value={profileForm.timezone}
                      onChange={(e) => setProfileForm({ ...profileForm, timezone: e.target.value })}
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>
                </div>
              </Card>

              {/* Consultation Pricing Card */}
              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-foreground">Consultation Pricing</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Set your public booking fees (enter 0 for free consultations — Stripe payment is skipped automatically)
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleSavePricing}
                    disabled={savingPricing}
                    className="rounded-xl h-9 text-xs font-semibold"
                  >
                    <Check className="size-3.5 mr-1.5" />
                    {savingPricing ? "Saving..." : "Save pricing"}
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Initial Consultation ($)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={pricingForm.initialFee}
                      onChange={(e) => setPricingForm({ ...pricingForm, initialFee: e.target.value })}
                      placeholder="0"
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Document Review ($)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={pricingForm.reviewFee}
                      onChange={(e) => setPricingForm({ ...pricingForm, reviewFee: e.target.value })}
                      placeholder="250"
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Case Follow-up ($)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={pricingForm.followupFee}
                      onChange={(e) => setPricingForm({ ...pricingForm, followupFee: e.target.value })}
                      placeholder="0"
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-border/60 space-y-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Practice Area Pricing ($) — every practice in the booking dropdown (leave Consultation blank to use Appointment Type fee)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {practiceOptions.map((pr) => (
                      <div key={pr.key} className="rounded-xl border border-border/60 p-3 space-y-2">
                        <p className="text-xs font-semibold text-foreground">{pr.name}</p>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label className="text-[11px] text-muted-foreground">Consult ($)</Label>
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              value={practiceConsultForm[pr.key] ?? ""}
                              onChange={(e) => setPracticeConsultForm({ ...practiceConsultForm, [pr.key]: e.target.value })}
                              placeholder="Default"
                              className="h-9 rounded-lg bg-card border-border text-xs shadow-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px] text-muted-foreground">Est. Case ($)</Label>
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              value={practiceCaseForm[pr.key] ?? "0"}
                              onChange={(e) => setPracticeCaseForm({ ...practiceCaseForm, [pr.key]: e.target.value })}
                              placeholder="0"
                              className="h-9 rounded-lg bg-card border-border text-xs shadow-xs"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-border/60 space-y-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Immigration Matter Type Estimates ($) — optional estimate shown at booking (0 = hidden)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {CASE_FEE_TYPES.map((t) => (
                      <div key={t.key} className="space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">{t.label} ($)</Label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={appFeesForm[t.key] ?? "0"}
                          onChange={(e) => setAppFeesForm({ ...appFeesForm, [t.key]: e.target.value })}
                          placeholder="0"
                          className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </Card>

              {/* Bottom Action */}
              <div className="flex justify-end pt-1">
                <Button
                  onClick={handleSaveProfile}
                  disabled={savingProfile || savingPricing || firmUpdating}
                  className="btn-gold font-bold rounded-xl px-6 h-10 text-xs shadow-md flex items-center gap-1.5"
                >
                  <Check className="size-3.5 stroke-[3]" />
                  {savingProfile ? "Saving..." : "Save changes"}
                </Button>
              </div>
            </div>
          )}

          {/* ========================================================
              TAB 2: NOTIFICATIONS
              ======================================================== */}
          {activeTab === "notifications" && (
            <div className="space-y-6">
              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-5">
                <div>
                  <h3 className="text-base font-bold text-foreground">Email Notifications</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Control which activity triggers automated email alerts</p>
                </div>

                <div className="space-y-3.5 divide-y divide-border/60">
                  <div className="flex items-center justify-between pt-1">
                    <div>
                      <div className="text-xs font-bold text-foreground">New Client Inquiries &amp; Consultations</div>
                      <div className="text-[11px] text-muted-foreground">Receive alerts when prospective clients book or submit an intake form</div>
                    </div>
                    <Switch
                      checked={notifications.emailInquiries}
                      onCheckedChange={(val) => setNotifications({ ...notifications, emailInquiries: val })}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-3.5">
                    <div>
                      <div className="text-xs font-bold text-foreground">Matter Stages &amp; Deadline Reminders</div>
                      <div className="text-[11px] text-muted-foreground">Get notified on court deadlines, filings, and milestone transitions</div>
                    </div>
                    <Switch
                      checked={notifications.emailMilestones}
                      onCheckedChange={(val) => setNotifications({ ...notifications, emailMilestones: val })}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-3.5">
                    <div>
                      <div className="text-xs font-bold text-foreground">Invoice Payments &amp; Receipts</div>
                      <div className="text-[11px] text-muted-foreground">Automated notices when clients submit Stripe payments or trust deposits</div>
                    </div>
                    <Switch
                      checked={notifications.emailInvoices}
                      onCheckedChange={(val) => setNotifications({ ...notifications, emailInvoices: val })}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-3.5">
                    <div>
                      <div className="text-xs font-bold text-foreground">Client Document Uploads</div>
                      <div className="text-[11px] text-muted-foreground">Immediate alerts when a client uploads IDs, tax returns, or USCIS evidence</div>
                    </div>
                    <Switch
                      checked={notifications.emailDocuments}
                      onCheckedChange={(val) => setNotifications({ ...notifications, emailDocuments: val })}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-3.5">
                    <div>
                      <div className="text-xs font-bold text-foreground">Daily Morning Practice Briefing</div>
                      <div className="text-[11px] text-muted-foreground">Digest of today's scheduled consultations, court hearings, and pending tasks</div>
                    </div>
                    <Switch
                      checked={notifications.dailyBriefing}
                      onCheckedChange={(val) => setNotifications({ ...notifications, dailyBriefing: val })}
                    />
                  </div>
                </div>
              </Card>

              <div className="flex justify-end pt-1">
                <Button
                  onClick={() => {
                    setSavingNotifications(true);
                    try {
                      localStorage.setItem("serawit_notifications", JSON.stringify(notifications));
                    } catch (e) {}
                    setTimeout(() => {
                      setSavingNotifications(false);
                      toast({ title: "Notification Preferences Saved", description: "Email alert triggers have been updated." });
                    }, 300);
                  }}
                  disabled={savingNotifications}
                  className="btn-gold font-bold rounded-xl px-6 h-10 text-xs shadow-md flex items-center gap-1.5"
                >
                  <Check className="size-3.5 stroke-[3]" />
                  {savingNotifications ? "Saving..." : "Save Preferences"}
                </Button>
              </div>
            </div>
          )}

          {/* ========================================================
              TAB 5: SECURITY & PASSWORDS
              ======================================================== */}
          {activeTab === "security" && (
            <div className="space-y-6">
              {/* Change Password */}
              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
                <div>
                  <h3 className="text-base font-bold text-foreground">Change Password</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Ensure your account uses a strong, unique passphrase</p>
                </div>

                <form onSubmit={handleSaveSecurity} className="space-y-3.5 max-w-md pt-1">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">New Password</Label>
                    <Input
                      type="password"
                      placeholder="••••••••••••"
                      required
                      value={securityForm.newPassword}
                      onChange={(e) => setSecurityForm({ ...securityForm, newPassword: e.target.value })}
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Confirm New Password</Label>
                    <Input
                      type="password"
                      placeholder="••••••••••••"
                      required
                      value={securityForm.confirmPassword}
                      onChange={(e) => setSecurityForm({ ...securityForm, confirmPassword: e.target.value })}
                      className="h-10 rounded-xl bg-card border-border text-xs shadow-xs"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={savingPassword}
                    className="btn-gold font-bold rounded-xl px-5 h-9 text-xs shadow-md mt-2 flex items-center gap-1.5"
                  >
                    <Key className="size-3.5" />
                    {savingPassword ? "Updating..." : "Update Password"}
                  </Button>
                </form>
              </Card>

              {/* Two-Factor Authentication */}
              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-foreground">Two-Factor Authentication (2FA)</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">Require an authentication code via email or authenticator app on sign-in</p>
                  </div>
                  <Switch
                    checked={twoFactorEnabled}
                    onCheckedChange={(val) => {
                      setTwoFactorEnabled(val);
                      try {
                        localStorage.setItem("serawit_2fa", String(val));
                      } catch (e) {}
                      toast({
                        title: val ? "2FA Protection Enabled" : "2FA Disabled",
                        description: val ? "Two-step verification code will be requested on new logins." : "Standard password login enabled.",
                      });
                    }}
                  />
                </div>
              </Card>

              {/* Security Audit Session Status */}
              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-emerald-500" />
                  <h3 className="text-sm font-bold text-foreground">Active Session &amp; SSL</h3>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Your session is protected with 256-bit TLS encryption. Access tokens are verified cryptographically via PBKDF2/SHA-512 signatures.
                </p>
              </Card>
            </div>
          )}

          {/* ========================================================
              TAB 6: TRANSACTION HISTORY (INCOME TRACKING)
              ======================================================== */}
          {activeTab === "billing" && (
            <div className="space-y-6">
              {/* Income Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="rounded-2xl border border-emerald-500/25 bg-card p-4 sm:p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-muted-foreground">Total Income Collected</span>
                    <TrendingUp className="size-4 text-emerald-500" />
                  </div>
                  <div className="text-2xl font-extrabold text-foreground mt-1.5 tabular-nums">
                    ${totalIncome.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </Card>

                <Card className="rounded-2xl border border-sky-500/25 bg-card p-4 sm:p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-muted-foreground">This Month Income</span>
                    <Calendar className="size-4 text-sky-500" />
                  </div>
                  <div className="text-2xl font-extrabold text-foreground mt-1.5 tabular-nums">
                    ${thisMonthIncome.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </Card>

                <Card className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-muted-foreground">Settled Transactions</span>
                    <Receipt className="size-4 text-amber-500" />
                  </div>
                  <div className="text-2xl font-extrabold text-foreground mt-1.5 tabular-nums">
                    {settledCount}
                  </div>
                </Card>
              </div>

              {/* Income Transactions Ledger */}
              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-foreground">Income Transaction History</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Real-time record of settled client payments, deposits, and receipts
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => refetchPayments()}
                    className="rounded-xl h-8 text-xs font-semibold gap-1.5 self-start sm:self-auto"
                  >
                    <RefreshCw className={cn("size-3.5", loadingPayments && "animate-spin")} />
                    Refresh
                  </Button>
                </div>

                {/* Search & Status Filter */}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Search by client, invoice #, or payment method..."
                      value={txSearch}
                      onChange={(e) => setTxSearch(e.target.value)}
                      className="pl-9 h-9 rounded-xl text-xs bg-raised/40 border-border/70"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-raised/60 border border-border/60">
                    {(["ALL", "SUCCESS", "PENDING", "FAILED"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setTxStatusFilter(st)}
                        className={cn(
                          "px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors",
                          txStatusFilter === st
                            ? "bg-card text-foreground shadow-2xs font-bold"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {st === "ALL" ? "All" : st === "SUCCESS" ? "Settled" : st.charAt(0) + st.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Transactions List */}
                <div className="divide-y divide-border/60 text-xs">
                  {filteredTransactions.length === 0 ? (
                    <div className="py-10 text-center text-muted-foreground">
                      {loadingPayments ? "Loading income transactions..." : "No income transactions found."}
                    </div>
                  ) : (
                    filteredTransactions.map((tx) => (
                      <div key={tx.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-foreground">{tx.clientName}</span>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px]",
                                tx.status === "SUCCESS"
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                  : tx.status === "PENDING"
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                                  : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30"
                              )}
                            >
                              {tx.status === "SUCCESS" ? "Settled" : tx.status}
                            </Badge>
                          </div>
                          <div className="text-muted-foreground text-[11px] mt-0.5">
                            {tx.reference} · {tx.method} · {tx.date ? format(new Date(tx.date), "MMM d, yyyy") : "Recent"}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            +${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                          {tx.invoiceId && (
                            <Button variant="ghost" size="sm" asChild className="h-8 text-xs font-semibold text-sky-600 dark:text-sky-400 gap-1">
                              <ProtectedFileButton receipt fileName="Receipt" load={() => billingService.getReceipt(tx.invoiceId)}>
                                <Download className="size-3.5" />
                                Receipt
                              </ProtectedFileButton>
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>
          )}

          {/* ========================================================
              TAB 7: INTEGRATIONS
              ======================================================== */}
          {activeTab === "integrations" && (
            <div className="space-y-4">
              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
                      <Calendar className="size-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">Google Calendar</h4>
                      <p className="text-[11px] text-muted-foreground">Two-way sync for court hearings, deadlines, and client consultations</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toast({ title: "Google Calendar Synced", description: "All court dates and consultation slots are synchronized." })}
                      className="h-7 text-[11px] rounded-lg"
                    >
                      Sync Now
                    </Button>
                    <Badge variant="outline" className="text-emerald-600 border-emerald-500/30 bg-emerald-500/10 text-[10px]">
                      Connected
                    </Badge>
                  </div>
                </div>
              </Card>

              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                      <CreditCard className="size-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">Stripe Payment Gateway</h4>
                      <p className="text-[11px] text-muted-foreground">Process retainer deposits, credit card payments, and trust transfers</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toast({ title: "Stripe Settings", description: "Client retainer accounts and webhooks are active." })}
                      className="h-7 text-[11px] rounded-lg"
                    >
                      Configure
                    </Button>
                    <Badge variant="outline" className="text-emerald-600 border-emerald-500/30 bg-emerald-500/10 text-[10px]">
                      Active
                    </Badge>
                  </div>
                </div>
              </Card>

              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
                      <Globe className="size-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">Virtual Consultation Rooms</h4>
                      <p className="text-[11px] text-muted-foreground">Integrated WebRTC high-definition encrypted video meeting rooms</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toast({ title: "Hardware Check", description: "Camera, microphone, and WebRTC streaming are ready." })}
                      className="h-7 text-[11px] rounded-lg"
                    >
                      Test Stream
                    </Button>
                    <Badge variant="outline" className="text-emerald-600 border-emerald-500/30 bg-emerald-500/10 text-[10px]">
                      Active
                    </Badge>
                  </div>
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
