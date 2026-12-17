import {resolveStudent} from '../access';
import {ToolError} from '../errors';
import {projectRoadmap} from '../projection';
import {ToolDefinition} from '../types';

export const getRoadmapTool: ToolDefinition = {
  name: 'get_roadmap',
  description:
    'Retrieve the personal roadmap (goals, milestones, statuses, and due dates) for a student. ' +
    'If student_id is omitted, it auto-resolves only for a teen or single-child parent; otherwise returns needs_clarification. ' +
    'Returns not_found if the student does not exist or has no roadmap yet, and forbidden if the caller cannot access that student.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    properties: {
      student_id: {
        type: 'string',
        description:
          'Target student ID (e.g. "ST001"). Optional for teen callers or parents with one child.',
      },
    },
  },
  handler(args, ctx) {
    const student = resolveStudent(args.student_id, ctx.caller, ctx.store);
    const roadmap = ctx.store.roadmapsByStudentId.get(student.student_id);
    if (!roadmap) {
      throw new ToolError(
        'not_found',
        `No roadmap has been created for student ${student.student_id} yet.`,
      );
    }
    return projectRoadmap(roadmap, ctx.store.now, ctx.store);
  },
};
