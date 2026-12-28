import { useEffect, useState } from "react";
import { Save, Shield, User, Bell, Upload, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Page, PageHeader } from "@/components/shared/page";
import { useAuth } from "@/hooks/useAuth";
import { useProfileSettings } from "@/features/auth/useProfileSettings";
import { useClientProfile } from "@/hooks/useClientData";
import { authService } from "@/services";
import { resolveAvatarUrl } from "@/services/authService";
import { useToast } from "@/hooks/use-toast";

const ClientSettingsPage = () => {
  const { user } = useAuth();
  const { data: profile } = useClientProfile();
  const { toast } = useToast();
  const { avatarInputRef, avatarPreview, uploadingAvatar, handleAvatarFile, handleRemoveAvatar, saveProfile, savingProfile } = useProfileSettings();

  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    address: "",
    email_notifications: true,
  });
  const [passwords, setPasswords] = useState({ newPassword: "", confirmPassword: "" });
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setForm({
      full_name: profile?.full_name || user?.full_name || "",
      phone: profile?.phone || (user as any)?.phone || "",
      address: (profile as any)?.address || (user as any)?.address || "",
      email_notifications: (profile as any)?.email_notifications !== false,
    });
  }, [profile, user]);

  const initials = (form.full_name || user?.email || "CL")
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveProfile({
        full_name: form.full_name,
        phone: form.phone,
        address: form.address,
        email_notifications: form.email_notifications,
      });
      toast({ title: "Profile updated", description: "Your contact and notification settings were saved." });
    } catch (err: any) {
      toast({ title: "Update failed", description: err.message, variant: "destructive" });
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwords.newPassword.length < 8) {
      toast({ title: "Password must be at least 8 characters", variant: "destructive" });
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      toast({ title: "Passwords do not match", variant: "destructive" });
      return;
    }
    setSavingPassword(true);
    try {
      await authService.updateProfile({ password: passwords.newPassword });
      setPasswords({ newPassword: "", confirmPassword: "" });
      toast({ title: "Password updated", description: "You can now sign in with your new password." });
    } catch (err: any) {
      toast({ title: "Failed to change password", description: err?.message || "Could not update password.", variant: "destructive" });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <Page className="max-w-3xl">
      <PageHeader title="Account Settings" description="Manage your contact information, email alerts, and password" />

      <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
        <CardHeader className="border-b border-border/50 bg-raised/20">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <User className="h-4 w-4" /> Contact &amp; Notification Preferences
          </CardTitle>
          <CardDescription>Keep your phone number and mailing address up to date for your legal team.</CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <input
            type="file"
            ref={avatarInputRef}
            accept="image/*"
            className="hidden"
            onChange={handleAvatarFile}
          />
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-5 border-b border-border/60">
            <div className="flex items-center gap-4">
              <div className="size-16 rounded-2xl bg-amber-500 text-slate-950 font-black text-xl flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
                {avatarPreview ? (
                  <img
                    src={resolveAvatarUrl(avatarPreview) || avatarPreview}
                    alt="Profile"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">{form.full_name || "Client Account"}</p>
                <p className="text-xs text-muted-foreground">Upload a profile photo (JPG, PNG, WebP · max 5MB)</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                className="rounded-xl gap-1.5"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadingAvatar ? "Uploading..." : "Upload photo"}
              </Button>
              {avatarPreview && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRemoveAvatar} disabled={uploadingAvatar}
                  className="text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 rounded-xl"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="cli-name">Full Name</Label>
                <Input
                  id="cli-name"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cli-email">Email Address</Label>
                <Input id="cli-email" value={profile?.email || user?.email || ""} disabled className="bg-muted" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cli-phone">Phone Number</Label>
                <Input
                  id="cli-phone"
                  placeholder="(206) 555-0123"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cli-address">Mailing Address</Label>
                <Input
                  id="cli-address"
                  placeholder="Street, City, State, ZIP"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-md border p-3.5">
              <div className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">Case &amp; Appointment Email Notifications</p>
                  <p className="text-xs text-muted-foreground">Receive consultation reminders, document review updates, and invoice notices.</p>
                </div>
              </div>
              <Switch
                checked={form.email_notifications}
                onCheckedChange={(v) => setForm({ ...form, email_notifications: v })}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={savingProfile} className="gap-1.5">
                <Save className="h-4 w-4" />
                {savingProfile ? "Saving..." : "Save Profile"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
        <CardHeader className="border-b border-border/50 bg-raised/20">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4" /> Security &amp; Password
          </CardTitle>
          <CardDescription>Set or update your Client Portal login password.</CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <form onSubmit={handleSavePassword} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="cli-new-pw">New Password</Label>
                <Input
                  id="cli-new-pw"
                  type="password"
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={passwords.newPassword}
                  onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cli-confirm-pw">Confirm Password</Label>
                <Input
                  id="cli-confirm-pw"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Repeat new password"
                  value={passwords.confirmPassword}
                  onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="outline" disabled={savingPassword}>
                {savingPassword ? "Updating..." : "Update Password"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </Page>
  );
};

export default ClientSettingsPage;

