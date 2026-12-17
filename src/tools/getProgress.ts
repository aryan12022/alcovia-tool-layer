import {resolveStudent} from '../access';
import {isStrictYyyyMmDd} from '../clock';
import {ToolError} from '../errors';
import {projectProgressLog} from '../projection';
import {ToolDefinition} from '../types';

export const getProgressTool: ToolDefinition = {
  name: 'get_progress',
  description:
    'Retrieve dated progress log entries for a student, sorted chronologically (earliest first). ' +
    'Both "from" and "to" are optional inclusive YYYY-MM-DD dates. ' +
    'Returns invalid_request if a date is malformed or if from > to, forbidden if the caller cannot access the student, or not_found if the student does not exist.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    properties: {
      student_id: {
        type: 'string',
        description:
          'Target student ID (e.g. "ST012"). Optional for teen callers or parents with one child.',
      },
      from: {
        type: 'string',
        description: 'Optional inclusive start date in YYYY-MM-DD format.',
      },
      to: {
        type: 'string',
        description: 'Optional inclusive end date in YYYY-MM-DD format.',
      },
    },
  },
  handler(args, ctx) {
    const student = resolveStudent(args.student_id, ctx.caller, ctx.store);
    const from = typeof args.from === 'string' ? args.from.trim() : undefined;
    const to = typeof args.to === 'string' ? args.to.trim() : undefined;

    if (from !== undefined && !isStrictYyyyMmDd(from)) {
      throw new ToolError(
        'invalid_request',
        `Invalid "from" date "${args.from}". Expected YYYY-MM-DD.`,
      );
    }
    if (to !== undefined && !isStrictYyyyMmDd(to)) {
      throw new ToolError(
        'invalid_request',
        `Invalid "to" date "${args.to}". Expected YYYY-MM-DD.`,
      );
    }
    if (from !== undefined && to !== undefined && from > to) {
      throw new ToolError(
        'invalid_request',
        `"from" date (${from}) must not be after "to" date (${to}).`,
      );
    }

    const entries = ctx.store.progressLogs.filter(log => {
      if (log.student_id !== student.student_id) return false;
      if (from !== undefined && log.date < from) return false;
      if (to !== undefined && log.date > to) return false;
      return true;
    });

    return {
      entries: entries.map(projectProgressLog),
    };
  },
};
