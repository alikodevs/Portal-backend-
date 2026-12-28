import httpClient from './apiClient';
import { Tables, TablesInsert, TablesUpdate } from '@/types/database';

export type Client = Tables<'clients'> & {
  matters?: Tables<'matters'>[];
  documents?: Tables<'documents'>[];
  appointments?: Tables<'appointments'>[];
  invoices?: Tables<'invoices'>[];
};

export const clientService = {
  getClients: (params?: Record<string, any>) =>
    httpClient.get<Client[]>('/clients', params),

  getClientById: (id: string) =>
    httpClient.get<Client>(`/clients/${id}`),

  createClient: (data: TablesInsert<'clients'>) =>
    httpClient.post<Client>('/clients', data),

  updateClient: (id: string, data: TablesUpdate<'clients'>) =>
    httpClient.put<Client>(`/clients/${id}`, data),

  deleteClient: (id: string) =>
    httpClient.delete(`/clients/${id}`),
};

export default clientService;
