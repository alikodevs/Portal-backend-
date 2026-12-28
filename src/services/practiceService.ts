import httpClient from './apiClient';

export interface PracticeAreaRecord {
  id: string;
  tenant_id: string;
  key: string;
  name: string;
  icon: string;
  enabled: boolean;
  created_at?: string;
}

export interface MatterTypeRecord {
  id: string;
  tenant_id: string;
  practice_area_id: string;
  key: string;
  name: string;
  number_prefix: string;
  default_fee_model: string;
  enabled: boolean;
  version: number;
  created_at?: string;
}

export interface StageTemplateRecord {
  id: string;
  tenant_id: string;
  matter_type_id: string;
  sort_order: number;
  key: string;
  name: string;
  client_name: string;
  client_explainer?: string | null;
  sla_days?: number | null;
}

export interface PracticeConfigurationResponse {
  areas: PracticeAreaRecord[];
  types: MatterTypeRecord[];
  stages: StageTemplateRecord[];
}

export const practiceService = {
  getConfiguration: () =>
    httpClient.get<PracticeConfigurationResponse>('/practices/configuration'),

  updatePracticeArea: (id: string, data: { enabled?: boolean; name?: string }) =>
    httpClient.patch<PracticeAreaRecord>(`/practices/areas/${id}`, data),

  createMatterType: (data: {
    practice_area_id: string;
    name: string;
    key?: string;
    number_prefix?: string;
    default_fee_model?: string;
  }) => httpClient.post<MatterTypeRecord>('/practices/matter-types', data),

  updateMatterType: (id: string, data: { enabled?: boolean; name?: string }) =>
    httpClient.patch<MatterTypeRecord>(`/practices/matter-types/${id}`, data),

  createStageTemplate: (data: {
    matter_type_id: string;
    name: string;
    client_name?: string;
    client_explainer?: string;
    sort_order?: number;
  }) => httpClient.post<StageTemplateRecord>('/practices/stages', data),

  updateStageTemplate: (
    id: string,
    data: { name?: string; client_name?: string; sort_order?: number }
  ) => httpClient.patch<StageTemplateRecord>(`/practices/stages/${id}`, data),

  deleteStageTemplate: (id: string, targetStageKey?: string) =>
    httpClient.delete<{ success: boolean; message: string }>(`/practices/stages/${id}`, {
      data: targetStageKey ? { targetStageKey } : undefined,
    }),
};

export default practiceService;

