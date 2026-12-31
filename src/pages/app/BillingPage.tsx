import { ProtectedFileButton } from "@/features/files/ProtectedFileButton";
import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  DollarSign, Search, Filter, MoreHorizontal, Calendar,
  Plus, Eye, Send, CreditCard, TrendingUp, FileText, AlertCircle,
  CalendarClock, Pause, XCircle, PlayCircle, RefreshCw, Users, Mail
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useInvoices, useCreateInvoice, useClients, useMatters } from "@/hooks/useStaffData";
import { usePaymentPlans, useUpdatePaymentPlan, usePaymentReminders, useSendReminder, useProcessDueInvoices, useRequestInvoicePayment, useInvoiceCronStatus, useBillingStats } from "@/hooks/useBilling";
import { PaymentPlanDialog } from "@/components/billing/PaymentPlanDialog";
import { InvoiceReview } from "@/components/billing/InvoiceReview";
import { useAuth } from "@/hooks/useAuth";
import { format } from "date-fns";
import { AnimatedCounter } from "@/components/ui/AnimatedCounter";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { httpClient, billingService } from "@/services";
import type { Invoice } from "@/services/billingService";
import { DataTablePagination } from "@/components/shared";
import { useSuiteConfiguration } from "@/hooks/useSuiteData";
import { getEnabledPracticeAreas } from "@/components/layout/staff-nav-config";
import { matterBelongsToPractice, normalizePracticeKey, type CanonicalPracticeKey } from "@/lib/practiceRegistry";

const isInvoiceOverdue = (inv: any) =>
  inv.status !== "PAID" &&
  inv.status !== "VOID" &&
  (inv.status === "OVERDUE" || Boolean(inv.due_date && new Date(inv.due_date).getTime() < Date.now()));

const statusColors: Record<string, string> = {
  DUE: "bg-warning/10 text-warning border-warning/20",
  PAID: "bg-success/10 text-success border-success/20",
  OVERDUE: "bg-destructive/10 text-destructive border-destructive/20",
  VOID: "bg-muted/50 text-muted-foreground border-muted",
};

const planStatusColors: Record<string, string> = {
  active: "bg-success/10 text-success border-success/20",
  paused: "bg-warning/10 text-warning border-warning/20",
  completed: "bg-muted/50 text-muted-foreground border-muted",
  cancelled: "bg-destructive/10 text-destructive border-destructive/20",
};

function canRequestPayment(invoice: Invoice) {
  return ['DUE', 'OVERDUE'].includes(invoice.status) && invoice.remaining_cents > 0 &&
    (!invoice.hosted_state || invoice.hosted_state === 'ISSUED');
}

const BillingPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: invoices, isLoading } = useInvoices();
  const { data: clients } = useClients();
  const { data: matters } = useMatters();
  const clientNames = useMemo(() => new Map(clients?.map(client => [client.id, client.full_name])), [clients]);
  const matterTitles = useMemo(() => new Map(matters?.map(matter => [matter.id, matter.title])), [matters]);
  const { data: plans } = usePaymentPlans();
  const { data: reminders } = usePaymentReminders();
  const { data: stats } = useBillingStats();
  const createInvoice = useCreateInvoice();
  const updatePlan = useUpdatePaymentPlan();
  const sendReminder = useSendReminder();
  const processDueInvoices = useProcessDueInvoices();
  const requestPayment = useRequestInvoicePayment();
  const { data: cronStatus } = useInvoiceCronStatus();
  const [requestingId, setRequestingId] = useState<string | null>(null);
  const [issuing, setIssuing] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const issueHosted = async (id: string, action: 'draft' | 'publish') => {
    const prompt = action === 'draft'
      ? 'Use a Stripe-hosted invoice for this balance? This locks the amount and disables standalone Checkout.'
      : 'Finalize the TEST invoice and publish it in the client portal? No email will be sent.';
    if (issuing || !window.confirm(prompt)) return;
    setIssuing(true);
    try {
      const result = await billingService.hostedInvoice(id, action);
      toast({title: result.state === 'ISSUED' ? 'Published in the client portal' : 'Stripe draft created'});
    } catch (err) {
      toast({title: 'Stripe invoice unavailable', description: err instanceof Error ? err.message : 'Try again.', variant: 'destructive'});
    } finally {
      await Promise.all(['invoices','client-invoices'].map(key=>queryClient.invalidateQueries({queryKey:[key]})));
      setIssuing(false);
    }
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [practiceChartFilter, setPracticeChartFilter] = useState<string>("all");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const { data: suiteConfig } = useSuiteConfiguration();
  const enabledPractices = useMemo(
    () => getEnabledPracticeAreas(suiteConfig?.areas ?? []),
    [suiteConfig?.areas]
  );

  const matterById = useMemo(() => {
    const map = new Map<string, any>();
    (matters || []).forEach((m: any) => map.set(m.id, m));
    return map;
  }, [matters]);

  const revenueByMonth = useMemo(() => {
    const now = new Date();
    const buckets: { key: string; month: string; billed: number; collected: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const month = d.toLocaleDateString("en-US", { month: "short" });
      buckets.push({ key, month, billed: 0, collected: 0 });
    }
    const bucketMap = new Map(buckets.map((b) => [b.key, b]));

    for (const inv of invoices || []) {
      if (inv.status === "VOID") continue;
      const matter = inv.matter || matterById.get(inv.matter_id);
      if (practiceChartFilter !== "all") {
        if (!matter || !matterBelongsToPractice(matter, normalizePracticeKey(practiceChartFilter) as CanonicalPracticeKey)) {
          continue;
        }
      }

      const amt = Number(inv.amount || 0);
      if (inv.created_at) {
        const cd = new Date(inv.created_at);
        const cKey = `${cd.getFullYear()}-${String(cd.getMonth() + 1).padStart(2, "0")}`;
        const cb = bucketMap.get(cKey);
        if (cb) cb.billed += amt;
      }
      if (inv.status === "PAID") {
        const pd = new Date(inv.paid_at || inv.created_at || Date.now());
        const pKey = `${pd.getFullYear()}-${String(pd.getMonth() + 1).padStart(2, "0")}`;
        const pb = bucketMap.get(pKey);
        if (pb) pb.collected += amt;
      }
    }

    const maxVal = Math.max(1, ...buckets.map((b) => Math.max(b.billed, b.collected)));
    return buckets.map((b) => ({
      ...b,
      billedPct: b.billed > 0 ? Math.max(6, Math.round((b.billed / maxVal) * 100)) : 0,
      collectedPct: b.collected > 0 ? Math.max(6, Math.round((b.collected / maxVal) * 100)) : 0,
    }));
  }, [invoices, matterById, practiceChartFilter]);

  const receivablesAging = useMemo(() => {
    const nowMs = Date.now();
    const aging = { current: 0, days1to30: 0, days31to60: 0, days60plus: 0 };
    for (const inv of invoices || []) {
      if (inv.status === "PAID" || inv.status === "VOID") continue;
      const amt = Number(inv.amount || 0);
      const refDate = inv.due_date || inv.created_at;
      if (!refDate) {
        aging.current += amt;
        continue;
      }
      const daysPastDue = Math.floor((nowMs - new Date(refDate).getTime()) / 86400000);
      if (daysPastDue <= 0) aging.current += amt;
      else if (daysPastDue <= 30) aging.days1to30 += amt;
      else if (daysPastDue <= 60) aging.days31to60 += amt;
      else aging.days60plus += amt;
    }
    return aging;
  }, [invoices]);
  const [planDialogOpen, setPlanDialogOpen] = useState(false);
  const [viewInvoiceId, setViewInvoiceId] = useState<string | null>(null);
  const viewInvoice = invoices?.find(invoice => invoice.id === viewInvoiceId);
  const [paymentInvoice, setPaymentInvoice] = useState<any>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);

  const handleRecordPayment = async () => {
    if (!paymentInvoice || !paymentAmount) return;
    setIsRecordingPayment(true);
    try {
      await httpClient.post('/payments', {
        invoice_id: paymentInvoice.id,
        amount: parseFloat(paymentAmount),
        payment_method: paymentMethod,
        status: 'SUCCESS',
      });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["billing-stats"] });
      setPaymentInvoice(null);
      setPaymentAmount("");
      toast({ title: "Payment recorded successfully", description: `Recorded $${paymentAmount} payment.` });
    } catch (err: any) {
      toast({ title: "Payment recording failed", description: err.message, variant: "destructive" });
    } finally {
      setIsRecordingPayment(false);
    }
  };

  const handleSendReminder = async (invoice: any) => {
    try {
      await sendReminder.mutateAsync({
        invoice_id: invoice.id,
        client_id: invoice.client_id,
        channel: 'email',
        reminder_type: 'DUE_DATE_EMAIL',
      });
    } catch (err: any) {
      toast({ title: "Failed to dispatch reminder", description: err.message, variant: "destructive" });
    }
  };
  const handleRequestPayment = async (invoice: any) => {
    setRequestingId(invoice.id);
    try {
      await requestPayment.mutateAsync(invoice.id);
    } finally {
      setRequestingId(null);
    }
  };

  const [newInvoice, setNewInvoice] = useState({
    client_id: "", matter_id: "", amount: "", due_date: "",
    send_email: true,
    line_items: [] as { description: string; amount: number }[],
  });
  const [lineItemDesc, setLineItemDesc] = useState("");
  const [lineItemAmount, setLineItemAmount] = useState("");

  const [invoicePage, setInvoicePage] = useState(1);
  const [invoicePageSize, setInvoicePageSize] = useState(10);

  useEffect(() => {
    setInvoicePage(1);
  }, [searchQuery, statusFilter]);

  const allFormattedInvoices = useMemo(() => {
    if (invoices && invoices.length > 0) {
      return invoices
        .filter((inv) => {
          const clientName = inv.client?.full_name || clientNames.get(inv.client_id) || "";
          const invNum = inv.invoice_number || inv.id || "";
          const matchesSearch =
            clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
            invNum.toLowerCase().includes(searchQuery.toLowerCase()) ||
            inv.stripe_invoice_id?.toLowerCase().includes(searchQuery.toLowerCase());
          const matchesStatus = statusFilter === "REVIEW"
            ? inv.hosted_state === "REVIEW"
            : statusFilter === "all" || inv.status === statusFilter;
          return matchesSearch && matchesStatus;
        })
        .map((inv) => {
          const isPaid = inv.status === "PAID";
          const underReview = inv.hosted_state === "REVIEW";
          const isOverdue = isInvoiceOverdue(inv);
          return {
            id: inv.id,
            raw: inv,
            code: inv.invoice_number || `INV-${String(inv.id).slice(0, 4)}`,
            client: inv.client?.full_name || clientNames.get(inv.client_id) || "Client",
            matter: inv.matter?.title || matterTitles.get(inv.matter_id) || "General Matter",
            amount: `$${Number(inv.amount || 0).toLocaleString()}`,
            due: inv.due_date ? format(new Date(inv.due_date), "MMM d") : "Upon receipt",
            status: underReview ? (isPaid ? "Paid · Under review" : "Under review")
              : isPaid ? "Paid" : inv.hosted_state ? "Stripe · " + inv.hosted_state : isOverdue ? "Overdue" : "Sent",
            statusClass: underReview
              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
              : isPaid
              ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
              : isOverdue
              ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
              : "bg-sky-500/15 text-sky-400 border-sky-500/30",
            statusDot: underReview ? "bg-amber-500" : isPaid ? "bg-emerald-400" : isOverdue ? "bg-rose-400" : "bg-sky-400",
          };
        });
    }
    return [];
  }, [invoices, searchQuery, statusFilter, clientNames, matterTitles]);

  const paginatedInvoices = useMemo(() => {
    const start = (invoicePage - 1) * invoicePageSize;
    return allFormattedInvoices.slice(start, start + invoicePageSize);
  }, [allFormattedInvoices, invoicePage, invoicePageSize]);

  const addLineItem = () => {
    if (!lineItemDesc || !lineItemAmount) return;
    setNewInvoice({
      ...newInvoice,
      line_items: [...newInvoice.line_items, { description: lineItemDesc, amount: parseFloat(lineItemAmount) }],
    });
    setLineItemDesc(""); setLineItemAmount("");
  };

  const calculateTotal = () => newInvoice.line_items.reduce((s, i) => s + i.amount, 0);

  const handleCreateInvoice = async () => {
    await createInvoice.mutateAsync({
      client_id: newInvoice.client_id,
      matter_id: newInvoice.matter_id || null,
      amount: calculateTotal(),
      due_date: newInvoice.due_date || null,
      line_items: newInvoice.line_items,
      send_email: newInvoice.send_email,
    } as any);
    setIsCreateDialogOpen(false);
    setNewInvoice({ client_id: "", matter_id: "", amount: "", due_date: "", send_email: true, line_items: [] });
  };

  const allReminders = (reminders || []).slice(0, 50);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header matching Proposal Page 32 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-[#10b981] to-[#059669] text-white flex items-center justify-center shadow-sm shrink-0">
            <DollarSign className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">Billing &amp; Collections</h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">Invoices, payment plans, trust balances and reminders</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            className="rounded-xl border-border bg-card text-foreground hover:bg-raised shadow-xs h-9 text-xs font-semibold px-3.5 flex items-center gap-1.5"
            onClick={() => setPlanDialogOpen(true)}
          >
            <CalendarClock className="h-3.5 w-3.5 text-muted-foreground" />
            New Payment Plan
          </Button>

          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button className="btn-gold font-bold rounded-xl px-4 h-9 text-sm shadow-md flex items-center gap-1.5">
                <Plus className="h-4 w-4 stroke-[2.5]" />
                Create Invoice
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader><DialogTitle>Create New Invoice</DialogTitle></DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Client *</Label>
                  <Select
                    value={newInvoice.client_id}
                    onValueChange={(v) => setNewInvoice({ ...newInvoice, client_id: v, matter_id: "" })}
                  >
                    <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
                    <SelectContent>{clients?.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.full_name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Matter</Label>
                  <Select value={newInvoice.matter_id} onValueChange={(v) => setNewInvoice({...newInvoice, matter_id: v})}>
                    <SelectTrigger><SelectValue placeholder={newInvoice.client_id ? "Select client's matter (optional)" : "Select a client first"} /></SelectTrigger>
                    <SelectContent>
                      {(matters || [])
                        .filter((m: any) => !newInvoice.client_id || m.client_id === newInvoice.client_id || m.client?.id === newInvoice.client_id)
                        .map((m: any) => (
                          <SelectItem key={m.id} value={m.id}>{m.title}</SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Due Date</Label>
                  <Input type="date" value={newInvoice.due_date} onChange={(e) => setNewInvoice({...newInvoice, due_date: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label>Line Items</Label>
                  {newInvoice.line_items.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center p-2 bg-muted/50 rounded-lg">
                      <span className="text-sm">{item.description}</span>
                      <span className="font-medium">${item.amount.toFixed(2)}</span>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <Input placeholder="Description" value={lineItemDesc} onChange={(e) => setLineItemDesc(e.target.value)} className="flex-1" />
                    <Input type="number" placeholder="Amount" value={lineItemAmount} onChange={(e) => setLineItemAmount(e.target.value)} className="w-24" />
                    <Button type="button" variant="outline" onClick={addLineItem}>Add</Button>
                  </div>
                </div>
                <div className="border-t pt-4 flex justify-between items-center text-lg font-bold">
                  <span>Total:</span><span>${calculateTotal().toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3 bg-muted/30">
                  <div>
                    <p className="text-sm font-medium">Send payment request via email</p>
                    <p className="text-xs text-muted-foreground">Automatically email this invoice to the client on creation</p>
                  </div>
                  <Switch
                    checked={newInvoice.send_email}
                    onCheckedChange={(v) => setNewInvoice({ ...newInvoice, send_email: v })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={handleCreateInvoice} className="btn-gold" disabled={createInvoice.isPending || !newInvoice.client_id || newInvoice.line_items.length === 0}>
                  {createInvoice.isPending ? "Creating..." : newInvoice.send_email ? "Create & Email Invoice" : "Create Invoice"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 4 Vivid KPI Cards for Billing (Proposal Page 32) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border border-emerald-500/25 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-emerald-400" />
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 shrink-0 border border-emerald-500/30">
              <TrendingUp className="h-5 w-5 stroke-[2.3]" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <p className="text-2xl font-extrabold tracking-tight text-foreground">
                  ${(invoices?.filter((i: any) => i.status === "PAID").reduce((sum: number, i: any) => sum + Number(i.amount || 0), 0) ?? 0).toLocaleString()}
                </p>
                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.2 rounded-sm">Paid</span>
              </div>
              <p className="text-xs font-semibold text-muted-foreground mt-0.5">Collected revenue</p>
              <p className="text-[11px] text-muted-foreground/70">{invoices?.filter((i: any) => i.status === "PAID").length ?? 0} invoices settled</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-amber-500/25 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 to-amber-400" />
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 shrink-0 border border-amber-500/30">
              <DollarSign className="h-5 w-5 stroke-[2.3]" />
            </div>
            <div>
              <p className="text-2xl font-extrabold tracking-tight text-foreground">
                ${(invoices?.filter((i: any) => i.status !== "PAID" && i.status !== "VOID").reduce((sum: number, i: any) => sum + Number(i.amount || 0), 0) ?? 0).toLocaleString()}
              </p>
              <p className="text-xs font-semibold text-muted-foreground mt-0.5">Outstanding</p>
              <p className="text-[11px] text-muted-foreground/70">{invoices?.filter((i: any) => i.status !== "PAID" && i.status !== "VOID").length ?? 0} unpaid invoices (incl. overdue)</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-rose-500/25 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 to-rose-400" />
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-400 shrink-0 border border-rose-500/30">
              <AlertCircle className="h-5 w-5 stroke-[2.3]" />
            </div>
            <div>
              <p className="text-2xl font-extrabold tracking-tight text-foreground">
                ${(invoices?.filter(isInvoiceOverdue).reduce((sum: number, i: any) => sum + Number(i.amount || 0), 0) ?? 0).toLocaleString()}
              </p>
              <p className="text-xs font-semibold text-muted-foreground mt-0.5">Overdue</p>
              <p className="text-[11px] text-muted-foreground/70">{invoices?.filter(isInvoiceOverdue).length ?? 0} invoices past due</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-sky-500/25 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-sky-500 to-indigo-500" />
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-400 shrink-0 border border-sky-500/30">
              <CalendarClock className="h-5 w-5 stroke-[2.3]" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <p className="text-2xl font-extrabold tracking-tight text-foreground">{plans?.length ?? 0}</p>
                <span className="text-[10px] font-bold text-sky-400 bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.2 rounded-sm">Active</span>
              </div>
              <p className="text-xs font-semibold text-muted-foreground mt-0.5">Active payment plans</p>
              <p className="text-[11px] text-muted-foreground/70">Scheduled installment plans</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Middle Row: Revenue by practice + Receivables aging */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Revenue by practice */}
        <Card className="lg:col-span-2 border border-border/80 shadow-xs bg-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-base text-foreground">Revenue by practice</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Billed vs collected, last 6 months</p>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-raised/70 border border-border/70 text-xs">
              {[
                { id: "all", label: "All" },
                ...enabledPractices.map((p) => ({ id: p.key, label: p.title })),
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setPracticeChartFilter(tab.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg transition-colors",
                    practiceChartFilter === tab.id
                      ? "font-bold bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-44 w-full flex items-end justify-between gap-3 pt-6 pb-2 px-2 border-b border-border/50">
            {revenueByMonth.map((m) => (
              <div key={m.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <div className="w-full max-w-[36px] flex items-end justify-center gap-1.5 h-full">
                  <div
                    className="w-3.5 bg-indigo-500/40 border border-indigo-500/60 rounded-t-sm transition-all"
                    style={{ height: `${m.billedPct}%` }}
                    title={`Billed: $${m.billed.toLocaleString()}`}
                  />
                  <div
                    className="w-3.5 bg-emerald-500 border border-emerald-400 rounded-t-sm shadow-xs transition-all"
                    style={{ height: `${m.collectedPct}%` }}
                    title={`Collected: $${m.collected.toLocaleString()}`}
                  />
                </div>
                <span className="text-[11px] font-medium text-muted-foreground">{m.month}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-center gap-6 mt-3 text-xs">
            <div className="flex items-center gap-2">
              <div className="size-2.5 rounded-sm bg-indigo-500/40 border border-indigo-500/60" />
              <span className="text-muted-foreground">Billed</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="size-2.5 rounded-sm bg-emerald-500 border border-emerald-400" />
              <span className="text-muted-foreground">Collected</span>
            </div>
          </div>
        </Card>

        {/* Receivables aging */}
        <Card className="border border-border/80 shadow-xs bg-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-base text-foreground">Receivables aging</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Unpaid balance by age</p>

            <div className="space-y-3 mt-4">
              <div className="flex items-center justify-between text-xs py-1.5 border-b border-border/40">
                <span className="text-muted-foreground font-medium">Current</span>
                <span className="font-mono font-bold text-foreground">${Math.round(receivablesAging.current).toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between text-xs py-1.5 border-b border-border/40">
                <span className="text-muted-foreground font-medium">1–30 days</span>
                <span className="font-mono font-bold text-foreground">${Math.round(receivablesAging.days1to30).toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between text-xs py-1.5 border-b border-border/40">
                <span className={cn("font-medium", receivablesAging.days31to60 > 0 ? "text-rose-400 font-semibold" : "text-muted-foreground")}>31–60 days</span>
                <span className={cn("font-mono font-bold", receivablesAging.days31to60 > 0 ? "text-rose-400" : "text-foreground")}>${Math.round(receivablesAging.days31to60).toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between text-xs py-1.5 border-b border-border/40">
                <span className={cn("font-medium", receivablesAging.days60plus > 0 ? "text-rose-500 font-semibold" : "text-muted-foreground")}>60+ days</span>
                <span className={cn("font-mono font-bold", receivablesAging.days60plus > 0 ? "text-rose-500" : "text-foreground")}>${Math.round(receivablesAging.days60plus).toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-border/60 flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">Trust (IOLTA) balance</span>
            <span className="text-base font-extrabold text-foreground font-mono">
              ${(clients || []).reduce((sum: number, c: any) => sum + Number(c.trust_balance || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </Card>
      </div>

      <Tabs defaultValue="invoices" className="space-y-4">
        <TabsList className="bg-card border border-border/70 p-1 rounded-xl">
          <TabsTrigger value="invoices" className="rounded-lg text-xs font-semibold">Invoices</TabsTrigger>
          <TabsTrigger value="plans" className="rounded-lg text-xs font-semibold">Payment Plans</TabsTrigger>
          <TabsTrigger value="reminders" className="rounded-lg text-xs font-semibold">Reminders</TabsTrigger>
        </TabsList>

        {/* INVOICES TAB */}
        <TabsContent value="invoices" className="space-y-4">
          <Card className="border-0 shadow-lg bg-card/80 backdrop-blur">
            <CardContent className="p-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Search by client, invoice or Stripe ID" className="pl-10" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-full sm:w-[180px]"><Filter className="h-4 w-4 mr-2" /><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="REVIEW">Under review</SelectItem>
                    <SelectItem value="DUE">Due</SelectItem>
                    <SelectItem value="PENDING">Pending</SelectItem>
                    <SelectItem value="PAID">Paid</SelectItem>
                    <SelectItem value="OVERDUE">Overdue</SelectItem>
                    <SelectItem value="VOID">Void</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card className="border border-border/80 shadow-sm bg-card rounded-2xl overflow-hidden">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-b border-border/70 bg-raised/30 hover:bg-transparent">
                      <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 pl-6">INVOICE</TableHead>
                      <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">CLIENT</TableHead>
                      <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">MATTER</TableHead>
                      <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">AMOUNT</TableHead>
                      <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">DUE</TableHead>
                      <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">STATUS</TableHead>
                      <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 pr-6 text-right">ACTIONS</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedInvoices.map((row) => (
                      <TableRow key={row.id} className="border-b border-border/50 hover:bg-raised/40 transition-colors">
                        <TableCell className="py-3.5 pl-6">
                          <div className="flex items-center gap-2.5">
                            <div className="size-8 rounded-lg bg-raised/70 border border-border/80 flex items-center justify-center text-foreground font-mono font-bold text-xs">
                              <FileText className="size-4 text-muted-foreground" />
                            </div>
                            <span className="font-mono font-bold text-xs text-foreground">
                              {row.code}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="py-3.5 text-xs font-semibold text-foreground">
                          {row.client}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "py-3.5 text-xs",
                            row.raw?.matter_id ? "text-amber-500 hover:underline cursor-pointer" : "text-muted-foreground"
                          )}
                          onClick={() => {
                            if (row.raw?.matter_id) navigate(`/app/matters/${row.raw.matter_id}`);
                          }}
                        >
                          {row.matter}
                        </TableCell>
                        <TableCell className="py-3.5">
                          <span className="font-mono font-bold text-sm text-foreground">
                            {row.amount}
                          </span>
                        </TableCell>
                        <TableCell className="py-3.5 text-xs font-medium text-muted-foreground">
                          {row.due}
                        </TableCell>
                        <TableCell className="py-3.5">
                          <span className={cn("inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs", row.statusClass)}>
                            <span className={cn("size-1.5 rounded-full", row.statusDot)} />
                            {row.status}
                          </span>
                        </TableCell>
                        <TableCell className="py-3.5 pr-6 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-raised">
                                <MoreHorizontal className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setViewInvoiceId(row.id)}>
                                <Eye className="h-4 w-4 mr-2" />View Details
                              </DropdownMenuItem>
                              {row.raw?.hosted_available && row.raw.client_id && row.raw.currency?.toLowerCase() === 'usd' &&
                                row.raw.remaining_cents > 0 && !row.raw.stripe_checkout_session_id &&
                                (!row.raw.hosted_state || ['PREPARING','DRAFT'].includes(row.raw.hosted_state)) && (
                                <DropdownMenuItem disabled={issuing}
                                  onClick={() => void issueHosted(row.id, row.raw.hosted_state === 'DRAFT' ? 'publish' : 'draft')}>
                                  {row.raw.hosted_state === 'DRAFT' ? 'Publish Stripe invoice'
                                    : row.raw.hosted_state === 'PREPARING' ? 'Resume Stripe draft' : 'Create Stripe draft (TEST)'}
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                disabled={!canRequestPayment(row.raw)}
                                onClick={() => handleSendReminder(row.raw)}
                              >
                                <Send className="h-4 w-4 mr-2" />Send Due Reminder
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <DataTablePagination
                currentPage={invoicePage}
                totalItems={allFormattedInvoices.length}
                pageSize={invoicePageSize}
                onPageChange={setInvoicePage}
                onPageSizeChange={setInvoicePageSize}
                itemLabel="invoices"
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* PLANS TAB */}
        <TabsContent value="plans">
          <Card className="border-0 shadow-lg">
            <CardContent className="p-0">
              {!plans?.length ? (
                <div className="p-12 text-center text-muted-foreground">
                  <CalendarClock className="h-12 w-12 mx-auto mb-3 opacity-50" />
                  <p>No payment plans yet</p>
                  <p className="text-sm">Create one to generate a monthly invoice schedule automatically.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead>Client</TableHead><TableHead>Matter</TableHead>
                      <TableHead>Total</TableHead><TableHead>Monthly</TableHead>
                      <TableHead>Schedule</TableHead><TableHead>Auto-charge</TableHead>
                      <TableHead>Status</TableHead><TableHead className="w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {plans.map((p: any) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.clients?.full_name || "—"}</TableCell>
                        <TableCell className="text-muted-foreground">{p.matters?.title || "—"}</TableCell>
                        <TableCell>${Number(p.total_amount).toLocaleString()}</TableCell>
                        <TableCell>${Number(p.monthly_amount).toLocaleString()}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {p.number_of_months} mo · day {p.billing_day_of_month}
                        </TableCell>
                        <TableCell>{p.auto_charge_enabled ? <Badge variant="success">On</Badge> : <Badge variant="outline">Off</Badge>}</TableCell>
                        <TableCell><Badge className={planStatusColors[p.status]}>{p.status}</Badge></TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {p.status === "active" && (
                                <DropdownMenuItem onClick={() => updatePlan.mutate({ id: p.id, status: "paused" })}>
                                  <Pause className="h-4 w-4 mr-2" />Pause
                                </DropdownMenuItem>
                              )}
                              {p.status === "paused" && (
                                <DropdownMenuItem onClick={() => updatePlan.mutate({ id: p.id, status: "active" })}>
                                  <PlayCircle className="h-4 w-4 mr-2" />Resume
                                </DropdownMenuItem>
                              )}
                              {p.status !== "cancelled" && (
                                <DropdownMenuItem className="text-destructive" onClick={() => updatePlan.mutate({ id: p.id, status: "cancelled" })}>
                                  <XCircle className="h-4 w-4 mr-2" />Cancel
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* REMINDERS TAB */}
        <TabsContent value="reminders" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">
                Automated SMTP due-date &amp; overdue invoice notifications run via cronjob, or trigger an immediate check below.
              </p>
              {cronStatus && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant={cronStatus.active ? "success" : "outline"} className="font-mono">
                    Cron: {cronStatus.cronExpression || "*/15 * * * *"} {cronStatus.active ? "(Active)" : "(Stopped)"}
                  </Badge>
                  {cronStatus.lastRunAt && (
                    <span>Last run: {format(new Date(cronStatus.lastRunAt), "MMM d, h:mm a")}</span>
                  )}
                </div>
              )}
            </div>
            <Button
              variant="outline"
              onClick={() => processDueInvoices.mutate(false)}
              disabled={processDueInvoices.isPending}
              className="gap-2"
            >
              <Send className="h-4 w-4" />
              {processDueInvoices.isPending ? "Checking Due Invoices..." : "Process Due-Date Invoices Now"}
            </Button>
          </div>
          <Card className="border-0 shadow-lg">
            <CardContent className="p-0">
              {!allReminders.length ? (
                <div className="p-12 text-center text-muted-foreground">
                  <Send className="h-12 w-12 mx-auto mb-3 opacity-50" /><p>No invoice notifications or reminders yet</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead>Scheduled</TableHead><TableHead>Type</TableHead><TableHead>Status</TableHead>
                      <TableHead>Client</TableHead><TableHead>Invoice</TableHead>
                      <TableHead>Amount</TableHead><TableHead className="w-32"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allReminders.map((r: any) => (
                      <TableRow key={r.id}>
                        <TableCell className="text-sm">{format(new Date(r.scheduled_date || r.created_at), "MMM d, yyyy")}</TableCell>
                        <TableCell><Badge variant="outline">{r.reminder_type}</Badge></TableCell>
                        <TableCell>
                          <Badge className={String(r.status).toUpperCase() === "SENT" ? "bg-success/10 text-success border-success/20" : "bg-warning/10 text-warning border-warning/20"}>
                            {String(r.status || "PENDING").toUpperCase()}
                          </Badge>
                        </TableCell>
                        <TableCell>{r.client?.full_name || r.clients?.full_name || "—"}</TableCell>
                        <TableCell className="font-mono text-xs">{r.invoice?.invoice_number || `#${r.invoice_id.slice(0, 8).toUpperCase()}`}</TableCell>
                        <TableCell>${Number(r.invoice?.amount || r.invoices?.amount || 0).toLocaleString()}</TableCell>
                        <TableCell>
                          {String(r.status).toUpperCase() !== "SENT" ? (
                            <Button size="sm" variant="outline" onClick={() => sendReminder.mutate({ id: r.id })}>
                              <Send className="h-3 w-3 mr-1" />Send Now
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {r.sent_at ? format(new Date(r.sent_at), "MMM d, h:mm a") : "Delivered"}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* View Invoice Dialog */}
      <Dialog open={!!viewInvoice} onOpenChange={(o) => !o && setViewInvoiceId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Invoice Details</DialogTitle>
          </DialogHeader>
          {viewInvoice && (
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="font-mono text-sm font-bold">#{viewInvoice.id.slice(0, 8).toUpperCase()}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Client: {viewInvoice.client?.full_name || clientNames.get(viewInvoice.client_id) || "—"}
                  </p>
                </div>
                <Badge className={statusColors[viewInvoice.status || "DUE"]}>
                  {viewInvoice.status}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-muted-foreground block text-xs">Matter</span>
                  <span className="font-medium">{viewInvoice.matter?.title || matterTitles.get(viewInvoice.matter_id) || "General Matter"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Total Amount</span>
                  <span className="font-bold text-base">${Number(viewInvoice.amount).toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Due Date</span>
                  <span>{viewInvoice.due_date ? format(new Date(viewInvoice.due_date), 'PPP') : "Due on receipt"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Plan</span>
                  <span>{viewInvoice.payment_plan_id ? "Active Payment Plan" : "Single Invoice"}</span>
                </div>
              </div>

              {viewInvoice.line_items && Array.isArray(viewInvoice.line_items) && viewInvoice.line_items.length > 0 && (
                <div className="border rounded-lg p-3 bg-muted/30">
                  <span className="text-xs font-semibold text-muted-foreground block mb-2">Itemized Breakdown</span>
                  <div className="space-y-1.5 text-xs">
                    {viewInvoice.line_items.map((item: any, i: number) => (
                      <div key={i} className="flex justify-between">
                        <span>{item.description}</span>
                        <span className="font-medium">${Number(item.amount).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {viewInvoice.hosted_state === "REVIEW" && (
                <InvoiceReview key={user?.id + '/' + viewInvoice.id} role={user?.role}
                  invoiceId={viewInvoice.id} stripeId={viewInvoice.stripe_invoice_id} />
              )}
              <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t">
                {canRequestPayment(viewInvoice) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={requestingId === viewInvoice.id}
                      onClick={() => handleRequestPayment(viewInvoice)}
                    >
                      <Mail className="h-4 w-4 mr-1.5" />
                      {requestingId === viewInvoice.id ? "Sending..." : "Request Payment"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSendReminder(viewInvoice)}
                    >
                      <Send className="h-4 w-4 mr-1.5" />
                      Email Due Notice
                    </Button>
                    {!viewInvoice.hosted_state && <Button
                      className="bg-success text-success-foreground hover:bg-success/90"
                      size="sm"
                      onClick={() => {
                        const inv = viewInvoice;
                        setViewInvoiceId(null);
                        setPaymentInvoice(inv);
                        setPaymentAmount((inv.remaining_cents / 100).toFixed(2));
                      }}
                    >
                      <CreditCard className="h-4 w-4 mr-2" />
                      Record Payment
                    </Button>}
                  </div>
                )}
                <div className="ml-auto flex items-center gap-2">
                  {viewInvoice.matter_id && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-amber-500 hover:text-amber-400"
                      onClick={() => {
                        const mid = viewInvoice.matter_id;
                        setViewInvoiceId(null);
                        navigate(`/app/matters/${mid}`);
                      }}
                    >
                      Go to Case
                    </Button>
                  )}
                  <Button variant="outline" size="sm" asChild>
                    <ProtectedFileButton receipt fileName="Receipt" load={() => billingService.getReceipt(viewInvoice.id)}>
                      <FileText className="h-4 w-4 mr-1.5" />
                      Receipt / Print
                    </ProtectedFileButton>
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setViewInvoiceId(null)}>Close</Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Record Payment Dialog */}
      <Dialog open={!!paymentInvoice} onOpenChange={(o) => !o && setPaymentInvoice(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
          </DialogHeader>
          {paymentInvoice && (
            <div className="space-y-4 py-2">
              <p className="text-sm text-muted-foreground">
                Record a received payment for Invoice{" "}
                <span className="font-mono font-semibold text-foreground">
                  #{paymentInvoice.id.slice(0, 8).toUpperCase()}
                </span>.
              </p>

              <div className="space-y-2">
                <Label>Amount Received ($) *</Label>
                <Input 
                  type="number"
                  step="0.01"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Payment Method</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="card">Credit / Debit Card</SelectItem>
                    <SelectItem value="bank_transfer">ACH / Bank Transfer</SelectItem>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="check">Check</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setPaymentInvoice(null)}>Cancel</Button>
                <Button onClick={handleRecordPayment} disabled={isRecordingPayment || !paymentAmount}>
                  {isRecordingPayment ? "Recording..." : "Save Payment"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
};

const colorStyles: Record<string, { bg: string; border: string; iconBg: string; iconText: string; indicator: string }> = {
  success: {
    bg: "from-emerald-500/10 via-emerald-500/[0.04] to-transparent",
    border: "border-emerald-500/30 hover:border-emerald-500/50",
    iconBg: "bg-emerald-500/15 border border-emerald-500/30",
    iconText: "text-emerald-400",
    indicator: "bg-emerald-500",
  },
  warning: {
    bg: "from-amber-500/10 via-amber-500/[0.04] to-transparent",
    border: "border-amber-500/30 hover:border-amber-500/50",
    iconBg: "bg-amber-500/15 border border-amber-500/30",
    iconText: "text-amber-400",
    indicator: "bg-amber-500",
  },
  destructive: {
    bg: "from-rose-500/10 via-rose-500/[0.04] to-transparent",
    border: "border-rose-500/30 hover:border-rose-500/50",
    iconBg: "bg-rose-500/15 border border-rose-500/30",
    iconText: "text-rose-400",
    indicator: "bg-rose-500",
  },
  info: {
    bg: "from-sky-500/10 via-sky-500/[0.04] to-transparent",
    border: "border-sky-500/30 hover:border-sky-500/50",
    iconBg: "bg-sky-500/15 border border-sky-500/30",
    iconText: "text-sky-400",
    indicator: "bg-sky-500",
  },
  primary: {
    bg: "from-indigo-500/10 via-indigo-500/[0.04] to-transparent",
    border: "border-indigo-500/30 hover:border-indigo-500/50",
    iconBg: "bg-indigo-500/15 border border-indigo-500/30",
    iconText: "text-indigo-400",
    indicator: "bg-indigo-500",
  },
};

const StatCard = ({ icon: Icon, color, label, value, prefix, delta }: { icon: any; color: string; label: string; value: number; prefix?: string; delta?: string }) => {
  const s = colorStyles[color] || colorStyles.primary;
  return (
    <Card className={`relative overflow-hidden rounded-2xl border bg-card shadow-sm hover:shadow-md transition-all duration-200 bg-gradient-to-br ${s.bg} ${s.border}`}>
      <div className={`absolute top-0 left-0 right-0 h-0.5 ${s.indicator} opacity-80`} />
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-center gap-3.5">
          <div className={`p-2.5 rounded-xl shrink-0 shadow-sm ${s.iconBg}`}>
            <Icon className={`h-5 w-5 ${s.iconText}`} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-2xl font-bold tracking-tight text-foreground truncate">
              {prefix}<AnimatedCounter value={value} />
            </p>
            <p className="text-xs font-medium text-muted-foreground truncate mt-0.5">{label}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default BillingPage;
