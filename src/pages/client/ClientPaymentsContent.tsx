import { ProtectedFileButton } from "@/features/files/ProtectedFileButton";
import { useCheckout } from "@/features/billing/useCheckout";
import { useSearchParams } from "react-router-dom";
import { CreditCard, Clock, Check, Loader2, DollarSign, CalendarClock, FileText } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useClientInvoices } from "@/hooks/useClientData";
import { useClientPaymentPlans } from "@/hooks/useBilling";
import { money } from "@/features/billing/balance";
import { ClientBalance } from "@/features/billing/ClientBalance";
import { billingService } from "@/services";
import { Page, PageHeader, EmptyState } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";

const ClientPaymentsContent = () => {
  const { data: invoices, isLoading } = useClientInvoices();
  const { data: plans } = useClientPaymentPlans();
  const [params] = useSearchParams();
  const { start: handlePayNow, payingId, busy } = useCheckout("invoice");
  const highlightedInvoiceId = params.get("invoice");

  const activePlan = plans?.find((p: any) => p.status === "active");

  const paidInvoices = invoices?.filter((inv) => inv.status === "PAID") || [];
  const unpaidInvoices =
    invoices?.filter((inv) => inv.status === "DUE" || inv.status === "OVERDUE") || [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <Page className="max-w-4xl">
      <PageHeader title="Payments" description="View your invoices and payment history" />

      {/* Balance Summary */}
      <Card className="rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-card to-card shadow-sm">
        <CardContent className="p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total Balance Due
            </p>
            <p className="mt-1 text-3xl md:text-4xl font-extrabold text-foreground tracking-tight tabular-nums">
              <ClientBalance invoices={invoices} />
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shadow-xs shrink-0">
            <DollarSign className="h-6 w-6 stroke-[2.2]" />
          </div>
        </CardContent>
      </Card>

      {/* Active Payment Plan */}
      {activePlan && (
        <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
          <CardContent className="p-5 flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted/60">
                <CalendarClock className="h-4 w-4 text-foreground" />
              </div>
              <div>
                <h3 className="text-sm font-semibold">Active Payment Plan</h3>
                <p className="text-xs text-muted-foreground">
                  ${Number(activePlan.monthly_amount).toLocaleString()} / month ·{" "}
                  {activePlan.number_of_months} months · billed day {activePlan.billing_day_of_month}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Plan total</p>
              <p className="text-lg font-semibold tabular-nums">
                ${Number(activePlan.total_amount).toLocaleString()}
              </p>
              {activePlan.auto_charge_enabled && (
                <StatusBadge status="PAID" label="Auto-pay on" className="mt-1" />
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Unpaid Invoices */}
      <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
        <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
          <CardTitle className="text-base font-semibold">Outstanding Invoices</CardTitle>
          <CardDescription>{unpaidInvoices.length} invoice(s) pending</CardDescription>
        </CardHeader>
        <CardContent>
          {!unpaidInvoices.length ? (
            <EmptyState
              icon={Check}
              title="No outstanding invoices"
              description="You're all caught up."
            />
          ) : (
            <div className="space-y-3">
              {unpaidInvoices.map((invoice) => (
                <div
                  key={invoice.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-md border p-4 ${
                    highlightedInvoiceId === invoice.id ? "ring-2 ring-foreground bg-muted/30" : ""
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted/60">
                      <CreditCard className="h-4 w-4 text-foreground" />
                    </div>
                    <div>
                      <div className="text-sm font-medium">
                        {invoice.invoice_number || `INV-${invoice.id.slice(0, 8).toUpperCase()}`}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {invoice.matter?.title || "General"}
                      </div>
                      {invoice.due_date && (
                        <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          Due: {format(new Date(invoice.due_date), "MMM d, yyyy")}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-lg font-semibold tabular-nums">
                        {invoice.hosted_state === 'REVIEW' ? 'Balance pending review' : money(invoice.remaining_cents, invoice.currency)}
                      </div>
                      {invoice.hosted_state !== 'REVIEW' && <StatusBadge status={invoice.status || "DUE"} />}
                    </div>
                    <Button variant="outline" size="sm" asChild>
                      <ProtectedFileButton receipt fileName="Receipt" load={() => billingService.getReceipt(invoice.id)}>
                        <FileText className="h-3.5 w-3.5 mr-1.5" />
                        Invoice
                      </ProtectedFileButton>
                    </Button>
                    <Button
                      size="sm"
                      disabled={busy || !invoice.currency || !(Number(invoice.remaining_cents) > 0) ||
                        (!!invoice.hosted_state && (invoice.hosted_state !== 'ISSUED' || !invoice.hosted_available))}
                      onClick={() => handlePayNow(invoice.id)}
                      className="btn-gold font-bold rounded-xl shadow-xs"
                    >
                      {payingId === invoice.id && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                      {invoice.hosted_state === 'ISSUED' ? 'Open Stripe invoice'
                        : invoice.hosted_state === 'REVIEW' ? 'Under review'
                        : invoice.hosted_state ? 'Awaiting issue' : 'Pay Now'}
                    </Button>
                  </div>
                </div>
              ))}
              <p className="text-xs text-muted-foreground text-center pt-2">
                Secure payments processed by Stripe.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payment History */}
      {paidInvoices.length > 0 && (
        <Card>
          <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
            <CardTitle className="text-base font-semibold">Payment History</CardTitle>
            <CardDescription>{paidInvoices.length} payment(s) made</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {paidInvoices.map((invoice) => (
              <div
                key={invoice.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-md border bg-muted/20 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <Check className="h-4 w-4 text-success shrink-0" />
                  <div>
                    <div className="text-sm font-medium">
                      {invoice.invoice_number || `INV-${invoice.id.slice(0, 8).toUpperCase()}`}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {invoice.matter?.title || "General"} ·{" "}
                      {format(new Date(invoice.created_at!), "MMM d, yyyy")}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold tabular-nums">
                    {money(Math.round(Number(invoice.amount) * 100), invoice.currency)}
                  </span>
                  <StatusBadge status="PAID" />
                  {invoice.hosted_state === 'REVIEW' && <span className="text-sm">Under review</span>}
                  <Button variant="outline" size="sm" asChild>
                    <ProtectedFileButton receipt fileName="Receipt" load={() => billingService.getReceipt(invoice.id)}>
                      <FileText className="h-3.5 w-3.5 mr-1.5" />
                      Receipt
                    </ProtectedFileButton>
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </Page>
  );
};

export default ClientPaymentsContent;
