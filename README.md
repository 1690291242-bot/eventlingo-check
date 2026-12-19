# EventLingo Check · 双语活动页校对器

**“18:30 开门”译成“18:30 开赛”，粉丝就会错过开场。**

EventLingo Check proofreads Chinese translations of English event announcements
against the source, catching the five categories of error that actually hurt
attendees — not grammar, but facts:

1. **Date & weekday** — `Sat 16 Jan` rendered as 1月16日（周日） sends people on the wrong day.
2. **Times & actions** — doors open / match starts / check-in are different events; conflating them is the classic failure.
3. **Price, currency, fees, tax** — `£25 + £3.50 booking fee` translated as 门票25英镑 hides the real total.
4. **Age & entry** — `18+`, photo ID, prohibited items, and no re-entry, including translations that reverse them （全年龄可入场）.
5. **Venue postcode & refunds** — wrong postcode, or `non-refundable` promised as 可全额退款.

Every issue card shows a severity （高危误导 / 信息缺失 / 轻微歧义）, a plain-language
explanation naming exactly what was confused, the English quote vs the Chinese
quote with the offending fragment highlighted, and a one-click **采纳建议** button
that fixes the Chinese text in place (or appends the missing clause). Issues can
also be dismissed individually, and the full checklist exports as Markdown.

## Try it

Open `index.html` in any browser — no build step, no server, no API key, works
offline. Three built-in fictional esports demos (top tabs) show the value in
seconds; or paste any real EN announcement + ZH translation and click 开始校对.

## Run locally / tests

```bash
# just open the page
open index.html            # macOS; on Linux: xdg-open index.html

# or serve it
python3 -m http.server 8000   # then http://localhost:8000

# rule-engine tests (Node ≥ 18, zero dependencies)
node --test tests/engine.test.js
```

## Deploy a public demo link

**GitHub Pages:** push this folder to a public repo → Settings → Pages →
Deploy from branch → `main` / root. The page is live at
`https://<username>.github.io/<repo>/`.

**Vercel:** import the repo at vercel.com → framework preset “Other” → deploy.
No build command or output directory needed; it serves the static files as-is.

## How it works

- `engine.js` — the whole rule engine as pure functions (`checkEventTexts(en, zh)`),
  shared verbatim between the browser and the Node test suite. It parses labeled
  times, dates/weekdays, amounts/currencies/fees/tax wording, age/ID/prohibited/
  re-entry clauses, UK postcodes and refund terms from both texts, then compares
  them semantically — so it generalises to arbitrary announcements, not just the demos.
- `demos.js` — the three built-in demos, also imported by the tests.
- `app.js` / `index.html` / `styles.css` — vanilla UI, no CDN, no framework.
- `tests/engine.test.js` — 8 tests: all 3 demos (including adopt-the-fix round
  trips back to zero issues), 2 clean announcements guarding against false
  positives, a generalisation case (currency swap / wrong postcode / wrong date),
  Markdown export, and empty-input safety.

Privacy: everything runs client-side; pasted text never leaves the browser.

## AI Tools Used

**AI Tools Used: Meta Muse** — the app, rule engine, demos and tests were built
with Meta Muse (an AI agent with a cloud VM and browser), directed and reviewed
by the entrant, a Durham University MA Translation Studies student. The problem
selection, category design and demo scenarios come from her translation practice;
all demo events are fictional.

## License

MIT — see `LICENSE` if present in the published repo; otherwise treat as MIT.
