import httpClient from '@/shared/api';
import { getPortalTenantId } from '@/lib/portalSession';
import { Tables, TablesInsert } from '@/types/database';

export type MessageThread = Tables<'message_threads'> & {
  subject?: string | null;
  client?: Tables<'clients'>;
  matter?: Tables<'matters'>;
  messages?: (Tables<'messages'> & { read_at?: string | null })[];
};

export type Message = Tables<'messages'> & {
  read_at?: string | null;
};

export const messageService = {
  getThreads: () =>
    httpClient.get<MessageThread[]>('/messages/threads'),

  getThreadById: (threadId: string) =>
    httpClient.get<MessageThread>(`/messages/threads/${threadId}`),

  createThread: (data: TablesInsert<'message_threads'>) =>
    httpClient.post<MessageThread>('/messages/threads', data),

  markThreadRead: (threadId: string) =>
    httpClient.patch<{ updatedCount: number }>(`/messages/threads/${threadId}/read`),

  getMessages: (threadId: string) =>
    httpClient.get<Message[]>(`/messages/${threadId}`),

  sendMessage: (data: TablesInsert<'messages'>) =>
    httpClient.post<Message>('/messages', data),

  uploadAttachment: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const fileInfo = await httpClient.post<{
      url?: string; fileName?: string; attachment_url?: string; file_name?: string; mime_type?: string;
    }>('/messages/attachments', formData);
    const url = fileInfo.attachment_url ?? fileInfo.url;
    if (!url) throw new Error('The server did not return an attachment.');
    return { attachment_url: url, file_name: fileInfo.file_name ?? fileInfo.fileName ?? file.name, mime_type: fileInfo.mime_type ?? file.type };
  },

  getAttachment: async (path: string) => {
    const match = path.match(/^\/(?:uploads|(?:api\/)?messages\/attachments)\/([^/]+)\/([^/]+)$/);
    if (!match || match[1] !== getPortalTenantId()) throw new Error('Invalid attachment location');
    const name = decodeURIComponent(match[2]);
    if (name === '.' || name === '..' || /[\\/]/.test(name)) throw new Error('Invalid attachment name');
    return httpClient.blob(`/messages/attachments/${encodeURIComponent(match[1])}/${encodeURIComponent(name)}`);
  },
};

export default messageService;
