import { ProtectedFileButton } from "@/features/files/ProtectedFileButton";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, Check, Loader2, FolderOpen, Upload, Download, RefreshCw } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useClientProfile, useClientDocuments, useClientMatters, useActiveClientMatter } from "@/hooks/useClientData";
import { DOCUMENT_CHECKLISTS } from "@/lib/constants";
import { documentTypeLabels } from "@/lib/types";
import { documentService } from "@/services";
import { Page, PageHeader, EmptyState } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";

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

const ClientDocumentsContent = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: profile } = useClientProfile();
  const { data: matters } = useClientMatters();
  const { activeMatter } = useActiveClientMatter(matters);
  const { data: documents, isLoading, refetch } = useClientDocuments();

  const checklistTypes = (activeMatter?.case_type && DOCUMENT_CHECKLISTS[activeMatter.case_type as keyof typeof DOCUMENT_CHECKLISTS]) || [];
  const orderedDocumentTypes = [
    ...documentTypes.filter((dt) => checklistTypes.includes(dt.value as any)),
    ...documentTypes.filter((dt) => dt.value !== "OTHER" && !checklistTypes.includes(dt.value as any)),
    ...documentTypes.filter((dt) => dt.value === "OTHER"),
  ];

  const [uploading, setUploading] = useState(false);
  const [selectedType, setSelectedType] = useState("");
  const [selectedMatterId, setSelectedMatterId] = useState<string>("");
  const [otherTypeText, setOtherTypeText] = useState("");
  const [reuploadDocId, setReuploadDocId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectedMatterId && matters?.some((m) => m.id === selectedMatterId)) return;
    const defaultMatter = activeMatter || (matters && matters.length > 0 ? matters[0] : null);
    if (defaultMatter?.id) {
      setSelectedMatterId(defaultMatter.id);
    }
  }, [activeMatter, matters, selectedMatterId]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile || !selectedType) {
      toast({ title: "Error", description: "Please select a document type first", variant: "destructive" });
      return;
    }
    if (matters && matters.length > 0 && !selectedMatterId) {
      toast({ title: "Case required", description: "Please select a case / matter for this document", variant: "destructive" });
      return;
    }

    const { validateFile } = await import("@/lib/fileValidation");
    const validationError = validateFile(file);
    if (validationError) {
      toast({ title: "Upload blocked", description: validationError, variant: "destructive" });
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("client_id", profile.id);
      formData.append("tenant_id", profile.tenant_id);
      if (selectedMatterId && selectedMatterId !== "none") {
        formData.append("matter_id", selectedMatterId);
      }
      formData.append("document_type", selectedType);
      if (selectedType === "OTHER" && otherTypeText) {
        formData.append("document_type_other_text", otherTypeText);
      }
      if (reuploadDocId) {
        formData.append("replace_document_id", reuploadDocId);
      }
      formData.append("uploaded_by", "CLIENT");

      await documentService.uploadFile(formData);

      const { logAudit } = await import("@/hooks/useAuditLog");
      await logAudit({
        action: reuploadDocId ? "document.reuploaded" : "document.uploaded",
        entity_type: "document",
        entity_id: reuploadDocId || profile.id,
        metadata: { file_name: file.name, document_type: selectedType, size: file.size },
      });

      toast({ title: reuploadDocId ? "Document re-uploaded and updated" : "Document uploaded successfully" });
      setReuploadDocId(null);
      setSelectedType("");
      setOtherTypeText("");
      e.target.value = "";
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["client-documents"] }),
        queryClient.invalidateQueries({ queryKey: ["documents"] }),
        queryClient.invalidateQueries({ queryKey: ["client-dashboard-stats"] }),
      ]);
      refetch();
    } catch (error: any) {
      console.error("Upload error:", error);
      toast({ title: "Upload failed", description: error.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleReuploadTrigger = (doc: any) => {
    setReuploadDocId(doc.id);
    setSelectedType(doc.document_type || "OTHER");
    if (doc.matter_id) setSelectedMatterId(doc.matter_id);
    if (doc.document_type_other_text) setOtherTypeText(doc.document_type_other_text);
    setTimeout(() => fileInputRef.current?.click(), 50);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const sharedByFirm = documents?.filter((d) => d.uploaded_by === "STAFF") || [];
  const clientDocs = documents?.filter((d) => d.uploaded_by !== "STAFF") || [];
  const pendingDocs = clientDocs.filter((d) => {
    const st = String(d.status || "PENDING").toUpperCase();
    return st === "PENDING" || st === "NEEDS_REVISION" || st === "REJECTED" || st === "REQUESTED";
  });
  const approvedDocs = clientDocs.filter((d) => d.status === "APPROVED");

  return (
    <Page className="max-w-4xl">
      <PageHeader
        title="Documents"
        description="Upload and manage your case documents"
        actions={
          <Badge variant="outline" className="gap-1.5 font-normal">
            <FolderOpen className="h-3.5 w-3.5" />
            {documents?.length || 0} Files
          </Badge>
        }
      />

      {/* Upload Section */}
      <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
        <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
          <CardTitle className="text-base font-semibold">Upload New Document</CardTitle>
          <CardDescription>Select document type and upload your file securely</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-sm font-medium">Document Type *</Label>
              <Select value={selectedType} onValueChange={setSelectedType}>
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent className="bg-popover max-h-60">
                  {orderedDocumentTypes.map((dt) => (
                    <SelectItem key={dt.value} value={dt.value}>
                      {dt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {matters && matters.length > 0 && (
              <div className="space-y-2">
                <Label className="text-sm font-medium">Case / Matter *</Label>
                <Select value={selectedMatterId} onValueChange={setSelectedMatterId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a case" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover max-h-60">
                    {matters.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {selectedType === "OTHER" && (
              <div className="space-y-2 sm:col-span-2">
                <Label className="text-sm font-medium">Describe Document</Label>
                <Input
                  value={otherTypeText}
                  onChange={(e) => setOtherTypeText(e.target.value)}
                  placeholder="e.g., Utility Bill"
                />
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label className="text-sm font-medium">Select File</Label>
            <Input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.txt"
              onChange={handleFileUpload}
              disabled={!selectedType || uploading}
              className="cursor-pointer border-dashed"
            />
            <p className="text-xs text-muted-foreground">
              Accepted formats: PDF, JPG, PNG, DOC, DOCX, TXT. Max size: 10MB
            </p>
          </div>
          {uploading && (
            <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-3 text-sm text-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Uploading your document...</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Required Document Checklist */}
      {checklistTypes.length > 0 && (
        <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
          <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
            <CardTitle className="text-base font-semibold">Case Document Checklist</CardTitle>
            <CardDescription>
              {activeMatter?.title ? `Required documents for ${activeMatter.title}` : "Required documents for your case"}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2 pt-4">
            {checklistTypes.map((docTypeKey) => {
              const label =
                documentTypes.find((dt) => dt.value === docTypeKey)?.label ||
                (documentTypeLabels as Record<string, string>)[docTypeKey] ||
                docTypeKey;
              const existing = clientDocs.find(
                (d) =>
                  d.document_type === docTypeKey &&
                  (!activeMatter?.id || !d.matter_id || d.matter_id === activeMatter.id)
              );
              const existingStatus = String(existing?.status || "").toUpperCase();
              const isSatisfied = existingStatus === "APPROVED" || existingStatus === "PENDING";
              return (
                <div
                  key={docTypeKey}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-raised/20 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{label}</div>
                    <div className="text-xs text-muted-foreground">
                      {existing ? existingStatus.replace(/_/g, " ") : "Missing"}
                    </div>
                  </div>
                  {isSatisfied ? (
                    <StatusBadge status={existingStatus} />
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setReuploadDocId(existing?.id || null);
                        setSelectedType(docTypeKey);
                        if (activeMatter?.id) setSelectedMatterId(activeMatter.id);
                        setTimeout(() => fileInputRef.current?.click(), 50);
                      }}
                    >
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                      Upload
                    </Button>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Shared by Legal Team */}
      {sharedByFirm.length > 0 && (
        <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
          <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
            <CardTitle className="text-base font-semibold">Shared by Your Legal Team</CardTitle>
            <CardDescription>{sharedByFirm.length} firm-uploaded file(s)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {sharedByFirm.map((doc) => {
              const docTypeLabel =
                documentTypes.find((dt) => dt.value === doc.document_type)?.label ||
                (documentTypeLabels as Record<string, string>)[doc.document_type] ||
                doc.document_type;
              return (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/60 bg-raised/30 hover:bg-raised/60 transition-colors p-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-background">
                      <FileText className="h-4 w-4 text-foreground" />
                    </div>
                    <div>
                      <div className="text-sm font-medium">{doc.file_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {docTypeLabel} · {format(new Date(doc.created_at!), "MMM d, yyyy")}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <ProtectedFileButton download fileName={doc.file_name} load={() => documentService.getFile(doc.id)}>
                        <Download className="h-3.5 w-3.5 mr-1.5" />
                        Download
                      </ProtectedFileButton>
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Pending Review */}
      {pendingDocs.length > 0 && (
        <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
          <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
            <CardTitle className="text-base font-semibold">Pending Review</CardTitle>
            <CardDescription>{pendingDocs.length} document(s) awaiting review or revision</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {pendingDocs.map((doc) => {
              const docTypeLabel =
                documentTypes.find((dt) => dt.value === doc.document_type)?.label ||
                (documentTypeLabels as Record<string, string>)[doc.document_type] ||
                doc.document_type;

              return (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/60 bg-raised/30 hover:bg-raised/60 transition-colors p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted/60">
                      <FileText className="h-4 w-4 text-foreground" />
                    </div>
                    <div>
                      <div className="text-sm font-medium">{doc.file_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {docTypeLabel} · {format(new Date(doc.created_at!), "MMM d, yyyy")}
                      </div>
                      {doc.staff_comment && (
                        <div className="mt-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-1.5 text-xs text-destructive">
                          <strong>Action Required:</strong> {doc.staff_comment}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={doc.status || "PENDING"} />
                    {["NEEDS_REVISION", "REJECTED", "REQUESTED"].includes(String(doc.status || "").toUpperCase()) && (
                      <Button variant="outline" size="sm" onClick={() => handleReuploadTrigger(doc)}>
                        {String(doc.status || "").toUpperCase() === "REQUESTED" ? (
                          <>
                            <Upload className="h-3.5 w-3.5 mr-1.5" />
                            Upload
                          </>
                        ) : (
                          <>
                            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                            Re-upload
                          </>
                        )}
                      </Button>
                    )}
                    <Button variant="outline" size="sm" asChild>
                      <ProtectedFileButton fileName={doc.file_name} load={() => documentService.getFile(doc.id)}>
                        View
                      </ProtectedFileButton>
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Approved Documents */}
      <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
        <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
          <CardTitle className="text-base font-semibold">Approved Documents</CardTitle>
          <CardDescription>{approvedDocs.length} document(s) approved</CardDescription>
        </CardHeader>
        <CardContent>
          {approvedDocs.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No approved documents yet"
              description="Documents will appear here once reviewed by your attorney."
            />
          ) : (
            <div className="space-y-2.5">
              {approvedDocs.map((doc) => {
                const docTypeLabel =
                  documentTypes.find((dt) => dt.value === doc.document_type)?.label ||
                (documentTypeLabels as Record<string, string>)[doc.document_type] ||
                doc.document_type;

                return (
                  <div
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/60 bg-raised/30 hover:bg-raised/60 transition-colors p-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted/60">
                        <Check className="h-4 w-4 text-success" />
                      </div>
                      <div>
                        <div className="text-sm font-medium">{doc.file_name}</div>
                        <div className="text-xs text-muted-foreground">
                          {docTypeLabel} · {format(new Date(doc.created_at!), "MMM d, yyyy")}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <StatusBadge status="APPROVED" />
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
    </Page>
  );
};

export default ClientDocumentsContent;
