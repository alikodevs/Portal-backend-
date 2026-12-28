import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Scale, Eye, EyeOff, Building, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";

const FirmLoginPage = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({ 
    email: "", 
    password: "", 
    fullName: "",
    confirmPassword: "" 
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    
    const { error } = await signIn(formData.email, formData.password);
    
    if (error) {
      toast({ 
        title: "Login Failed", 
        description: error.message || "Please check your email and password.",
        variant: "destructive" 
      });
    } else {
      toast({ title: "Welcome!", description: "Redirecting to dashboard..." });
      navigate("/app");
    }
    setIsLoading(false);
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden hero-gradient py-12 px-4">
      {/* Decorative animated orbs */}
      <div className="pointer-events-none absolute inset-0 -z-0">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-accent/25 blur-3xl animate-pulse" style={{ animationDuration: "5s" }} />
        <div className="absolute top-1/3 -right-32 h-[28rem] w-[28rem] rounded-full bg-highlight/20 blur-3xl animate-pulse" style={{ animationDuration: "7s" }} />
        <div className="absolute -bottom-32 left-1/3 h-96 w-96 rounded-full bg-purple/20 blur-3xl animate-pulse" style={{ animationDuration: "6s" }} />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(hsl(var(--primary-foreground)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary-foreground)) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
      </div>
      <div className="relative w-full max-w-md animate-fade-in">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-4">
            <div className="h-12 w-12 rounded-lg bg-accent flex items-center justify-center">
              <Scale className="h-6 w-6 text-primary" />
            </div>
          </Link>
          <h1 className="font-display text-2xl font-bold text-primary-foreground">Staff Portal</h1>
          <p className="text-primary-foreground/70">Internal firm dashboard access</p>
        </div>

        <Card className="bg-card/95 backdrop-blur">
          <CardHeader>
            <div className="flex items-center gap-2 text-accent mb-2">
              <Building className="h-5 w-5" />
              <span className="text-sm font-medium">Firm Staff Access</span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="mb-6 space-y-3">
              <GoogleSignInButton redirectPath="/app" />
              <div className="relative">
                <div className="absolute inset-0 flex items-center"><span className="w-full border-t" /></div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card px-2 text-muted-foreground">or use email</span>
                </div>
              </div>
            </div>
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">Email</Label>
                    <Input 
                      id="login-email" 
                      type="email" 
                      value={formData.email} 
                      onChange={(e) => setFormData({...formData, email: e.target.value})} 
                      required 
                      placeholder="staff@lawfirm.com" 
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="login-password">Password</Label>
                    <div className="relative">
                      <Input 
                        id="login-password" 
                        type={showPassword ? "text" : "password"} 
                        value={formData.password} 
                        onChange={(e) => setFormData({...formData, password: e.target.value})} 
                        required 
                        placeholder="••••••••" 
                      />
                      <Button 
                        type="button" 
                        variant="ghost" 
                        size="icon" 
                        className="absolute right-0 top-0"
                        aria-label={showPassword ? "Hide password" : "Show password"} 
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                  <Button type="submit" variant="hero" className="w-full" disabled={isLoading}>
                    {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Signing in...</> : "Sign In"}
                  </Button>
                </form>
            <p className="mt-4 text-sm text-muted-foreground">Staff access is by invitation from your firm administrator.</p>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-primary-foreground/70 mt-6">
          Client? <Link to="/client-login" className="text-accent hover:underline">Login here</Link>
        </p>
      </div>
    </div>
  );
};

export default FirmLoginPage;