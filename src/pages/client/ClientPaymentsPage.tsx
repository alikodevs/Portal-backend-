import { Link, useNavigate } from "react-router-dom";
import { Scale, LogOut, CreditCard, Clock, Check, AlertCircle, Loader2, ArrowLeft, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { useClientProfile, useClientInvoices } from "@/hooks/useClientData";
import { format } from "date-fns";

const statusConfig = {
  DUE: { icon: Clock, label: "Due", variant: "pending" as const, color: "text-warning" },
  PAID: { icon: Check, label: "Paid", variant: "success" as const, color: "text-success" },
  OVERDUE: { icon: AlertCircle, label: "Overdue", variant: "destructive" as const, color: "text-destructive" },
  VOID: { icon: AlertCircle, label: "Void", variant: "secondary" as const, color: "text-muted-foreground" },
};

const ClientPaymentsPage = () => {
  const navigate = useNavigate();
  const { user, signOut, loading: authLoading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useClientProfile();
  const { data: invoices, isLoading: invoicesLoading } = useClientInvoices();

  const handleLogout = async () => {
    await signOut();
    navigate("/login");
  };

  if (authLoading || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    navigate("/login");
    return null;
  }

  const totalDue = invoices
    ?.filter(inv => inv.status === "DUE" || inv.status === "OVERDUE")
    .reduce((sum, inv) => sum + Number(inv.amount), 0) || 0;

  const paidInvoices = invoices?.filter(inv => inv.status === "PAID") || [];
  const unpaidInvoices = invoices?.filter(inv => inv.status === "DUE" || inv.status === "OVERDUE") || [];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-card">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/client" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-primary flex items-center justify-center">
              <Scale className="h-4 w-4 text-accent" />
            </div>
            <span className="font-display font-bold">Payments</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground hidden sm:inline">
              {profile?.full_name}
            </span>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4 mr-2" />Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="container max-w-4xl py-8">
        <Button variant="ghost" className="mb-4" onClick={() => navigate("/client")}>
          <ArrowLeft className="h-4 w-4 mr-2" />Back to Dashboard
        </Button>

        {/* Balance Summary */}
        <Card className="mb-8 bg-gradient-to-br from-accent/10 to-accent/5 border-accent/20">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-muted-foreground">Total Balance Due</p>
                <p className="text-4xl font-bold text-accent">${totalDue.toLocaleString()}</p>
              </div>
              <div className="p-4 rounded-xl bg-accent/10">
                <DollarSign className="h-8 w-8 text-accent" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Unpaid Invoices */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-warning" />
              Outstanding Invoices
            </CardTitle>
          </CardHeader>
          <CardContent>
            {invoicesLoading ? (
              <div className="text-center py-8">
                <Loader2 className="h-6 w-6 animate-spin mx-auto" />
              </div>
            ) : !unpaidInvoices.length ? (
              <div className="text-center py-8 text-muted-foreground">
                <Check className="h-12 w-12 mx-auto mb-3 text-success opacity-50" />
                <p>No outstanding invoices</p>
                <p className="text-sm">You're all caught up!</p>
              </div>
            ) : (
              <div className="space-y-4">
                {unpaidInvoices.map((invoice) => {
                  const status = statusConfig[invoice.status as keyof typeof statusConfig] || statusConfig.DUE;
                  const StatusIcon = status.icon;

                  return (
                    <div 
                      key={invoice.id} 
                      className="flex items-center justify-between p-4 rounded-lg bg-warning/5 border border-warning/20"
                    >
                      <div className="flex items-center gap-4">
                        <div className="p-3 rounded-lg bg-warning/10">
                          <CreditCard className="h-5 w-5 text-warning" />
                        </div>
                        <div>
                          <div className="font-semibold">
                            Invoice #{invoice.id.slice(0, 8).toUpperCase()}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {((invoice as any).matter ?? (invoice as any).matters)?.title || "General Matter"}
                          </div>
                          {invoice.due_date && (
                            <div className="text-sm text-muted-foreground">
                              Due: {format(new Date(invoice.due_date), "MMM d, yyyy")}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-bold">${Number(invoice.amount).toLocaleString()}</div>
                        <Badge variant={status.variant}>
                          <StatusIcon className="h-3 w-3 mr-1" />
                          {status.label}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
                <p className="text-sm text-muted-foreground text-center pt-4">
                  To make a payment, please contact our office or pay during your next appointment.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Payment History */}
        {paidInvoices.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Check className="h-5 w-5 text-success" />
                Payment History
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {paidInvoices.map((invoice) => (
                  <div 
                    key={invoice.id} 
                    className="flex items-center justify-between p-4 rounded-lg bg-muted/50"
                  >
                    <div className="flex items-center gap-4">
                      <div className="p-2 rounded-lg bg-success/10">
                        <Check className="h-5 w-5 text-success" />
                      </div>
                      <div>
                        <div className="font-medium">
                          Invoice #{invoice.id.slice(0, 8).toUpperCase()}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {((invoice as any).matter ?? (invoice as any).matters)?.title || "General Matter"} • {format(new Date(invoice.created_at!), "MMM d, yyyy")}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">${Number(invoice.amount).toLocaleString()}</div>
                      <Badge variant="success">Paid</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default ClientPaymentsPage;
