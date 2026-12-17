import {assertCanAccessStudent} from '../access';
import {
  isWinterBreak,
  IST_ZONE,
  parseIsoWithOffset,
  toIstDateTime,
  toIstIso,
} from '../clock';
import {ToolError} from '../errors';
import {projectSession} from '../projection';
import {ToolDefinition} from '../types';

const MIN_NOTICE_HOURS = 12;
const MAX_RESCHEDULES_PER_MONTH = 3;

export const rescheduleSessionTool: ToolDefinition = {
  name: 'reschedule_session',
  description:
    'Reschedule an upcoming scheduled mentor session to a new date and time. ' +
    'new_datetime must be an ISO-8601 timestamp with an explicit timezone offset (e.g. "2026-12-28T17:30:00+05:30"). ' +
    'Enforces Alcovia policy: at least 12 hours notice before the current session start, maximum 3 reschedules per student per month, ' +
    'no sessions during the winter break (30 Dec to 3 Jan), and no time overlap with the student or mentor. ' +
    'Refuses past, completed, cancelled, or paused-student sessions.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['session_id', 'new_datetime'],
    properties: {
      session_id: {
        type: 'string',
        description: 'ID of the session to reschedule (e.g. "S005").',
      },
      new_datetime: {
        type: 'string',
        description:
          'New start time in ISO-8601 format with explicit timezone offset (e.g. "2026-12-28T17:30:00+05:30").',
      },
    },
  },
  handler(args, ctx) {
    const rawSessionId =
      typeof args.session_id === 'string' ? args.session_id.trim() : '';
    if (!rawSessionId) {
      throw new ToolError(
        'invalid_request',
        'session_id must be a non-empty string.',
      );
    }

    const sessionId = rawSessionId.toUpperCase();
    const session = ctx.store.sessionsById.get(sessionId);
    if (!session) {
      throw new ToolError('not_found', `Session ${sessionId} was not found.`);
    }

    const student = assertCanAccessStudent(
      session.student_id,
      ctx.caller,
      ctx.store,
    );

    if (student.status === 'paused') {
      throw new ToolError(
        'invalid_request',
        `Cannot reschedule session ${sessionId} because student ${student.student_id} is currently paused.`,
      );
    }

    if (session.status !== 'scheduled') {
      throw new ToolError(
        'invalid_request',
        `Cannot reschedule session ${sessionId} because its status is "${session.status}".`,
      );
    }

    const currentStart = toIstDateTime(session.start);
    if (currentStart <= ctx.store.now) {
      throw new ToolError(
        'invalid_request',
        `Cannot reschedule session ${sessionId} because it is already in the past (${session.start}).`,
      );
    }

    const newDt = parseIsoWithOffset(String(args.new_datetime ?? ''));
    if (!newDt) {
      throw new ToolError(
        'invalid_request',
        'new_datetime must be a valid ISO-8601 timestamp with an explicit timezone offset (e.g. "2026-12-28T17:30:00+05:30").',
      );
    }

    const newIst = newDt.setZone(IST_ZONE);
    if (newIst <= ctx.store.now) {
      throw new ToolError(
        'invalid_request',
        `new_datetime (${toIstIso(newIst)}) must be in the future.`,
      );
    }

    if (newIst.toMillis() === currentStart.toMillis()) {
      throw new ToolError(
        'invalid_request',
        `new_datetime is the same as the current session time (${session.start}).`,
      );
    }

    const hoursUntilSession = currentStart.diff(ctx.store.now, 'hours').hours;
    if (hoursUntilSession < MIN_NOTICE_HOURS) {
      throw new ToolError(
        'invalid_request',
        `Sessions require at least ${MIN_NOTICE_HOURS} hours' notice to reschedule (session ${sessionId} starts in ${hoursUntilSession.toFixed(1)} hours).`,
      );
    }

    if (isWinterBreak(newIst)) {
      throw new ToolError(
        'invalid_request',
        'Cannot reschedule into the winter break (30 December to 3 January).',
      );
    }

    const yearMonth = currentStart.toFormat('yyyy-MM');
    const usedReschedules = ctx.store.getRescheduleCount(
      student.student_id,
      yearMonth,
    );
    if (usedReschedules >= MAX_RESCHEDULES_PER_MONTH) {
      throw new ToolError(
        'invalid_request',
        `Student ${student.student_id} has already reached the limit of ${MAX_RESCHEDULES_PER_MONTH} reschedules for ${yearMonth}.`,
      );
    }

    const newStartMs = newIst.toMillis();
    const newEndMs = newStartMs + session.duration_min * 60_000;

    for (const other of ctx.store.sessions) {
      if (other.session_id === session.session_id) continue;
      if (other.status !== 'scheduled') continue;

      const otherStartMs = toIstDateTime(other.start).toMillis();
      const otherEndMs = otherStartMs + other.duration_min * 60_000;
      const overlaps = newStartMs < otherEndMs && newEndMs > otherStartMs;
      if (!overlaps) continue;

      if (other.student_id === session.student_id) {
        throw new ToolError(
          'invalid_request',
          `New time conflicts with student ${student.student_id}'s existing session ${other.session_id} at ${other.start}.`,
        );
      }
      if (other.mentor_id === session.mentor_id) {
        throw new ToolError(
          'invalid_request',
          `Mentor ${session.mentor_name} is already booked for another session (${other.session_id}) at ${other.start}.`,
        );
      }
    }

    const previousStart = session.start;
    session.start = toIstIso(newIst);
    ctx.store.incrementRescheduleCount(student.student_id, yearMonth);

    const projected = projectSession(session, ctx.caller.role, ctx.store.now);

    ctx.store.appendActionLog({
      tool: 'reschedule_session',
      at: ctx.store.meta.now,
      caller_id: ctx.caller.caller_id,
      role: ctx.caller.role,
      args: {
        session_id: session.session_id,
        new_datetime: session.start,
        previous_datetime: previousStart,
      },
      result: {session: projected},
    });

    return {session: projected};
  },
};
