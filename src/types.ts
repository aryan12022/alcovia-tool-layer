export type Role = 'teen' | 'parent' | 'coach';

export type ErrorCode =
  | 'forbidden'
  | 'not_found'
  | 'invalid_request'
  | 'needs_clarification';

export interface Caller {
  caller_id: string;
  role: Role;
}

export interface Student {
  student_id: string;
  name: string;
  grade: number;
  coach_id: string;
  parent_ids: string[];
  status: string;
  joined_on: string;
  phone: string;
}

export interface Parent {
  parent_id: string;
  name: string;
  student_ids: string[];
  phone: string;
  email: string;
}

export interface Coach {
  coach_id: string;
  name: string;
  email: string;
  student_ids: string[];
}

export interface Milestone {
  milestone_id: string;
  title: string;
  status: string;
  due_date: string;
  overdue?: boolean;
}

export interface Goal {
  goal_id: string;
  title: string;
  milestones: Milestone[];
}

export interface Roadmap {
  student_id: string;
  updated_at: string;
  goals: Goal[];
}

export interface Session {
  session_id: string;
  student_id: string;
  mentor_id: string;
  mentor_name: string;
  type: string;
  start: string;
  duration_min: number;
  status: string;
  internal_note: string | null;
  summary_for_family: string | null;
}

export interface ProgressLog {
  log_id: string;
  student_id: string;
  date: string;
  text: string;
  logged_by: string;
}

export interface Faq {
  faq_id: string;
  question: string;
  answer: string;
  category: string;
  updated_at: string;
  audience: string;
}

export interface Meta {
  now: string;
  timezone: string;
}

export interface ToolContext {
  caller: Caller;
  store: import('./store').DataStore;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  handler: (args: Record<string, unknown>, ctx: ToolContext) => unknown;
}
