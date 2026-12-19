'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { checkEventTexts, applyFix, buildMarkdownReport } = require('../engine.js');
const demos = require('../demos.js');

const ids = (issues) => issues.map((i) => i.id);

test('Demo 1: doors/start conflation + missing no-re-entry', () => {
  const issues = checkEventTexts(demos[0].en, demos[0].zh);
  assert.ok(ids(issues).some((id) => id.startsWith('time')), JSON.stringify(ids(issues)));
  assert.ok(ids(issues).includes('reentry-missing'));
  const timeIssue = issues.find((i) => i.id.startsWith('time'));
  assert.strictEqual(timeIssue.severity, 'high');
  assert.match(timeIssue.explanation, /开门|开赛/);
  // Adopting the fix repairs the ZH text and clears the time issue.
  const fixed = applyFix(demos[0].zh, timeIssue.fix);
  assert.match(fixed, /18:30 开门/);
  assert.match(fixed, /19:00 开赛/);
  const after = checkEventTexts(demos[0].en, applyFix(fixed, issues.find((i) => i.id === 'reentry-missing').fix));
  assert.deepStrictEqual(after, []);
});

test('Demo 2: hidden booking fee + age contradiction + missing ID', () => {
  const issues = checkEventTexts(demos[1].en, demos[1].zh);
  assert.ok(ids(issues).includes('fee-missing'), JSON.stringify(ids(issues)));
  assert.ok(ids(issues).includes('age-contradiction'));
  assert.ok(ids(issues).includes('id-missing'));
  let zh = demos[1].zh;
  for (const it of issues) zh = applyFix(zh, it.fix);
  assert.match(zh, /门票 25 英镑/);
  assert.match(zh, /另加 3\.5 英镑 手续费/);
  assert.doesNotMatch(zh, /另加 25 英镑 手续费|门票 3\.5 英镑/);
  assert.match(zh, /18 岁以上/);
  assert.deepStrictEqual(checkEventTexts(demos[1].en, zh), []);
});

test('Demo 3: wrong weekday (16 Jan 2027 is Saturday) + refund contradiction', () => {
  const issues = checkEventTexts(demos[2].en, demos[2].zh);
  assert.deepStrictEqual(ids(issues).sort(), ['refund-contradiction', 'weekday-wrong']);
  let zh = demos[2].zh;
  for (const it of issues) zh = applyFix(zh, it.fix);
  assert.match(zh, /周六/);
  assert.match(zh, /不可退款/);
  assert.deepStrictEqual(checkEventTexts(demos[2].en, zh), []);
});

test('Clean case 1: fully matched announcement yields no issues', () => {
  const en = 'Neon Clash Final — Sat 16 Jan 2027, Pixel Arena, 12 Canal Street, London E2 7HD. ' +
    'Check-in from 17:45. Doors open 18:30. Match starts 19:00. Tickets £25 + £3.50 booking fee, incl. tax. ' +
    '18+ only. Valid photo ID required. No outside drinks. No re-entry after 20:00. Non-refundable.';
  const zh = 'Neon Clash 决赛——1月16日（周六），Pixel Arena，12 Canal Street，London E2 7HD。' +
    '17:45 签到，18:30 开门，19:00 开赛。门票 25 英镑，另加 3.50 英镑手续费，票价含税。' +
    '仅限 18 岁以上，入场须出示带照片的有效证件。禁止携带外带饮料。20:00 后离场不可二次入场。门票不可退款。';
  assert.deepStrictEqual(checkEventTexts(en, zh), []);
});

test('Clean case 2: CAD, refundable, check-in — no false positives', () => {
  const en = 'Maple Arena Showmatch — Fri 11 Dec 2026, North Hall, 88 King Street, Toronto. ' +
    'Check-in 16:30, doors open 17:00, match starts 18:00. Tickets CAD 30. 13+ welcome. ' +
    'Fully refundable until 24 hours before the match.';
  const zh = 'Maple Arena 表演赛——12月11日（周五），North Hall，88 King Street，Toronto。' +
    '16:30 签到，17:00 开门，18:00 开赛。门票 30 加元。13 岁以上可入场。开赛前 24 小时可全额退款。';
  assert.deepStrictEqual(checkEventTexts(en, zh), []);
});

