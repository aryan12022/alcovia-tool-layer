import {resolveStudent} from '../access';
import {toIstDateTime} from '../clock';
import {projectSession} from '../projection';
import {ToolDefinition} from '../types';

export const listSessionsTool: ToolDefinition = {
  name: 'list_sessions',
  description:
    'List mentor sessions for a student, sorted chronologically (earliest first), with timestamps normalized to Asia/Kolkata (+05:30). ' +
    'Use status="upcoming" for future scheduled sessions (excludes past or cancelled sessions), status="past" for sessions at or before now, or omit status to see all sessions. ' +
    'Past sessions whose status was never updated in ops data are labeled "unconfirmed". ' +
    'Returns forbidden if the caller cannot access the student, not_found if the student does not exist, or needs_clarification if student_id is omitted for a multi-student caller.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    properties: {
      student_id: {
        type: 'string',
        description:
          'Target student ID (e.g. "ST001"). Optional for teen callers or parents with one child.',
      },
      status: {
        type: 'string',
        enum: ['upcoming', 'past'],
        description:
          'Filter by "upcoming" (scheduled and after now) or "past" (at or before now). Omit to return all sessions.',
      },
    },
  },
  handler(args, ctx) {
    const student = resolveStudent(args.student_id, ctx.caller, ctx.store);
    const statusFilter = args.status as 'upcoming' | 'past' | undefined;
    const nowMillis = ctx.store.now.toMillis();

    const filtered = ctx.store.sessions
      .filter(s => s.student_id === student.student_id)
      .filter(s => {
        const startMillis = toIstDateTime(s.start).toMillis();
        if (statusFilter === 'upcoming') {
          return startMillis > nowMillis && s.status === 'scheduled';
        }
        if (statusFilter === 'past') {
          return startMillis <= nowMillis;
        }
        return true;
      })
      .sort(
        (a, b) =>
          toIstDateTime(a.start).toMillis() - toIstDateTime(b.start).toMillis(),
      );

    return {
      sessions: filtered.map(s =>
        projectSession(s, ctx.caller.role, ctx.store.now),
      ),
    };
  },
};
