import {ToolError} from './errors';
import {DataStore} from './store';
import {Caller, Role} from './types';

const VALID_ROLES = new Set<Role>(['teen', 'parent', 'coach']);

export function authenticateCaller(
  rawCallerId: unknown,
  rawRole: unknown,
  store: DataStore,
): Caller {
  if (typeof rawCallerId !== 'string' || rawCallerId.trim() === '') {
    throw new ToolError('invalid_request', 'caller_id must be a non-empty string.');
  }
  if (typeof rawRole !== 'string' || !VALID_ROLES.has(rawRole as Role)) {
    throw new ToolError(
      'invalid_request',
      'role must be one of "teen", "parent", or "coach".',
    );
  }

  const callerId = rawCallerId.trim().toUpperCase();
  const role = rawRole as Role;

  if (role === 'teen') {
    if (!store.studentsById.has(callerId)) {
      throw new ToolError('forbidden', `Unknown or unauthorized teen caller: ${callerId}.`);
    }
  } else if (role === 'parent') {
    if (!store.parentsById.has(callerId)) {
      throw new ToolError('forbidden', `Unknown or unauthorized parent caller: ${callerId}.`);
    }
  } else if (role === 'coach') {
    if (!store.coachesById.has(callerId)) {
      throw new ToolError('forbidden', `Unknown or unauthorized coach caller: ${callerId}.`);
    }
  }

  return {caller_id: callerId, role};
}
