import httpClient from './apiClient';
import { Tables, TablesInsert, TablesUpdate } from '@/types/database';

export type Lead = Tables<'leads'>;

export const leadService = {
  getLeads: (params?: Record<string, any>) =>
    httpClient.get<Lead[]>('/leads', params),

  getLeadById: (id: string) =>
    httpClient.get<Lead>(`/leads/${id}`),

  createLead: (data: TablesInsert<'leads'>) =>
    httpClient.post<Lead>('/leads', data),

  updateLead: (id: string, data: TablesUpdate<'leads'>) =>
    httpClient.put<Lead>(`/leads/${id}`, data),

  deleteLead: (id: string) =>
    httpClient.delete(`/leads/${id}`),
};

export default leadService;
