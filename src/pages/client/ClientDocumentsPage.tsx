import { ProtectedFileButton } from "@/features/files/ProtectedFileButton";
import { useState, useMemo, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Scale, LogOut, FileText, Upload, Check, AlertCircle, Clock, Loader2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useClientProfile, useClientDocuments, useClientMatters } from "@/hooks/useClientData";
import { useSuiteConfiguration } from "@/hooks/useSuiteData";
import { getEnabledPracticeAreas } from "@/components/layout/staff-nav-config";
import { documentService } from "@/services";
import { format } from "date-fns";
import { InjuryDocumentChecklist } from "@/components/client/InjuryDocumentChecklist";

const documentTypes = [
  { value: "PASSPORT", label: "Passport" },
  { value: "BIRTH_CERTIFICATE", label: "Birth Certificate" },
  { value: "MARRIAGE_CERTIFICATE", label: "Marriage Certificate" },
  { value: "DIVORCE_DECREE", label: "Divorce Decree" },
  { value: "NATIONAL_ID", label: "National ID" },
  { value: "VISA_PAGE", label: "Visa Page" },
  { value: "I94", label: "I-94" },
  { value: "IMMIGRATION_NOTICE", label: "Immigration Notice" },
  { value: "EMPLOYMENT_RECORDS", label: "Employment Records" },
  { value: "FINANCIAL_DOCUMENTS", label: "Financial Documents" },
  { value: "MEDICAL_RECORDS", label: "Medical Records" },
  { value: "POLICE_REPORTS", label: "Police Reports" },
  { value: "EVIDENCE_SUPPORTING", label: "Supporting Evidence" },
  { value: "PHOTOS", label: "Photos" },
  { value: "AFFIDAVITS", label: "Affidavits" },
  { value: "COURT_DOCUMENTS", label: "Court Documents" },
  { value: "OTHER", label: "Other" },
];

const statusConfig = {
  PENDING: { icon: Clock, label: "Pending Review", variant: "pending" as const, color: "text-warning" },
  APPROVED: { icon: Check, label: "Approved", variant: "success" as const, color: "text-success" },
  NEEDS_REVISION: { icon: AlertCircle, label: "Needs Revision", variant: "destructive" as const, color: "text-destructive" },
};

const ClientDocumentsPage = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user, signOut, loading: authLoading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useClientProfile();
  const { data: documents, isLoading: docsLoading, refetch } = useClientDocuments();
  const { data: matters } = useClientMatters();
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

  const isInjuryEnabled = enabledAreas.some((a) => a.key === "personal_injury" || a.key === "injury");
  const hasInjuryMatter = isInjuryEnabled && matters?.some((m) => m.case_type === "PERSONAL_INJURY");
  const [uploading, setUploading] = useState(false);
  const [selectedType, setSelectedType] = useState("");
  const [otherTypeText, setOtherTypeText] = useState("");

  const handleLogout = async () => {
    await signOut();
    navigate("/login");
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile || !selectedType) {
      toast({ title: "Error", description: "Please select a document type first", variant: "destructive" });
      return;
    }

    setUploading(true);
    try {
      const fakeUrl = `/uploads/${profile.id}/${Date.now()}_${file.name}`;

      await documentService.createDocument({
        client_id: profile.id,
        tenant_id: profile.tenant_id,
        file_name: file.name,
        file_url: fakeUrl,
        document_type: selectedType as any,
        document_type_other_text: selectedType === "OTHER" ? otherTypeText : null,
        mime_type: file.type,
        uploaded_by: "CLIENT",
        status: "PENDING",
      });

      toast({ title: "Document uploaded successfully" });
      setSelectedType("");
      setOtherTypeText("");
      refetch();
    } catch (error: any) {
      console.error("Upload error:", error);
      toast({ title: "Upload failed", description: error.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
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
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-card">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/client" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-primary flex items-center justify-center">
              <Scale className="h-4 w-4 text-accent" />
            </div>
            <span className="font-display font-bold">Documents</span>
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

        {/* Per-category injury checklist */}
        {hasInjuryMatter && profile && (
          <div className="mb-8">
            <InjuryDocumentChecklist
              profile={profile}
              documents={documents}
              onUploaded={refetch}
            />
          </div>
        )}

        {/* Upload Section */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5" />
              Upload New Document
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Document Type *</Label>
                <Select value={selectedType} onValueChange={setSelectedType}>
                  <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                  <SelectContent className="bg-popover max-h-60">
                    {documentTypes.map(dt => (
                      <SelectItem key={dt.value} value={dt.value}>{dt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {selectedType === "OTHER" && (
                <div className="space-y-2">
                  <Label>Describe Document</Label>
                  <Input 
                    value={otherTypeText} 
                    onChange={(e) => setOtherTypeText(e.target.value)}
                    placeholder="e.g., Utility Bill"
                  />
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label>Select File</Label>
              <Input 
                type="file" 
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                onChange={handleFileUpload}
                disabled={!selectedType || uploading}
              />
              <p className="text-xs text-muted-foreground">
                Accepted formats: PDF, JPG, PNG, DOC, DOCX. Max size: 10MB
              </p>
            </div>
            {uploading && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Uploading...
              </div>
            )}
          </CardContent>
        </Card>

        {/* Documents List */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Your Documents
            </CardTitle>
          </CardHeader>
          <CardContent>
            {docsLoading ? (
              <div className="text-center py-8">
                <Loader2 className="h-6 w-6 animate-spin mx-auto" />
              </div>
            ) : !documents?.length ? (
              <div className="text-center py-8 text-muted-foreground">
                <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No documents uploaded yet</p>
              </div>
            ) : (
              <div className="space-y-3">
                {documents.map((doc) => {
                  const status = statusConfig[doc.status as keyof typeof statusConfig] || statusConfig.PENDING;
                  const StatusIcon = status.icon;
                  const docTypeLabel = documentTypes.find(dt => dt.value === doc.document_type)?.label || doc.document_type;

                  return (
                    <div 
                      key={doc.id} 
                      className="flex items-center justify-between p-4 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className="p-2 rounded-lg bg-primary/10">
                          <FileText className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <div className="font-medium">{doc.file_name}</div>
                          <div className="text-sm text-muted-foreground">
                            {docTypeLabel} • {format(new Date(doc.created_at!), "MMM d, yyyy")}
                          </div>
                          {doc.staff_comment && (
                            <div className="text-sm text-warning mt-1">
                              Comment: {doc.staff_comment}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant={status.variant}>
                          <StatusIcon className="h-3 w-3 mr-1" />
                          {status.label}
                        </Badge>
                        <Button variant="outline" size="sm" asChild>
                          <ProtectedFileButton fileName={doc.file_name} load={() => documentService.getFile(doc.id)}>
                            View
                          </ProtectedFileButton>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ClientDocumentsPage;
