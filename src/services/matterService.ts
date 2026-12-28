import httpClient from './apiClient';
import { Tables, TablesInsert, TablesUpdate } from '@/types/database';

export type Matter = Tables<'matters'> & {
  next_deadline?: string | null;
  matter_number?: string | null;
  right_now_text?: string | null;
  right_now_updated_at?: string | null;
  client?: Tables<'clients'>;
  tasks?: Tables<'tasks'>[];
  documents?: Tables<'documents'>[];
  appointments?: Tables<'appointments'>[];
  injury_details?: Tables<'injury_case_details'>[];
  assignments?: (Tables<'case_assignments'> & { employee?: Tables<'employees'> })[];
};

export interface MatterQueryParams {
  client_id?: string;
  stage?: string;
  case_type?: string;
}

export const matterService = {
  getMatters: (params?: MatterQueryParams) =>
    httpClient.get<Matter[]>('/matters', params),

  getMatterById: (id: string) =>
    httpClient.get<Matter>(`/matters/${id}`),

  createMatter: (data: TablesInsert<'matters'>) =>
    httpClient.post<Matter>('/matters', data),

  updateMatter: (id: string, data: TablesUpdate<'matters'>) =>
    httpClient.put<Matter>(`/matters/${id}`, data),

  deleteMatter: (id: string) =>
    httpClient.delete(`/matters/${id}`),
};

export default matterService;
