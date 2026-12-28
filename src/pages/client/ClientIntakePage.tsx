import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, Loader2, ArrowRight, ArrowLeft, Save, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useClientProfile, useClientMatters, useActiveClientMatter } from "@/hooks/useClientData";
import { useSuiteConfiguration } from "@/hooks/useSuiteData";
import { getEnabledPracticeAreas } from "@/components/layout/staff-nav-config";
import { ClientMatterSwitcher } from "@/components/client/ClientMatterSwitcher";
import { httpClient } from "@/services";
import { caseTypeLabels } from "@/lib/types";
import { InjuryIntakeStep } from "@/components/client/InjuryIntakeStep";
import { GeneralIntakeStep } from "@/components/client/GeneralIntakeStep";

const immigrationSteps = [
  { key: "personal", title: "Personal Information" },
  { key: "immigration", title: "Immigration History" },
  { key: "family", title: "Family Information" },
  { key: "employment", title: "Employment & Education" },
  { key: "additional", title: "Additional Details" },
];

const injurySteps = [
  { key: "personal", title: "Personal Information" },
  { key: "injury", title: "Injury Details" },
  { key: "family", title: "Family Information" },
  { key: "additional", title: "Additional Details" },
];

const generalSteps = [
  { key: "personal", title: "Personal & Contact Information" },
  { key: "general_matter", title: "Matter & Legal Issue" },
  { key: "parties", title: "Involved Parties" },
  { key: "documents_goals", title: "Documents & Goals" },
];

