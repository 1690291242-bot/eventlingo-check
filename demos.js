/* Built-in fictional esports demos. Shared by the page and the tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EventLingoDemos = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return [
    {
      id: 'demo1',
      label: 'Demo 1 · 时间混淆',
      en: 'Neon Clash Final — Sat 16 Jan 2027, Pixel Arena, 12 Canal Street, London E2 7HD. Doors open 18:30. Match starts 19:00. Tickets £20. 16+ (under-18s must be with an adult). No re-entry after 20:00. Non-refundable.',
      zh: 'Neon Clash 决赛——1月16日（周六），Pixel Arena，12 Canal Street，London E2 7HD。18:30 开赛。门票 20 英镑。16 岁以上（未满 18 岁须成人陪同）。门票不可退款。'
    },
    {
      id: 'demo2',
      label: 'Demo 2 · 票价与年龄',
      en: 'Void League Semifinal — Sat 23 Jan 2027, Harbor Dome, 4 Dock Road, Liverpool L3 4AA. Doors open 18:00, match starts 19:30. Tickets £25 + £3.50 booking fee. 18+ only. Valid photo ID required. Non-refundable.',
      zh: 'Void League 半决赛——1月23日（周六），Harbor Dome，4 Dock Road，Liverpool L3 4AA。18:00 开门，19:30 开赛。门票 25 英镑，全年龄可入场。门票不可退款。'
    },
    {
      id: 'demo3',
      label: 'Demo 3 · 日期与退票',
      en: 'Starfall Cup Grand Final — Sat 16 Jan 2027, Pixel Arena, 12 Canal Street, London E2 7HD. Doors open 17:30, match starts 18:00. Tickets £30. 13+ welcome. Non-refundable.',
      zh: 'Starfall Cup 总决赛——1月16日（周日），Pixel Arena，12 Canal Street，London E2 7HD。17:30 开门，18:00 开赛。门票 30 英镑。13 岁以上可入场。开赛前 24 小时可全额退款。'
    }
  ];
});
