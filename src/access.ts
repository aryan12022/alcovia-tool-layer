import {ToolError} from './errors';
import {DataStore} from './store';
import {Caller, Student} from './types';

/**
 * Single source of truth for which students a caller is permitted to view or act for.
 */
export function getAllowedStudentIds(
  caller: Caller,
  store: DataStore,
): Set<string> {
  if (caller.role === 'teen') {
    return store.studentsById.has(caller.caller_id)
      ? new Set([caller.caller_id])
      : new Set();
  }

  if (caller.role === 'parent') {
    const parent = store.parentsById.get(caller.caller_id);
    if (!parent) return new Set();
    const allowed = new Set<string>();
    for (const sid of parent.student_ids) {
      const student = store.studentsById.get(sid);
      if (student && student.parent_ids.includes(parent.parent_id)) {
        allowed.add(sid);
      }
    }
    return allowed;
  }

  // coach
  const coach = store.coachesById.get(caller.caller_id);
  if (!coach) return new Set();
  const allowed = new Set<string>();
  for (const sid of coach.student_ids) {
    const student = store.studentsById.get(sid);
    if (student && student.coach_id === coach.coach_id) {
      allowed.add(sid);
    }
  }
  return allowed;
}

export function getAllowedStudents(caller: Caller, store: DataStore): Student[] {
  const allowedIds = getAllowedStudentIds(caller, store);
  return store.students.filter(s => allowedIds.has(s.student_id));
}

export function assertCanAccessStudent(
  studentId: string,
  caller: Caller,
  store: DataStore,
): Student {
  const normalizedId = studentId.trim().toUpperCase();
  const student = store.studentsById.get(normalizedId);
  if (!student) {
    throw new ToolError('not_found', `Student ${normalizedId} was not found.`);
  }

  const allowedIds = getAllowedStudentIds(caller, store);
  if (!allowedIds.has(normalizedId)) {
    throw new ToolError(
      'forbidden',
      `Caller ${caller.caller_id} (${caller.role}) is not allowed to access student ${normalizedId}.`,
    );
  }

  return student;
}

/**
 * Resolves a student_id argument:
 * - If provided, enforces existence + authorization.
 * - If omitted, auto-resolves when the caller has exactly 1 allowed student;
 *   otherwise returns needs_clarification listing the caller's students.
 */
export function resolveStudent(
  rawStudentId: unknown,
  caller: Caller,
  store: DataStore,
): Student {
  if (typeof rawStudentId === 'string' && rawStudentId.trim() !== '') {
    return assertCanAccessStudent(rawStudentId, caller, store);
  }

  const allowed = getAllowedStudents(caller, store);
  if (allowed.length === 1) {
    return allowed[0];
  }

  const choices = allowed.map(s => `${s.student_id} (${s.name})`).join(', ');
  throw new ToolError(
    'needs_clarification',
    `student_id is required because you have access to multiple students: ${choices}. Please specify which student.`,
  );
}