const ClientIntakePage = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const practiceParam = searchParams.get("practice");
  const { user, loading: authLoading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useClientProfile();
  const { data: matters } = useClientMatters();
  const { activeMatter: currentMatter, setActiveMatterId } = useActiveClientMatter(matters);
  const { data: suiteConfig } = useSuiteConfiguration();
  const [togglesTrigger, setTogglesTrigger] = useState(0);

  useEffect(() => {
    const handler = () => setTogglesTrigger((v) => v + 1);
    window.addEventListener("serawit:practice-toggles-changed", handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener("serawit:practice-toggles-changed", handler);
      window.removeEventListener("storage", handler);
    };
  }, []);

  const enabledAreas = useMemo(() => {
    return getEnabledPracticeAreas(suiteConfig?.areas ?? []);
  }, [suiteConfig?.areas, togglesTrigger]);

  const isImmiEnabled = enabledAreas.some((a) => a.key === "immigration");
  const isInjuryEnabled = enabledAreas.some((a) => a.key === "personal_injury" || a.key === "injury");

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<Record<string, any>>({});

  const [selectedCategory, setSelectedCategory] = useState<string>("");

  // Sync category whenever active matter, booking info, or practice param changes (no pre-picked default)
  useEffect(() => {
    if (practiceParam === "injury" || practiceParam === "personal_injury") {
      if (isInjuryEnabled) {
        setSelectedCategory("injury");
        return;
      }
    } else if (practiceParam === "immigration") {
      if (isImmiEnabled) {
        setSelectedCategory("immigration");
        return;
      }
    } else if (practiceParam) {
      setSelectedCategory(practiceParam);
      return;
    }

    // Check if client came from a recent booking first
    try {
      const savedBooking = localStorage.getItem("pp_last_booking");
      if (savedBooking) {
        const parsed = JSON.parse(savedBooking);
        if (parsed?.practiceArea) {
          setSelectedCategory(parsed.practiceArea === "personal_injury" ? (isInjuryEnabled ? "injury" : "general") : parsed.practiceArea);
          return;
        }
      }
    } catch {}

    if (currentMatter?.case_type === "PERSONAL_INJURY") {
      setSelectedCategory(isInjuryEnabled ? "injury" : "");
      return;
    }
    if (currentMatter?.case_type === "NOT_SURE") {
      setSelectedCategory("not_sure");
      return;
    }
    if (currentMatter?.case_type && currentMatter.case_type !== "GENERAL_LEGAL") {
      const ctUpper = currentMatter.case_type.toUpperCase();
      if (["GREEN_CARD","CITIZENSHIP","TPS","FAMILY_PETITION","ASYLUM","OTHER_IMMIGRATION","H1B","I130","I485"].includes(ctUpper)) {
        setSelectedCategory(isImmiEnabled ? "immigration" : "");
      }
      // Leave blank for other case types so the client picks the right area
      return;
    }
    // No context — leave blank so the client picks
  }, [currentMatter?.case_type, practiceParam, isInjuryEnabled, isImmiEnabled]);

  // If currently selected category gets disabled, fallback to general
  useEffect(() => {
    if (selectedCategory === "injury" && !isInjuryEnabled) {
      setSelectedCategory("");
    } else if (selectedCategory === "immigration" && !isImmiEnabled) {
      setSelectedCategory("");
    }
  }, [selectedCategory, isInjuryEnabled, isImmiEnabled]);

  const intakeSteps =
    selectedCategory === "injury"
      ? injurySteps
      : selectedCategory === "immigration"
      ? immigrationSteps
      : generalSteps;

  // Load saved responses
  useEffect(() => {
    if (profile?.id && currentMatter?.id) {
      loadSavedResponses();
    }
  }, [profile?.id, currentMatter?.id]);

  const loadSavedResponses = async () => {
    if (!profile?.id) return;
    try {
      const data = await httpClient.get<any[]>("/intakes", {
        client_id: profile.id,
        matter_id: currentMatter?.id || undefined,
      });

      if (data && Array.isArray(data)) {
        const merged: Record<string, any> = {};
        data.forEach(row => {
          if (row.responses) Object.assign(merged, row.responses);
        });
        setFormData(merged);
        if (merged.intakeCategory) {
          setSelectedCategory(merged.intakeCategory);
        }
      }
    } catch (err) {
      console.error("Error loading intake responses:", err);
    }
  };

  const saveProgress = async () => {
    if (!profile?.id) return;
    
    setSaving(true);
    try {
      const stepKey = intakeSteps[step].key;
      await httpClient.post("/intakes", {
        client_id: profile.id,
        matter_id: currentMatter?.id || null,
        tenant_id: profile.tenant_id,
        step_key: stepKey,
        responses: {
          ...formData,
          intakeCategory: selectedCategory,
        },
      });
      
      toast({ title: "Progress saved" });
    } catch (error) {
      console.error("Error saving:", error);
    } finally {
      setSaving(false);
    }
  };

  const handleNext = async () => {
    await saveProgress();
    if (step < intakeSteps.length - 1) {
      setStep(step + 1);
    } else {
      toast({ title: "Intake Complete!", description: "Your information has been submitted." });
      navigate("/client");
    }
  };

  const handleBack = () => {
    if (step > 0) setStep(step - 1);
  };

  const updateField = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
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

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Client Intake</h1>
          <p className="text-sm text-muted-foreground">Complete the steps below to submit your case details</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ClientMatterSwitcher
            matters={matters}
            activeMatterId={currentMatter?.id}
            onSelect={setActiveMatterId}
          />
          <Button variant="outline" size="sm" onClick={() => navigate("/client")}>
            Back to Dashboard
          </Button>
        </div>
      </div>

      {/* Category selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-card border border-border shadow-sm">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-accent" />
            <span className="text-sm font-semibold text-foreground">Intake Practice Area</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Select the legal practice area for this matter to customize your intake form
          </p>
        </div>
        <Select
          value={selectedCategory}
          onValueChange={(val: any) => {
            setSelectedCategory(val);
            setStep(0);
            updateField("intakeCategory", val);
          }}
        >
          <SelectTrigger className="w-full sm:w-[260px] bg-background">
            <SelectValue placeholder="Select a practice area..." />
          </SelectTrigger>
          <SelectContent className="bg-popover">
            {isImmiEnabled && <SelectItem value="immigration">Immigration Law</SelectItem>}
            {isInjuryEnabled && <SelectItem value="injury">Personal Injury</SelectItem>}
            {enabledAreas
              .filter((a) => a.key !== "immigration" && a.key !== "personal_injury")
              .map((a) => (
                <SelectItem key={a.key} value={a.key}>
                  {a.title}
                </SelectItem>
              ))}
            <SelectItem value="general">General Legal Matter</SelectItem>
            <SelectItem value="not_sure">Not sure</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {!selectedCategory ? (
        <Card>
          <CardContent className="py-10 text-center space-y-2">
            <p className="text-sm font-medium text-foreground">
              Choose a Practice Area above to begin your intake form.
            </p>
            <p className="text-xs text-muted-foreground">
              If you are unsure which area fits your situation, select &ldquo;Not sure&rdquo;.
            </p>
          </CardContent>
        </Card>
      ) : (
      <div>
        {/* Progress Stepper */}
        <div className="flex items-center justify-between mb-6">
          {intakeSteps.map((s, i) => (
            <div key={s.key} className="flex items-center">
              <div
                className={`flex items-center justify-center w-9 h-9 rounded-full font-medium text-xs tabular-nums border transition-colors ${
                  i < step
                    ? "bg-success text-success-foreground border-success"
                    : i === step
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted text-muted-foreground border-border"
                }`}
              >
                {i < step ? <Check className="h-4 w-4" /> : i + 1}
              </div>
              {i < intakeSteps.length - 1 && (
                <div className={`w-8 sm:w-16 h-px mx-1.5 ${i < step ? "bg-success" : "bg-border"}`} />
              )}
            </div>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{intakeSteps[step].title}</CardTitle>
            <CardDescription>
              Step {step + 1} of {intakeSteps.length}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {(() => {
              const currentKey = intakeSteps[step].key;
              return (
                <>
                  {currentKey === "personal" && (
                    <>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>First Name *</Label>
                          <Input 
                            value={formData.firstName || ""} 
                            onChange={(e) => updateField("firstName", e.target.value)} 
                            placeholder="John"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Last Name *</Label>
                          <Input 
                            value={formData.lastName || ""} 
                            onChange={(e) => updateField("lastName", e.target.value)} 
                            placeholder="Doe"
                          />
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Phone *</Label>
                          <Input 
                            type="tel" 
                            value={formData.phone || ""} 
                            onChange={(e) => updateField("phone", e.target.value)} 
                            placeholder="(305) 555-0123"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Email *</Label>
                          <Input 
                            type="email" 
                            value={formData.email || profile?.email || user?.email || ""} 
                            onChange={(e) => updateField("email", e.target.value)} 
                            placeholder="john.doe@example.com"
                          />
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Date of Birth</Label>
                          <Input 
                            type="date" 
                            value={formData.dateOfBirth || ""} 
                            onChange={(e) => updateField("dateOfBirth", e.target.value)}
                          />
                        </div>

                        {selectedCategory === "immigration" ? (
                          <div className="space-y-2">
                            <Label>Country of Birth *</Label>
                            <Input 
                              value={formData.countryOfBirth || ""} 
                              onChange={(e) => updateField("countryOfBirth", e.target.value)} 
                              placeholder="e.g. Mexico, Ethiopia, Canada"
                            />
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <Label>Preferred Contact Method</Label>
                            <Select 
                              value={formData.preferredContact || "email"} 
                              onValueChange={(v) => updateField("preferredContact", v)}
                            >
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent className="bg-popover">
                                <SelectItem value="email">Email</SelectItem>
                                <SelectItem value="phone">Phone Call</SelectItem>
                                <SelectItem value="sms">Text / SMS</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>

                      {selectedCategory === "immigration" && (
                        <div className="space-y-2">
                          <Label>Alien Registration Number (A-Number, if any)</Label>
                          <Input 
                            value={formData.alienNumber || ""} 
                            onChange={(e) => updateField("alienNumber", e.target.value)} 
                            placeholder="A123456789"
                          />
                        </div>
                      )}

                      <div className="space-y-2">
                        <Label>Current Residential Address *</Label>
                        <Textarea 
                          value={formData.currentAddress || ""} 
                          onChange={(e) => updateField("currentAddress", e.target.value)} 
                          placeholder="123 Main St, Miami, FL 33101"
                          rows={2}
                        />
                      </div>
                    </>
                  )}

                  {/* General Legal Matter Steps */}
                  {(currentKey === "general_matter" || currentKey === "parties" || currentKey === "documents_goals") && (
                    <GeneralIntakeStep stepKey={currentKey} formData={formData} updateField={updateField} />
                  )}

                  {/* Personal Injury Step */}
                  {currentKey === "injury" && (
                    <InjuryIntakeStep formData={formData} updateField={updateField} />
                  )}

                  {/* Immigration Steps */}
                  {currentKey === "immigration" && (
                    <>
                      <div className="space-y-2">
                        <Label>Current Immigration Status *</Label>
                        <Select 
                          value={formData.immigrationStatus || ""} 
                          onValueChange={(v) => updateField("immigrationStatus", v)}
                        >
                          <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
                          <SelectContent className="bg-popover">
                            <SelectItem value="citizen">U.S. Citizen</SelectItem>
                            <SelectItem value="permanent_resident">Permanent Resident (Green Card)</SelectItem>
                            <SelectItem value="work_visa">Work Visa (H-1B, L-1, etc.)</SelectItem>
                            <SelectItem value="student_visa">Student Visa (F-1, J-1)</SelectItem>
                            <SelectItem value="tps">TPS</SelectItem>
                            <SelectItem value="daca">DACA</SelectItem>
                            <SelectItem value="asylum">Asylee/Refugee</SelectItem>
                            <SelectItem value="undocumented">Undocumented</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Date of Last Entry to the U.S.</Label>
                        <Input 
                          type="date" 
                          value={formData.lastEntryDate || ""} 
                          onChange={(e) => updateField("lastEntryDate", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>How did you enter the U.S.?</Label>
                        <RadioGroup 
                          value={formData.entryMethod || ""} 
                          onValueChange={(v) => updateField("entryMethod", v)}
                        >
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="visa" id="visa" />
                            <Label htmlFor="visa">With a visa</Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="border" id="border" />
                            <Label htmlFor="border">Crossed the border without inspection</Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="parole" id="parole" />
                            <Label htmlFor="parole">Paroled</Label>
                          </div>
                        </RadioGroup>
                      </div>
                      <div className="space-y-2">
                        <Label>Have you ever been arrested or detained?</Label>
                        <RadioGroup 
                          value={formData.hasArrests || ""} 
                          onValueChange={(v) => updateField("hasArrests", v)}
                        >
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="yes" id="arrest-yes" />
                            <Label htmlFor="arrest-yes">Yes</Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="no" id="arrest-no" />
                            <Label htmlFor="arrest-no">No</Label>
                          </div>
                        </RadioGroup>
                      </div>
                      {formData.hasArrests === "yes" && (
                        <div className="space-y-2">
                          <Label>Please explain the circumstances</Label>
                          <Textarea 
                            value={formData.arrestDetails || ""} 
                            onChange={(e) => updateField("arrestDetails", e.target.value)} 
                            placeholder="Provide details about the arrest/detention..."
                            rows={3}
                          />
                        </div>
                      )}
                    </>
                  )}

                  {currentKey === "family" && (
                    <>
                      <div className="space-y-2">
                        <Label>Marital Status</Label>
                        <Select 
                          value={formData.maritalStatus || ""} 
                          onValueChange={(v) => updateField("maritalStatus", v)}
                        >
                          <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
                          <SelectContent className="bg-popover">
                            <SelectItem value="single">Single (Never Married)</SelectItem>
                            <SelectItem value="married">Married</SelectItem>
                            <SelectItem value="divorced">Divorced</SelectItem>
                            <SelectItem value="widowed">Widowed</SelectItem>
                            <SelectItem value="separated">Separated</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {formData.maritalStatus === "married" && (
                        <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                          <h4 className="font-medium text-sm">Spouse Information</h4>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label>Spouse Full Name</Label>
                              <Input 
                                value={formData.spouseName || ""} 
                                onChange={(e) => updateField("spouseName", e.target.value)}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Spouse Date of Birth</Label>
                              <Input 
                                type="date" 
                                value={formData.spouseDob || ""} 
                                onChange={(e) => updateField("spouseDob", e.target.value)}
                              />
                            </div>
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label>Spouse Country of Birth</Label>
                              <Input 
                                value={formData.spouseCountry || ""} 
                                onChange={(e) => updateField("spouseCountry", e.target.value)}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Spouse Immigration Status</Label>
                              <Select 
                                value={formData.spouseStatus || ""} 
                                onValueChange={(v) => updateField("spouseStatus", v)}
                              >
                                <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
                                <SelectContent className="bg-popover">
                                  <SelectItem value="citizen">U.S. Citizen</SelectItem>
                                  <SelectItem value="permanent_resident">Permanent Resident</SelectItem>
                                  <SelectItem value="visa">Visa Holder</SelectItem>
                                  <SelectItem value="undocumented">Undocumented</SelectItem>
                                  <SelectItem value="other">Other</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label>Number of Children</Label>
                        <Input 
                          type="number" 
                          min="0"
                          value={formData.numChildren || "0"} 
                          onChange={(e) => updateField("numChildren", e.target.value)}
                        />
                      </div>
                    </>
                  )}

                  {currentKey === "employment" && (
                    <>
                      <div className="space-y-2">
                        <Label>Current Employment Status</Label>
                        <Select 
                          value={formData.employmentStatus || ""} 
                          onValueChange={(v) => updateField("employmentStatus", v)}
                        >
                          <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
                          <SelectContent className="bg-popover">
                            <SelectItem value="employed_full">Employed Full-Time</SelectItem>
                            <SelectItem value="employed_part">Employed Part-Time</SelectItem>
                            <SelectItem value="self_employed">Self-Employed</SelectItem>
                            <SelectItem value="unemployed">Unemployed</SelectItem>
                            <SelectItem value="student">Student</SelectItem>
                            <SelectItem value="retired">Retired</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Employer Name (if applicable)</Label>
                        <Input 
                          value={formData.employerName || ""} 
                          onChange={(e) => updateField("employerName", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Job Title</Label>
                        <Input 
                          value={formData.jobTitle || ""} 
                          onChange={(e) => updateField("jobTitle", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Highest Level of Education</Label>
                        <Select 
                          value={formData.education || ""} 
                          onValueChange={(v) => updateField("education", v)}
                        >
                          <SelectTrigger><SelectValue placeholder="Select level" /></SelectTrigger>
                          <SelectContent className="bg-popover">
                            <SelectItem value="none">No formal education</SelectItem>
                            <SelectItem value="elementary">Elementary School</SelectItem>
                            <SelectItem value="high_school">High School</SelectItem>
                            <SelectItem value="some_college">Some College</SelectItem>
                            <SelectItem value="bachelors">Bachelor's Degree</SelectItem>
                            <SelectItem value="masters">Master's Degree</SelectItem>
                            <SelectItem value="doctorate">Doctorate</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Do you speak English?</Label>
                        <RadioGroup 
                          value={formData.speaksEnglish || ""} 
                          onValueChange={(v) => updateField("speaksEnglish", v)}
                        >
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="fluent" id="eng-fluent" />
                            <Label htmlFor="eng-fluent">Fluent</Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="intermediate" id="eng-intermediate" />
                            <Label htmlFor="eng-intermediate">Intermediate</Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="basic" id="eng-basic" />
                            <Label htmlFor="eng-basic">Basic</Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="none" id="eng-none" />
                            <Label htmlFor="eng-none">No</Label>
                          </div>
                        </RadioGroup>
                      </div>
                    </>
                  )}

                  {currentKey === "additional" && (
                    <>
                      <div className="space-y-2">
                        <Label>What immigration benefit are you seeking?</Label>
                        <Select 
                          value={formData.benefitSeeking || ""} 
                          onValueChange={(v) => updateField("benefitSeeking", v)}
                        >
                          <SelectTrigger><SelectValue placeholder="Select benefit" /></SelectTrigger>
                          <SelectContent className="bg-popover">
                            {Object.entries(caseTypeLabels).map(([k, v]) => (
                              <SelectItem key={k} value={k}>{v}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Have you filed any immigration applications before?</Label>
                        <RadioGroup 
                          value={formData.previousApplications || ""} 
                          onValueChange={(v) => updateField("previousApplications", v)}
                        >
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="yes" id="prev-yes" />
                            <Label htmlFor="prev-yes">Yes</Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="no" id="prev-no" />
                            <Label htmlFor="prev-no">No</Label>
                          </div>
                        </RadioGroup>
                      </div>
                      {formData.previousApplications === "yes" && (
                        <div className="space-y-2">
                          <Label>Please describe previous applications</Label>
                          <Textarea 
                            value={formData.previousApplicationDetails || ""} 
                            onChange={(e) => updateField("previousApplicationDetails", e.target.value)} 
                            rows={3}
                          />
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label>Is there anything else we should know about your case?</Label>
                        <Textarea 
                          value={formData.additionalInfo || ""} 
                          onChange={(e) => updateField("additionalInfo", e.target.value)} 
                          placeholder="Any additional information..."
                          rows={4}
                        />
                      </div>
                    </>
                  )}
                </>
              );
            })()}

            {/* Navigation buttons */}
            <div className="flex justify-between pt-4 border-t">
              <Button 
                variant="outline" 
                onClick={handleBack} 
                disabled={step === 0}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />Back
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={saveProgress} disabled={saving}>
                  <Save className="mr-2 h-4 w-4" />
                  {saving ? "Saving..." : "Save"}
                </Button>
                <Button onClick={handleNext}>
                  {step === intakeSteps.length - 1 ? "Submit" : "Next"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      )}
    </div>
  );
};

export default ClientIntakePage;