test('Generalises: currency swap, wrong postcode, wrong date', () => {
  const en = 'Cup Final — Sun 17 Jan 2027, Pixel Arena, London E2 7HD. Doors open 18:00, match starts 19:00. Tickets £40. 18+. Non-refundable.';
  const zh = '杯赛决赛——1月18日（周一），Pixel Arena，London E2 8HD。18:00 开门，19:00 开赛。门票 40 美元。18 岁以上。门票不可退款。';
  const got = ids(checkEventTexts(en, zh));
  assert.ok(got.includes('date-wrong'), JSON.stringify(got));
  assert.ok(got.includes('currency-wrong'));
  assert.ok(got.includes('postcode-wrong'));
});

test('Markdown report contains severity, evidence and suggestion', () => {
  const issues = checkEventTexts(demos[0].en, demos[0].zh);
  const md = buildMarkdownReport(demos[0].en, demos[0].zh, issues, '2026-12-19');
  assert.match(md, /高危误导/);
  assert.match(md, /No re-entry/);
  assert.match(md, /建议/);
});

test('Regression: "£25 + £3.50 booking fee" — ticket is £25, fee is £3.50', () => {
  const en = 'Tickets £25 + £3.50 booking fee.';
  const zh = '门票 25 英镑。';
  const issues = checkEventTexts(en, zh);
  assert.deepStrictEqual(ids(issues), ['fee-missing'], JSON.stringify(issues, null, 1));
  const fee = issues[0];
  assert.match(fee.explanation, /£25 另加 £3\.50/);
  assert.strictEqual(fee.enQuote, 'Tickets £25 + £3.50 booking fee.');
  const fixed = applyFix(zh, fee.fix);
  assert.match(fixed, /门票 25 英镑/);
  assert.match(fixed, /另加 3\.5 英镑 手续费/);
  assert.deepStrictEqual(checkEventTexts(en, fixed), []);
  // Fee label before the amount works too, and a swapped ZH must not pass.
  assert.deepStrictEqual(
    ids(checkEventTexts('Tickets £25. Booking fee: £3.50.', '门票 25 英镑，另加 3.5 英镑手续费。')), []);
  assert.ok(ids(checkEventTexts(en, '另加 25 英镑手续费。门票 3.5 英镑。')).includes('fee-missing'));
});

test('Regression: kickoff binds its own time, not the doors time', () => {
  const en = 'Doors open 16:30, kickoff 18:00.';
  const zh = '17:30 开门，18:00 开赛。';
  const issues = checkEventTexts(en, zh);
  assert.deepStrictEqual(ids(issues), ['time-doors'], JSON.stringify(issues, null, 1));
  assert.match(issues[0].explanation, /16:30/);
  const fixed = applyFix(zh, issues[0].fix);
  assert.match(fixed, /16:30 开门，18:00 开赛/);
  assert.deepStrictEqual(checkEventTexts(en, fixed), []);
  // Correct ZH yields nothing; time-before-label still binds.
  assert.deepStrictEqual(checkEventTexts(en, '16:30 开门，18:00 开赛。'), []);
  assert.deepStrictEqual(checkEventTexts('18:00 kickoff, 16:30 doors.', '16:30 开门，18:00 开赛。'), []);
  assert.deepStrictEqual(
    checkEventTexts('Check-in from 17:45. Doors open 18:30. Match starts 19:00.',
      '17:45 签到，18:30 开门，19:00 开赛。'), []);
});

test('Empty input is a no-op, not a crash', () => {
  assert.deepStrictEqual(checkEventTexts('', ''), []);
  assert.deepStrictEqual(checkEventTexts('Doors open 18:30.', ''), []);
});
