import httpClient from './apiClient';
import { Tables, TablesInsert, TablesUpdate } from '@/types/database';

export type Task = Tables<'tasks'> & {
  matter?: Tables<'matters'>;
  assigned_employee?: Tables<'employees'>;
  assigned_profile?: Tables<'profiles'>;
};

export const taskService = {
  getTasks: (params?: Record<string, any>) =>
    httpClient.get<Task[]>('/tasks', params),

  getTaskById: (id: string) =>
    httpClient.get<Task>(`/tasks/${id}`),

  createTask: (data: TablesInsert<'tasks'>) =>
    httpClient.post<Task>('/tasks', data),

  updateTask: (id: string, data: TablesUpdate<'tasks'>) =>
    httpClient.put<Task>(`/tasks/${id}`, data),

  deleteTask: (id: string) =>
    httpClient.delete(`/tasks/${id}`),
};

export default taskService;
