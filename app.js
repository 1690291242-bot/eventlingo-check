'use strict';
(function () {
  var enInput = document.getElementById('enInput');
  var zhInput = document.getElementById('zhInput');
  var resultsEl = document.getElementById('results');
  var summaryEl = document.getElementById('summary');
  var toastEl = document.getElementById('toast');
  var dismissed = new Set();
  var currentIssues = [];

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function highlighted(quote, needle) {
    if (!needle || quote.indexOf(needle) < 0) return esc(quote);
    var i = quote.indexOf(needle);
    return esc(quote.slice(0, i)) + '<mark>' + esc(needle) + '</mark>' + esc(quote.slice(i + needle.length));
  }
  var toastTimer = null;
  function hideToast() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    toastEl.classList.remove('show');
  }
  function toast(msg) {
    hideToast();
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    toastTimer = setTimeout(hideToast, 2600);
  }

  function render() {
    var visible = currentIssues.filter(function (it) { return !dismissed.has(it.id); });
    var counts = { high: 0, missing: 0, minor: 0 };
    visible.forEach(function (it) { counts[it.severity]++; });
    summaryEl.innerHTML = visible.length
      ? '发现 <span class="n-high">' + counts.high + ' 处高危误导</span> · ' +
        '<span class="n-missing">' + counts.missing + ' 处信息缺失</span> · ' +
        '<span class="n-minor">' + counts.minor + ' 处轻微歧义</span>'
      : '';
    if (!visible.length) {
      resultsEl.innerHTML = '<div class="all-clear">✓ 未发现高危差异：日期、时间、票价、入场与退改信息与英文原文一致。</div>';
      return;
    }
    resultsEl.innerHTML = visible.map(function (it) {
      return '<article class="issue ' + it.severity + '" data-id="' + esc(it.id) + '">' +
        '<div class="issue-head">' +
          '<span class="badge ' + it.severity + '">' + esc(window.EventLingo.SEVERITY_LABEL[it.severity]) + '</span>' +
          '<span class="issue-cat">' + esc(it.category) + '</span>' +
          '<h3>' + esc(it.title) + '</h3>' +
        '</div>' +
        '<p>' + esc(it.explanation) + '</p>' +
        '<div class="evidence">' +
          '<figure><figcaption>ENGLISH SOURCE</figcaption><blockquote>' + highlighted(it.enQuote, it.enHighlight) + '</blockquote></figure>' +
          '<figure><figcaption>中文译稿</figcaption><blockquote>' + highlighted(it.zhQuote, it.zhHighlight) + '</blockquote></figure>' +
        '</div>' +
        '<div class="issue-actions">' +
          '<button type="button" class="btn btn-fix" data-fix="' + esc(it.id) + '">' + esc(it.fix.label) + '</button>' +
          '<button type="button" class="btn btn-dismiss" data-dismiss="' + esc(it.id) + '">忽略此项</button>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function runCheck() {
    if (!enInput.value.trim() || !zhInput.value.trim()) {
      toast('请先填入英文原文和中文译稿');
      return;
    }
    currentIssues = window.EventLingo.checkEventTexts(enInput.value, zhInput.value);
    render();
  }

  resultsEl.addEventListener('click', function (ev) {
    var fixId = ev.target.getAttribute('data-fix');
    var dismissId = ev.target.getAttribute('data-dismiss');
    if (fixId) {
      var it = currentIssues.filter(function (x) { return x.id === fixId; })[0];
      if (it) {
        zhInput.value = window.EventLingo.applyFix(zhInput.value, it.fix);
        toast('已修正中文译稿，重新校对中…');
        runCheck();
      }
    }
    if (dismissId) {
      dismissed.add(dismissId);
      render();
      toast('已忽略此项（导出报告时仍会列出全部问题）');
    }
  });

  document.getElementById('checkBtn').addEventListener('click', runCheck);

  document.getElementById('exportBtn').addEventListener('click', function () {
    var issues = window.EventLingo.checkEventTexts(enInput.value, zhInput.value);
    var md = window.EventLingo.buildMarkdownReport(
      enInput.value, zhInput.value, issues, new Date().toLocaleString('zh-CN'));
    var blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'eventlingo-report.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('校对报告已导出');
  });

  // Demo tabs
  var tabsEl = document.getElementById('demoTabs');
  window.EventLingoDemos.forEach(function (demo, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'demo-tab' + (i === 0 ? ' active' : '');
    b.textContent = demo.label;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', function () {
      tabsEl.querySelectorAll('.demo-tab').forEach(function (t) { t.classList.remove('active'); });
      b.classList.add('active');
      enInput.value = demo.en;
      zhInput.value = demo.zh;
      dismissed.clear();
      hideToast();
      runCheck();
    });
    tabsEl.appendChild(b);
  });

  // Load Demo 1 and check immediately so judges see value in seconds.
  enInput.value = window.EventLingoDemos[0].en;
  zhInput.value = window.EventLingoDemos[0].zh;
  runCheck();
})();
