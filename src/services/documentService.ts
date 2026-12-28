import httpClient from '@/shared/api';
import { Tables, TablesInsert, TablesUpdate } from '@/types/database';

export type Document = Tables<'documents'> & {
  client?: Tables<'clients'>;
  matter?: Tables<'matters'>;
};

export const documentService = {
  getDocuments: (params?: Record<string, unknown>) =>
    httpClient.get<Document[]>('/documents', params),

  getDocumentById: (id: string) =>
    httpClient.get<Document>(`/documents/${id}`),

  uploadFile: (formData: FormData) =>
    httpClient.post<Document>('/documents/upload', formData),

  getFile: (id: string) =>
    httpClient.blob(`/documents/${encodeURIComponent(id)}/download`),

  createDocument: (data: TablesInsert<'documents'>) =>
    httpClient.post<Document>('/documents', data),

  updateDocument: (id: string, data: TablesUpdate<'documents'>) =>
    httpClient.put<Document>(`/documents/${id}`, data),

  deleteDocument: (id: string) =>
    httpClient.delete(`/documents/${id}`),
};

export default documentService;
