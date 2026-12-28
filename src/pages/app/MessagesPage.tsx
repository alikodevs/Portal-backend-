import { ProtectedFileButton } from "@/features/files/ProtectedFileButton";
import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { 
  MessageSquare, Search, Send, Paperclip, MoreHorizontal,
  User, Clock, CheckCircle, Circle, ChevronLeft, Plus, FileText, X, Loader2
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMessageThreads, useMessages, useSendMessage, useCreateMessageThread, useClients, useMatters } from "@/hooks/useStaffData";
import { messageService } from "@/services";
import { useToast } from "@/hooks/use-toast";
import { formatPracticeTitle, matterBelongsToPractice } from "@/lib/practiceRegistry";
import { format } from "date-fns";
import { useNavigate } from "react-router-dom";

export default function MessagesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: threads = [], isLoading: threadsLoading, refetch: refetchThreads } = useMessageThreads();
  const { data: clients = [] } = useClients();
  const { data: matters = [] } = useMatters();
  const createThread = useCreateMessageThread();
  const { toast } = useToast();

  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [newMessage, setNewMessage] = useState("");
  const [isNewThreadOpen, setIsNewThreadOpen] = useState(false);
  const [newThreadClientId, setNewThreadClientId] = useState("");
  const [newThreadMatterId, setNewThreadMatterId] = useState("");
  const [newThreadSubject, setNewThreadSubject] = useState("");
  const [newThreadFirstMsg, setNewThreadFirstMsg] = useState("");
  const [pendingAttachment, setPendingAttachment] = useState<{ attachment_url: string; file_name: string } | null>(null);
  const [uploadingAtt, setUploadingAtt] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Set default selected thread
  useEffect(() => {
    if (threads.length > 0 && !selectedThreadId) {
      setSelectedThreadId(threads[0].id);
    }
  }, [threads, selectedThreadId]);

  const { data: messages = [], isLoading: messagesLoading, refetch: refetchMessages } = useMessages(selectedThreadId);
  const sendMessage = useSendMessage();

  // Mark opened thread's client messages as read so the sidebar & thread unread counts clear
  useEffect(() => {
    if (!selectedThreadId) return;
    const thread = threads.find((t) => t.id === selectedThreadId) as any;
    const threadUnread = (thread?.unread_count || 0) > 0 ||
      Boolean(thread?.messages?.some((m: any) => m.sender_type === "CLIENT" && !m.read_at));
    const loadedUnread = Array.isArray(messages) &&
      messages.some((m: any) => m.sender_type === "CLIENT" && !m.read_at);

    if (!threadUnread && !loadedUnread) return;

    queryClient.setQueryData<any[]>(["message-threads"], (old) =>
      Array.isArray(old)
        ? old.map((t) =>
            t.id === selectedThreadId
              ? {
                  ...t,
                  unread_count: 0,
                  messages: Array.isArray(t.messages)
                    ? t.messages.map((m: any) =>
                        m.sender_type === "CLIENT" && !m.read_at
                          ? { ...m, read_at: new Date().toISOString() }
                          : m
                      )
                    : t.messages,
                }
              : t
          )
        : old
    );

    messageService
      .markThreadRead(selectedThreadId)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ["message-threads"] });
      })
      .catch(() => {});
  }, [selectedThreadId, threads, messages, queryClient]);

  const getClientName = (t: any) => t?.client?.full_name || t?.clients?.full_name || "Client";
  const getMatterTitle = (t: any) => t?.matter?.title || t?.matters?.title || "Case Communication";

  // Auto-refresh messages interval
  useEffect(() => {
    if (!selectedThreadId) return;
    const interval = setInterval(() => {
      refetchMessages();
    }, 5000);
    return () => clearInterval(interval);
  }, [selectedThreadId, refetchMessages]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const filteredThreads = threads.filter((t) => {
    const hasMessages = Array.isArray((t as any).messages) ? (t as any).messages.length > 0 : Boolean((t as any).last_message_at || (t as any).message_count);
    if (!hasMessages && t.id !== selectedThreadId) return false;
    const clientName = getClientName(t).toLowerCase();
    const matchesSearch = clientName.includes(searchQuery.toLowerCase()) || (t.subject || "").toLowerCase().includes(searchQuery.toLowerCase());
    
    if (!matchesSearch) return false;
    if (activeFilter === "all") return true;
    if (activeFilter === "unread") return ((t as any).unread_count || 0) > 0;
    const m = (t as any).matter || (t as any).matters;
    if (activeFilter === "immigration") return Boolean(m && matterBelongsToPractice(m, "immigration"));
    if (activeFilter === "pi") return Boolean(m && matterBelongsToPractice(m, "personal_injury"));
    return true;
  });

  const currentThread = threads.find((t) => t.id === selectedThreadId) || threads[0];

  const handleStartThread = async () => {
    if (!newThreadClientId || !newThreadFirstMsg.trim()) {
      toast({ title: "Please select a client and enter initial message", variant: "destructive" });
      return;
    }

    try {
      const thread = await createThread.mutateAsync({
        client_id: newThreadClientId,
        matter_id: newThreadMatterId && newThreadMatterId !== "general" ? newThreadMatterId : null,
        subject: newThreadSubject || "Case Communication",
        initial_message: newThreadFirstMsg,
        sender_type: "STAFF",
      } as any);

      setIsNewThreadOpen(false);
      setNewThreadClientId("");
      setNewThreadMatterId("");
      setNewThreadSubject("");
      setNewThreadFirstMsg("");
      await refetchThreads();
      if (thread?.id) setSelectedThreadId(thread.id);
      toast({ title: "Conversation started" });
    } catch (err: any) {
      toast({ title: "Failed to start conversation", description: err.message, variant: "destructive" });
    }
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAtt(true);
    try {
      const uploaded = await messageService.uploadAttachment(file);
      setPendingAttachment(uploaded);
      toast({ title: "File attached", description: file.name });
    } catch (err: any) {
      toast({ title: "Attachment failed", description: err.message, variant: "destructive" });
    } finally {
      setUploadingAtt(false);
      e.target.value = "";
    }
  };

  const handleSendMessage = async () => {
    if ((!newMessage.trim() && !pendingAttachment) || !selectedThreadId) return;

    try {
      await sendMessage.mutateAsync({
        thread_id: selectedThreadId,
        text: newMessage.trim() || (pendingAttachment ? `Attachment: ${pendingAttachment.file_name}` : ""),
        attachment_url: pendingAttachment?.attachment_url || null,
        sender_type: "STAFF",
      } as any);

      setNewMessage("");
      setPendingAttachment(null);
      refetchMessages();
    } catch (err: any) {
      toast({ title: "Failed to send message", description: err.message, variant: "destructive" });
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const currentClientName = currentThread ? getClientName(currentThread) : "Client";
  const currentInitials = currentClientName
    .split(" ")
    .filter(Boolean)
    .map((n: string) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "CL";

  const currentMatterTitle = currentThread ? getMatterTitle(currentThread) : "Active Case";

  const unreadTotal = threads.reduce((acc, t) => acc + ((t as any).unread_count || 0), 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 pb-12"
    >
      {/* Header matching Screenshot 7 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-teal-500 text-white flex items-center justify-center shadow-sm shrink-0">
            <MessageSquare className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Client Messages
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Secure, encrypted communication with your clients
            </p>
          </div>
        </div>

        <Button 
          className="btn-gold font-bold rounded-xl px-4 h-9 text-xs shadow-md flex items-center gap-1.5"
          onClick={() => setIsNewThreadOpen(true)}
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          New Conversation
        </Button>
      </div>

      {/* Main 2-Column Chat Container matching Screenshot 7 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-16rem)] min-h-[580px]">
        {/* Left Column: Conversation List */}
        <Card className={cn("lg:col-span-4 rounded-2xl border border-border/80 bg-card overflow-hidden shadow-sm flex flex-col", mobileShowChat ? "hidden lg:flex" : "flex")}>
          <div className="p-3.5 border-b border-border/60 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input 
                placeholder="Search conversations..."
                className="pl-9 h-9 rounded-xl bg-card border-border/80 text-xs shadow-xs"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Filter Pills matching Screenshot 7 */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              {[
                { id: "all", label: "All" },
                { id: "unread", label: `Unread · ${unreadTotal}` },
                { id: "immigration", label: "Immigration" },
                { id: "pi", label: "PI" },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setActiveFilter(f.id)}
                  className={cn(
                    "px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition",
                    activeFilter === f.id
                      ? "bg-[#f59e0b] text-slate-950 font-bold shadow-xs"
                      : "bg-raised/60 text-muted-foreground hover:text-foreground hover:bg-raised"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <ScrollArea className="flex-1 divide-y divide-border/40">
            {filteredThreads.length > 0 ? (
              filteredThreads.map((thread) => {
                const name = getClientName(thread);
                const initials = name.split(" ").filter(Boolean).map((n: string) => n[0]).join("").slice(0, 2).toUpperCase() || "CL";
                const isSelected = selectedThreadId === thread.id;
                const matter = (thread as any).matter || (thread as any).matters;
                const rawPractice = matter?.practice_key || matter?.practice_area || matter?.case_type;
                const tag = !matter
                  ? "General"
                  : (rawPractice && !["GENERAL", "GENERAL_LEGAL", "NOT_SURE"].includes(String(rawPractice).toUpperCase())
                      ? formatPracticeTitle(rawPractice)
                      : matter.uscis_form_code || "General");
                const unread = (thread as any).unread_count || 0;
                const lastMsg = (thread as any).last_message || (thread as any).initial_message || "Conversation started";
                const timeStr = (thread as any).updated_at ? format(new Date((thread as any).updated_at), "h:mm a") : "";

                const avatarColors = ["bg-[#6366f1]", "bg-[#f59e0b]", "bg-[#f43f5e]", "bg-[#a855f7]", "bg-[#0284c7]"];
                const avatarBg = avatarColors[Math.abs(thread.id.charCodeAt(0)) % avatarColors.length];

                return (
                  <div
                    key={thread.id}
                    onClick={() => {
                      setSelectedThreadId(thread.id);
                      setMobileShowChat(true);
                    }}
                    className={cn(
                      "p-3.5 px-4 cursor-pointer transition-all flex items-start gap-3 relative",
                      isSelected
                        ? "bg-raised/70 border-l-4 border-l-[#f59e0b]"
                        : "hover:bg-raised/40"
                    )}
                  >
                    <div className={cn("size-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 text-white shadow-xs", avatarBg)}>
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs text-foreground truncate">
                          {name}
                        </span>
                        <span className="text-[10px] text-muted-foreground shrink-0 ml-1">
                          {timeStr}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {lastMsg}
                      </p>
                      <div className="flex items-center justify-between mt-1.5">
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 dark:bg-white/[0.05] dark:border-white/10 dark:text-muted-foreground">
                          {tag}
                        </span>
                        {unread > 0 && (
                          <span className="size-4 rounded-full bg-rose-500 text-white font-black text-[9px] flex items-center justify-center shadow-xs">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No conversations found.
              </div>
            )}
          </ScrollArea>
        </Card>

        {/* Right Column: Active Conversation matching Screenshot 7 */}
        <Card className={cn("lg:col-span-8 rounded-2xl border border-border/80 bg-card overflow-hidden shadow-sm flex flex-col", !mobileShowChat ? "hidden lg:flex" : "flex")}>
          {currentThread ? (
            <>
              {/* Conversation Top Header */}
              <div className="p-3.5 px-5 border-b border-border/60 flex items-center justify-between bg-card">
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="lg:hidden h-9 w-9 shrink-0"
                    onClick={() => setMobileShowChat(false)}
                    aria-label="Back to conversations"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </Button>
                  <div className="size-9 rounded-full bg-[#6366f1] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    {currentInitials}
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-foreground">{currentClientName}</h3>
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span>
                        {(currentThread as any)?.updated_at
                          ? `Last activity ${format(new Date((currentThread as any).updated_at), "MMM d, h:mm a")}`
                          : "Active thread"}{" "}
                        · {currentMatterTitle}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {currentThread.matter_id && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-xl border-border/70 hover:bg-raised text-xs font-semibold h-8 px-3 ml-1"
                      onClick={() => navigate(`/app/matters/${currentThread.matter_id}`)}
                    >
                      Open matter
                    </Button>
                  )}
                </div>
              </div>

              {/* Messages Scroll Area */}
              <ScrollArea className="flex-1 p-5 space-y-4">
                <div className="text-center my-2">
                  <span className="text-[11px] font-semibold text-muted-foreground/70 bg-card px-3 py-1 rounded-full border border-border/40">
                    Today
                  </span>
                </div>

                <div className="space-y-4 pt-2">
                  {messages.length > 0 ? (
                    messages.map((m: any) => {
                      const isStaff = m.sender_type === "STAFF";
                      const timeStr = m.created_at ? format(new Date(m.created_at), "h:mm a") : "";

                      return (
                        <div
                          key={m.id}
                          className={cn("flex flex-col space-y-1", isStaff ? "items-end" : "items-start")}
                        >
                          <div
                            className={cn(
                              "rounded-2xl px-4 py-3 max-w-[500px] text-xs shadow-sm space-y-1.5",
                              isStaff
                                ? "bg-[#2563eb] text-white border border-blue-400/20 rounded-tr-xs"
                                : "bg-slate-100 text-slate-900 border border-slate-200 dark:bg-[#172033] dark:text-slate-100 dark:border-slate-700/70 rounded-tl-xs"
                            )}
                          >
                            <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>
                            {m.attachment_url && (
                              <ProtectedFileButton fileName="Attachment" load={() => messageService.getAttachment(m.attachment_url)}
                                className={cn(
                                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold hover:underline",
                                  isStaff
                                    ? "bg-white/15 border-white/20 text-white"
                                    : "bg-background dark:bg-slate-800 border-border/60 text-sky-700 dark:text-sky-400"
                                )}
                              >
                                <Paperclip className="size-3" />
                                <span>Attachment</span>
                              </ProtectedFileButton>
                            )}
                          </div>
                          <span className={cn("text-[10px] text-muted-foreground", isStaff ? "pr-1" : "pl-1")}>
                            {timeStr} {isStaff ? "· Staff" : ""}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-center py-16 text-xs text-muted-foreground">
                      No messages yet in this conversation. Send a message below.
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </ScrollArea>

              {/* Quick Reply Pills and Bottom Input Bar matching Screenshot 7 */}
              <div className="p-3.5 border-t border-border/60 bg-card space-y-2.5">
                {/* Quick reply pills */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {[
                    "Thanks, received!",
                    "Please schedule a call",
                    "Document approved ✓",
                  ].map((pill) => (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => setNewMessage(pill)}
                      className="px-3 py-1 rounded-full text-xs font-semibold bg-raised/60 hover:bg-raised text-muted-foreground hover:text-foreground border border-border/70 transition shadow-2xs whitespace-nowrap"
                    >
                      {pill}
                    </button>
                  ))}
                </div>

                {pendingAttachment && (
                  <div className="flex items-center justify-between p-2 rounded-lg bg-raised border border-border text-xs">
                    <span className="flex items-center gap-1 text-sky-400 truncate">
                      <Paperclip className="size-3.5" />
                      {pendingAttachment.file_name}
                    </span>
                    <button onClick={() => setPendingAttachment(null)} className="text-muted-foreground hover:text-foreground">
                      <X className="size-3.5" />
                    </button>
                  </div>
                )}

                {/* Input Bar */}
                <div className="flex items-center gap-2 bg-raised/50 border border-border/80 rounded-xl p-1.5 px-3">
                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    onChange={handleAttachFile}
                  />
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground transition p-1"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAtt}
                  >
                    {uploadingAtt ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
                  </button>
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={handleKeyPress}
                    placeholder="Write a secure message..."
                    className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none border-none py-1.5"
                  />
                  <Button
                    size="sm"
                    className="btn-gold font-bold text-xs h-8 px-3.5 rounded-lg shadow-sm flex items-center gap-1.5"
                    onClick={handleSendMessage}
                    disabled={sendMessage.isPending || (!newMessage.trim() && !pendingAttachment)}
                  >
                    <Send className="size-3.5" />
                    Send
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-full p-8 text-center text-muted-foreground text-xs">
              <MessageSquare className="size-12 mb-3 opacity-30 text-muted-foreground" />
              <p>No conversation selected.</p>
              <Button size="sm" className="btn-gold font-bold mt-3 text-xs" onClick={() => setIsNewThreadOpen(true)}>
                Start Conversation
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* New Conversation Dialog */}
      <Dialog open={isNewThreadOpen} onOpenChange={setIsNewThreadOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Start New Conversation</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Select Client *</Label>
              <Select value={newThreadClientId} onValueChange={setNewThreadClientId}>
                <SelectTrigger><SelectValue placeholder="Choose client..." /></SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.full_name} ({c.email})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Related Matter (Optional)</Label>
              <Select value={newThreadMatterId} onValueChange={setNewThreadMatterId}>
                <SelectTrigger><SelectValue placeholder="Choose matter..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="general">General / No specific matter</SelectItem>
                  {matters
                    .filter((m) => !newThreadClientId || m.client_id === newThreadClientId)
                    .map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.title}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Subject</Label>
              <Input
                placeholder="Case status update, document request, etc."
                value={newThreadSubject}
                onChange={(e) => setNewThreadSubject(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Initial Message *</Label>
              <Textarea
                rows={3}
                placeholder="Write your message to the client..."
                value={newThreadFirstMsg}
                onChange={(e) => setNewThreadFirstMsg(e.target.value)}
              />
            </div>

            <Button
              className="w-full btn-gold font-bold"
              onClick={handleStartThread}
              disabled={createThread.isPending || !newThreadClientId || !newThreadFirstMsg.trim()}
            >
              {createThread.isPending ? "Starting..." : "Start Conversation"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
