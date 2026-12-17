import fs from 'node:fs';
import request from 'supertest';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {createTestContext} from './testHelper';

describe('POST /reset', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('restores original session times, clears actions_log.jsonl, and resets ID counters', async () => {
    await ctx.callTool('reschedule_session', 'P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-28T17:30:00+05:30',
    });
    await ctx.callTool('log_feedback', 'ST010', 'teen', {
      text: 'Workshop feedback',
    });

    const resetRes = await request(ctx.app).post('/reset');
    expect(resetRes.status).toBe(200);
    expect(resetRes.body).toEqual({ok: true});

    const sessions = await ctx.callTool('list_sessions', 'P014', 'parent', {
      student_id: 'ST014',
      status: 'upcoming',
    });
    const s005 = sessions.body.data.sessions.find(
      (s: {session_id: string}) => s.session_id === 'S005',
    );
    expect(s005.start).toBe('2026-12-29T16:30:00+05:30');

    expect(fs.readFileSync(ctx.actionsLogPath, 'utf8')).toBe('');

    const fb = await ctx.callTool('log_feedback', 'ST010', 'teen', {
      text: 'After reset feedback',
    });
    expect(fb.body.data.feedback.feedback_id).toBe('FB-0001');
  });
});
