export const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

export const ALLOWED_MIME_PREFIXES = [
  "image/jpeg",
  "image/png",
  "image/heic",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
];

export function validateFile(file: File): string | null {
  if (file.size > MAX_FILE_BYTES) return "File must be 25 MB or less";
  const ok = ALLOWED_MIME_PREFIXES.some((m) => file.type === m);
  if (!ok && file.type) return `Unsupported file type: ${file.type}`;
  return null;
}

/** Build a deterministic, tenant-scoped storage path */
export function buildDocPath(opts: {
  tenantId: string;
  clientId: string;
  matterId?: string | null;
  fileName: string;
}) {
  const safe = opts.fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
  const matterSeg = opts.matterId ? `${opts.matterId}/` : "general/";
  return `${opts.tenantId}/${opts.clientId}/${matterSeg}${Date.now()}_${safe}`;
}
