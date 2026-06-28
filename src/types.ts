export type TaskStatus = 'not_started' | 'in_progress' | 'completed';

export interface Task {
  id: string;
  title: string;
  description: string;
  deadline: string; // ISO DateTime string
  estimatedEffortMinutes: number;
  status: TaskStatus;
  importance: number; // 1 to 5
  priorityScore: number; // Default 0
  createdAt: string; // ISO DateTime string
}

export interface TaskInput {
  title: string;
  description?: string;
  deadline: string;
  estimatedEffortMinutes: number;
  importance: number;
}
