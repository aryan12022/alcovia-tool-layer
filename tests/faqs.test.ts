import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {createTestContext} from './testHelper';

describe('FAQ Search', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.cleanup();
  });

  it('returns the latest reschedule policy (F017) and never the superseded F002', async () => {
    const res = await ctx.callTool('search_faqs', 'ST001', 'teen', {
      query: 'how do I reschedule a session',
    });
    expect(res.status).toBe(200);
    const ids = res.body.data.results.map((r: {faq_id: string}) => r.faq_id);
    expect(ids[0]).toBe('F017');
    expect(ids).not.toContain('F002');
  });

  it('returns the latest refund policy (F018) and never the superseded F003', async () => {
    const res = await ctx.callTool('search_faqs', 'P001', 'parent', {
      query: 'refund policy',
    });
    expect(res.status).toBe(200);
    const ids = res.body.data.results.map((r: {faq_id: string}) => r.faq_id);
    expect(ids[0]).toBe('F018');
    expect(ids).not.toContain('F003');
  });

  it('returns empty results for unrelated/nonsense queries', async () => {
    const res = await ctx.callTool('search_faqs', 'ST001', 'teen', {
      query: 'best pizza recipe in mumbai',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.results).toEqual([]);
  });

  it('rejects empty or whitespace-only queries with invalid_request', async () => {
    const res = await ctx.callTool('search_faqs', 'ST001', 'teen', {
      query: '   ',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
  });
});
