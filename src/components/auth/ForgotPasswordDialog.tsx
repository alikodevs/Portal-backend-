import { useState, useEffect } from "react";
import { Mail, KeyRound, ArrowLeft, Loader2, CheckCircle2, Eye, EyeOff, RefreshCw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import authService from "@/services/authService";

interface ForgotPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialEmail?: string;
  portal?: "staff" | "client";
  onSuccess?: (email: string) => void;
}

export function ForgotPasswordDialog({
  open,
  onOpenChange,
  initialEmail = "",
  portal = "staff",
  onSuccess,
}: ForgotPasswordDialogProps) {
  const { toast } = useToast();
  const [step, setStep] = useState<"REQUEST" | "RESET" | "SUCCESS">("REQUEST");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (open) {
      if (initialEmail) setEmail(initialEmail);
      setStep("REQUEST");
      setCode("");
      setNewPassword("");
      setConfirmPassword("");
    }
  }, [open, initialEmail]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  const handleRequestCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!email || !email.trim()) {
      toast({
        title: "Email Required",
        description: "Please enter your account email address.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      const res = await authService.forgotPassword(email.trim(), portal);
      toast({
        title: "Verification Code Sent",
        description: res?.message || `A 6-digit verification code was sent to ${email}.`,
      });
      setStep("RESET");
      setResendCooldown(30);
    } catch (err: any) {
      toast({
        title: "Request Failed",
        description: err.message || "Could not send verification code. Please check your email.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!code || code.trim().length < 6) {
      toast({
        title: "Invalid Code",
        description: "Please enter the complete 6-digit verification code.",
        variant: "destructive",
      });
      return;
    }

    if (newPassword.length < 6) {
      toast({
        title: "Password Too Short",
        description: "New password must be at least 6 characters long.",
        variant: "destructive",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      toast({
        title: "Passwords Don't Match",
        description: "Please ensure both password fields match exactly.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      const res = await authService.resetPassword(email.trim(), code.trim(), newPassword);
      toast({
        title: "Password Reset Successful",
        description: res?.message || "Your password has been updated. You can now sign in.",
      });
      setStep("SUCCESS");
      if (onSuccess) {
        onSuccess(email.trim());
      }
    } catch (err: any) {
      toast({
        title: "Reset Failed",
        description: err.message || "Failed to reset password. Please verify your code.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-card/98 border border-border shadow-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2.5 text-amber-500 mb-1">
            <KeyRound className="h-5 w-5" />
            <DialogTitle className="text-lg font-bold text-foreground">
              {step === "SUCCESS"
                ? "Password Reset Complete"
                : step === "RESET"
                ? "Enter Verification Code"
                : "Reset Your Password"}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            {step === "REQUEST" &&
              "Enter your registered email address. We'll send you a 6-digit verification code via email."}
            {step === "RESET" &&
              `Enter the 6-digit verification code sent to ${email} and choose a new password.`}
            {step === "SUCCESS" &&
              "Your password has been updated. You can now sign in with your new credentials."}
          </DialogDescription>
        </DialogHeader>

        {step === "REQUEST" && (
          <form onSubmit={handleRequestCode} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="reset-email" className="text-xs font-semibold">
                Account Email Address
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  id="reset-email"
                  type="email"
                  placeholder="name@firm.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9 text-xs"
                  required
                  autoFocus
                />
              </div>
            </div>

            <Button
              type="submit"
              className="w-full btn-gold font-bold text-xs h-9"
              disabled={isLoading || !email.trim()}
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-3.5 mr-2 animate-spin" />
                  Sending Code via SMTP...
                </>
              ) : (
                "Send Verification Code"
              )}
            </Button>
          </form>
        )}

        {step === "RESET" && (
          <form onSubmit={handleResetPassword} className="space-y-3.5 py-1">
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-500 space-y-1">
              <p className="font-semibold text-foreground">Verification code dispatched!</p>
              <p className="text-[11px] text-muted-foreground">
                We sent a 6-digit code to <strong className="text-foreground">{email}</strong>. The code expires in 15 minutes.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="verification-code" className="text-xs font-semibold">
                6-Digit Verification Code *
              </Label>
              <Input
                id="verification-code"
                type="text"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="font-mono text-center text-lg tracking-[0.35em] font-bold h-11"
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-password" className="text-xs font-semibold">
                New Password (min 6 characters) *
              </Label>
              <div className="relative">
                <Input
                  id="new-password"
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pr-10 text-xs font-mono"
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm-password" className="text-xs font-semibold">
                Confirm New Password *
              </Label>
              <Input
                id="confirm-password"
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="text-xs font-mono"
                minLength={6}
                required
              />
            </div>

            <Button
              type="submit"
              className="w-full btn-gold font-bold text-xs h-9 mt-1"
              disabled={isLoading || code.length < 6 || newPassword.length < 6}
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-3.5 mr-2 animate-spin" />
                  Verifying &amp; Resetting...
                </>
              ) : (
                "Reset Password"
              )}
            </Button>

            <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
              <button
                type="button"
                onClick={() => setStep("REQUEST")}
                className="hover:underline flex items-center gap-1"
              >
                <ArrowLeft className="size-3" />
                Change email
              </button>

              <button
                type="button"
                onClick={() => handleRequestCode()}
                disabled={resendCooldown > 0 || isLoading}
                className="text-amber-500 hover:text-amber-400 font-medium flex items-center gap-1 disabled:opacity-50"
              >
                <RefreshCw className="size-3" />
                {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend code"}
              </button>
            </div>
          </form>
        )}

        {step === "SUCCESS" && (
          <div className="text-center py-4 space-y-4">
            <div className="size-12 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto border border-emerald-500/30">
              <CheckCircle2 className="size-6" />
            </div>
            <div className="space-y-1">
              <h4 className="font-bold text-sm text-foreground">Password Successfully Updated</h4>
              <p className="text-xs text-muted-foreground">
                Your new password has been saved. You can now sign in to your {portal === "client" ? "client portal" : "staff portal"}.
              </p>
            </div>
            <Button onClick={handleClose} className="w-full btn-gold font-bold text-xs h-9">
              Return to Sign In
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default ForgotPasswordDialog;
