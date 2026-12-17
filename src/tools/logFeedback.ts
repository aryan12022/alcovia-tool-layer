import {resolveStudent} from '../access';
import {ToolError} from '../errors';
import {ToolDefinition} from '../types';

export const logFeedbackTool: ToolDefinition = {
  name: 'log_feedback',
  description:
    'Record feedback or a complaint about a session, workshop, or the Alcovia programme for a student. ' +
    'Requires non-empty feedback text. Logs the entry to the actions log and returns a unique feedback_id. ' +
    'Returns forbidden if the caller cannot access the student, or needs_clarification if student_id is omitted for a multi-student caller.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['text'],
    properties: {
      student_id: {
        type: 'string',
        description:
          'Target student ID (e.g. "ST010"). Optional for teen callers or parents with one child.',
      },
      text: {
        type: 'string',
        description: 'Feedback or complaint text (non-empty).',
      },
    },
  },
  handler(args, ctx) {
    const student = resolveStudent(args.student_id, ctx.caller, ctx.store);
    const text = typeof args.text === 'string' ? args.text.trim() : '';

    if (!text) {
      throw new ToolError('invalid_request', 'text must be a non-empty string.');
    }
    if (text.length > 2000) {
      throw new ToolError(
        'invalid_request',
        'text must be 2000 characters or fewer.',
      );
    }

    const feedback = {
      feedback_id: ctx.store.nextFeedbackId(),
      student_id: student.student_id,
    };

    ctx.store.appendActionLog({
      tool: 'log_feedback',
      at: ctx.store.meta.now,
      caller_id: ctx.caller.caller_id,
      role: ctx.caller.role,
      args: {
        student_id: student.student_id,
        text,
      },
      result: {feedback},
    });

    return {feedback};
  },
};
