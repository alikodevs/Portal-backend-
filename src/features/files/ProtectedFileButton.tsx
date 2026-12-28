import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

type Props = ComponentPropsWithoutRef<'button'> & {
  load: () => Promise<Blob>;
  fileName: string;
  download?: boolean;
  receipt?: boolean;
};

function saveFile(blob: Blob, fileName: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export function ProtectedFileButton({ load, fileName, download, receipt, disabled, children, ...props }: Props) {
  const { toast } = useToast();
  const frame = useRef<HTMLIFrameElement>(null);
  const [preview, setPreview] = useState<string>();
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const file = useMutation({ mutationFn: load, retry: false, gcTime: 0 });
  const open = () => file.mutate(undefined, {
    onSuccess: (blob) => {
      const canPreview = /^(application\/pdf|image\/(png|jpeg|webp|gif)|text\/plain)(;|$)/i.test(blob.type);
      if (download || (!receipt && !canPreview)) saveFile(blob, fileName);
      else setPreview(URL.createObjectURL(blob));
      file.reset();
    },
    onError: () => toast({ title: 'Could not retrieve file', description: 'Check your access and try again.', variant: 'destructive' }),
  });

  return (
    <>
      <button {...props} type="button" disabled={disabled || file.isPending} aria-busy={file.isPending} onClick={open}>
        {children}
      </button>
      {preview && (
        <Dialog open onOpenChange={() => setPreview(undefined)}>
          <DialogContent className="max-w-4xl">
            <DialogTitle>{fileName}</DialogTitle>
            <iframe title={fileName} ref={frame} src={preview} className="w-full h-[70vh] bg-white"
              sandbox={receipt ? 'allow-same-origin allow-modals' : undefined} />
            {receipt ? (
              <Button onClick={() => frame.current?.contentWindow?.print()}>Print</Button>
            ) : (
              <Button asChild><a href={preview} download={fileName}>Download</a></Button>
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
