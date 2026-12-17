import {getAllowedStudents} from '../access';
import {projectStudent} from '../projection';
import {ToolDefinition} from '../types';

export const listStudentsTool: ToolDefinition = {
  name: 'list_students',
  description:
    'List the students that the authenticated caller is permitted to view or act for. ' +
    'Optionally filter by a partial, case-insensitive student name. ' +
    'Always call this first when you have a student name rather than a student_id, or when a parent/coach may have multiple students. ' +
    'If multiple students match (for example two students share a first name), ask the user to clarify which student_id they mean rather than guessing. ' +
    'Returns an empty list if no accessible student matches.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    properties: {
      name: {
        type: 'string',
        description:
          'Optional partial or full student name to filter by (case-insensitive).',
      },
    },
  },
  handler(args, ctx) {
    let students = getAllowedStudents(ctx.caller, ctx.store);
    if (typeof args.name === 'string' && args.name.trim() !== '') {
      const q = args.name.trim().toLowerCase();
      students = students.filter(s => s.name.toLowerCase().includes(q));
    }
    return {
      students: students.map(projectStudent),
    };
  },
};
