import { useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Plus, CalendarClock } from "lucide-react";
import { useClients, useMatters } from "@/hooks/useStaffData";
import { useCreatePaymentPlan } from "@/hooks/useBilling";

export const PaymentPlanDialog = () => {
  const [open, setOpen] = useState(false);
  const { data: clients } = useClients();
  const { data: matters } = useMatters();
  const create = useCreatePaymentPlan();

  const [form, setForm] = useState({
    client_id: "",
    matter_id: "",
    total_amount: "",
    down_payment_amount: "0",
    monthly_amount: "",
    billing_start_date: new Date().toISOString().slice(0, 10),
    billing_day_of_month: "1",
    number_of_months: "12",
    auto_charge_enabled: false,
    late_fee_enabled: false,
    late_fee_amount: "0",
    notes: "",
  });

  const set = (k: string, v: string | boolean) => setForm(f => ({ ...f, [k]: v }));

  const monthly = Number(form.monthly_amount) || 0;
  const months = Number(form.number_of_months) || 0;
  const projectedTotal = monthly * months + Number(form.down_payment_amount || 0);

  const handleSubmit = async () => {
    await create.mutateAsync({
      client_id: form.client_id,
      matter_id: form.matter_id || null,
      total_amount: Number(form.total_amount),
      down_payment_amount: Number(form.down_payment_amount),
      monthly_amount: Number(form.monthly_amount),
      billing_start_date: form.billing_start_date,
      billing_day_of_month: Number(form.billing_day_of_month),
      number_of_months: Number(form.number_of_months),
      auto_charge_enabled: form.auto_charge_enabled,
      late_fee_enabled: form.late_fee_enabled,
      late_fee_amount: Number(form.late_fee_amount),
      notes: form.notes || null,
      status: "active",
    });
    setOpen(false);
  };

  const valid = form.client_id && Number(form.total_amount) > 0 && Number(form.monthly_amount) > 0 && Number(form.number_of_months) > 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <CalendarClock className="h-4 w-4 mr-2" />
          New Payment Plan
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create Payment Plan</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2 max-h-[65vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Client *</Label>
              <Select value={form.client_id} onValueChange={v => set("client_id", v)}>
                <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
                <SelectContent>
                  {clients?.map(c => <SelectItem key={c.id} value={c.id}>{c.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Matter (optional)</Label>
              <Select value={form.matter_id} onValueChange={v => set("matter_id", v)}>
                <SelectTrigger><SelectValue placeholder="Select matter" /></SelectTrigger>
                <SelectContent>
                  {matters?.map((m: any) => <SelectItem key={m.id} value={m.id}>{m.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Total Owed ($) *</Label>
              <Input type="number" value={form.total_amount} onChange={e => set("total_amount", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Down Payment ($)</Label>
              <Input type="number" value={form.down_payment_amount} onChange={e => set("down_payment_amount", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Monthly ($) *</Label>
              <Input type="number" value={form.monthly_amount} onChange={e => set("monthly_amount", e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Start Date *</Label>
              <Input type="date" value={form.billing_start_date} onChange={e => set("billing_start_date", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Billing Day</Label>
              <Input type="number" min="1" max="28" value={form.billing_day_of_month} onChange={e => set("billing_day_of_month", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label># of Months *</Label>
              <Input type="number" value={form.number_of_months} onChange={e => set("number_of_months", e.target.value)} />
            </div>
          </div>

          <div className="rounded-lg border bg-muted/40 p-3 text-sm flex justify-between">
            <span className="text-muted-foreground">Projected schedule total</span>
            <span className="font-semibold">${projectedTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>

          <div className="space-y-3 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm">Enable auto-charge</Label>
                <p className="text-xs text-muted-foreground">Charge stored card on each due date (requires Stripe).</p>
              </div>
              <Switch checked={form.auto_charge_enabled} onCheckedChange={v => set("auto_charge_enabled", v)} />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm">Late fee on overdue</Label>
                <p className="text-xs text-muted-foreground">Add a flat late fee if invoice is past due.</p>
              </div>
              <Switch checked={form.late_fee_enabled} onCheckedChange={v => set("late_fee_enabled", v)} />
            </div>
            {form.late_fee_enabled && (
              <div className="space-y-1.5">
                <Label>Late fee amount ($)</Label>
                <Input type="number" value={form.late_fee_amount} onChange={e => set("late_fee_amount", e.target.value)} />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Internal notes</Label>
            <Textarea rows={2} value={form.notes} onChange={e => set("notes", e.target.value)} />
          </div>

          <p className="text-xs text-muted-foreground">
            Reminders will be generated automatically at <strong>-7, -3, 0, +3, +7</strong> days from each invoice due date.
          </p>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={!valid || create.isPending}>
            {create.isPending ? "Creating…" : (<><Plus className="h-4 w-4 mr-1" /> Create plan & invoices</>)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
