import fs from 'node:fs';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {createTestContext} from './testHelper';

describe('Escalate to Coach & Log Feedback', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('routes escalations for multi-child parent P004 to the right coach (ST005->C01, ST006->C02)', async () => {
    const r1 = await ctx.callTool('escalate_to_coach', 'P004', 'parent', {
      student_id: 'ST005',
      reason: 'schedule',
      summary: 'Need help adjusting Kabir session times.',
    });
    expect(r1.status).toBe(200);
    expect(r1.body.data.task.coach_id).toBe('C01');

    const r2 = await ctx.callTool('escalate_to_coach', 'P004', 'parent', {
      student_id: 'ST006',
      reason: 'schedule',
      summary: 'Need help adjusting Anaya session times.',
    });
    expect(r2.status).toBe(200);
    expect(r2.body.data.task.coach_id).toBe('C02');
    expect(r2.body.data.task.task_id).not.toBe(r1.body.data.task.task_id);
  });

  it('returns needs_clarification when student_id is omitted by a multi-child parent or coach', async () => {
    const parentRes = await ctx.callTool('escalate_to_coach', 'P004', 'parent', {
      reason: 'support',
      summary: 'Please call us back.',
    });
    expect(parentRes.status).toBe(400);
    expect(parentRes.body.error.code).toBe('needs_clarification');

    const coachRes = await ctx.callTool('get_roadmap', 'C01', 'coach', {});
    expect(coachRes.status).toBe(400);
    expect(coachRes.body.error.code).toBe('needs_clarification');
  });

  it('rejects blank reason, summary, or feedback text and writes nothing to actions_log.jsonl', async () => {
    const badEscalate = await ctx.callTool('escalate_to_coach', 'ST001', 'teen', {
      reason: '   ',
      summary: 'Some summary',
    });
    expect(badEscalate.status).toBe(400);
    expect(badEscalate.body.error.code).toBe('invalid_request');

    const badFeedback = await ctx.callTool('log_feedback', 'ST010', 'teen', {
      text: '  ',
    });
    expect(badFeedback.status).toBe(400);
    expect(badFeedback.body.error.code).toBe('invalid_request');

    expect(fs.existsSync(ctx.actionsLogPath)).toBe(false);
  });

  it('appends valid actions to actions_log.jsonl with unique IDs', async () => {
    await ctx.callTool('log_feedback', 'ST010', 'teen', {
      text: 'Great workshop!',
    });
    await ctx.callTool('escalate_to_coach', 'P009', 'parent', {
      student_id: 'ST009',
      reason: 'mentor_change',
      summary: 'Timings clash with football.',
    });

    const lines = fs
      .readFileSync(ctx.actionsLogPath, 'utf8')
      .trim()
      .split('\n')
      .map(l => JSON.parse(l));

    expect(lines).toHaveLength(2);
    expect(lines[0].tool).toBe('log_feedback');
    expect(lines[0].result.feedback.feedback_id).toBe('FB-0001');
    expect(lines[1].tool).toBe('escalate_to_coach');
    expect(lines[1].result.task.task_id).toBe('T-0001');
  });
});
