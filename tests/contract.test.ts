import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {createTestContext} from './testHelper';

interface SampleCall {
  tool: string;
  request: {
    caller_id: string;
    role: string;
    args: Record<string, unknown>;
  };
  response: {
    ok: boolean;
    data: Record<string, unknown>;
  };
}

const sampleCalls: SampleCall[] = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, '..', 'data', 'sample_calls.json'),
    'utf8',
  ),
);

describe('Contract & sample_calls.json', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('GET /tools returns all 8 tools with valid JSON schemas', async () => {
    const res = await request(ctx.app).get('/tools');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.tools)).toBe(true);
    expect(res.body.tools).toHaveLength(8);

    const names = res.body.tools.map((t: {name: string}) => t.name);
    expect(names).toEqual([
      'list_students',
      'get_roadmap',
      'list_sessions',
      'get_progress',
      'search_faqs',
      'reschedule_session',
      'escalate_to_coach',
      'log_feedback',
    ]);

    for (const tool of res.body.tools) {
      expect(typeof tool.description).toBe('string');
      expect(tool.description.length).toBeGreaterThan(30);
      expect(tool.parameters.type).toBe('object');
      expect(tool.parameters.additionalProperties).toBe(false);
    }
  });

  for (const sample of sampleCalls) {
    it(`matches sample_calls.json for ${sample.tool}`, async () => {
      const res = await request(ctx.app)
        .post(`/tools/${sample.tool}`)
        .send(sample.request);

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);

      if (sample.tool === 'search_faqs') {
        const results = res.body.data.results;
        expect(results.length).toBeGreaterThanOrEqual(1);
        expect(results[0]).toEqual((sample.response.data.results as unknown[])[0]);
      } else if (sample.tool === 'get_roadmap') {
        // Sample data matches core fields; derived overdue flags may be added
        expect(res.body.data.student_id).toBe(sample.response.data.student_id);
        expect(res.body.data.updated_at).toBe(sample.response.data.updated_at);
        expect(res.body.data.goals).toEqual(sample.response.data.goals);
      } else {
        expect(res.body).toEqual(sample.response);
      }
    });
  }

  it('returns not_found for an unknown tool', async () => {
    const res = await ctx.callTool('delete_everything', 'P001', 'parent', {});
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      ok: false,
      error: {
        code: 'not_found',
        message: expect.any(String),
      },
    });
  });

  it('returns invalid_request for malformed envelope or unknown role', async () => {
    const badRole = await ctx.callTool('list_students', 'P001', 'admin', {});
    expect(badRole.status).toBe(400);
    expect(badRole.body.ok).toBe(false);
    expect(badRole.body.error.code).toBe('invalid_request');

    const badArgs = await request(ctx.app)
      .post('/tools/list_students')
      .send({caller_id: 'P001', role: 'parent', args: 'not-an-object'});
    expect(badArgs.status).toBe(400);
    expect(badArgs.body.error.code).toBe('invalid_request');
  });
});
