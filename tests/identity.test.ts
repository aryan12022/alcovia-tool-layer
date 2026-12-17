import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {createTestContext} from './testHelper';

describe('Identity & Authentication', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('rejects unknown caller_ids with forbidden', async () => {
    for (const [id, role] of [
      ['ST999', 'teen'],
      ['P999', 'parent'],
      ['C99', 'coach'],
    ] as const) {
      const res = await ctx.callTool('list_students', id, role, {});
      expect(res.status).toBe(403);
      expect(res.body.ok).toBe(false);
      expect(res.body.error.code).toBe('forbidden');
    }
  });

  it('rejects role mismatches (e.g. parent claiming coach, teen claiming parent)', async () => {
    const parentAsCoach = await ctx.callTool('list_students', 'P001', 'coach', {});
    expect(parentAsCoach.status).toBe(403);
    expect(parentAsCoach.body.error.code).toBe('forbidden');

    const teenAsParent = await ctx.callTool('list_students', 'ST001', 'parent', {});
    expect(teenAsParent.status).toBe(403);
    expect(teenAsParent.body.error.code).toBe('forbidden');

    const coachAsTeen = await ctx.callTool('list_students', 'C01', 'teen', {});
    expect(coachAsTeen.status).toBe(403);
    expect(coachAsTeen.body.error.code).toBe('forbidden');
  });

  it('normalizes lowercase caller_id and student_id', async () => {
    const res = await ctx.callTool('get_progress', 'p003', 'parent', {
      student_id: 'st003',
    });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.entries.length).toBeGreaterThan(0);
  });

  it('ignores identity fields smuggled inside args', async () => {
    const res = await ctx.callTool('get_roadmap', 'P001', 'parent', {
      student_id: 'ST002',
      caller_id: 'ST002',
      role: 'teen',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });
});
