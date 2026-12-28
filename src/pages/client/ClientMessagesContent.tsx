import { ProtectedFileButton } from "@/features/files/ProtectedFileButton";
import { cn } from "@/lib/utils";
import { useState, useEffect, useRef } from "react";
import { MessageSquare, Send, Loader2, ShieldCheck, Paperclip, FileText, X } from "lucide-react";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useClientProfile, useClientMessages, useSendMessage } from "@/hooks/useClientData";
import { messageService } from "@/services";
import { Page, PageHeader, EmptyState } from "@/components/shared/page";

const ClientMessagesContent = () => {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: profile } = useClientProfile();
  const { data: threads, isLoading, refetch } = useClientMessages();
  const sendMessage = useSendMessage();

  const [newMessage, setNewMessage] = useState("");
  const [selectedThread, setSelectedThread] = useState<string | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<{ attachment_url: string; file_name: string } | null>(null);
  const [uploadingAtt, setUploadingAtt] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const getOrCreateThread = async () => {
    if (!profile) return null;

    const existingThread = threads?.[0];
    if (existingThread) {
      return existingThread.id;
    }

    try {
      const newThread = await messageService.createThread({
        client_id: profile.id,
        tenant_id: profile.tenant_id,
      });

      refetch();
      return newThread.id;
    } catch (error) {
      console.error("Error creating thread:", error);
      return null;
    }
  };

  useEffect(() => {
    if (profile && threads?.length && (!selectedThread || !threads.some((t) => t.id === selectedThread))) {
      setSelectedThread(threads[0].id);
    }
  }, [profile, threads, selectedThread]);

  useEffect(() => {
    if (!selectedThread) return;
    const thread = threads?.find((t) => t.id === selectedThread);
    const hasUnread = thread?.messages?.some((m: any) => m.sender_type === "STAFF" && !m.read_at);
    if (hasUnread) {
      messageService
        .markThreadRead(selectedThread)
        .then(() => {
          qc.invalidateQueries({ queryKey: ["client-dashboard-stats"] });
          qc.invalidateQueries({ queryKey: ["client-messages"] });
        })
        .catch(() => {});
    }
  }, [selectedThread, threads, qc]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [threads, selectedThread]);

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAtt(true);
    try {
      const res = await messageService.uploadAttachment(file);
      setPendingAttachment(res);
    } catch (err: any) {
      toast({ title: "Attachment failed", description: err.message, variant: "destructive" });
    } finally {
      setUploadingAtt(false);
      e.target.value = "";
    }
  };

  const handleSend = async () => {
    if ((!newMessage.trim() && !pendingAttachment) || !profile) return;

    let threadId = selectedThread;
    if (!threadId) {
      threadId = await getOrCreateThread();
      if (!threadId) {
        toast({ title: "Error", description: "Could not create message thread", variant: "destructive" });
        return;
      }
      setSelectedThread(threadId);
    }

    try {
      await sendMessage.mutateAsync({
        threadId,
        text: newMessage.trim() || (pendingAttachment ? `Attachment: ${pendingAttachment.file_name}` : ""),
        attachment_url: pendingAttachment?.attachment_url || null,
      });
      setNewMessage("");
      setPendingAttachment(null);
      refetch();
    } catch {
      // Error handled by mutation
    }
  };

  const currentThread = threads?.find((t) => t.id === selectedThread);
  const messages = currentThread?.messages || [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <Page className="max-w-4xl">
      <PageHeader
        title="Messages"
        description="Communicate securely with your legal team"
        actions={
          <div className="flex items-center gap-2">
            {threads && threads.length > 1 && (
              <Select value={selectedThread || ""} onValueChange={setSelectedThread}>
                <SelectTrigger className="w-[220px] h-9 text-xs">
                  <SelectValue placeholder="Select conversation" />
                </SelectTrigger>
                <SelectContent>
                  {threads.map((t: any) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.subject || t.matter?.title || "Case Conversation"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Badge variant="outline" className="gap-1.5 font-normal">
              <ShieldCheck className="h-3.5 w-3.5" />
              Encrypted
            </Badge>
          </div>
        }
      />

      <Card className="flex h-[calc(100vh-16rem)] flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm">
        <CardHeader className="border-b border-border/50 bg-raised/20 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#ea8a00] to-[#f59e0b] text-slate-950 shadow-sm shrink-0">
              <MessageSquare className="h-4 w-4 stroke-[2.2]" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">
                {currentThread?.subject || (currentThread as any)?.matter?.title || "Your Conversation"}
              </CardTitle>
              <CardDescription className="text-xs">Direct line to your legal team</CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="No messages yet"
              description="Send a message below to start a conversation with our team."
            />
          ) : (
            <>
              {messages
                .slice()
                .sort((a, b) => new Date(a.created_at!).getTime() - new Date(b.created_at!).getTime())
                .map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender_type === "CLIENT" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={cn(
                        "max-w-[75%] rounded-2xl px-4 py-3 shadow-xs space-y-1.5",
                        msg.sender_type === "CLIENT"
                          ? "bg-[#2563eb] text-white border border-blue-400/20 rounded-tr-xs"
                          : "bg-slate-100 dark:bg-[#172033] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700/70 rounded-tl-xs"
                      )}
                    >
                      <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                      {msg.attachment_url && (
                        <ProtectedFileButton fileName="Attachment" load={() => messageService.getAttachment(msg.attachment_url)}
                          className={`mt-2 inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs underline ${
                            msg.sender_type === "CLIENT"
                              ? "bg-white/15 text-white hover:bg-white/25"
                              : "bg-background dark:bg-slate-800 border border-border/60 text-foreground"
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          View Attachment
                        </ProtectedFileButton>
                      )}
                      <p
                        className={`text-[11px] mt-1.5 ${
                          msg.sender_type === "CLIENT"
                            ? "text-blue-100/80"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {msg.sender_type === "STAFF" && <span className="font-medium text-amber-500 dark:text-amber-400">Attorney · </span>}
                        {format(new Date(msg.created_at!), "MMM d, h:mm a")}
                      </p>
                    </div>
                  </div>
                ))}
              <div ref={messagesEndRef} />
            </>
          )}
        </CardContent>

        <div className="border-t p-4 shrink-0 bg-muted/20">
          {pendingAttachment && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-md border bg-background px-2.5 py-1 text-xs">
              <FileText className="h-3.5 w-3.5" />
              <span>{pendingAttachment.file_name}</span>
              <button type="button" onClick={() => setPendingAttachment(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.txt"
              onChange={handleAttachFile}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-auto w-11 shrink-0"
              disabled={uploadingAtt}
              onClick={() => fileInputRef.current?.click()}
              title="Attach file"
            >
              {uploadingAtt ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
            </Button>
            <Textarea
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Type your message..."
              className="resize-none flex-1"
              rows={2}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
            />
            <Button
              size="icon"
              className="h-auto w-12 shrink-0"
              onClick={handleSend}
              disabled={(!newMessage.trim() && !pendingAttachment) || sendMessage.isPending}
            >
              {sendMessage.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            Press Enter to send, Shift+Enter for new line
          </p>
        </div>
      </Card>
    </Page>
  );
};

export default ClientMessagesContent;
