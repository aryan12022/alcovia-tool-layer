import fs from 'node:fs';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {createTestContext} from './testHelper';

describe('Reschedule Session Policy & Refusals', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('reschedules a valid upcoming session and reflects the new time in list_sessions', async () => {
    const res = await ctx.callTool('reschedule_session', 'P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-28T17:30:00+05:30',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.session.start).toBe('2026-12-28T17:30:00+05:30');

    const list = await ctx.callTool('list_sessions', 'ST014', 'teen', {
      status: 'upcoming',
    });
    const s005 = list.body.data.sessions.find(
      (s: {session_id: string}) => s.session_id === 'S005',
    );
    expect(s005.start).toBe('2026-12-28T17:30:00+05:30');
  });

  it('refuses rescheduling another family session with forbidden and logs nothing', async () => {
    const res = await ctx.callTool('reschedule_session', 'P001', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-28T17:30:00+05:30',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
    expect(fs.existsSync(ctx.actionsLogPath)).toBe(false);
  });

  it('refuses past (S006), completed (S008), and cancelled (S009) sessions', async () => {
    const s006 = await ctx.callTool('reschedule_session', 'ST002', 'teen', {
      session_id: 'S006',
      new_datetime: '2026-12-27T17:00:00+05:30',
    });
    expect(s006.status).toBe(400);
    expect(s006.body.error.code).toBe('invalid_request');

    const s008 = await ctx.callTool('reschedule_session', 'ST010', 'teen', {
      session_id: 'S008',
      new_datetime: '2026-12-27T17:00:00+05:30',
    });
    expect(s008.status).toBe(400);

    const s009 = await ctx.callTool('reschedule_session', 'ST004', 'teen', {
      session_id: 'S009',
      new_datetime: '2026-12-27T17:00:00+05:30',
    });
    expect(s009.status).toBe(400);
  });

  it('refuses rescheduling within 12 hours of session start (S007 starts in 1.5h)', async () => {
    const res = await ctx.callTool('reschedule_session', 'ST007', 'teen', {
      session_id: 'S007',
      new_datetime: '2026-12-27T17:00:00+05:30',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
    expect(res.body.error.message).toContain('12 hours');
  });

  it('refuses rescheduling into the winter break (30 Dec to 3 Jan)', async () => {
    const res = await ctx.callTool('reschedule_session', 'P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-31T17:00:00+05:30',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
    expect(res.body.error.message.toLowerCase()).toContain('winter break');
  });

  it('refuses new_datetime without an explicit timezone offset', async () => {
    const res = await ctx.callTool('reschedule_session', 'P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-28T17:30:00',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('refuses clashing with the student own session or mentor double-booking', async () => {
    // S005 belongs to ST014 with mentor M05; S067 is ST014 at 2026-12-26T18:00:00+05:30
    const studentClash = await ctx.callTool('reschedule_session', 'P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-26T18:15:00+05:30',
    });
    expect(studentClash.status).toBe(400);
    expect(studentClash.body.error.code).toBe('invalid_request');

    // S040 has mentor M05 at 2026-12-29T18:00:00+05:30 (for ST007)
    const mentorClash = await ctx.callTool('reschedule_session', 'P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-29T18:00:00+05:30',
    });
    expect(mentorClash.status).toBe(400);
    expect(mentorClash.body.error.message).toContain('Mentor');
  });

  it('enforces the max 3 reschedules per student per month limit', async () => {
    for (const dt of [
      '2026-12-27T11:00:00+05:30',
      '2026-12-27T13:00:00+05:30',
      '2026-12-28T11:00:00+05:30',
    ]) {
      const ok = await ctx.callTool('reschedule_session', 'P014', 'parent', {
        session_id: 'S005',
        new_datetime: dt,
      });
      expect(ok.status).toBe(200);
    }

    const fourth = await ctx.callTool('reschedule_session', 'P014', 'parent', {
      session_id: 'S005',
      new_datetime: '2026-12-28T13:00:00+05:30',
    });
    expect(fourth.status).toBe(400);
    expect(fourth.body.error.code).toBe('invalid_request');
    expect(fourth.body.error.message).toContain('limit of 3');
  });
});
