// node scripts/test-logic.ts
import assert from 'node:assert/strict';
import { getStatus, formatSpan } from '../src/lib/hours.ts';
import { week } from '../src/data/business.ts';
import { DEFAULT, dimensions, fromQuery, inquiry, parseSize, toQuery } from '../src/lib/tire.ts';

const at = (iso: string, ex = {}) => getStatus(new Date(iso), week, ex);

// winter is UTC-5, summer is UTC-4
assert.equal(at('2026-12-15T13:59:00Z').label, 'Closed, opens today at 9 AM');
assert.equal(at('2026-12-15T14:00:00Z').label, 'Open until 6 PM');
assert.equal(at('2026-07-14T13:00:00Z').label, 'Open until 6 PM');
assert.equal(at('2026-07-14T12:59:00Z').open, false);
assert.equal(at('2026-12-15T22:45:00Z').closingSoon, true);
assert.equal(at('2026-12-15T23:00:00Z').label, 'Closed, opens tomorrow at 9 AM');
// past midnight UTC it is still Tuesday evening in Baltimore
assert.equal(at('2026-12-16T03:00:00Z').label, 'Closed, opens tomorrow at 9 AM');
assert.equal(at('2026-12-16T05:30:00Z').label, 'Closed, opens today at 9 AM');
// Friday night, Saturday morning, Saturday night, Sunday
assert.equal(at('2026-12-19T02:00:00Z').label, 'Closed, opens tomorrow at 10 AM');
assert.equal(at('2026-12-19T14:30:00Z').label, 'Closed, opens today at 10 AM');
assert.equal(at('2026-12-19T23:30:00Z').label, 'Closed, opens Monday at 9 AM');
assert.equal(at('2026-12-20T17:00:00Z').label, 'Closed, opens tomorrow at 9 AM');
// the two clock changes of 2026
assert.equal(at('2026-03-09T13:00:00Z').open, true);
assert.equal(at('2026-11-02T13:30:00Z').open, false);
assert.equal(at('2026-11-02T14:00:00Z').open, true);
// exceptions win, holidays are only flagged
assert.equal(at('2026-12-25T16:00:00Z').holiday, 'Christmas Day');
assert.equal(at('2026-11-26T16:00:00Z').holiday, 'Thanksgiving');
assert.equal(at('2026-12-25T16:00:00Z', { '2026-12-25': null }).label, 'Closed, opens tomorrow at 10 AM');
assert.equal(at('2026-12-25T16:00:00Z', { '2026-12-25': null }).holiday, null);
assert.equal(formatSpan(week[0]), 'Closed');

const size = (s: string) => { const p = parseSize(s); assert.ok(p.ok, s); return p.size ? `${p.size.width}/${p.size.aspect}/${p.size.rim}` : p.custom; };
for (const s of ['225/45R17', '225/45r17', 'P225/45R17 94W', '225/45ZR17', '225 45 17', '225-45-17', '225/45/17', '225/45 R17', ' 225/45R17 ']) assert.equal(size(s), '225/45/17', s);
assert.equal(size('LT245/75R16'), '245/75/16');
assert.equal(size('305/30R26'), '305/30/26');
assert.equal(size('33x12.50R20'), '33x12.50R20');
assert.equal(size('35X12.5 R 22'), '35x12.5R22');
for (const s of ['', 'abc', '999/45R17', '225/99R17', '225/45R99', '224/45R17', '225/45', '10x99R20']) assert.equal(parseSize(s).ok, false, s);

assert.equal(inquiry(DEFAULT), "Hi, I'm looking for two 225/45R17 tires. Do you have any new or used options available, and what would the price be?");
assert.equal(inquiry({ ...DEFAULT, qty: 1, condition: 'used', notes: 'Rear left only' }), "Hi, I'm looking for one 225/45R17 tire. Do you have any used options available, and what would the price be? Rear left only.");
assert.match(inquiry({ ...DEFAULT, unknown: true, vehicle: '2016 Honda Civic' }), /two tires for my 2016 Honda Civic\. I don't know the size yet/);
assert.deepEqual(dimensions(DEFAULT.size), { sidewallMm: 101, overallIn: 25 });
assert.deepEqual(fromQuery(toQuery({ ...DEFAULT, qty: 4, condition: 'new' })), { size: DEFAULT.size, custom: null, qty: 4, condition: 'new' });
assert.deepEqual(fromQuery('?size=<b>&qty=99&type=x'), {});

console.log('logic tests passed');