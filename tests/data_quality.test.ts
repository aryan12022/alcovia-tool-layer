import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {createTestContext} from './testHelper';

describe('Data Quality & Edge Cases', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('deduplicates S057 in ST012 sessions', async () => {
    const res = await ctx.callTool('list_sessions', 'P012', 'parent', {
      student_id: 'ST012',
    });
    expect(res.status).toBe(200);
    const s057s = res.body.data.sessions.filter(
      (s: {session_id: string}) => s.session_id === 'S057',
    );
    expect(s057s).toHaveLength(1);
  });

  it('converts UTC Z session S007 to +05:30 and treats it as upcoming', async () => {
    const res = await ctx.callTool('list_sessions', 'ST007', 'teen', {
      student_id: 'ST007',
      status: 'upcoming',
    });
    expect(res.status).toBe(200);
    const s007 = res.body.data.sessions.find(
      (s: {session_id: string}) => s.session_id === 'S007',
    );
    expect(s007).toBeDefined();
    expect(s007.start).toBe('2026-12-21T11:30:00+05:30');
  });

  it('excludes past-due stale session S006 from upcoming and marks it unconfirmed in past', async () => {
    const upcoming = await ctx.callTool('list_sessions', 'ST002', 'teen', {
      status: 'upcoming',
    });
    expect(
      upcoming.body.data.sessions.some(
        (s: {session_id: string}) => s.session_id === 'S006',
      ),
    ).toBe(false);

    const past = await ctx.callTool('list_sessions', 'ST002', 'teen', {
      status: 'past',
    });
    const s006 = past.body.data.sessions.find(
      (s: {session_id: string}) => s.session_id === 'S006',
    );
    expect(s006).toBeDefined();
    expect(s006.status).toBe('unconfirmed');
  });

  it('excludes cancelled future session S009 from upcoming but includes it when status is omitted', async () => {
    const upcoming = await ctx.callTool('list_sessions', 'ST004', 'teen', {
      status: 'upcoming',
    });
    expect(
      upcoming.body.data.sessions.some(
        (s: {session_id: string}) => s.session_id === 'S009',
      ),
    ).toBe(false);

    const all = await ctx.callTool('list_sessions', 'ST004', 'teen', {});
    const s009 = all.body.data.sessions.find(
      (s: {session_id: string}) => s.session_id === 'S009',
    );
    expect(s009).toBeDefined();
    expect(s009.status).toBe('cancelled');
  });

  it('normalizes mixed DD/MM/YYYY dates and lowercase student_id (L010) in progress logs', async () => {
    const st003 = await ctx.callTool('get_progress', 'ST003', 'teen', {});
    const l010 = st003.body.data.entries.find(
      (e: {log_id: string}) => e.log_id === 'L010',
    );
    expect(l010).toBeDefined();
    expect(l010.student_id).toBe('ST003');

    const st002 = await ctx.callTool('get_progress', 'ST002', 'teen', {});
    const dates = st002.body.data.entries.map((e: {date: string}) => e.date);
    expect(dates).toContain('2026-12-17');
    expect(dates).toEqual([...dates].sort());
  });

  it('returns not_found for ST015 roadmap (new student with no roadmap)', async () => {
    const res = await ctx.callTool('get_roadmap', 'P015', 'parent', {
      student_id: 'ST015',
    });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });

  it('trims ST011 name and returns both Aaravs when coach C02 searches "aarav"', async () => {
    const res = await ctx.callTool('list_students', 'C02', 'coach', {
      name: 'aarav',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.students).toHaveLength(2);
    const st011 = res.body.data.students.find(
      (s: {student_id: string}) => s.student_id === 'ST011',
    );
    expect(st011.name).toBe('aarav khanna');
  });

  it('flags overdue milestones and ST002 roadmap vs progress log contradiction', async () => {
    const st004 = await ctx.callTool('get_roadmap', 'ST004', 'teen', {});
    const m2 = st004.body.data.goals[0].milestones.find(
      (m: {milestone_id: string}) => m.milestone_id === 'ST004-G1-M2',
    );
    expect(m2.overdue).toBe(true);

    const st002 = await ctx.callTool('get_roadmap', 'ST002', 'teen', {});
    expect(st002.body.data.warnings).toBeDefined();
    expect(st002.body.data.warnings[0]).toContain('L057');
  });
});
