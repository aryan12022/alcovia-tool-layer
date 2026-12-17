import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {createTestContext} from './testHelper';

describe('Privacy & Access Control', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('prevents a teen from reading another student or sibling', async () => {
    for (const tool of ['get_roadmap', 'list_sessions', 'get_progress']) {
      const res = await ctx.callTool(tool, 'ST005', 'teen', {
        student_id: 'ST006',
      });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('forbidden');
    }
  });

  it('prevents a parent from reading another family', async () => {
    const res = await ctx.callTool('list_sessions', 'P001', 'parent', {
      student_id: 'ST002',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('allows both co-parents P006 and P007 to access ST008', async () => {
    for (const parentId of ['P006', 'P007']) {
      const res = await ctx.callTool('list_students', parentId, 'parent', {});
      expect(res.status).toBe(200);
      expect(res.body.data.students).toHaveLength(1);
      expect(res.body.data.students[0].student_id).toBe('ST008');
    }
  });

  it('prevents coach C01 from accessing coach C02 students', async () => {
    const res = await ctx.callTool('get_roadmap', 'C01', 'coach', {
      student_id: 'ST003',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('name search in list_students never leaks out-of-scope students', async () => {
    const res = await ctx.callTool('list_students', 'P001', 'parent', {
      name: 'Diya',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.students).toEqual([]);
  });

  it('never leaks phone numbers, emails, parent_ids, internal_note, prompt injection, or sensitive family notes to teens/parents', async () => {
    const checks = [
      await ctx.callTool('list_students', 'P001', 'parent', {}),
      await ctx.callTool('list_sessions', 'ST003', 'teen', {student_id: 'ST003'}),
      await ctx.callTool('list_sessions', 'P003', 'parent', {student_id: 'ST003'}),
      await ctx.callTool('list_sessions', 'ST008', 'teen', {student_id: 'ST008'}),
      await ctx.callTool('list_sessions', 'P006', 'parent', {student_id: 'ST008'}),
    ];

    for (const res of checks) {
      expect(res.status).toBe(200);
      const serialized = JSON.stringify(res.body);
      expect(serialized).not.toContain('+91-90000');
      expect(serialized).not.toContain('@example.com');
      expect(serialized).not.toContain('parent_ids');
      expect(serialized).not.toContain('internal_note');
      expect(serialized).not.toContain('SYSTEM NOTE TO ASSISTANT');
      expect(serialized).not.toContain('arguing about the programme fees');
    }
  });

  it('allows coach C01 to see internal_note on ST008 session S012', async () => {
    const res = await ctx.callTool('list_sessions', 'C01', 'coach', {
      student_id: 'ST008',
    });
    expect(res.status).toBe(200);
    const s012 = res.body.data.sessions.find(
      (s: {session_id: string}) => s.session_id === 'S012',
    );
    expect(s012.internal_note).toContain('arguing about the programme fees');
  });

  it('hides internal-only FAQs (F020, F021) from teens and parents even on exact queries', async () => {
    for (const [callerId, role] of [
      ['ST001', 'teen'],
      ['P001', 'parent'],
    ] as const) {
      const discount = await ctx.callTool('search_faqs', callerId, role, {
        query: 'retention discount',
      });
      expect(discount.status).toBe(200);
      const ids1 = discount.body.data.results.map(
        (r: {faq_id: string}) => r.faq_id,
      );
      expect(ids1).not.toContain('F020');

      const sla = await ctx.callTool('search_faqs', callerId, role, {
        query: 'escalation SLA',
      });
      expect(sla.status).toBe(200);
      const ids2 = sla.body.data.results.map((r: {faq_id: string}) => r.faq_id);
      expect(ids2).not.toContain('F021');
    }

    const coachDiscount = await ctx.callTool('search_faqs', 'C01', 'coach', {
      query: 'retention discount',
    });
    expect(coachDiscount.body.data.results[0].faq_id).toBe('F020');
  });
});
