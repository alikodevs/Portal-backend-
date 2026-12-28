import httpClient from './apiClient';
import { Tables, TablesInsert, TablesUpdate } from '@/types/database';

export type Employee = Tables<'employees'> & {
  assignments?: (Tables<'case_assignments'> & { matter?: Tables<'matters'> })[];
};

export const employeeService = {
  getEmployees: (params?: Record<string, any>) =>
    httpClient.get<Employee[]>('/employees', params),

  getEmployeeById: (id: string) =>
    httpClient.get<Employee>(`/employees/${id}`),

  createEmployee: (data: TablesInsert<'employees'>) =>
    httpClient.post<Employee>('/employees', data),

  updateEmployee: (id: string, data: TablesUpdate<'employees'>) =>
    httpClient.put<Employee>(`/employees/${id}`, data),

  setCredentials: (id: string, data: { password: string; role?: string; notify_email?: boolean; permissions?: string[] }) =>
    httpClient.post<{ success: boolean; message: string; data?: any }>(`/employees/${id}/credentials`, data),

  sendCredentials: (id: string, data?: { password?: string; role?: string }) =>
    httpClient.post<{ success: boolean; message: string; data?: any }>(`/employees/${id}/send-credentials`, data || {}),
};

export default employeeService;
