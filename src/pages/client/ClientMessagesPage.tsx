import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Scale, LogOut, MessageSquare, Send, Loader2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useClientProfile, useClientMessages, useSendMessage } from "@/hooks/useClientData";
import { messageService } from "@/services";
import { format } from "date-fns";

const ClientMessagesPage = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user, signOut, loading: authLoading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useClientProfile();
  const { data: threads, isLoading: threadsLoading, refetch } = useClientMessages();
  const sendMessage = useSendMessage();
  
  const [newMessage, setNewMessage] = useState("");
  const [selectedThread, setSelectedThread] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const handleLogout = async () => {
    await signOut();
    navigate("/login");
  };

  // Create or get thread for the client
  const getOrCreateThread = async () => {
    if (!profile) return null;

    // Check for existing thread
    const existingThread = threads?.[0];
    if (existingThread) {
      setSelectedThread(existingThread.id);
      return existingThread.id;
    }

    try {
      // Create new thread
      const newThread = await messageService.createThread({
        client_id: profile.id,
        tenant_id: profile.tenant_id,
      });

      setSelectedThread(newThread.id);
      refetch();
      return newThread.id;
    } catch (error) {
      console.error("Error creating thread:", error);
      return null;
    }
  };

  useEffect(() => {
    if (profile && threads) {
      const firstThread = threads[0];
      if (firstThread) {
        setSelectedThread(firstThread.id);
      }
    }
  }, [profile, threads]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [threads, selectedThread]);

  const handleSend = async () => {
    if (!newMessage.trim() || !profile) return;

    let threadId = selectedThread;
    if (!threadId) {
      threadId = await getOrCreateThread();
      if (!threadId) {
        toast({ title: "Error", description: "Could not create message thread", variant: "destructive" });
        return;
      }
    }

    try {
      await sendMessage.mutateAsync({ threadId, text: newMessage });
      setNewMessage("");
      refetch();
    } catch (error) {
      // Error handled by mutation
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

  const currentThread = threads?.find(t => t.id === selectedThread);
  const messages = currentThread?.messages || [];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-card">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/client" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-primary flex items-center justify-center">
              <Scale className="h-4 w-4 text-accent" />
            </div>
            <span className="font-display font-bold">Messages</span>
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

      <div className="container max-w-4xl py-8 flex-1 flex flex-col">
        <Button variant="ghost" className="mb-4 self-start" onClick={() => navigate("/client")}>
          <ArrowLeft className="h-4 w-4 mr-2" />Back to Dashboard
        </Button>

        <Card className="flex-1 flex flex-col">
          <CardHeader className="border-b">
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              Your Conversation
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col p-0">
            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 max-h-[50vh]">
              {threadsLoading ? (
                <div className="text-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-50" />
                  <p>No messages yet</p>
                  <p className="text-sm mt-1">Send a message to start a conversation with our team</p>
                </div>
              ) : (
                <>
                  {messages
                    .sort((a, b) => new Date(a.created_at!).getTime() - new Date(b.created_at!).getTime())
                    .map((msg) => (
                      <div 
                        key={msg.id}
                        className={`flex ${msg.sender_type === "CLIENT" ? "justify-end" : "justify-start"}`}
                      >
                        <div 
                          className={`max-w-[70%] rounded-2xl px-4 py-3 shadow-xs ${
                            msg.sender_type === "CLIENT" 
                              ? "bg-[#2563eb] text-white border border-blue-400/20 rounded-tr-xs" 
                              : "bg-slate-100 dark:bg-[#172033] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700/70 rounded-tl-xs"
                          }`}
                        >
                          <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                          <p className={`text-[11px] mt-1.5 ${
                            msg.sender_type === "CLIENT" 
                              ? "text-blue-100/80" 
                              : "text-slate-500 dark:text-slate-400"
                          }`}>
                            {msg.sender_type === "STAFF" && <span className="font-medium text-amber-500 dark:text-amber-400">Attorney · </span>}
                            {format(new Date(msg.created_at!), "MMM d, h:mm a")}
                          </p>
                        </div>
                      </div>
                    ))}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Input Area */}
            <div className="border-t p-4">
              <div className="flex gap-2">
                <Textarea 
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type your message..."
                  className="resize-none"
                  rows={2}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                <Button 
                  variant="hero" 
                  size="icon" 
                  className="h-auto"
                  onClick={handleSend}
                  disabled={!newMessage.trim() || sendMessage.isPending}
                >
                  {sendMessage.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Press Enter to send, Shift+Enter for new line
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default ClientMessagesPage;
