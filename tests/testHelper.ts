import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import {createApp} from '../src/server';

export function createTestContext() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alcovia-test-'));
  const actionsLogPath = path.join(tmpDir, 'actions_log.jsonl');
  const {app, store} = createApp({actionsLogPath});

  return {
    app,
    store,
    actionsLogPath,
    cleanup() {
      fs.rmSync(tmpDir, {recursive: true, force: true});
    },
    callTool(
      toolName: string,
      callerId: unknown,
      role: unknown,
      args: Record<string, unknown> = {},
    ) {
      return request(app)
        .post(`/tools/${toolName}`)
        .send({caller_id: callerId, role, args});
    },
  };
}
