import Ajv, {ValidateFunction} from 'ajv';
import {ToolError} from './errors';
import {authenticateCaller} from './identity';
import {DataStore} from './store';
import {escalateToCoachTool} from './tools/escalateToCoach';
import {getProgressTool} from './tools/getProgress';
import {getRoadmapTool} from './tools/getRoadmap';
import {listSessionsTool} from './tools/listSessions';
import {listStudentsTool} from './tools/listStudents';
import {logFeedbackTool} from './tools/logFeedback';
import {rescheduleSessionTool} from './tools/rescheduleSession';
import {searchFaqsTool} from './tools/searchFaqs';
import {ToolDefinition} from './types';

const ALL_TOOLS: ToolDefinition[] = [
  listStudentsTool,
  getRoadmapTool,
  listSessionsTool,
  getProgressTool,
  searchFaqsTool,
  rescheduleSessionTool,
  escalateToCoachTool,
  logFeedbackTool,
];

const ajv = new Ajv({allErrors: true});

interface RegisteredTool {
  definition: ToolDefinition;
  validate: ValidateFunction;
}

const registry = new Map<string, RegisteredTool>(
  ALL_TOOLS.map(def => [
    def.name,
    {
      definition: def,
      validate: ajv.compile(def.parameters),
    },
  ]),
);

export function getToolsMetadata() {
  return ALL_TOOLS.map(t => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));
}

export function executeTool(
  toolName: string,
  body: unknown,
  store: DataStore,
): unknown {
  const registered = registry.get(toolName);
  if (!registered) {
    throw new ToolError('not_found', `Unknown tool "${toolName}".`);
  }

  if (body == null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ToolError(
      'invalid_request',
      'Request body must be a JSON object with caller_id, role, and args.',
    );
  }

  const envelope = body as Record<string, unknown>;
  const caller = authenticateCaller(envelope.caller_id, envelope.role, store);

  if (
    envelope.args == null ||
    typeof envelope.args !== 'object' ||
    Array.isArray(envelope.args)
  ) {
    throw new ToolError(
      'invalid_request',
      'Request "args" must be a JSON object.',
    );
  }

  // Strip any identity-like keys smuggled inside args so identity only ever comes from top-level caller_id/role.
  const rawArgs = {...(envelope.args as Record<string, unknown>)};
  delete rawArgs.caller_id;
  delete rawArgs.role;

  const valid = registered.validate(rawArgs);
  if (!valid) {
    const details = (registered.validate.errors ?? [])
      .map(err => `${err.instancePath || 'args'} ${err.message ?? 'is invalid'}`)
      .join('; ');
    throw new ToolError('invalid_request', `Invalid arguments: ${details}.`);
  }

  return registered.definition.handler(rawArgs, {caller, store});
}
