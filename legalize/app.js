/* ============================================================
   특정건축물 양성화 셀프진단기 v3 · app.js
   - 완공 시점 확인 / 규모 확인 / 과태료 계산기 / 서류 체크 / 절차 체크 / 종합 판정
   - 외부 라이브러리 없음 · 브라우저에서만 동작
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function won(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function digits(v) { return String(v || '').replace(/[^\d]/g, ''); }
  function toNum(v) { var d = digits(v); return d === '' ? null : parseInt(d, 10); }
  function commaInput(el) {
    if (!el) return;
    el.addEventListener('input', function () {
      var d = digits(el.value);
      el.value = d ? Number(d).toLocaleString('ko-KR') : '';
    });
  }

  /* ---------------- 1. 완공 시점 빠른 확인 ---------------- */
  (function () {
    var date = $('#doneDate'), res = $('#doneDateRes');
    if (!date || !res) return;
    function render() {
      var v = date.value;
      if (!v) { res.hidden = true; return; }
      res.hidden = false;
      if (v <= '2023-12-31') {
        res.className = 'result-inline ok';
        res.innerHTML = '✅ <b>기준일 충족</b> — 2023.12.31 이전 완공. 신청 기간(2026.12.17 ~ 2028.6.16) 안에 접수할 수 있습니다.' +
          '<small>실제 판단은 항공측량사진·재산세 고지서·공과금·택배 기록·시공 계약서 같은 증빙으로 합니다.</small>';
      } else {
        res.className = 'result-inline bad';
        res.innerHTML = '⚠️ <b>2023.12.31 이후 완공</b> — 이번 법 대상이 아닙니다. 기준일 이후 일부를 철거해 면적에 맞추는 것도 안 됩니다.' +
          '<small>완공일이 애매하면 완공 증빙으로 확인하세요. 실제 판단은 관할 구청 건축과에서 합니다.</small>';
      }
    }
    date.addEventListener('input', render);
    date.addEventListener('change', render);
  })();

  /* ---------------- 2. 규모 기준 빠른 확인 ---------------- */
  (function () {
    var type = $('#sizeType'), area = $('#sizeArea'), res = $('#sizeRes');
    if (!type || !area || !res) return;
    function render() {
      var raw = area.value.replace(/,/g, '.').trim();
      var v = parseFloat(raw);
      if (raw === '' || isNaN(v) || v <= 0) { res.hidden = true; return; }
      res.hidden = false;
      var t = type.value;
      if (t === 'dase') {
        if (v <= 85) {
          res.className = 'result-inline ok';
          res.innerHTML = '✅ <b>기준 이하입니다.</b> 세대당 전용면적 85㎡ 이하 — 이번 법 대상 규모에 들어갑니다.' +
            '<small>위반 부분까지 포함한 면적인지 건축사에게 확인하세요. 같은 건물이라도 세대별로 판정합니다.</small>';
        } else {
          res.className = 'result-inline bad';
          res.innerHTML = '❌ <b>세대당 전용면적 85㎡ 초과</b> — 그 세대는 대상에서 빠집니다.' +
            '<small>같은 건물의 85㎡ 이하 세대는 따로 신청할 수 있습니다. 2023.12.31 이후 철거로 면적을 맞추는 것은 안 됩니다.</small>';
        }
      } else if (t === 'single') {
        if (v <= 165) {
          res.className = 'result-inline ok';
          res.innerHTML = '✅ <b>기준 이하입니다.</b> 단독주택 연면적 165㎡ 이하 — 이번 법 대상 규모에 들어갑니다.' +
            '<small>위반 부분까지 포함한 면적인지 건축사에게 확인하세요.</small>';
        } else if (v <= 330) {
          res.className = 'result-inline warn';
          res.innerHTML = '🟡 <b>단독주택 165㎡ 초과 ~ 330㎡ 이하</b> — 해당 지자체 조례에 따라 가능 여부가 갈립니다. 관할 구청 건축과에 확인하세요.' +
            '<small>2023.12.31 이후 철거로 면적을 맞추는 것은 안 됩니다.</small>';
        } else {
          res.className = 'result-inline bad';
          res.innerHTML = '❌ <b>단독주택 연면적 330㎡ 초과</b> — 규모 기준을 넘어 이번 법 대상이 아닙니다.';
        }
      } else {
        if (v <= 660) {
          res.className = 'result-inline ok';
          res.innerHTML = '✅ <b>기준 이하입니다.</b> 다가구주택 연면적 660㎡ 이하 — 이번 법 대상 규모에 들어갑니다.' +
            '<small>위반 부분까지 포함한 면적인지 건축사에게 확인하세요.</small>';
        } else {
          res.className = 'result-inline bad';
          res.innerHTML = '❌ <b>다가구주택 연면적 660㎡ 초과</b> — 규모 기준을 넘어 이번 법 대상이 아닙니다.';
        }
      }
    }
    type.addEventListener('change', render);
    area.addEventListener('input', render);
  })();

  /* ---------------- 3. 과태료 계산기 ---------------- */
  (function () {
    var annual = $('#penAnnual'), paid = $('#penPaid');
    var cCond = $('#penConditional'), cExempt = $('#penExempt'), cFive = $('#penFive');
    var out = $('#penResult');
    if (!annual || !paid || !out) return;
    commaInput(annual); commaInput(paid);

    function syncSwitches() {
      $$('.switch').forEach(function (l) {
        var i = l.querySelector('input');
        if (i) l.classList.toggle('on', i.checked);
      });
    }

    function render() {
      syncSwitches();
      var exempt = cExempt && cExempt.checked;
      var five = cFive && cFive.checked;
      var cond = cCond && cCond.checked;
      var html = '';

      if (exempt) {
        out.className = 'calc-result exempt';
        html = '<div class="calc-kicker">예상 과태료</div>' +
          '<div class="calc-amount">0원 <span style="font-size:16px;font-weight:800">· 면제</span></div>' +
          '<div class="calc-note"><b>전세사기피해주택 — 과태료 면제.</b> 전세사기피해자가 매수한 전세사기피해주택은 과태료와 주차장 설치 의무가 모두 면제됩니다. 「전세사기피해자법 시행규칙」 별지 제5호서식 ‘전세사기피해자등 결정문’으로 확인합니다.</div>';
        out.innerHTML = html;
        return;
      }

      if (five) {
        out.className = 'calc-result exempt';
        html = '<div class="calc-kicker">예상 과태료</div>' +
          '<div class="calc-amount">0원 <span style="font-size:16px;font-weight:800">· 미부과</span></div>' +
          '<div class="calc-note"><b>이행강제금이 이미 5회 이상 부과됐으면 과태료를 따로 부과하지 않습니다.</b> 5회 미만 부과됐다면 5회분에서 이미 낸 이행강제금을 뺀 차액이 과태료입니다.</div>';
        out.innerHTML = html;
        return;
      }

      var a = toNum(annual.value);
      if (a === null) {
        out.className = 'calc-result';
        html = '<div class="calc-kicker">예상 과태료</div>' +
          '<div class="calc-amount" style="font-size:20px;color:var(--muted)">연간 이행강제금을 입력하세요</div>' +
          '<div class="calc-note">연간 이행강제금은 관할 구청 건축과·세무과에 문의해 확인하세요. 건축물대장에는 금액이 표시되지 않습니다.</div>';
        out.innerHTML = html;
        return;
      }

      var p = toNum(paid.value) || 0;
      var fivefold = a * 5;
      var fine = Math.max(0, fivefold - p);
      out.className = 'calc-result live';
      html = '<div class="calc-kicker">예상 과태료</div>' +
        '<div class="calc-amount">' + won(fine) + '원</div>' +
        '<div class="calc-break">' +
          '<div class="bl"><span>이행강제금 5회분 (연 ' + won(a) + '원 × 5)</span><b>' + won(fivefold) + '원</b></div>' +
          '<div class="bl"><span>이미 납부한 이행강제금 차감</span><b>− ' + won(p) + '원</b></div>' +
          '<div class="bl total"><span>과태료</span><b>' + won(fine) + '원</b></div>' +
        '</div>';
      if (p > fivefold) {
        html += '<div class="calc-note">이미 낸 이행강제금이 5회분보다 많아 추가로 낼 차액이 없습니다.</div>';
      } else if (p === 0) {
        html += '<div class="calc-note">이행강제금 부과 사실이 없으면 5회분 전액이 과태료입니다.</div>';
      } else {
        html += '<div class="calc-note">이미 낸 이행강제금은 차감됩니다. 정확한 부과·납부 기록은 <b>구청 세무과</b>에서 확인하세요.</div>';
      }
      if (cond) {
        html += '<div class="calc-note"><b>1년 내 완납 조건부 사용승인.</b> 목돈이 없어도 1년 안에 모두 납부하는 조건으로 사용승인서를 먼저 받을 수 있습니다. 기한 안에 내지 않으면 사용승인이 취소되고 건축물대장에 기록됩니다.</div>';
      } else {
        html += '<div class="calc-hint">체납이 없어야 사용승인을 받습니다. 1년 내 완납 조건부 사용승인을 켜면 그 기준을 함께 보여 드립니다.</div>';
      }
      out.innerHTML = html;
    }

    [annual, paid].forEach(function (el) { el.addEventListener('input', render); });
    [cCond, cExempt, cFive].forEach(function (el) { if (el) el.addEventListener('change', render); });

    var ex = $('#penExample');
    if (ex) {
      ex.addEventListener('click', function () {
        annual.value = '2,000,000';
        paid.value = '3,000,000';
        render();
      });
    }

    render();
  })();

  /* ---------------- 4. 근생→주택 서류 체크리스트 ---------------- */
  (function () {
    var cbs = $$('.doc-cb');
    var bar = $('#docBar'), count = $('#docCount'), msg = $('#docMsg');
    if (!cbs.length || !bar || !count || !msg) return;

    function render() {
      var n = 0;
      cbs.forEach(function (cb) {
        var row = cb.closest('.check-row');
        if (row) row.classList.toggle('on', cb.checked);
        if (cb.checked) n++;
      });
      count.textContent = String(n);
      bar.style.width = Math.round((n / cbs.length) * 100) + '%';

      var cls = '', text = '';
      if (n === 0) { cls = ''; text = '아직 없습니다. 하나라도 먼저 확보하세요.'; }
      else if (n <= 3) { cls = 'warn'; text = '좋아요. 최소 4~5종류를 목표로 더 모으세요.'; }
      else if (n <= 5) { cls = ''; text = '괜찮습니다. 서류끼리 날짜가 서로를 뒷받침하면 더 단단합니다.'; }
      else { cls = 'ok'; text = '✅ 충분합니다. 서류 날짜가 2023.12.31 이전을 가리키는지 확인하세요.'; }
      msg.className = ('check-msg ' + cls).trim();
      msg.textContent = text;
    }

    cbs.forEach(function (cb) { cb.addEventListener('change', render); });
    render();
  })();

  /* ---------------- 4b. 소유자 준비서류 4가지 ---------------- */
  (function () {
    var cbs = $$('.prep-cb');
    var bar = $('#prepBar'), count = $('#prepCount'), msg = $('#prepMsg');
    if (!cbs.length || !bar || !count || !msg) return;

    function render() {
      var n = 0;
      cbs.forEach(function (cb) {
        var row = cb.closest('.check-row');
        if (row) row.classList.toggle('on', cb.checked);
        if (cb.checked) n++;
      });
      count.textContent = String(n);
      bar.style.width = Math.round((n / cbs.length) * 100) + '%';

      var cls = '', text = '';
      if (n === 0) { cls = ''; text = '하나씩 확인해 보세요. 준비가 끝나면 하우재로 보내 주시면 됩니다.'; }
      else if (n < cbs.length) { cls = 'warn'; text = '좋아요. ' + (cbs.length - n) + '가지만 더 준비하시면 됩니다.'; }
      else { cls = 'ok'; text = '✅ 4가지 모두 준비됐습니다. 하우재로 보내 주시면 사전 서류검토를 시작합니다.'; }
      msg.className = ('check-msg ' + cls).trim();
      msg.textContent = text;
    }

    cbs.forEach(function (cb) { cb.addEventListener('change', render); });
    render();
  })();

  /* ---------------- 5. 신청 절차 5단계 진행 ---------------- */
  (function () {
    var cbs = $$('.proc-cb');
    var bar = $('#procBar'), count = $('#procCount');
    if (!cbs.length || !bar || !count) return;

    function render() {
      var n = 0;
      cbs.forEach(function (cb) {
        var step = cb.closest('.step');
        if (step) step.classList.toggle('on', cb.checked);
        if (cb.checked) n++;
      });
      count.textContent = String(n);
      bar.style.width = Math.round((n / cbs.length) * 100) + '%';
    }

    cbs.forEach(function (cb) { cb.addEventListener('change', render); });
    render();
  })();

  /* ---------------- 6. 종합 판정 6단계 ---------------- */
  (function () {
    var wrap = $('#judgeSteps'), out = $('#judgeResult'), countEl = $('#judgeCount'), reset = $('#judgeReset');
    if (!wrap || !out) return;

    var stepEls = $$('.jstep', wrap);
    var state = {};
    stepEls.forEach(function (el) { state[el.dataset.step] = null; });

    var STEPS = {
      '1': {
        name: '특정건축물 3가지 유형',
        noMsg: '특정건축물 3가지 유형(무허가·사용승인 미취득·무허가 용도변경) 중 어디에도 해당하지 않으면 이번 법의 대상이 아닙니다.',
        unkMsg: '건축물대장의 위반 표기와 실제 건물을 비교해 보세요.'
      },
      '2': {
        name: '2023.12.31 이전 완공',
        noMsg: '2023.12.31 이전 사실상 완공 증빙이 없으면 대상으로 보기 어렵습니다. 기준일 이후 철거로 면적을 맞추는 것도 안 됩니다.',
        unkMsg: '항공측량사진·재산세 고지서·공과금·택배 기록·시공 계약서 중 하나라도 찾아보세요.'
      },
      '3': {
        name: '주거용 50% · 규모 기준',
        noMsg: '주거용 면적이 50% 미만이거나 규모 기준을 넘으면 대상에서 빠집니다.',
        unkMsg: '위반 부분까지 포함한 면적과 주거용 비율을 건축사에게 확인하세요.'
      },
      '4': {
        name: '제외구역',
        noMsg: '제외구역에 해당하면 원칙적으로 신청할 수 없습니다. 정비·도시개발구역은 사업에 지장이 없다고 건축위원회 심의에서 판단되면 예외, 개발제한구역·군사기지 보호구역은 지정 전 건축이면 예외입니다.',
        unkMsg: '토지이음(eum.go.kr)에서 토지이용계획확인서를 무료로 떼어 보세요.'
      },
      '5': {
        name: '대지 권원',
        noMsg: '대지 권원(내 땅·사용승낙서·국공유지)과 공용부분 구분소유자 2/3·의결권 2/3 결의가 없으면 사용승인을 받을 수 없습니다.',
        unkMsg: '등기부등본과 건축물대장을 확인하세요. 공용부분이면 구분소유자 2/3·의결권 2/3 결의가 필요합니다.'
      },
      '6': {
        name: '사용승인 조건',
        noMsg: '구조안전·일조권·소방·주차장 등 조건 보완이 필요할 수 있습니다. 도면을 가지고 건축사 검토를 받아 보세요.',
        unkMsg: '도면을 가지고 건축사에게 일조권·구조 검토를 맡기세요.'
      }
    };

    var CTA = '<div class="verdict-cta">' +
      '<a class="btn btn-navy" href="tel:0507-1497-8982">☎ 0507-1497-8982</a>' +
      '<a class="btn btn-line" href="#contact">하우재 상담·비용</a>' +
      '</div>';

    function card(cls, ico, title, desc, listHtml) {
      return '<div class="verdict-top"><div class="verdict-ico" aria-hidden="true">' + ico + '</div>' +
        '<div><div class="verdict-kicker">종합 판정</div><h3 class="verdict-title">' + title + '</h3></div></div>' +
        (desc ? '<p class="verdict-desc">' + desc + '</p>' : '') +
        (listHtml ? '<ul class="verdict-list">' + listHtml + '</ul>' : '') + CTA;
    }

    function render() {
      var answered = 0, yes = [], no = [], unk = [];
      stepEls.forEach(function (el) {
        var id = el.dataset.step;
        var v = state[id];
        el.classList.remove('answered', 'st-yes', 'st-no', 'st-unknown');
        if (v) {
          answered++;
          el.classList.add('answered', 'st-' + v);
          if (v === 'yes') yes.push(id);
          else if (v === 'no') no.push(id);
          else unk.push(id);
        }
        $$('.seg-btn', el).forEach(function (b) {
          var on = (b.dataset.val === v);
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      });

      if (countEl) countEl.textContent = String(answered);
      var unanswered = stepEls.length - answered;

      if (answered === 0) {
        out.className = 'verdict idle';
        out.innerHTML = card('idle', '🧭', '아직 답한 단계가 없습니다',
          '위 6단계에서 해당하는 답을 하나씩 눌러 주세요. 답하는 대로 이 카드가 바로 바뀝니다.', '');
        return;
      }

      if (no.length) {
        out.className = 'verdict bad';
        var list = '';
        no.forEach(function (id) {
          list += '<li><b>' + id + '. ' + STEPS[id].name + ' — 아님</b><br>' + STEPS[id].noMsg + '</li>';
        });
        if (unk.length) {
          list += '<li><b>확인 필요 ' + unk.length + '개</b> — ' + unk.map(function (id) { return id + '. ' + STEPS[id].name; }).join(' · ') + '</li>';
        }
        if (unanswered > 0) {
          list += '<li>아직 답하지 않은 단계가 ' + unanswered + '개 있습니다.</li>';
        }
        out.innerHTML = card('bad', '⚠️', no.length + '단계가 ‘아님’ — 신청이 어려울 수 있습니다',
          '아래 항목을 먼저 확인하세요. 하나라도 걸리면 그 단계부터 보완하거나 상담이 필요합니다.', list);
        return;
      }

      if (unk.length) {
        out.className = 'verdict warn';
        var list2 = '';
        unk.forEach(function (id) {
          list2 += '<li><b>' + id + '. ' + STEPS[id].name + ' — 잘 모름</b><br>' + STEPS[id].unkMsg + '</li>';
        });
        if (unanswered > 0) list2 += '<li>아직 답하지 않은 단계가 ' + unanswered + '개 있습니다.</li>';
        out.innerHTML = card('warn', '🔎', '확인 필요 ' + unk.length + '개 — 아직 판단할 수 없습니다',
          '지금까지 ‘아님’은 없습니다. 아래 항목을 확인한 뒤 다시 눌러 주세요.', list2);
        return;
      }

      if (unanswered > 0) {
        out.className = 'verdict warn';
        out.innerHTML = card('warn', '🧭', answered + '/6단계 확인 — 남은 ' + unanswered + '단계를 마저 눌러 주세요',
          '지금까지 ‘아님’은 없습니다. 나머지 단계를 확인하면 최종 판정이 나옵니다.', '');
        return;
      }

      out.className = 'verdict ok';
      out.innerHTML = card('ok', '✅', '신청 가능성 높음 — 6단계 모두 충족',
        '서류를 가지고 하우재 사전 서류검토로 넘어가세요. 최종 판단은 관할 구청 건축과와 건축위원회 심의에서 이뤄집니다.',
        '<li><b>다음 단계</b> — ① 토지이음 확인 ② 완공 증빙 모으기 ③ 도면 찾기(정보공개포털 CAD) ④ 하우재 사전 서류검토(20만 원·부가세 별도, 계약 시 전액 차감)</li>');
    }

    wrap.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.seg-btn') : null;
      if (!btn) return;
      var stepEl = btn.closest('.jstep');
      if (!stepEl) return;
      var id = stepEl.dataset.step;
      var val = btn.dataset.val;
      state[id] = (state[id] === val) ? null : val;
      render();
    });

    if (reset) {
      reset.addEventListener('click', function () {
        stepEls.forEach(function (el) { state[el.dataset.step] = null; });
        render();
      });
    }

    render();
  })();

  /* ---------------- 7. 상담 전 건축주 확인 · 사전 고지 체크리스트 ---------------- */
  (function () {
    var cbs = $$('.owner-cb');
    var countEl = $('#ownerCheckCount');
    if (!cbs.length || !countEl) return;

    var KEY = 'legalize_owner_check_v1';
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { saved = {}; }

    function save() {
      var obj = {};
      cbs.forEach(function (cb, i) { if (cb.checked) obj[i] = 1; });
      try { localStorage.setItem(KEY, JSON.stringify(obj)); } catch (e) {}
    }

    function render() {
      var n = 0;
      cbs.forEach(function (cb) {
        var row = cb.closest('.check-row');
        if (row) row.classList.toggle('on', cb.checked);
        if (cb.checked) n++;
      });
      countEl.textContent = n + ' / ' + cbs.length + ' 확인됨';
      countEl.classList.toggle('done', n === cbs.length);
    }

    cbs.forEach(function (cb, i) {
      if (saved[i]) cb.checked = true;
      cb.addEventListener('change', function () { save(); render(); });
    });
    render();
  })();
})();
