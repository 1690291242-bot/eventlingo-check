/*
 * EventLingo Check — bilingual event-page proofreading rule engine.
 * Pure functions, zero dependencies. Works in the browser (window.EventLingo)
 * and in Node (module.exports) so the exact same code is unit-tested.
 *
 * checkEventTexts(en, zh) -> Issue[]
 * Issue: { id, category, severity, title, explanation,
 *          enQuote, zhQuote, enHighlight, zhHighlight,
 *          fix: { type: 'replace'|'append', find?, replace, label } }
 * severity: 'high' （高危误导） | 'missing' （信息缺失） | 'minor' （轻微歧义）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EventLingo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SEVERITY_LABEL = { high: '高危误导', missing: '信息缺失', minor: '轻微歧义' };

  function issue(o) { return o; }
  function has(re, s) { return re.test(s); }
  function firstMatch(re, s) { var m = s.match(re); return m ? m[0] : ''; }
  function sentenceAround(text, needle) {
    if (!needle) return '';
    var i = text.indexOf(needle);
    if (i < 0) return needle;
    // Sentence boundary: 。/newline, or '.' that is not a decimal point
    // (so "£3.50 booking fee" is not truncated to "£3.").
    function isBoundary(j) {
      var c = text[j];
      if (c === '。' || c === '\n') return true;
      if (c !== '.') return false;
      return !(/\d/.test(text[j - 1] || '') && /\d/.test(text[j + 1] || ''));
    }
    var start = 0;
    for (var a = i - 1; a >= 0; a--) { if (isBoundary(a)) { start = a + 1; break; } }
    var end = text.length;
    for (var b = i; b < text.length; b++) { if (isBoundary(b)) { end = b + 1; break; } }
    return text.slice(start, end).trim();
  }
  function normTime(h, m) {
    h = parseInt(h, 10); m = m ? parseInt(m, 10) : 0;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  /* ---------- 1. Labeled times: doors / start / check-in ---------- */
  // A label binds only to the time immediately next to it: the gap may hold
  // "at/from/is/opens" and punctuation, but never a comma or another clause,
  // so "Doors open 16:30, kickoff 18:00" cannot cross-bind.
  var EN_LABELS = [
    { key: 'doors', zh: '开门/入场', enName: 'Doors open',
      en: /\b(doors?(?:\s+open)?|entry|admission)(?:\s+(?:at|from|is|opens?))?\s*[:\-–—]?\s*(\d{1,2})[:.](\d{2})\s*(am|pm)?/i,
      enAfter: /(\d{1,2})[:.](\d{2})\s*(am|pm)?\s*[:\-–—]?\s*\b(doors?(?:\s+open)?|entry|admission)\b/i },
    { key: 'start', zh: '开赛/开始', enName: 'Match starts',
      en: /\b(kick-?off|(?:match|game|show|event|performance)\s+(?:starts?|begins?)|starts?|begins?|start\s*time)(?:\s+(?:at|is))?\s*[:\-–—]?\s*(\d{1,2})[:.](\d{2})\s*(am|pm)?/i,
      enAfter: /(\d{1,2})[:.](\d{2})\s*(am|pm)?\s*[:\-–—]?\s*\b(starts?|begins?|kick-?off)\b/i },
    { key: 'checkin', zh: '签到/检票', enName: 'Check-in',
      en: /\b(check-?in|registration|ticket\s*check)(?:\s+(?:at|from|is|opens?))?\s*[:\-–—]?\s*(\d{1,2})[:.](\d{2})\s*(am|pm)?/i,
      enAfter: /(\d{1,2})[:.](\d{2})\s*(am|pm)?\s*[:\-–—]?\s*\b(check-?in|registration)\b/i }
  ];
  var ZH_LABELS = {
    doors: /(开门|入场|进场|开放入场)/,
    start: /(开赛|开始|开场|开演)/,
    checkin: /(签到|检票|登记)/
  };

  function applyAmPm(h, ap) {
    h = parseInt(h, 10);
    if (ap && /pm/i.test(ap) && h < 12) h += 12;
    if (ap && /am/i.test(ap) && h === 12) h = 0;
    return h;
  }
  function enLabeledTimes(en) {
    var out = {};
    EN_LABELS.forEach(function (L) {
      var m = en.match(L.en);
      if (m) {
        // groups differ per pattern; time groups are the last three captures
        var g = m.slice(1).filter(function (x) { return x !== undefined; });
        var ap = /^(am|pm)$/i.test(g[g.length - 1]) ? g[g.length - 1] : null;
        var mins = ap ? g[g.length - 2] : g[g.length - 1];
        var hrs = ap ? g[g.length - 3] : g[g.length - 2];
        out[L.key] = { time: normTime(applyAmPm(hrs, ap), mins), quote: sentenceAround(en, m[0]), raw: m[0] };
        return;
      }
      var m2 = en.match(L.enAfter);
      if (m2) out[L.key] = { time: normTime(applyAmPm(m2[1], m2[3]), m2[2]), quote: sentenceAround(en, m2[0]), raw: m2[0] };
    });
    return out;
  }
  function zhLabeledTimes(zh) {
    var out = {}; // key -> [{time, raw, quote}]
    var re = /(\d{1,2})[:：](\d{2})\s*([^\d，。；;、\n]{0,8})/g, m;
    while ((m = re.exec(zh)) !== null) {
      var tail = m[3] || '';
      // Only the clause fragment immediately before the time counts, so
      // "17:30 开门，18:00 开赛" does not also bind 18:00 to 开门.
      var head = zh.slice(Math.max(0, m.index - 8), m.index).split(/[，。；;、\n\d:：]/).pop();
      Object.keys(ZH_LABELS).forEach(function (key) {
        if (ZH_LABELS[key].test(tail) || ZH_LABELS[key].test(head)) {
          (out[key] = out[key] || []).push({
            time: normTime(m[1], m[2]), raw: m[0].trim(),
            quote: sentenceAround(zh, m[0].trim())
          });
        }
      });
    }
    return out;
  }

  function checkTimes(en, zh, issues) {
    var enT = enLabeledTimes(en), zhT = zhLabeledTimes(zh);
    EN_LABELS.forEach(function (L) {
      var e = enT[L.key];
      if (!e) return;
      var same = (zhT[L.key] || [])[0];
      if (same && same.time === e.time) return;
      if (same && same.time !== e.time) {
        // Is the ZH time actually another EN label's time? Name the confusion.
        var other = EN_LABELS.filter(function (x) { return x.key !== L.key && enT[x.key] && enT[x.key].time === same.time; })[0];
        // If the other action is missing in ZH entirely, the conflation
        // issue for that action already covers this — don't report twice.
        if (other && !(zhT[other.key] || []).length) return;
        issues.push(issue({
          id: 'time-' + L.key, category: '时间与动作', severity: 'high',
          title: L.zh + '时间写错',
          explanation: other
            ? '英文里 ' + e.time + ' 是「' + L.enName + '」，' + same.time + ' 是「' + other.enName + '」；中文把' + other.zh + '的时间安到了' + L.zh + '头上，观众会按错的时间到场。'
            : '英文「' + L.enName + '」是 ' + e.time + '，中文写成了 ' + same.time + '，到场时间会被误导。',
          enQuote: e.quote, zhQuote: same.quote, enHighlight: e.time, zhHighlight: same.time,
          fix: { type: 'replace', find: same.raw, replace: same.raw.replace(same.time, e.time), label: '采纳建议：改为 ' + e.time + ' ' + L.zh }
        }));
        return;
      }
      // No ZH entry for this label. If ZH pinned this EN time to a different
      // action, that is the classic doors-vs-start conflation.
      var wrongKey = Object.keys(zhT).filter(function (k) {
        return k !== L.key && zhT[k].some(function (z) { return z.time === e.time; });
      })[0];
      if (wrongKey) {
        var z = zhT[wrongKey].filter(function (x) { return x.time === e.time; })[0];
        var wrongLabel = EN_LABELS.filter(function (x) { return x.key === wrongKey; })[0];
        issues.push(issue({
          id: 'time-conflate-' + L.key, category: '时间与动作', severity: 'high',
          title: '把「' + L.zh + '」写成了「' + wrongLabel.zh + '」',
          explanation: '英文 ' + e.time + ' 是「' + L.enName + '」' +
            (enT[wrongKey] ? '，真正的「' + wrongLabel.enName + '」是 ' + enT[wrongKey].time : '') +
            '；中文却写成 ' + e.time + ' ' + wrongLabel.zh + '，混淆了' + L.zh + '和' + wrongLabel.zh + '两件事。',
          enQuote: e.quote, zhQuote: z.quote, enHighlight: e.time, zhHighlight: z.raw,
          fix: { type: 'replace', find: z.raw,
                 replace: e.time + ' ' + L.zh.split('/')[0] + (enT[wrongKey] ? '，' + enT[wrongKey].time + ' ' + wrongLabel.zh.split('/')[0] : ''),
                 label: '采纳建议：' + e.time + ' ' + L.zh.split('/')[0] + (enT[wrongKey] ? '，' + enT[wrongKey].time + ' ' + wrongLabel.zh.split('/')[0] : '') }
        }));
        return;
      }
      issues.push(issue({
        id: 'time-missing-' + L.key, category: '时间与动作', severity: 'missing',
        title: '漏译' + L.zh + '时间',
        explanation: '英文写了「' + L.enName + ' ' + e.time + '」，中文里没有对应的' + L.zh + '时间，读者不知道几点' + L.zh.split('/')[0] + '。',
        enQuote: e.quote, zhQuote: '（中文未提及）', enHighlight: e.time, zhHighlight: '',
        fix: { type: 'append', replace: e.time + ' ' + L.zh.split('/')[0] + '。', label: '采纳建议：补上「' + e.time + ' ' + L.zh.split('/')[0] + '」' }
      }));
    });
  }

  /* ---------- 2. Date & weekday ---------- */
  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  var WEEKDAYS = [
    { en: /^(mon|monday)$/i, zh: '周一', n: 1 }, { en: /^(tue|tues|tuesday)$/i, zh: '周二', n: 2 },
    { en: /^(wed|wednesday)$/i, zh: '周三', n: 3 }, { en: /^(thu|thur|thurs|thursday)$/i, zh: '周四', n: 4 },
    { en: /^(fri|friday)$/i, zh: '周五', n: 5 }, { en: /^(sat|saturday)$/i, zh: '周六', n: 6 },
    { en: /^(sun|sunday)$/i, zh: '周日', n: 7 }
  ];
  function zhWeekdayNum(s) {
    var map = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };
    var m = s.match(/(?:周|星期)([一二三四五六日天])/);
    return m ? map[m[1]] : null;
  }
  function checkDate(en, zh, issues) {
    var m = en.match(/\b(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday)?\s*(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*/i)
      || en.match(/\b(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?/i);
    if (!m) return;
    var weekdayWord = m[1], day, month;
    if (/^\d+$/.test(m[2])) { day = +m[2]; month = MONTHS[m[3].toLowerCase()]; }
    else { month = MONTHS[m[2].toLowerCase()]; day = +m[3]; }
    var enQuote = sentenceAround(en, m[0]);
    var zm = zh.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
    if (!zm) {
      issues.push(issue({
        id: 'date-missing', category: '日期与星期', severity: 'missing',
        title: '漏译活动日期',
        explanation: '英文日期是 ' + month + '月' + day + '日，中文里找不到对应日期。',
        enQuote: enQuote, zhQuote: '（中文未提及）', enHighlight: m[0], zhHighlight: '',
        fix: { type: 'append', replace: '活动日期：' + month + '月' + day + '日。', label: '采纳建议：补上日期' }
      }));
      return;
    }
    if (+zm[1] !== month || +zm[2] !== day) {
      issues.push(issue({
        id: 'date-wrong', category: '日期与星期', severity: 'high',
        title: '日期写错',
        explanation: '英文是 ' + month + '月' + day + '日，中文写成了 ' + zm[1] + '月' + zm[2] + '日，读者会在错误的日子到场。',
        enQuote: enQuote, zhQuote: sentenceAround(zh, zm[0]), enHighlight: m[0], zhHighlight: zm[0],
        fix: { type: 'replace', find: zm[0], replace: month + '月' + day + '日', label: '采纳建议：改为 ' + month + '月' + day + '日' }
      }));
      return;
    }
    if (weekdayWord) {
      var wd = WEEKDAYS.filter(function (w) { return w.en.test(weekdayWord); })[0];
      var zhN = zhWeekdayNum(zh);
      if (wd && zhN && zhN !== wd.n) {
        var zhWdRaw = firstMatch(/(?:周|星期)[一二三四五六日天]/, zh);
        issues.push(issue({
          id: 'weekday-wrong', category: '日期与星期', severity: 'high',
          title: '星期写错',
          explanation: '英文写的是 ' + weekdayWord + '（' + wd.zh + '），中文却写成「' + zhWdRaw + '」。日期对、星期错，读者照样会跑错天。',
          enQuote: enQuote, zhQuote: sentenceAround(zh, zhWdRaw), enHighlight: weekdayWord, zhHighlight: zhWdRaw,
          fix: { type: 'replace', find: zhWdRaw, replace: wd.zh, label: '采纳建议：改为' + wd.zh }
        }));
      } else if (wd && !zhN) {
        issues.push(issue({
          id: 'weekday-missing', category: '日期与星期', severity: 'minor',
          title: '漏译星期',
          explanation: '英文标注了 ' + weekdayWord + '（' + wd.zh + '），中文只写日期没写星期，容易和日历对不上。',
          enQuote: enQuote, zhQuote: sentenceAround(zh, zm[0]), enHighlight: weekdayWord, zhHighlight: zm[0],
          fix: { type: 'replace', find: zm[0], replace: zm[0] + '（' + wd.zh + '）', label: '采纳建议：补上（' + wd.zh + '）' }
        }));
      }
    }
  }

  /* ---------- 3. Price, currency, fee, tax ---------- */
  function enAmounts(en) {
    var out = [], re = /(£|\$|CAD\s*|USD\s*|GBP\s*)(\d+(?:\.\d{1,2})?)/g, m;
    while ((m = re.exec(en)) !== null) {
      var cur = m[1].trim() === '£' || /GBP/i.test(m[1]) ? 'GBP'
        : /CAD/i.test(m[1]) ? 'CAD' : 'USD';
      out.push({ amount: parseFloat(m[2]), currency: cur, raw: m[0], index: m.index,
                 context: en.slice(m.index, m.index + 40) });
    }
    return out;
  }
  function zhAmounts(zh) {
    var out = [], re = /(£|\$|CAD\s*)?(\d+(?:\.\d{1,2})?)\s*(英镑|美元|加元|加币|镑)?/g, m;
    while ((m = re.exec(zh)) !== null) {
      if (!m[1] && !m[3]) continue;
      var cur = (m[1] && m[1].trim() === '£') || m[3] === '英镑' || m[3] === '镑' ? 'GBP'
        : (m[1] && /CAD/i.test(m[1])) || m[3] === '加元' || m[3] === '加币' ? 'CAD' : 'USD';
      out.push({ amount: parseFloat(m[2]), currency: cur, raw: m[0].trim(), index: m.index });
    }
    return out;
  }
  var CUR_ZH = { GBP: '英镑', USD: '美元', CAD: '加元' };
  function fmt(n) { return (Math.round(n * 100) / 100).toString(); }

  function checkPrice(en, zh, issues) {
    var amounts = enAmounts(en);
    if (!amounts.length) return;
    // The fee is the amount the fee label attaches to directly:
    // "£3.50 booking fee" (label right after) or "booking fee: £3.50"
    // (label right before). Scanning a wide window mislabels the ticket
    // price in "£25 + £3.50 booking fee" as the fee.
    function isFeeAmount(a) {
      var after = en.slice(a.index + a.raw.length, a.index + a.raw.length + 24);
      if (/^\s*(?:booking|service|handling)?\s*fee\b/i.test(after)) return true;
      var before = en.slice(Math.max(0, a.index - 30), a.index);
      return /(?:booking|service|handling)\s*fee\s*[:\-–—]?\s*$/i.test(before) ||
             /\bfee\s*[:\-–—]\s*$/i.test(before);
    }
    var fee = amounts.filter(isFeeAmount)[0];
    var main = amounts.filter(function (a) { return a !== fee; })[0] || amounts[0];
    var zhA = zhAmounts(zh);

    var mainInZh = zhA.filter(function (z) { return z.amount === main.amount; })[0];
    if (!mainInZh) {
      issues.push(issue({
        id: 'price-missing', category: '票价与币种', severity: 'missing',
        title: '票价对不上或漏译',
        explanation: '英文票价是 ' + main.raw.trim() + '，中文里找不到这个金额，读者无法确认要付多少钱。',
        enQuote: sentenceAround(en, main.raw), zhQuote: zhA.length ? sentenceAround(zh, zhA[0].raw) : '（中文未提及票价）',
        enHighlight: main.raw.trim(), zhHighlight: zhA.length ? zhA[0].raw : '',
        fix: { type: 'append', replace: '门票 ' + fmt(main.amount) + ' ' + CUR_ZH[main.currency] + '。', label: '采纳建议：补上票价' }
      }));
    } else if (mainInZh.currency !== main.currency) {
      issues.push(issue({
        id: 'currency-wrong', category: '票价与币种', severity: 'high',
        title: '币种写错',
        explanation: '英文是 ' + main.raw.trim() + '（' + CUR_ZH[main.currency] + '），中文写成了「' + mainInZh.raw + '」（' + CUR_ZH[mainInZh.currency] + '），实际要付的钱完全不是一回事。',
        enQuote: sentenceAround(en, main.raw), zhQuote: sentenceAround(zh, mainInZh.raw),
        enHighlight: main.raw.trim(), zhHighlight: mainInZh.raw,
        fix: { type: 'replace', find: mainInZh.raw, replace: fmt(main.amount) + ' ' + CUR_ZH[main.currency], label: '采纳建议：改为 ' + fmt(main.amount) + ' ' + CUR_ZH[main.currency] }
      }));
    }

    if (fee) {
      // Fee amount must sit next to 手续费/服务费 in ZH, not merely exist
      // somewhere (a swapped "另加25手续费，门票3.5" must not pass).
      var feeInZh = zhA.filter(function (z) {
        if (z.amount !== fee.amount || z === mainInZh) return false;
        var beforeFrag = zh.slice(Math.max(0, z.index - 10), z.index).split(/[，。；;\n]/).pop();
        var afterFrag = zh.slice(z.index + z.raw.length, z.index + z.raw.length + 10).split(/[，。；;\n]/)[0];
        return /(手续费|服务费)/.test(beforeFrag) || /(手续费|服务费)/.test(afterFrag);
      })[0];
      var feeWord = /(手续费|服务费|booking fee)/i.test(zh);
      if (!feeInZh || !feeWord) {
        var total = main.amount + fee.amount;
        issues.push(issue({
          id: 'fee-missing', category: '票价与币种', severity: 'high',
          title: '漏译手续费，总价被低报',
          explanation: '英文是 ' + main.raw.trim() + ' 另加 ' + fee.raw.trim() + ' booking fee（手续费），实际总价 ' + fmt(total) + ' ' + CUR_ZH[main.currency] + '；中文只写票面价，读者结账时才会发现多付。',
          enQuote: sentenceAround(en, fee.raw), zhQuote: mainInZh ? sentenceAround(zh, mainInZh.raw) : '（中文未提及手续费）',
          enHighlight: fee.raw.trim(), zhHighlight: mainInZh ? mainInZh.raw : '',
          fix: mainInZh
            ? { type: 'replace', find: mainInZh.raw, replace: mainInZh.raw + '，另加 ' + fmt(fee.amount) + ' ' + CUR_ZH[fee.currency] + ' 手续费（总价 ' + fmt(total) + ' ' + CUR_ZH[main.currency] + '）', label: '采纳建议：补手续费与总价' }
            : { type: 'append', replace: '另加 ' + fmt(fee.amount) + ' ' + CUR_ZH[fee.currency] + ' 手续费。', label: '采纳建议：补上手续费' }
        }));
      }
    }

    var enTaxIncl = /(incl\.?|including|inclusive of)\s*(tax|vat)/i.test(en);
    var enTaxExcl = /(excl\.?|excluding|plus)\s*(tax|vat)/i.test(en);
    if (enTaxIncl && !/含税|含增值税/.test(zh)) {
      issues.push(issue({
        id: 'tax-missing', category: '票价与币种', severity: 'minor',
        title: '漏译「含税」',
        explanation: '英文注明价格含税（incl. tax/VAT），中文没写，读者会以为还要另付税。',
        enQuote: sentenceAround(en, firstMatch(/(incl\.?|including|inclusive of)\s*(tax|vat)/i, en)),
        zhQuote: '（中文未提及）', enHighlight: firstMatch(/(incl\.?|including|inclusive of)\s*(tax|vat)/i, en), zhHighlight: '',
        fix: { type: 'append', replace: '票价含税。', label: '采纳建议：补上「票价含税」' }
      }));
    }
    if (enTaxExcl && !/不含税|另加税|税费另计/.test(zh)) {
      issues.push(issue({
        id: 'tax-excl-missing', category: '票价与币种', severity: 'high',
        title: '漏译「不含税」',
        explanation: '英文注明价格不含税（excl. tax/VAT），中文没写，实际付款会比标价高。',
        enQuote: sentenceAround(en, firstMatch(/(excl\.?|excluding|plus)\s*(tax|vat)/i, en)),
        zhQuote: '（中文未提及）', enHighlight: firstMatch(/(excl\.?|excluding|plus)\s*(tax|vat)/i, en), zhHighlight: '',
        fix: { type: 'append', replace: '票价不含税，税费另计。', label: '采纳建议：补上「不含税」' }
      }));
    }
  }

  /* ---------- 4. Age, ID, prohibited items, no re-entry ---------- */
  function checkEntry(en, zh, issues) {
    // Age like "18+" — but not prices like "£25 + £3.50".
    var ageM = en.match(/(?<![£$\d])(\d{1,2})\+(?!\s*[£$])/) || en.match(/\b(?:over|aged?)\s+(\d{1,2})\b/i);
    if (ageM && +ageM[1] > 25) ageM = null;
    if (ageM) {
      var age = ageM[1];
      var allAges = firstMatch(/(全年龄|不限年龄|所有年龄|儿童可入场|未成年人可单独入场)/, zh);
      var zhAge = zh.match(/(\d{1,2})\s*岁(?:以上|及以上|\+)/);
      if (allAges) {
        issues.push(issue({
          id: 'age-contradiction', category: '年龄与入场', severity: 'high',
          title: '年龄限制译反了',
          explanation: '英文是 ' + age + '+（仅限 ' + age + ' 岁以上），中文却写「' + allAges + '」，未成年读者会被误导到场后拒之门外。',
          enQuote: sentenceAround(en, ageM[0]), zhQuote: sentenceAround(zh, allAges),
          enHighlight: ageM[0], zhHighlight: allAges,
          fix: { type: 'replace', find: allAges, replace: '仅限 ' + age + ' 岁以上', label: '采纳建议：改为「仅限 ' + age + ' 岁以上」' }
        }));
      } else if (zhAge && zhAge[1] !== age) {
        issues.push(issue({
          id: 'age-wrong', category: '年龄与入场', severity: 'high',
          title: '年龄门槛写错',
          explanation: '英文门槛是 ' + age + ' 岁，中文写成了 ' + zhAge[1] + ' 岁。',
          enQuote: sentenceAround(en, ageM[0]), zhQuote: sentenceAround(zh, zhAge[0]),
          enHighlight: ageM[0], zhHighlight: zhAge[0],
          fix: { type: 'replace', find: zhAge[0], replace: age + ' 岁以上', label: '采纳建议：改为 ' + age + ' 岁以上' }
        }));
      } else if (!zhAge) {
        issues.push(issue({
          id: 'age-missing', category: '年龄与入场', severity: 'missing',
          title: '漏译年龄限制',
          explanation: '英文有 ' + age + '+ 年龄限制，中文完全没提。',
          enQuote: sentenceAround(en, ageM[0]), zhQuote: '（中文未提及）',
          enHighlight: ageM[0], zhHighlight: '',
          fix: { type: 'append', replace: '仅限 ' + age + ' 岁以上入场。', label: '采纳建议：补上年龄限制' }
        }));
      }
    }

    if (/\b(photo\s+)?id\s+(is\s+)?required\b|\bvalid\s+(photo\s+)?id\b|\bbring\s+(photo\s+)?id\b/i.test(en)) {
      var noId = firstMatch(/(无需证件|不用带证件|无需出示证件)/, zh);
      var hasId = /(带照片|身份证|护照|驾照|photo id|\bID\b)/i.test(zh);
      if (noId) {
        issues.push(issue({
          id: 'id-contradiction', category: '年龄与入场', severity: 'high',
          title: '证件要求译反了',
          explanation: '英文要求出示带照片的证件（photo ID required），中文却写「' + noId + '」，读者不带证件会被拒绝入场。',
          enQuote: sentenceAround(en, firstMatch(/(valid\s+)?(photo\s+)?id\s+(is\s+)?required/i, en) || 'ID'),
          zhQuote: sentenceAround(zh, noId), enHighlight: firstMatch(/(valid\s+)?(photo\s+)?id\s+(is\s+)?required/i, en), zhHighlight: noId,
          fix: { type: 'replace', find: noId, replace: '须出示带照片的证件', label: '采纳建议：改为「须出示带照片的证件」' }
        }));
      } else if (!hasId) {
        issues.push(issue({
          id: 'id-missing', category: '年龄与入场', severity: 'missing',
          title: '漏译证件要求',
          explanation: '英文要求 valid photo ID（带照片的有效证件），中文没提，读者可能忘带证件被拦在门口。',
          enQuote: sentenceAround(en, firstMatch(/(valid\s+)?(photo\s+)?id\s+(is\s+)?required/i, en) || 'ID'),
          zhQuote: '（中文未提及）', enHighlight: firstMatch(/(valid\s+)?(photo\s+)?id\s+(is\s+)?required/i, en), zhHighlight: '',
          fix: { type: 'append', replace: '入场须出示带照片的有效证件。', label: '采纳建议：补上证件要求' }
        }));
      }
    }

    var prohib = en.match(/\b(no\s+outside\s+(food|drink|drinks|alcohol)|prohibited\s+items?|not\s+permitted|banned\s+items?|no\s+(bags?|cameras?|recording))\b[^.]*/i);
    if (prohib && !/(禁止|不得携带|不可携带|禁带|不允许携带)/.test(zh)) {
      issues.push(issue({
        id: 'prohibited-missing', category: '年龄与入场', severity: 'missing',
        title: '漏译禁带物品',
        explanation: '英文有禁带规定（' + prohib[0].trim() + '），中文没提，读者可能带了违禁品被没收或拒绝入场。',
        enQuote: sentenceAround(en, prohib[0]), zhQuote: '（中文未提及）',
        enHighlight: prohib[0].trim(), zhHighlight: '',
        fix: { type: 'append', replace: '禁带物品：请勿携带英文公告所列违禁物品入场。', label: '采纳建议：补上禁带提示' }
      }));
    }

    var reEntry = en.match(/\bno\s+re-?entry\b[^.]*/i);
    if (reEntry) {
      var zhOk = /(不可二次入场|不能再次入场|离场后不可|离场后不能|不可重新入场|一经离场)/.test(zh);
      var zhBad = firstMatch(/(可二次入场|可以再次入场|可重新入场)/, zh);
      var afterT = reEntry[0].match(/(\d{1,2})[:.](\d{2})/);
      var clause = '离场后不可二次入场' + (afterT ? '（' + normTime(afterT[1], afterT[2]) + ' 后严格执行）' : '') + '。';
      if (zhBad && !zhOk) {
        issues.push(issue({
          id: 'reentry-contradiction', category: '年龄与入场', severity: 'high',
          title: '二次入场规则译反了',
          explanation: '英文是 no re-entry（离场后不可再进），中文却写「' + zhBad + '」。',
          enQuote: sentenceAround(en, reEntry[0]), zhQuote: sentenceAround(zh, zhBad),
          enHighlight: reEntry[0].trim(), zhHighlight: zhBad,
          fix: { type: 'replace', find: zhBad, replace: '离场后不可二次入场', label: '采纳建议：改为「离场后不可二次入场」' }
        }));
      } else if (!zhOk) {
        issues.push(issue({
          id: 'reentry-missing', category: '年龄与入场', severity: 'missing',
          title: '漏译「不可二次入场」',
          explanation: '英文写了 no re-entry' + (afterT ? ' after ' + normTime(afterT[1], afterT[2]) : '') + '，中文完全没提；读者中途离场买水就可能再也进不来。',
          enQuote: sentenceAround(en, reEntry[0]), zhQuote: '（中文未提及）',
          enHighlight: reEntry[0].trim(), zhHighlight: '',
          fix: { type: 'append', replace: clause, label: '采纳建议：补上「' + clause.replace(/。$/, '') + '」' }
        }));
      }
    }
  }

  /* ---------- 5. Postcode & refund ---------- */
  function checkVenueRefund(en, zh, issues) {
    var pc = en.match(/\b([A-Za-z]{1,2}\d[A-Za-z\d]?)\s*(\d[A-Za-z]{2})\b/);
    if (pc) {
      var enPc = (pc[1] + ' ' + pc[2]).toUpperCase();
      var zhPcM = zh.match(/\b([A-Za-z]{1,2}\d[A-Za-z\d]?)\s*(\d[A-Za-z]{2})\b/);
      var zhPc = zhPcM ? (zhPcM[1] + ' ' + zhPcM[2]).toUpperCase() : null;
      if (zhPc && zhPc !== enPc) {
        issues.push(issue({
          id: 'postcode-wrong', category: '场馆与退改', severity: 'high',
          title: '邮编写错',
          explanation: '英文邮编是 ' + enPc + '，中文写成了 ' + zhPc + '，导航会把人带去错的地方。',
          enQuote: sentenceAround(en, pc[0]), zhQuote: sentenceAround(zh, zhPcM[0]),
          enHighlight: pc[0], zhHighlight: zhPcM[0],
          fix: { type: 'replace', find: zhPcM[0], replace: enPc, label: '采纳建议：改为 ' + enPc }
        }));
      } else if (!zhPc) {
        issues.push(issue({
          id: 'postcode-missing', category: '场馆与退改', severity: 'missing',
          title: '漏译场馆邮编',
          explanation: '英文给了邮编 ' + enPc + '，中文没写，读者没法用邮编导航到场馆。',
          enQuote: sentenceAround(en, pc[0]), zhQuote: '（中文未提及）',
          enHighlight: pc[0], zhHighlight: '',
          fix: { type: 'append', replace: '场馆邮编：' + enPc + '。', label: '采纳建议：补上邮编 ' + enPc }
        }));
      }
    }

    var nonRefund = /\b(non-?refundable|no\s+refunds?|tickets?\s+are\s+final|all\s+sales\s+final)\b/i.test(en);
    var refundable = !nonRefund && /\b(fully\s+)?refundable\b|\bfull\s+refund\b/i.test(en);
    // ZH claims a refund is possible, excluding negated forms like 不可退款.
    var zhRefundClaim = /(可全额退款|可以退款|可退款|全额退款|支持退款)/.test(zh.replace(/不可退款|不能退款|不予退款|概不退款/g, ''));
    var zhNonRefund = /(不可退款|不能退款|不予退款|概不退款|不退票|不可退票)/.test(zh);
    if (nonRefund && zhRefundClaim) {
      var claim = firstMatch(/(开赛前[^，。]*可全额退款|可全额退款|可以退款|可退款|全额退款|支持退款)/, zh);
      issues.push(issue({
        id: 'refund-contradiction', category: '场馆与退改', severity: 'high',
        title: '退票规则译反了',
        explanation: '英文是 non-refundable（不可退款），中文却承诺「' + claim + '」，读者会以为能退钱，实际一分退不了。',
        enQuote: sentenceAround(en, firstMatch(/\b(non-?refundable|no\s+refunds?|all\s+sales\s+final)\b/i, en)),
        zhQuote: sentenceAround(zh, claim),
        enHighlight: firstMatch(/\b(non-?refundable|no\s+refunds?|all\s+sales\s+final)\b/i, en), zhHighlight: claim,
        fix: { type: 'replace', find: claim, replace: '门票不可退款', label: '采纳建议：改为「门票不可退款」' }
      }));
    } else if (nonRefund && !zhNonRefund) {
      issues.push(issue({
        id: 'refund-missing', category: '场馆与退改', severity: 'missing',
        title: '漏译「不可退款」',
        explanation: '英文注明 non-refundable，中文没写退改规则，读者默认以为可以退。',
        enQuote: sentenceAround(en, firstMatch(/\b(non-?refundable|no\s+refunds?|all\s+sales\s+final)\b/i, en)),
        zhQuote: '（中文未提及）',
        enHighlight: firstMatch(/\b(non-?refundable|no\s+refunds?|all\s+sales\s+final)\b/i, en), zhHighlight: '',
        fix: { type: 'append', replace: '门票不可退款。', label: '采纳建议：补上「门票不可退款」' }
      }));
    } else if (refundable && zhNonRefund) {
      var zhNr = firstMatch(/(不可退款|不能退款|不予退款|概不退款|不退票|不可退票)/, zh);
      issues.push(issue({
        id: 'refundable-contradiction', category: '场馆与退改', severity: 'high',
        title: '退票规则译反了',
        explanation: '英文写的是可退款（refundable），中文却写「' + zhNr + '」，读者会白白放弃退票权利。',
        enQuote: sentenceAround(en, firstMatch(/\b(fully\s+)?refundable\b|\bfull\s+refund\b/i, en)),
        zhQuote: sentenceAround(zh, zhNr),
        enHighlight: firstMatch(/\b(fully\s+)?refundable\b|\bfull\s+refund\b/i, en), zhHighlight: zhNr,
        fix: { type: 'replace', find: zhNr, replace: '可退款（以英文公告条件为准）', label: '采纳建议：改为「可退款」' }
      }));
    }
  }

  function checkEventTexts(en, zh) {
    en = String(en || ''); zh = String(zh || '');
    var issues = [];
    if (!en.trim() || !zh.trim()) return issues;
    checkDate(en, zh, issues);
    checkTimes(en, zh, issues);
    checkPrice(en, zh, issues);
    checkEntry(en, zh, issues);
    checkVenueRefund(en, zh, issues);
    var order = { high: 0, missing: 1, minor: 2 };
    issues.sort(function (a, b) { return order[a.severity] - order[b.severity]; });
    return issues;
  }

  function applyFix(zh, fix) {
    if (!fix) return zh;
    if (fix.type === 'replace' && fix.find && zh.indexOf(fix.find) >= 0) {
      return zh.replace(fix.find, fix.replace);
    }
    var sep = zh && !/[。\n]\s*$/.test(zh) ? '。' : '';
    return zh + sep + fix.replace;
  }

  function buildMarkdownReport(en, zh, issues, dateStr) {
    var lines = ['# EventLingo Check 校对报告', '', '生成时间：' + (dateStr || ''), '',
      '## 结论', '', issues.length ? '共发现 ' + issues.length + ' 处问题。' : '未发现高危差异。', ''];
    issues.forEach(function (it, i) {
      lines.push('## ' + (i + 1) + '. [' + SEVERITY_LABEL[it.severity] + '] ' + it.title + '（' + it.category + '）', '',
        it.explanation, '', '- 英文原文：' + it.enQuote, '- 中文译稿：' + it.zhQuote,
        '- 建议：' + it.fix.label.replace(/^采纳建议：/, ''), '');
    });
    lines.push('---', '', '## 英文原文', '', en, '', '## 中文译稿', '', zh, '');
    return lines.join('\n');
  }

  return {
    checkEventTexts: checkEventTexts,
    applyFix: applyFix,
    buildMarkdownReport: buildMarkdownReport,
    SEVERITY_LABEL: SEVERITY_LABEL
  };
});
