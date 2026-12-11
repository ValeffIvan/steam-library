import { describe, expect, it } from 'vitest';
import { DEFAULT_QUERY, MAX_LIMIT } from '@/domain/library-query';
import { href, parseQuery } from '@/presentation/query-params';

describe('parseQuery (untrusted input)', () => {
  it('falls back to defaults on garbage', () => {
    const q = parseQuery({ v: '<script>', sort: 'DROP TABLE', n: '-5', r: '7', s: '33', st: ['zzz'], m: 'nope' });
    expect(q).toEqual(DEFAULT_QUERY);
  });
  it('caps sizes', () => {
    const q = parseQuery({ q: 'a'.repeat(5000), n: '999999', t: Array.from({ length: 500 }, (_, i) => `t${i}`) });
    expect(q.q).toHaveLength(100);
    expect(q.limit).toBe(MAX_LIMIT);
    expect(q.tags.length).toBeLessThanOrEqual(20);
  });
  it('round-trips through the URL', () => {
    const q = parseQuery({ v: 'pick', g: ['Rol', 'Rol'], st: 'played', h: '15', sort: 'shortest' });
    expect(q.genres).toEqual(['Rol']);
    const back = parseQuery(Object.fromEntries(new URL(href(q), 'http://x').searchParams.entries()));
    expect(back.view).toBe('pick');
    expect(back.maxHours).toBe(15);
    expect(href(DEFAULT_QUERY)).toBe('?');
  });
});
