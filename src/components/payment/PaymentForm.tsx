import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CreditCard, Lock, ExternalLink, Loader2 } from "lucide-react";
import { loadStripe, type Stripe, type StripeCardElement } from "@stripe/stripe-js";
import { Elements, CardElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import billingService from "@/services/billingService";

export interface StripePaymentResult {
  success: boolean;
  paymentIntentId?: string;
  transactionId?: string;
  error?: string;
}

interface PaymentFormProps {
  amount: number;
  description: string;
  customerEmail?: string;
  customerName?: string;
  onSuccess: (result: StripePaymentResult) => void;
  onError: (error: string) => void;
  onCancel?: () => void;
  onStripeHostedCheckout?: () => Promise<void>;
  breakdown?: {
    consultationFee: number;
    applicationFee?: number;
    feeLabel?: string;
  };
}

let stripePromiseCache: Promise<Stripe | null> | null = null;
function getStripePromise(publishableKey?: string) {
  const key = publishableKey || import.meta.env.VITE_STRIPE_PUBLIC_KEY || "";
  if (!key) return null;
  if (!stripePromiseCache) {
    stripePromiseCache = loadStripe(key);
  }
  return stripePromiseCache;
}

function StripeInlineCardInner({
  amount,
  description,
  customerEmail,
  customerName,
  onSuccess,
  onError,
  onCancel,
  onStripeHostedCheckout,
  breakdown,
}: PaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [cardholderName, setCardholderName] = useState(customerName || "");
  const [cardError, setCardError] = useState("");

  const hostedCheckoutMutation = useMutation({
    mutationFn: async () => {
      if (!onStripeHostedCheckout) throw new Error("Hosted checkout is unavailable.");
      await onStripeHostedCheckout();
    },
    onError: (error) => onError(error instanceof Error ? error.message : "Unable to open Stripe Checkout."),
  });

  const paymentMutation = useMutation<StripePaymentResult, Error, StripeCardElement>({
    mutationFn: async (cardElement) => {
      if (!stripe) throw new Error("Stripe is still initializing. Please try again.");
      const intentRes = await billingService.createStripePaymentIntent({
        amount,
        currency: "usd",
        description,
        email: customerEmail,
      });
      const confirmed = await stripe.confirmCardPayment(intentRes.clientSecret, {
        payment_method: {
          card: cardElement,
          billing_details: {
            name: cardholderName.trim(),
            email: customerEmail || undefined,
          },
        },
      });
      if (confirmed.error) throw new Error(confirmed.error.message || "Card payment failed.");
      if (confirmed.paymentIntent?.status !== "succeeded") {
        throw new Error(`Payment status: ${confirmed.paymentIntent?.status || "incomplete"}`);
      }
      return {
        success: true,
        transactionId: confirmed.paymentIntent.id || intentRes.paymentIntentId,
        paymentIntentId: confirmed.paymentIntent.id || intentRes.paymentIntentId,
      };
    },
    onSuccess: (result) => onSuccess(result),
    onError: (error) => {
      setCardError(error.message);
      onError(error.message);
    },
  });

  const isProcessing = paymentMutation.isPending;
  const isRedirecting = hostedCheckoutMutation.isPending;

  useEffect(() => {
    if (customerName && !cardholderName) {
      setCardholderName(customerName);
    }
  }, [customerName, cardholderName]);

  const handleHostedCheckout = () => {
    if (onStripeHostedCheckout) hostedCheckoutMutation.mutate();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCardError("");

    if (!cardholderName.trim()) {
      setCardError("Cardholder name is required.");
      return;
    }
    if (!stripe || !elements) {
      setCardError("Stripe is still initializing. Please try again.");
      return;
    }

    const cardElement = elements.getElement(CardElement);
    if (!cardElement) {
      setCardError("Card input is unavailable.");
      return;
    }

    paymentMutation.mutate(cardElement);
  };

  return (
    <Card className="border-2">
      <CardHeader className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
              <CreditCard className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg">Stripe Secure Payment</CardTitle>
              <CardDescription>Encrypted international card processing via Stripe</CardDescription>
            </div>
          </div>
          <span className="rounded-full bg-[#635BFF]/10 px-2.5 py-1 text-[11px] font-semibold text-[#635BFF]">
            Powered by Stripe
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Amount Summary */}
        <div className="bg-muted/50 rounded-lg p-4 space-y-2">
          {breakdown && (
            <>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{breakdown.feeLabel || "Consultation Fee"}</span>
                <span>${breakdown.consultationFee.toFixed(2)}</span>
              </div>
              {(breakdown.applicationFee ?? 0) > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Application Processing</span>
                  <span>${(breakdown.applicationFee ?? 0).toFixed(2)}</span>
                </div>
              )}
              <div className="border-t pt-2 mt-2" />
            </>
          )}
          <div className="flex justify-between font-semibold">
            <span>Total Amount</span>
            <span className="text-accent">${amount.toFixed(2)}</span>
          </div>
        </div>

        {/* Option 1: 1-Click Hosted Stripe Checkout */}
        {onStripeHostedCheckout && (
          <div className="space-y-2">
            <Button
              type="button"
              variant="hero"
              className="w-full"
              disabled={isProcessing || isRedirecting}
              onClick={handleHostedCheckout}
            >
              {isRedirecting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Redirecting to Stripe Checkout...
                </>
              ) : (
                <>
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Pay ${amount.toFixed(2)} via Stripe Checkout
                </>
              )}
            </Button>
            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t" />
              <span className="mx-3 text-[11px] uppercase tracking-wider text-muted-foreground">
                Or enter card below
              </span>
              <div className="flex-grow border-t" />
            </div>
          </div>
        )}

        {/* Option 2: Inline Stripe Card Element */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="cardholderName">Cardholder Name</Label>
            <Input
              id="cardholderName"
              placeholder="John Doe"
              value={cardholderName}
              onChange={(e) => setCardholderName(e.target.value)}
              disabled={isProcessing || isRedirecting}
            />
          </div>

          <div className="space-y-2">
            <Label>Card Details (Stripe)</Label>
            <div className="rounded-md border border-input bg-background px-3 py-3 focus-within:ring-2 focus-within:ring-ring">
              <CardElement
                options={{
                  style: {
                    base: {
                      fontSize: "14px",
                      color: "#0f172a",
                      "::placeholder": { color: "#94a3b8" },
                    },
                    invalid: { color: "#ef4444" },
                  },
                  hidePostalCode: false,
                }}
              />
            </div>
            {cardError && <p className="text-xs text-destructive">{cardError}</p>}
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5" />
            <span>Your card is tokenized directly by Stripe and never touches our servers.</span>
          </div>

          <div className="flex gap-3 pt-1">
            {onCancel && (
              <Button
                type="button"
                variant="outline"
                onClick={onCancel}
                disabled={isProcessing || isRedirecting}
                className="flex-1"
              >
                Back
              </Button>
            )}
            <Button
              type="submit"
              variant={onStripeHostedCheckout ? "outline" : "hero"}
              disabled={!stripe || isProcessing || isRedirecting}
              className="flex-1"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Confirming Card...
                </>
              ) : (
                `Pay $${amount.toFixed(2)} Now`
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

const PaymentForm = (props: PaymentFormProps) => {
  const config = useQuery({
    queryKey: ["payments", "stripe", "config"],
    queryFn: billingService.getStripeConfig,
    staleTime: 5 * 60_000,
    retry: false,
  });
  if (!config.isPending && (!config.data?.configured || !config.data.publishableKey)) {
    return (
      <p role="alert" className="p-6 text-sm text-destructive">
        Online payments are unavailable. Please contact the firm to arrange a consultation.
      </p>
    );
  }

  const stripePromise = config.isPending ? null : getStripePromise(config.data?.publishableKey);

  if (!stripePromise) {
    return (
      <Card className="border-2">
        <CardContent className="p-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading Stripe Checkout...
        </CardContent>
      </Card>
    );
  }

  return (
    <Elements stripe={stripePromise}>
      <StripeInlineCardInner {...props} />
    </Elements>
  );
};

export default PaymentForm;
