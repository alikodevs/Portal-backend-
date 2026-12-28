import { useState } from "react";
import { Video, Copy, Check, ExternalLink } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface VideoMeetingModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meetingLink?: string | null;
  title?: string;
  subtitle?: string;
  referenceNumber?: string | null;
}

export function VideoMeetingModal({
  open,
  onOpenChange,
  meetingLink,
  title = "Video Consultation Room",
  subtitle,
  referenceNumber,
}: VideoMeetingModalProps) {
  const [copied, setCopied] = useState(false);

  if (!meetingLink) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(meetingLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[85vh] flex flex-col p-0 overflow-hidden gap-0">
        <DialogHeader className="px-5 py-3.5 border-b flex-row items-center justify-between space-y-0 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted/60">
              <Video className="h-4 w-4 text-foreground" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <DialogTitle className="text-base truncate">{title}</DialogTitle>
                {referenceNumber && (
                  <Badge variant="outline" className="font-mono text-[11px] shrink-0">
                    {referenceNumber}
                  </Badge>
                )}
              </div>
              {subtitle && (
                <DialogDescription className="text-xs truncate">{subtitle}</DialogDescription>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 pr-6">
            <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 mr-1.5 text-success" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 mr-1.5" />
                  Copy Link
                </>
              )}
            </Button>
            <Button type="button" size="sm" asChild>
              <a href={meetingLink} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                Open in Tab
              </a>
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 bg-neutral-950 relative min-h-0">
          <iframe
            title={title}
            src={meetingLink}
            allow="camera; microphone; fullscreen; display-capture; autoplay; clipboard-write"
            className="w-full h-full border-0"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default VideoMeetingModal;

