import httpClient from './apiClient';
import { Tables } from '@/types/database';

export type USCISForm = Tables<'uscis_forms'> & {
  fee?: string | null;
  edition_date?: string | null;
  last_checked_at?: string | null;
};

export const uscisFormService = {
  getForms: (caseType?: string) =>
    httpClient.get<USCISForm[]>('/uscis-forms', caseType ? { case_type: caseType } : undefined),

  getFormByCode: (code: string) =>
    httpClient.get<USCISForm>(`/uscis-forms/${code}`),

  updateForm: (idOrCode: string, data: Partial<USCISForm>) =>
    httpClient.patch<USCISForm>(`/uscis-forms/${idOrCode}`, data),
};

export default uscisFormService;
