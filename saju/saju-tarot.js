/* ─────────────────────────────────────────────────────────────
   saju-tarot.js — ④ 오늘 미루는 선택 · 3장 질문 카드
   · 질문 3개 → ① 현재 · ② 걸림돌 · ③ 한 걸음 카드
   · 오늘 할 작은 행동 1개 (localStorage)
   · 공유 카드 PNG (Canvas 1080×1350, 생년월일·개인정보 없음)
   · 오행별 행운 컬러 · 실질 소품 추천표 (부족한 기운 강조)
   · 2027 월별 정리 워크북 관심 버튼 (localStorage 카운터만)
   서버 전송 없음 — 모든 것은 이 브라우저 안에서만 동작합니다.
   ───────────────────────────────────────────────────────────── */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; });
  }

  /* ── 3장 질문 카드 데이터 ─────────────────────────── */
  var TAROT = [
    {
      tag: "Q1",
      q: "답장 미루는 사람, 먼저 보낼까 기다릴까?",
      action: 1,
      cards: [
        { pos: "① 현재", key: "now", name: "멈춘 답장 상자", emoji: "✉️", line: "마음은 이미 답장을 써 놨는데, '보내기' 버튼 앞에서 손가락만 멈춘 상태." },
        { pos: "② 걸림돌", key: "block", name: "먼저 지는 게임", emoji: "🏁", line: "'내가 먼저 보내면 마음이 더 커 보인다'는 혼자 만든 규칙이 시간을 끌고 있어요." },
        { pos: "③ 한 걸음", key: "step", name: "한 줄 안부", emoji: "💬", line: "길게 쓰지 말고 '잘 지내?' 한 줄만. 답이 오면 그때 이어 가면 돼요." }
      ]
    },
    {
      tag: "Q2",
      q: "새해에 하려는 일, 지금 갈까 준비 더 할까?",
      action: 0,
      cards: [
        { pos: "① 현재", key: "now", name: "쌓인 지도", emoji: "🗺️", line: "방향은 잡혔는데 첫발이 커 보여서 제자리에 선 중." },
        { pos: "② 걸림돌", key: "block", name: "완벽주의 안경", emoji: "👓", line: "'다 되면 하자'는 마음이 시작을 계속 미루는 중." },
        { pos: "③ 한 걸음", key: "step", name: "10분 타이머", emoji: "⏱️", line: "다 하지 말고 오늘 끝나는 제일 작은 조각 1개만 건드리기." }
      ]
    },
    {
      tag: "Q3",
      q: "장바구니에 담아 둔 것, 살까 비울까?",
      action: 2,
      cards: [
        { pos: "① 현재", key: "now", name: "식어 가는 관심", emoji: "🛒", line: "담을 땐 갖고 싶었는데 며칠 지나니 설렘이 반쯤 식은 상태." },
        { pos: "② 걸림돌", key: "block", name: "가격표 안경", emoji: "🏷️", line: "'이 정도면 괜찮지' 하는 할인·쿠폰 문구가 결정을 대신하려는 중." },
        { pos: "③ 한 걸음", key: "step", name: "24시간 보관함", emoji: "📦", line: "오늘은 결제하지 말고 하루만 더 묵혀 두기. 내일도 갖고 싶으면 그때 사기." }
      ]
    }
  ];

  var ACTIONS = [
    "타이머 10분 맞추고 첫 줄만 써 보기",
    "망설이는 이유 딱 1줄 메모하고 덮기",
    "내일 정하기로 알림만 맞추고 오늘은 쉬기"
  ];

  /* ── 오행별 행운 컬러 · 실질 소품 ─────────────────── */
  var ELEM_GOODS = [
    { elem: "목", han: "木", color: "초록 · 우드", hex: "#6FA98C", badge: "#1B7F51", items: "데스크 정리함 / 식물 화분" },
    { elem: "화", han: "火", color: "버건디 · 웜톤", hex: "#C9614F", badge: "#CF3F0B", items: "무드등 / 캔들 워머" },
    { elem: "토", han: "土", color: "베이지 · 샌드", hex: "#C0A16B", badge: "#9E6608", items: "2027 위클리 다이어리 / 노트" },
    { elem: "금", han: "金", color: "실버 · 화이트", hex: "#9AA7B8", badge: "#5E6C82", items: "메탈 펜 / 탁상 시계" },
    { elem: "수", han: "水", color: "네이비 · 블랙", hex: "#22344F", badge: "#1F4E8C", items: "보온 텀블러 / 가습기" }
  ];

  var LS_ACTION = "nori.saju.tinyaction.v1";
  var LS_WB = "nori.saju.workbook-interest.v1";
  var WB_LABEL = "2027 월별 정리 워크북 PDF 알림·관심 누르기 (3,900원 예정)";
  var WB_DONE_LABEL = "관심 표시 완료 ✓";

  var state = { qi: -1, action: null };

  /* ── localStorage 안전 래퍼 ───────────────────────── */
  function lsGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function lsSet(key, val) {
    try { window.localStorage.setItem(key, val); } catch (e) { /* 저장이 막힌 브라우저면 조용히 넘어갑니다 */ }
  }

  var toastT = null;
  function toastShow(msg) {
    var t = $("toast");
    if (!t) return;
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }

  /* ── 3장 카드 렌더 ────────────────────────────────── */
  function cardHtml(c) {
    return '<div class="tcard t-' + c.key + '" role="listitem">'
      + '<span class="tdeco" aria-hidden="true">' + c.emoji + '</span>'
      + '<span class="tlab">' + esc(c.pos) + '</span>'
      + '<div class="tname">' + esc(c.name) + '</div>'
      + '<p class="tline">' + esc(c.line) + '</p>'
      + '</div>';
  }

  function selectQuestion(i) {
    var q = TAROT[i];
    if (!q) return;
    state.qi = i;
    $$("#tarotQ .tq-btn").forEach(function (b) {
      b.setAttribute("aria-pressed", (+b.getAttribute("data-q") === i) ? "true" : "false");
    });
    $("tarotPicked").textContent = q.tag + " · " + q.q;
    $("tarotCards").innerHTML = q.cards.map(cardHtml).join("");
    $("tarotResult").hidden = false;
    $("shareCardWrap").hidden = false;
    drawShareCard();
  }

  /* ── 오늘 할 작은 행동 1개 ────────────────────────── */
  function readAction() {
    var raw = lsGet(LS_ACTION);
    if (!raw) return null;
    try {
      var o = JSON.parse(raw);
      var i = (o && typeof o.idx === "number") ? o.idx : (o && o.idx !== undefined ? +o.idx : null);
      if (i === null || isNaN(i) || i < 0 || i >= ACTIONS.length) return null;
      return i;
    } catch (e) { return null; }
  }
  function persistAction() {
    if (state.action === null) lsSet(LS_ACTION, JSON.stringify({ idx: null }));
    else lsSet(LS_ACTION, JSON.stringify({ idx: state.action }));
  }

  function renderTiny() {
    var mount = $("tinyTodo");
    if (!mount) return;
    mount.innerHTML = ACTIONS.map(function (t, i) {
      return '<button class="tiny-btn" type="button" data-tiny="' + i + '" aria-pressed="' + (state.action === i ? "true" : "false") + '">'
        + '<span class="tbox" aria-hidden="true">✓</span><span>' + esc(t) + '</span></button>';
    }).join("");
    $$("#tinyTodo .tiny-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var i = +b.getAttribute("data-tiny");
        state.action = (state.action === i) ? null : i;
        persistAction();
        $$("#tinyTodo .tiny-btn").forEach(function (x) {
          x.setAttribute("aria-pressed", (+x.getAttribute("data-tiny") === state.action) ? "true" : "false");
        });
        if (state.qi >= 0) drawShareCard();
      });
    });
  }

  /* ── 오행별 소품 추천표 ───────────────────────────── */
  function goodsRows() {
    return ELEM_GOODS.map(function (g, i) {
      return '<div class="gg-row" data-elem="' + i + '">'
        + '<span class="gg-badge" style="background:' + g.badge + '">' + g.elem + '<small>' + g.han + '</small></span>'
        + '<div class="gg-main">'
        + '<div class="gg-top"><span class="gg-color"><i class="swatch" style="background:' + g.hex + '"></i>' + esc(g.color) + '</span><span class="gg-tag">부족한 기운</span></div>'
        + '<div class="gg-items">' + esc(g.items) + '</div>'
        + '</div></div>';
    }).join("");
  }

  function buildGoods() {
    var f = $("goodsForm"), r = $("goodsResult");
    if (f) f.innerHTML = goodsRows();
    if (r) r.innerHTML = goodsRows();
  }

  function applyGoodsHighlight(d) {
    if (!d || typeof d.weakest !== "number" || d.weakest < 0) return;
    var w = d.weakest, g = ELEM_GOODS[w];
    if (!g) return;
    $$("#goodsResult .gg-row").forEach(function (row) {
      row.classList.toggle("on", String(w) === row.getAttribute("data-elem"));
    });
    var n = (d.total === 6) ? "여섯 글자" : (d.total === 8 ? "여덟 글자" : ((d.total || 8) + " 글자"));
    var cnt = (d.counts && typeof d.counts[w] === "number") ? d.counts[w] : 0;
    var lead = (cnt === 0)
      ? n + "에 " + g.elem + "(" + g.han + ") 기운이 하나도 없어요."
      : n + "에 " + g.elem + "(" + g.han + ") 기운이 " + cnt + "개로 가장 적어요.";
    lead += " 아래에서 ‘부족한 기운’ 줄을 표시해 두었어요. 색과 실질 소품으로 가볍게 채워 보세요.";
    var leadEl = $("goodsLead"), sideEl = $("goodsSide");
    if (leadEl) leadEl.textContent = lead;
    if (sideEl) sideEl.textContent = g.elem + " 부족";
  }

  /* ── 워크북 수요 버튼 ─────────────────────────────── */
  function wbState() {
    var raw = lsGet(LS_WB);
    if (!raw) return { n: 0, done: false };
    try {
      var o = JSON.parse(raw) || {};
      return { n: +o.n || 0, done: !!o.done };
    } catch (e) { return { n: 0, done: false }; }
  }
  function syncWorkbook() {
    var btn = $("wbInterestBtn");
    if (!btn) return;
    var st = wbState();
    if (st.done) {
      btn.setAttribute("aria-pressed", "true");
      btn.textContent = WB_DONE_LABEL;
    } else {
      btn.setAttribute("aria-pressed", "false");
      btn.textContent = WB_LABEL;
    }
  }
  function onWbClick() {
    var st = wbState();
    if (!st.done) {
      st.n = (st.n || 0) + 1; st.done = true;
      lsSet(LS_WB, JSON.stringify({ n: st.n, done: true, ts: Date.now() }));
    }
    syncWorkbook();
    openModal("wbModal");
  }

  /* ── 모달 ─────────────────────────────────────────── */
  var lastFocus = null;
  function openModal(id) {
    var m = $(id);
    if (!m) return;
    lastFocus = document.activeElement;
    m.classList.add("show"); m.setAttribute("aria-hidden", "false");
    var f = m.querySelector("button[data-close]");
    if (f) f.focus();
  }
  function closeModal(m) {
    if (!m) return;
    m.classList.remove("show"); m.setAttribute("aria-hidden", "true");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ── 공유 카드 (Canvas 1080 × 1350) ──────────────── */
  var FONT_STACK = '"Pretendard Variable","Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif';

  function fnt(weight, px) { return weight + " " + px + "px " + FONT_STACK; }

  function roundRect(ctx, x, y, w, h, r) {
    if (typeof r === "number") r = [r, r, r, r];
    var tl = r[0], tr = r[1], br = r[2], bl = r[3];
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y); ctx.arcTo(x + w, y, x + w, y + tr, tr);
    ctx.lineTo(x + w, y + h - br); ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
    ctx.lineTo(x + bl, y + h); ctx.arcTo(x, y + h, x, y + h - bl, bl);
    ctx.lineTo(x, y + tl); ctx.arcTo(x, y, x + tl, y, tl);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW) {
    var out = [], cur = "";
    var tokens = String(text).split(" ");
    function pushToken(tok) {
      var trial = cur ? cur + " " + tok : tok;
      if (ctx.measureText(trial).width <= maxW) { cur = trial; return; }
      if (cur) { out.push(cur); cur = ""; }
      if (ctx.measureText(tok).width <= maxW) { cur = tok; return; }
      var piece = "";
      for (var i = 0; i < tok.length; i++) {
        if (piece && ctx.measureText(piece + tok[i]).width > maxW) { out.push(piece); piece = tok[i]; }
        else piece += tok[i];
      }
      cur = piece;
    }
    for (var i = 0; i < tokens.length; i++) pushToken(tokens[i]);
    if (cur) out.push(cur);
    return out.length ? out : [""];
  }

  function fitSize(ctx, text, maxW, startPx, minPx, weight) {
    var px = startPx;
    while (px > minPx) {
      ctx.font = fnt(weight || 900, px);
      if (ctx.measureText(text).width <= maxW) break;
      px -= 1;
    }
    return px;
  }

  function currentActionText() {
    if (state.action !== null && state.action !== undefined) return ACTIONS[state.action];
    if (state.qi >= 0) return ACTIONS[TAROT[state.qi].action];
    return ACTIONS[0];
  }

  function drawShareCard() {
    if (state.qi < 0) return;
    var c = $("shareCanvas");
    if (!c || !c.getContext) return;
    var ctx = c.getContext("2d");
    var q = TAROT[state.qi];
    var W = c.width, H = c.height;
    var M = 84, CW = W - M * 2;
    var i, y;

    ctx.clearRect(0, 0, W, H);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    /* 1) 배경 — 사이트와 같은 버터크림 + 오렌지 라디얼 */
    ctx.fillStyle = "#FFF8EC"; ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W * 0.94, -H * 0.04, 0, W * 0.94, -H * 0.04, W * 0.8);
    rg.addColorStop(0, "rgba(255,214,178,.95)"); rg.addColorStop(0.62, "rgba(255,214,178,0)");
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    rg = ctx.createRadialGradient(W * 0.02, 0, 0, W * 0.02, 0, W * 0.82);
    rg.addColorStop(0, "rgba(255,236,180,.95)"); rg.addColorStop(0.64, "rgba(255,236,180,0)");
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    rg = ctx.createRadialGradient(W * 0.5, H * 1.02, 0, W * 0.5, H * 1.02, W * 0.85);
    rg.addColorStop(0, "rgba(255,222,196,.9)"); rg.addColorStop(0.62, "rgba(255,222,196,0)");
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);

    /* 2) 브랜드 줄 */
    var bg = ctx.createLinearGradient(M, 84, M + 64, 148);
    bg.addColorStop(0, "#FF7A2F"); bg.addColorStop(0.6, "#FF5A1F"); bg.addColorStop(1, "#E8450E");
    ctx.fillStyle = bg; roundRect(ctx, M, 84, 64, 64, 20); ctx.fill();
    ctx.fillStyle = "#FFFDF7"; ctx.font = fnt(900, 34);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("✦", M + 32, 118);
    ctx.textAlign = "left";
    ctx.fillStyle = "#B93C08"; ctx.font = fnt(900, 30);
    ctx.fillText("MZ 사주 · 오늘 미루는 선택", M + 84, 119);

    var pillTxt = "2027 질문 카드";
    ctx.font = fnt(900, 26);
    var pw = ctx.measureText(pillTxt).width + 44;
    ctx.fillStyle = "#FFF4D2"; roundRect(ctx, W - M - pw, 90, pw, 52, 26); ctx.fill();
    ctx.strokeStyle = "#FFE28A"; ctx.lineWidth = 2; roundRect(ctx, W - M - pw, 90, pw, 52, 26); ctx.stroke();
    ctx.fillStyle = "#7A5300"; ctx.textAlign = "center";
    ctx.fillText(pillTxt, W - M - pw / 2, 117);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";

    /* 3) 히어로 헤드라인 질문 */
    var hy = 300;
    ctx.fillStyle = "#132238"; ctx.font = fnt(900, 92);
    ctx.fillText("2027년,", M, hy);
    ctx.fillText("내가 계속 미루는", M, hy + 110);
    ctx.fillStyle = "#E8450E"; ctx.font = fnt(900, 102);
    ctx.fillText("선택 하나는?", M, hy + 226);

    /* 4) 고른 질문 */
    var qy = hy + 226 + 56;
    ctx.font = fnt(800, 36);
    var qLines = wrapLines(ctx, q.q, CW - 56);
    var qh = 52 + qLines.length * 50;
    ctx.fillStyle = "#FFE7D9"; roundRect(ctx, M, qy, CW, qh, 30); ctx.fill();
    ctx.strokeStyle = "#FFD2BC"; ctx.lineWidth = 2.5; roundRect(ctx, M, qy, CW, qh, 30); ctx.stroke();
    ctx.fillStyle = "#B93C08"; ctx.textBaseline = "middle";
    for (i = 0; i < qLines.length; i++) ctx.fillText(qLines[i], M + 28, qy + 26 + 25 + i * 50);
    ctx.textBaseline = "alphabetic";

    /* 5) 3장 카드 한 줄 요약 */
    var sy = qy + qh + 34;
    var sumTxt = "① " + q.cards[0].name + " → ② " + q.cards[1].name + " → ③ " + q.cards[2].name;
    var sh = 172;
    ctx.fillStyle = "#FFFDF7"; roundRect(ctx, M, sy, CW, sh, 34); ctx.fill();
    ctx.strokeStyle = "#F1E3CE"; ctx.lineWidth = 2.5; roundRect(ctx, M, sy, CW, sh, 34); ctx.stroke();
    ctx.fillStyle = "#78879B"; ctx.font = fnt(800, 25);
    ctx.fillText("3장 카드 한 줄 요약", M + 34, sy + 54);
    var spx = fitSize(ctx, sumTxt, CW - 68, 46, 24, 900);
    ctx.font = fnt(900, spx); ctx.fillStyle = "#132238";
    ctx.fillText(sumTxt, M + 34, sy + 124);

    /* 6) 오늘 할 작은 행동 1개 */
    var ay = sy + sh + 28;
    var act = currentActionText();
    ctx.font = fnt(800, 34);
    var aLines = wrapLines(ctx, act, CW - 68);
    var ah = 30 + 38 + 12 + aLines.length * 48 + 26;
    ctx.fillStyle = "#DFF6EC"; roundRect(ctx, M, ay, CW, ah, 32); ctx.fill();
    ctx.strokeStyle = "#9AD9BF"; ctx.lineWidth = 2.5; roundRect(ctx, M, ay, CW, ah, 32); ctx.stroke();
    ctx.fillStyle = "#0C6B4F"; ctx.font = fnt(900, 27);
    ctx.fillText("오늘 할 작은 행동 1개", M + 34, ay + 30 + 26);
    ctx.fillStyle = "#132238"; ctx.font = fnt(800, 34);
    for (i = 0; i < aLines.length; i++) ctx.fillText(aLines[i], M + 34, ay + 30 + 38 + 12 + 32 + i * 48);

    /* 7) 푸터 */
    ctx.textAlign = "center";
    ctx.fillStyle = "#78879B"; ctx.font = fnt(700, 24);
    ctx.fillText("예언이 아니라 내 마음을 비춰 보는 질문 카드", W / 2, 1186);
    var urlTxt = "everylab.kr/saju/";
    ctx.font = fnt(900, 36);
    var uw = ctx.measureText(urlTxt).width + 68;
    var ux = (W - uw) / 2, uy = 1220;
    ctx.fillStyle = "#132238"; roundRect(ctx, ux, uy, uw, 76, 38); ctx.fill();
    ctx.fillStyle = "#FFF8EC"; ctx.textBaseline = "middle";
    ctx.fillText(urlTxt, W / 2, uy + 39);
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  }

  function canvasToBlob(canvas, cb) {
    if (canvas.toBlob) {
      canvas.toBlob(function (b) { cb(b); }, "image/png");
      return;
    }
    try {
      var data = canvas.toDataURL("image/png");
      var bin = atob(data.split(",")[1]);
      var arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      cb(new Blob([arr], { type: "image/png" }));
    } catch (e) { cb(null); }
  }

  function saveBlob(blob, name) {
    try {
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = name; a.rel = "noopener";
      document.body.appendChild(a); a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) { }
      }, 4000);
    } catch (e) {
      toastShow("저장이 막혔어요. 카드를 길게 눌러 저장해 주세요.");
    }
  }

  function onShareSave() {
    if (state.qi < 0) return;
    var c = $("shareCanvas");
    if (!c) return;
    drawShareCard();
    var fname = "2027-miruneun-choice.png";
    canvasToBlob(c, function (blob) {
      if (!blob) { toastShow("카드를 만들지 못했어요. 잠시 후 다시 눌러 주세요."); return; }
      var file = null;
      try { file = new File([blob], fname, { type: "image/png" }); } catch (e) { file = null; }
      var canShare = false;
      try {
        canShare = !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
      } catch (e) { canShare = false; }
      if (canShare) {
        navigator.share({
          files: [file],
          title: "2027년, 내가 계속 미루는 선택 하나는?",
          text: "everylab.kr/saju/"
        }).then(function () { }).catch(function (err) {
          if (err && err.name === "AbortError") return;
          saveBlob(blob, fname);
        });
      } else {
        saveBlob(blob, fname);
        toastShow("공유 카드 PNG를 저장했어요 📸");
      }
    });
  }

  /* ── 시작 ─────────────────────────────────────────── */
  function init() {
    buildGoods();

    $$("#tarotQ .tq-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        selectQuestion(+b.getAttribute("data-q"));
      });
    });

    state.action = readAction();
    renderTiny();

    var saveBtn = $("shareSaveBtn");
    if (saveBtn) saveBtn.addEventListener("click", onShareSave);

    var wbBtn = $("wbInterestBtn");
    if (wbBtn) wbBtn.addEventListener("click", onWbClick);
    syncWorkbook();

    var wm = $("wbModal");
    if (wm) {
      wm.addEventListener("click", function (e) {
        if (e.target.hasAttribute("data-close")) closeModal(wm);
      });
    }
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && wm && wm.classList.contains("show")) closeModal(wm);
    });

    document.addEventListener("saju:result", function (e) {
      applyGoodsHighlight(e.detail || {});
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { if (state.qi >= 0) drawShareCard(); });
    }
    window.addEventListener("load", function () { if (state.qi >= 0) drawShareCard(); });
  }

  window.SAJU_TAROT = {
    TAROT: TAROT, ACTIONS: ACTIONS, ELEM_GOODS: ELEM_GOODS,
    selectQuestion: selectQuestion,
    drawShareCard: drawShareCard,
    state: state
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
