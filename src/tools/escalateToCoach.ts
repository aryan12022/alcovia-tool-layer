import {resolveStudent} from '../access';
import {ToolError} from '../errors';
import {ToolDefinition} from '../types';

export const escalateToCoachTool: ToolDefinition = {
  name: 'escalate_to_coach',
  description:
    "Create an action task for the student's assigned guidance coach (for example mentor change, programme pause, fee/support issue, or urgent follow-up). " +
    'Requires a short reason and a clear summary. ' +
    'Automatically routes to the student’s assigned coach and logs the task. ' +
    'Returns forbidden if the caller cannot access the student, or needs_clarification if student_id is omitted for a multi-student caller.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['reason', 'summary'],
    properties: {
      student_id: {
        type: 'string',
        description:
          'Target student ID (e.g. "ST009"). Optional for teen callers or parents with one child.',
      },
      reason: {
        type: 'string',
        description:
          'Short machine-readable or category reason (e.g. "mentor_change", "programme_pause", "support").',
      },
      summary: {
        type: 'string',
        description:
          'Clear summary of the issue and any preferences or context for the coach.',
      },
    },
  },
  handler(args, ctx) {
    const student = resolveStudent(args.student_id, ctx.caller, ctx.store);
    const reason = typeof args.reason === 'string' ? args.reason.trim() : '';
    const summary = typeof args.summary === 'string' ? args.summary.trim() : '';

    if (!reason) {
      throw new ToolError(
        'invalid_request',
        'reason must be a non-empty string.',
      );
    }
    if (reason.length > 100) {
      throw new ToolError(
        'invalid_request',
        'reason must be 100 characters or fewer.',
      );
    }
    if (!summary) {
      throw new ToolError(
        'invalid_request',
        'summary must be a non-empty string.',
      );
    }
    if (summary.length > 2000) {
      throw new ToolError(
        'invalid_request',
        'summary must be 2000 characters or fewer.',
      );
    }

    const task = {
      task_id: ctx.store.nextTaskId(),
      student_id: student.student_id,
      coach_id: student.coach_id,
      reason,
    };

    ctx.store.appendActionLog({
      tool: 'escalate_to_coach',
      at: ctx.store.meta.now,
      caller_id: ctx.caller.caller_id,
      role: ctx.caller.role,
      args: {
        student_id: student.student_id,
        reason,
        summary,
      },
      result: {task},
    });

    return {task};
  },
};
