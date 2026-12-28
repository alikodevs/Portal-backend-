import { ProtectedFileButton } from "@/features/files/ProtectedFileButton";
import { useState, useRef, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { 
  FileText, Search, Filter, MoreHorizontal, Upload,
  Eye, Download, Check, X, MessageSquare, File, Image, FileIcon, Plus, Send, CheckCircle2, AlertCircle, Loader2
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useDocuments, useUpdateDocument, useClients, useMatters } from "@/hooks/useStaffData";
import { useQueryClient } from "@tanstack/react-query";
import { documentService } from "@/services";
import { format } from "date-fns";
import { documentTypeLabels } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { DataTablePagination } from "@/components/shared/DataTablePagination";

const statusColors: Record<string, string> = {
  PENDING: "bg-warning/10 text-warning border-warning/20",
  APPROVED: "bg-success/10 text-success border-success/20",
  NEEDS_REVISION: "bg-destructive/10 text-destructive border-destructive/20",
};

const getFileIcon = (mimeType: string | null) => {
  if (mimeType?.startsWith("image/")) return <Image className="h-5 w-5" />;
  if (mimeType?.includes("pdf")) return <FileText className="h-5 w-5" />;
  return <File className="h-5 w-5" />;
};

const DocumentsPage = () => {
  const navigate = useNavigate();
  const { data: documents, isLoading } = useDocuments();
  const { data: clients } = useClients();
  const { data: matters } = useMatters();
  const updateDocument = useUpdateDocument();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [matterFilter, setMatterFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [reviewMatterId, setReviewMatterId] = useState<string>("none");
  const [staffComment, setStaffComment] = useState("");
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareClientId, setShareClientId] = useState("");
  const [shareMatterId, setShareMatterId] = useState("none");
  const [shareDocType, setShareDocType] = useState("IMMIGRATION_NOTICE");
  const [shareFile, setShareFile] = useState<File | null>(null);
  const [sharing, setSharing] = useState(false);

  const [requestOpen, setRequestOpen] = useState(false);
  const [requestClientId, setRequestClientId] = useState("");
  const [requestMatterId, setRequestMatterId] = useState("none");
  const [requestDocType, setRequestDocType] = useState("PASSPORT");
  const [requestOtherText, setRequestOtherText] = useState("");
  const [requestNote, setRequestNote] = useState("");
  const [requesting, setRequesting] = useState(false);

  const handleRequestDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestClientId || !requestDocType) {
      toast({ title: "Select a client and document type", variant: "destructive" });
      return;
    }
    setRequesting(true);
    try {
      const label =
        requestDocType === "OTHER" && requestOtherText.trim()
          ? requestOtherText.trim()
          : (documentTypeLabels as Record<string, string>)[requestDocType] || requestDocType;

      await documentService.createDocument({
        client_id: requestClientId,
        matter_id: requestMatterId && requestMatterId !== "none" ? requestMatterId : null,
        document_type: requestDocType,
        document_type_other_text: requestDocType === "OTHER" ? requestOtherText.trim() || null : null,
        file_name: `${label} (Requested)`,
        file_url: "",
        status: "REQUESTED",
        uploaded_by: "CLIENT",
        staff_comment: requestNote.trim() || null,
      } as any);

      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      toast({ title: "Document Requested", description: `Requested ${label} from client.` });
      setRequestOpen(false);
      setRequestClientId("");
      setRequestMatterId("none");
      setRequestDocType("PASSPORT");
      setRequestOtherText("");
      setRequestNote("");
    } catch (err: any) {
      toast({ title: "Request failed", description: err?.message || "Could not send request.", variant: "destructive" });
    } finally {
      setRequesting(false);
    }
  };

  const handleShareUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareClientId || !shareFile) {
      toast({ title: "Select a client and file", variant: "destructive" });
      return;
    }
    setSharing(true);
    try {
      const fd = new FormData();
      fd.append("file", shareFile);
      fd.append("client_id", shareClientId);
      if (shareMatterId && shareMatterId !== "none") fd.append("matter_id", shareMatterId);
      fd.append("document_type", shareDocType);
      fd.append("uploaded_by", "STAFF");
      await documentService.uploadFile(fd);
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      toast({ title: "Document shared with client" });
      setShareOpen(false);
      setShareClientId("");
      setShareMatterId("none");
      setShareFile(null);
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setSharing(false);
    }
  };

  const filteredDocuments = documents?.filter(doc => {
    const clientObj = (doc as any).client ?? (doc as any).clients;
    const matterObj = (doc as any).matter ?? (doc as any).matters;
    const docMatterId = doc.matter_id || matterObj?.id || null;
    const matchesSearch =
      doc.file_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      clientObj?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      matterObj?.title?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || doc.status === statusFilter;
    const matchesType =
      typeFilter === "all" ||
      (doc.document_type || "").toLowerCase().includes(typeFilter.toLowerCase());
    const matchesMatter =
      matterFilter === "all" ||
      (matterFilter === "unlinked" ? !docMatterId : docMatterId === matterFilter);
    return matchesSearch && matchesStatus && matchesType && matchesMatter;
  });

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter, typeFilter, matterFilter]);

  const allFormattedDocs = useMemo(() => {
    if (documents && documents.length > 0) {
      return (filteredDocuments || []).map((doc) => {
        const client = (doc as any).client || (doc as any).clients;
        const matter = (doc as any).matter || (doc as any).matters;
        const isPdf = (doc.file_name || "").toLowerCase().endsWith(".pdf");
        const isImg = (doc.file_name || "").toLowerCase().match(/\.(jpg|jpeg|png|webp|gif)$/i);
        const fileIconBg = isPdf
          ? "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30"
          : isImg
          ? "bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30"
          : "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30";

        const st = (doc.status || "PENDING").toUpperCase();
        const statusText =
          st === "APPROVED"
            ? "Approved"
            : st === "NEEDS_REVISION"
            ? "Re-upload"
            : "Pending review";
        const statusColor =
          st === "APPROVED"
            ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
            : st === "NEEDS_REVISION"
            ? "bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30"
            : "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30";
        const statusDot =
          st === "APPROVED"
            ? "bg-emerald-400"
            : st === "NEEDS_REVISION"
            ? "bg-rose-400"
            : "bg-amber-400";

        return {
          id: doc.id,
          raw: doc,
          matterId: doc.matter_id || (doc as any).matter?.id || null,
          fileUrl: (doc as any).file_url || null,
          fileName: doc.file_name,
          fileType: isPdf ? "PDF Document" : isImg ? "Image File" : "Document",
          fileIconBg,
          client: client?.full_name || "Client",
          matter: matter?.title || "General",
          category: (() => {
            const rawType = String(doc.document_type || "").trim();
            const upperType = rawType.toUpperCase();
            if ((documentTypeLabels as Record<string, string>)[upperType]) {
              return (documentTypeLabels as Record<string, string>)[upperType];
            }
            if (!rawType) return "General";
            return rawType
              .replace(/_/g, " ")
              .toLowerCase()
              .replace(/\b\w/g, (c) => c.toUpperCase());
          })(),
          uploaded: doc.created_at ? format(new Date(doc.created_at), "MMM d") : "Recent",
          status: statusText,
          statusColor,
          statusDot,
          canApprove: st === "PENDING",
        };
      });
    }
    return [];
  }, [documents, filteredDocuments]);

  const paginatedDocuments = useMemo(() => {
    const start = (page - 1) * pageSize;
    return allFormattedDocs.slice(start, start + pageSize);
  }, [allFormattedDocs, page, pageSize]);

  const handleApprove = async (id: string, fileName?: string) => {
    try {
      setApprovingId(id);
      await updateDocument.mutateAsync({ id, status: "APPROVED" });
      const { logAudit } = await import("@/hooks/useAuditLog");
      await logAudit({ action: "document.approved", entity_type: "document", entity_id: id });
    } catch (err: any) {
      console.error("Approve document error:", err);
    } finally {
      setApprovingId(null);
    }
  };

  const handleRequestRevision = async () => {
    if (!selectedDoc) return;
    await updateDocument.mutateAsync({ 
      id: selectedDoc.id, 
      status: "NEEDS_REVISION",
      staff_comment: staffComment,
      matter_id: reviewMatterId !== "none" ? reviewMatterId : null,
    } as any);
    const { logAudit } = await import("@/hooks/useAuditLog");
    await logAudit({
      action: "document.rejected",
      entity_type: "document",
      entity_id: selectedDoc.id,
      metadata: { comment: staffComment, matter_id: reviewMatterId !== "none" ? reviewMatterId : null },
    });
    setReviewDialogOpen(false);
    setStaffComment("");
    setSelectedDoc(null);
  };

  const handleSaveReviewMatterAndApprove = async (approve: boolean) => {
    if (!selectedDoc) return;
    const payload: any = {
      id: selectedDoc.id,
      matter_id: reviewMatterId !== "none" ? reviewMatterId : null,
    };
    if (approve) {
      payload.status = "APPROVED";
    }
    await updateDocument.mutateAsync(payload);
    if (approve) {
      const { logAudit } = await import("@/hooks/useAuditLog");
      await logAudit({ action: "document.approved", entity_type: "document", entity_id: selectedDoc.id });
    }
    toast({
      title: approve ? "Document approved" : "Matter link updated",
      description: reviewMatterId !== "none" ? "Document linked to matter." : "Document set to General.",
    });
    setReviewDialogOpen(false);
    setStaffComment("");
    setSelectedDoc(null);
  };

  const openReviewDialog = (doc: any) => {
    setSelectedDoc(doc);
    const existingMatterId = doc.matter_id || doc.matter?.id || "";
    if (existingMatterId) {
      setReviewMatterId(existingMatterId);
    } else {
      const clientMatters = (matters || []).filter((m: any) => doc.client_id && m.client_id === doc.client_id);
      setReviewMatterId(clientMatters.length === 1 ? clientMatters[0].id : "none");
    }
    setStaffComment(doc.staff_comment || "");
    setReviewDialogOpen(true);
  };

  const pendingCount = documents?.filter(d => d.status === "PENDING").length || 0;
  const approvedCount = documents?.filter(d => d.status === "APPROVED").length || 0;
  const revisionCount = documents?.filter(d => d.status === "NEEDS_REVISION").length || 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header matching Proposal Page 24 / Redesign Page 11 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-[#ea580c] text-white flex items-center justify-center shadow-sm shrink-0">
            <FileText className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">Documents</h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">Review client uploads and share firm documents securely</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                className="rounded-xl border-border bg-card text-foreground hover:bg-raised shadow-xs h-9 text-xs font-semibold px-3.5 flex items-center gap-1.5"
              >
                <Send className="h-3.5 w-3.5 text-muted-foreground" />
                Request document
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Request Document from Client</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleRequestDocument} className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label>Client *</Label>
                  <Select
                    value={requestClientId}
                    onValueChange={(cid) => {
                      setRequestClientId(cid);
                      const cm = (matters || []).filter((m: any) => m.client_id === cid);
                      setRequestMatterId(cm.length === 1 ? cm[0].id : "none");
                    }}
                  >
                    <SelectTrigger><SelectValue placeholder="Select client..." /></SelectTrigger>
                    <SelectContent>
                      {clients?.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.full_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Case / Matter (Optional)</Label>
                  <Select value={requestMatterId} onValueChange={setRequestMatterId}>
                    <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">General / Unlinked</SelectItem>
                      {matters?.filter((m) => !requestClientId || m.client_id === requestClientId).map((m) => (
                        <SelectItem key={m.id} value={m.id}>{m.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Document Type *</Label>
                  <Select value={requestDocType} onValueChange={setRequestDocType}>
                    <SelectTrigger><SelectValue placeholder="Select document type..." /></SelectTrigger>
                    <SelectContent className="max-h-64">
                      {Object.entries(documentTypeLabels).map(([key, label]) => (
                        <SelectItem key={key} value={key}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {requestDocType === "OTHER" && (
                  <div className="space-y-2">
                    <Label>Specify Document Name *</Label>
                    <Input
                      value={requestOtherText}
                      onChange={(e) => setRequestOtherText(e.target.value)}
                      placeholder="e.g. Utility Bill, Tax Transcript"
                      required
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label>Instructions / Note (Optional)</Label>
                  <Textarea
                    value={requestNote}
                    onChange={(e) => setRequestNote(e.target.value)}
                    placeholder="e.g. Please upload a clear color scan of all pages."
                    rows={3}
                  />
                </div>
                <Button type="submit" className="w-full btn-gold font-semibold" disabled={requesting || !requestClientId || !requestDocType}>
                  {requesting ? "Sending Request..." : "Send Document Request"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={shareOpen} onOpenChange={setShareOpen}>
            <DialogTrigger asChild>
              <Button className="btn-gold font-bold rounded-xl px-4 h-9 text-xs shadow-md flex items-center gap-1.5">
                <Upload className="h-3.5 w-3.5 stroke-[2.5]" />
                Share with Client
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Share Document with Client</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleShareUpload} className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label>Client *</Label>
                  <Select
                    value={shareClientId}
                    onValueChange={(cid) => {
                      setShareClientId(cid);
                      const cm = (matters || []).filter((m: any) => m.client_id === cid);
                      setShareMatterId(cm.length === 1 ? cm[0].id : "none");
                    }}
                  >
                    <SelectTrigger><SelectValue placeholder="Select client..." /></SelectTrigger>
                    <SelectContent>
                      {clients?.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.full_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Case / Matter (Optional)</Label>
                  <Select value={shareMatterId} onValueChange={setShareMatterId}>
                    <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">General / Unlinked</SelectItem>
                      {matters?.filter((m) => !shareClientId || m.client_id === shareClientId).map((m) => (
                        <SelectItem key={m.id} value={m.id}>{m.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Document Type</Label>
                  <Select value={shareDocType} onValueChange={setShareDocType}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(documentTypeLabels).map(([key, label]) => (
                        <SelectItem key={key} value={key}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>File *</Label>
                  <Input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.txt"
                    onChange={(e) => setShareFile(e.target.files?.[0] || null)}
                  />
                </div>
                <Button type="submit" className="w-full btn-gold font-semibold" disabled={sharing || !shareClientId || !shareFile}>
                  {sharing ? "Uploading..." : "Upload & Share"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 4 Hero Full-Bleed KPI Gradient Cards (Proposal Page 24 / Redesign Page 11) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Pending review */}
        <div className="rounded-2xl bg-gradient-to-br from-[#f59e0b] via-[#ea580c] to-[#d97706] text-white p-5 relative overflow-hidden shadow-lg">
          <div className="flex items-center justify-between">
            <div className="size-8 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <FileText className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-white">{pendingCount}</p>
            <p className="text-xs font-bold text-white mt-0.5">Pending review</p>
            <p className="text-[11px] text-amber-100/90 mt-0.5">Awaiting staff verification</p>
          </div>
          <div className="absolute right-0 bottom-0 pointer-events-none opacity-25">
            <svg width="120" height="50" viewBox="0 0 120 50" fill="none">
              <path d="M0 40 Q 30 10 60 35 T 120 15" stroke="white" strokeWidth="2.5" fill="none" />
            </svg>
          </div>
        </div>

        {/* Card 2: Approved */}
        <div className="rounded-2xl bg-gradient-to-br from-[#10b981] via-[#059669] to-[#047857] text-white p-5 relative overflow-hidden shadow-lg">
          <div className="flex items-center justify-between">
            <div className="size-8 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <CheckCircle2 className="size-4" />
            </div>
            <span className="text-[10px] font-bold bg-white/25 px-1.5 py-0.5 rounded text-white">Verified</span>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-white">{approvedCount}</p>
            <p className="text-xs font-bold text-white mt-0.5">Approved</p>
            <p className="text-[11px] text-emerald-100/90 mt-0.5">Verified on file</p>
          </div>
          <div className="absolute right-0 bottom-0 pointer-events-none opacity-25">
            <svg width="120" height="50" viewBox="0 0 120 50" fill="none">
              <path d="M0 45 Q 30 15 60 30 T 120 10" stroke="white" strokeWidth="2.5" fill="none" />
            </svg>
          </div>
        </div>

        {/* Card 3: Needs re-upload */}
        <div className="rounded-2xl bg-gradient-to-br from-[#f43f5e] via-[#e11d48] to-[#be123c] text-white p-5 relative overflow-hidden shadow-lg">
          <div className="flex items-center justify-between">
            <div className="size-8 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <AlertCircle className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-white">{revisionCount}</p>
            <p className="text-xs font-bold text-white mt-0.5">Needs re-upload</p>
            <p className="text-[11px] text-rose-100/90 mt-0.5">Revision requested</p>
          </div>
          <div className="absolute right-0 bottom-0 pointer-events-none opacity-25">
            <svg width="120" height="50" viewBox="0 0 120 50" fill="none">
              <path d="M0 35 Q 30 10 60 40 T 120 20" stroke="white" strokeWidth="2.5" fill="none" />
            </svg>
          </div>
        </div>

        {/* Card 4: Requested */}
        <div className="rounded-2xl bg-gradient-to-br from-[#0ea5e9] via-[#0284c7] to-[#0369a1] text-white p-5 relative overflow-hidden shadow-lg">
          <div className="flex items-center justify-between">
            <div className="size-8 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <Send className="size-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-black text-white">{documents?.filter((d: any) => d.status === "REQUESTED").length || 0}</p>
            <p className="text-xs font-bold text-white mt-0.5">Requested</p>
            <p className="text-[11px] text-sky-100/90 mt-0.5">Awaiting client upload</p>
          </div>
          <div className="absolute right-0 bottom-0 pointer-events-none opacity-25">
            <svg width="120" height="50" viewBox="0 0 120 50" fill="none">
              <path d="M0 45 Q 30 20 60 30 T 120 12" stroke="white" strokeWidth="2.5" fill="none" />
            </svg>
          </div>
        </div>
      </div>

      {/* Filter Bar (Proposal Page 24) */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search documents, clients or matters…"
            className="pl-10 h-10 rounded-xl bg-card border-border text-xs w-full shadow-xs"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0 justify-end">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[130px] h-10 rounded-xl bg-card border-border text-xs shadow-xs">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="PENDING">Pending review</SelectItem>
              <SelectItem value="APPROVED">Approved</SelectItem>
              <SelectItem value="NEEDS_REVISION">Needs re-upload</SelectItem>
              <SelectItem value="REQUESTED">Requested</SelectItem>
            </SelectContent>
          </Select>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-[125px] h-10 rounded-xl bg-card border-border text-xs shadow-xs">
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="CIVIL">Civil document</SelectItem>
              <SelectItem value="IMMIGRATION">Immigration / USCIS</SelectItem>
              <SelectItem value="EVIDENCE">Evidence</SelectItem>
              <SelectItem value="ID">ID</SelectItem>
              <SelectItem value="MEDICAL">Medical</SelectItem>
              <SelectItem value="EMPLOYMENT">Employment</SelectItem>
              <SelectItem value="OTHER">Other</SelectItem>
            </SelectContent>
          </Select>

          <Select value={matterFilter} onValueChange={setMatterFilter}>
            <SelectTrigger className="w-[145px] h-10 rounded-xl bg-card border-border text-xs shadow-xs">
              <SelectValue placeholder="All matters" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All matters</SelectItem>
              <SelectItem value="unlinked">General (Unlinked)</SelectItem>
              {(matters || []).map((m: any) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Documents Table matching Proposal Page 24 */}
      <Card className="border border-border/80 shadow-sm bg-card rounded-2xl overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-border/70 bg-raised/30 hover:bg-transparent">
                  <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 pl-6">DOCUMENT</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">CLIENT · MATTER</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">CATEGORY</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">UPLOADED</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">STATUS</TableHead>
                  <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 pr-6 text-right">ACTIONS</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedDocuments.map((row) => (
                  <TableRow key={row.id} className="border-b border-border/50 hover:bg-raised/40 transition-colors">
                    <TableCell className="py-3.5 pl-6">
                      <div className="flex items-center gap-3">
                        <div className={cn("size-9 rounded-xl flex items-center justify-center border font-bold text-xs shrink-0 shadow-2xs", row.fileIconBg)}>
                          <FileText className="size-4" />
                        </div>
                        <div>
                          <div className="font-semibold text-sm text-foreground hover:text-amber-400 transition-colors cursor-pointer">
                            {row.fileName}
                          </div>
                          <div className="text-[11px] text-muted-foreground mt-0.5">
                            {row.fileType}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5">
                      <div className="text-xs font-semibold text-foreground">
                        {row.client}
                      </div>
                      <div
                        className={cn(
                          "text-[11px] mt-0.5 cursor-pointer hover:underline",
                          row.matterId ? "text-amber-500" : "text-muted-foreground hover:text-foreground"
                        )}
                        title={row.matterId ? "Open matter" : "Click to link to a matter"}
                        onClick={() => {
                          if (row.matterId) navigate(`/app/matters/${row.matterId}`);
                          else openReviewDialog(row.raw || row);
                        }}
                      >
                        {row.matter}
                      </div>
                    </TableCell>
                    <TableCell className="py-3.5">
                      <span className="text-xs text-muted-foreground font-medium px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10">
                        {row.category}
                      </span>
                    </TableCell>
                    <TableCell className="py-3.5 text-xs font-medium text-muted-foreground">
                      {row.uploaded}
                    </TableCell>
                    <TableCell className="py-3.5">
                      <span className={cn("inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs", row.statusColor)}>
                        <span className={cn("size-1.5 rounded-full", row.statusDot)} />
                        {row.status}
                      </span>
                    </TableCell>
                    <TableCell className="py-3.5 pr-6 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <ProtectedFileButton
                          className="size-7 rounded-lg border border-border/80 hover:bg-raised flex items-center justify-center text-muted-foreground hover:text-foreground transition shadow-2xs"
                          title="View document"
                          fileName={row.fileName}
                          load={() => documentService.getFile(row.id)}
                        >
                          <Eye className="size-3.5" />
                        </ProtectedFileButton>
                        {row.canApprove ? (
                          <>
                            <button
                              className="h-7 px-2.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30 font-bold text-[11px] flex items-center gap-1.5 transition shadow-2xs disabled:opacity-50"
                              disabled={approvingId === row.id}
                              title="Approve document"
                              onClick={() => handleApprove(row.id, row.fileName)}
                            >
                              {approvingId === row.id ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <Check className="size-3 stroke-[2.5]" />
                              )}
                              Approve
                            </button>
                            <button
                              className="size-7 rounded-lg text-rose-700 dark:text-rose-400 hover:text-rose-800 dark:text-rose-300 hover:bg-rose-500/20 flex items-center justify-center transition shadow-2xs"
                              title="Request revision"
                              onClick={() => openReviewDialog(row.raw || row)}
                            >
                              <X className="size-3.5 stroke-[2.5]" />
                            </button>
                          </>
                        ) : (
                          <ProtectedFileButton
                            className="size-7 rounded-lg border border-border/80 hover:bg-raised flex items-center justify-center text-muted-foreground hover:text-foreground transition shadow-2xs"
                            title="Download document"
                            download
                            fileName={row.fileName}
                            load={() => documentService.getFile(row.id)}
                          >
                            <Download className="size-3.5" />
                          </ProtectedFileButton>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <DataTablePagination
            currentPage={page}
            totalItems={allFormattedDocs.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="documents"
          />
        </CardContent>
      </Card>


            {/* Review / Link Matter Dialog */}
      <Dialog open={reviewDialogOpen} onOpenChange={setReviewDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Review Document &amp; Link Matter</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Document</Label>
              <p className="text-sm text-muted-foreground font-semibold">{selectedDoc?.file_name || selectedDoc?.fileName}</p>
            </div>
            <div className="space-y-2">
              <Label>Linked Matter</Label>
              <Select value={reviewMatterId} onValueChange={setReviewMatterId}>
                <SelectTrigger><SelectValue placeholder="Select matter (optional)" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">General (No specific matter)</SelectItem>
                  {(matters || [])
                    .filter((m: any) => !selectedDoc?.client_id || m.client_id === selectedDoc.client_id || m.id === reviewMatterId)
                    .map((m: any) => (
                      <SelectItem key={m.id} value={m.id}>{m.title}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Revision Comments (required only if requesting revision)</Label>
              <Textarea 
                value={staffComment}
                onChange={(e) => setStaffComment(e.target.value)}
                placeholder="Explain what needs to be corrected or resubmitted..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" onClick={() => setReviewDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              onClick={() => handleSaveReviewMatterAndApprove(false)}
              disabled={updateDocument.isPending}
            >
              Save Matter Link
            </Button>
            {selectedDoc?.status !== "APPROVED" && (
              <Button
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => handleSaveReviewMatterAndApprove(true)}
                disabled={updateDocument.isPending}
              >
                Approve &amp; Save
              </Button>
            )}
            <Button 
              variant="destructive" 
              onClick={handleRequestRevision}
              disabled={!staffComment.trim() || updateDocument.isPending}
            >
              {updateDocument.isPending ? "Saving..." : "Request Revision"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
};

export default DocumentsPage;
