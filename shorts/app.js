/* 쇼츠픽 SHORTS PICK — 글·사진 → 9:16 쇼츠 (서버 없음, 전부 브라우저에서) */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var MAX_PHOTOS = 12;
  var FONT = '"Pretendard", "Pretendard Variable", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans CJK KR", "Malgun Gothic", sans-serif';

  var state = {
    step: 1,
    platform: 'blog',
    title: '',
    body: '',
    keyword: '',
    photoOnly: false,
    photos: [],
    style: 'summary',
    scenes: [],
    voices: [],           // { buffer, dur } per scene
    ttsOn: false,
    voice: 'Kore',
    speed: 1,
    userBuffer: null,
    userName: '',
    audio: { style: 'bright', vol: 0.65 },
    geminiKey: '',
    lastBlob: null,
    lastName: ''
  };
  var photoSeq = 0;
  var dragPhotoId = null;
  var busy = false;

  /* ---------------- utils ---------------- */
  function toast(msg, isErr) {
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = ''; }, isErr ? 4200 : 2400);
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function ease(p) { return p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(sec) {
    if (!isFinite(sec) || isNaN(sec)) sec = 0;
    sec = Math.max(0, sec || 0);
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + pad2(s);
  }
  function stamp() {
    var d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }
  function enc(u) { return encodeURIComponent(u); }

  /* ---------------- steps ---------------- */
  function goStep(n) {
    state.step = n;
    document.body.classList.toggle('sub', n > 1);
    [1, 2, 3].forEach(function (i) {
      $('#step' + i).classList.toggle('hidden', i !== n);
      var tab = $('#tab' + i);
      tab.setAttribute('aria-current', i === n ? 'true' : 'false');
      tab.classList.toggle('done', i < n);
    });
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    if (n === 3) { layoutStage(); drawingTime = 0.28; draw(drawingTime); updateTime(drawingTime); updateMetaLine(); }
  }

  /* ---------------- platform & url ---------------- */
  function setPlatform(p) {
    state.platform = p;
    state.photoOnly = false;
    $$('.chip').forEach(function (c) { c.setAttribute('aria-pressed', c.dataset.platform === p ? 'true' : 'false'); });
    var isText = p === 'text';
    var isKw = p === 'keyword';
    $('#urlField').classList.toggle('hidden', isText || isKw);
    var kwField = $('#keywordField');
    if (kwField) kwField.classList.toggle('hidden', !isKw);
    var ph = {
      blog: 'https://blog.naver.com/아이디/글번호',
      cafe: 'https://cafe.naver.com/카페주소/글번호',
      insta: 'https://www.instagram.com/p/게시물주소'
    }[p] || '';
    if (!isText && !isKw) $('#urlInput').placeholder = ph;
    if (isText || isKw) {
      $('#urlInput').value = '';
      $('#extStatus').className = 'ext-status';
    }
    if (isKw) setTimeout(function () { try { $('#keywordInput').focus(); } catch (e) { } }, 60);
  }

  /* ---------------- extraction ---------------- */
  var lastExtract = { text: '', title: '', images: [], note: '' };

  function setExt(msg, kind, withBar) {
    var el = $('#extStatus');
    el.className = 'ext-status show' + (kind ? ' ' + kind : '');
    el.innerHTML = msg + (withBar ? '<div class="bar"><i></i></div>' : '');
  }

  function normalizeUrl(raw) {
    var u = String(raw || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    var out = { url: u, platform: state.platform };
    try {
      var url = new URL(u);
      var host = url.hostname.replace(/^www\./, '');
      if (/blog\.naver\.com$/.test(host)) {
        out.platform = 'blog';
        var post = url.pathname.match(/\/([A-Za-z0-9_\-]+)\/(\d{5,})/);
        var qId = url.searchParams.get('blogId'), qNo = url.searchParams.get('logNo');
        if (post) out.url = 'https://m.blog.naver.com/' + post[1] + '/' + post[2];
        else if (qId && qNo) out.url = 'https://m.blog.naver.com/' + qId + '/' + qNo;
      } else if (/cafe\.naver\.com$/.test(host)) {
        out.platform = 'cafe';
        var ca = url.pathname.match(/\/([A-Za-z0-9_\-]+)\/(\d{3,})/);
        var club = url.searchParams.get('clubid'), art = url.searchParams.get('articleid');
        if (ca) out.url = 'https://cafe.naver.com/' + ca[1] + '/' + ca[2];
        else if (club && art) out.url = 'https://cafe.naver.com/' + club + '/' + art;
      } else if (/instagram\.com$/.test(host)) {
        out.platform = 'insta';
        var m = url.pathname.match(/\/(p|reel|tv)\/([A-Za-z0-9_\-]+)/);
        if (m) out.url = 'https://www.instagram.com/' + m[1] + '/' + m[2] + '/embed/captioned/';
      }
    } catch (e) { }
    return out;
  }

  function withTimeout(promise, ms) {
    var t;
    var timeout = new Promise(function (_, reject) { t = setTimeout(function () { reject(new Error('시간 초과')); }, ms); });
    return Promise.race([promise, timeout]).then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; });
  }

  function fetchText(url, ms) {
    return withTimeout(fetch(url, { mode: 'cors', credentials: 'omit', redirect: 'follow' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }), ms || 16000);
  }

  function parseJina(md, srcUrl) {
    var title = (md.match(/^Title:\s*(.+)$/m) || [])[1] || '';
    title = title.replace(/\s*[:\-|]\s*네이버\s*블로그\s*$/,'').replace(/\s*[:\-|]\s*Instagram.*$/i,'').trim();
    var bodyRaw = md.split(/Markdown Content:\s*/)[1] || md;
    var images = [];
    bodyRaw = bodyRaw.replace(/!\[[^\]]*\]\(([^)\s]+)[^)]*\)/g, function (m, u) { images.push(u); return '\n'; });
    bodyRaw = bodyRaw.replace(/\[([^\]]*)\]\((?:https?:|\/)[^)]*\)/g, '$1');
    bodyRaw = bodyRaw.replace(/^#{1,6}\s*/gm, '').replace(/\*\*/g, '').replace(/^\s*>\s?/gm, '');
    var lines = bodyRaw.split('\n').map(function (s) { return s.replace(/\s+/g, ' ').trim(); })
      .filter(function (l) {
        if (!l || l.length < 2) return false;
        if (/^(naver|blog|이웃추가|공감|댓글|공유하기|신고하기|스크랩|URL Source|Final URL|Published Time|Markdown Content|본문 바로가기|카테고리|전체보기|TOP)$/i.test(l)) return false;
        if (/^(구독|팔로우|좋아요|저장|더 보기|로그인|회원가입)/.test(l) && l.length < 20) return false;
        return true;
      });
    return { title: title, text: lines.join('\n'), images: images, note: srcUrl || '' };
  }

  function nodeText(node) {
    var c = node.cloneNode(true);
    $$('script,style,noscript,iframe,svg,button', c).forEach(function (n) { n.remove(); });
    $$('br', c).forEach(function (n) { n.replaceWith(document.createTextNode('\n')); });
    $$('p,div,li,h1,h2,h3,h4,tr', c).forEach(function (n) { n.appendChild(document.createTextNode('\n')); });
    return c.textContent.replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
  }

  function parseHtml(html, srcUrl) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    function meta(p) { var el = doc.querySelector('meta[property="' + p + '"]') || doc.querySelector('meta[name="' + p + '"]'); return el ? el.getAttribute('content') || '' : ''; }
    var title = (meta('og:title') || (doc.querySelector('title') || {}).textContent || '').trim();
    title = title.replace(/\s*[:\-|]\s*네이버\s*블로그\s*$/, '').replace(/\s*[:\-|]\s*Instagram.*$/i, '').trim();
    var caps = doc.querySelector('.Caption, .caption, article');
    var node = doc.querySelector('#postViewArea') || doc.querySelector('.se-main-container') || doc.querySelector('.post-view') || doc.querySelector('#content-area') || doc.querySelector('article') || doc.querySelector('main') || doc.body;
    var text = caps && caps.textContent.trim().length > 40 ? nodeText(caps) : nodeText(node);
    var imgs = $$('img', node).map(function (im) { return im.getAttribute('data-src') || im.getAttribute('src') || ''; });
    if (!imgs.length) imgs = $$('img', doc).map(function (im) { return im.getAttribute('data-src') || im.getAttribute('src') || ''; });
    var desc = meta('og:description') || meta('description') || '';
    if (desc.length > text.length) text = desc;
    return { title: title, text: text, images: imgs, note: srcUrl || '' };
  }

  function cleanBody(text) {
    var seen = {};
    var lines = String(text || '').split('\n').map(function (s) { return s.replace(/\s+/g, ' ').trim(); })
      .filter(function (l) {
        if (!l || l.length < 4) return false;
        if (/^https?:\/\//.test(l)) return false;
        if (/^(네이버|NAVER|블로그|카페|인스타그램|Instagram)$/i.test(l)) return false;
        if (/^(본문 바로가기|이웃추가|공감|댓글|공유|신고|스크랩|구독|팔로우|좋아요|더보기|로그인|회원가입)/.test(l) && l.length < 24) return false;
        if (seen[l]) return false;
        seen[l] = 1;
        return true;
      });
    var out = lines.join('\n');
    if (out.length > 9000) out = out.slice(0, 9000);
    return out;
  }

  function importImages(urls, max) {
    max = max || 8;
    var picked = [];
    for (var i = 0; i < urls.length && picked.length < max; i++) {
      var u = urls[i];
      if (!u || !/^https?:\/\//.test(u)) continue;
      if (/\.(gif|svg)(\?|$)/i.test(u)) continue;
      if (/spacer|blank\.|icon|logo|btn_|profile|emoticon|sticker|badge|sprite/i.test(u)) continue;
      var wm = u.match(/[?&]type=w(\d+)/);
      if (wm && Number(wm[1]) < 300) continue;
      if (picked.indexOf(u) < 0) picked.push(u);
    }
    if (!picked.length) return Promise.resolve(0);
    var ok = 0;
    return picked.reduce(function (chain, u, idx) {
      return chain.then(function () {
        if (state.photos.length >= MAX_PHOTOS) return;
        setExt('가져온 사진을 준비하는 중… (' + (idx + 1) + '/' + picked.length + ')', '', true);
        var prox = 'https://wsrv.nl/?url=' + enc(u) + '&w=1440&output=jpg&q=90&we';
        return withTimeout(fetch(prox, { mode: 'cors', credentials: 'omit' }), 18000)
          .then(function (r) { if (!r.ok) throw new Error('img ' + r.status); return r.blob(); })
          .then(function (b) {
            if (!b || b.size < 8000) throw new Error('small');
            return addBlobPhoto(b, 'blog-' + (idx + 1) + '.jpg', 'blog');
          })
          .then(function () { ok++; })
          .catch(function () { });
      });
    }, Promise.resolve()).then(function () { return ok; });
  }

  var PROXIES = [
    { name: 'r.jina.ai', md: true, url: function (u) { return 'https://r.jina.ai/' + u; } },
    { name: 'allorigins', md: false, url: function (u) { return 'https://api.allorigins.win/raw?url=' + enc(u); } },
    { name: 'codetabs', md: false, url: function (u) { return 'https://api.codetabs.com/v1/proxy?quest=' + u; } },
    { name: 'corsproxy.io', md: false, url: function (u) { return 'https://corsproxy.io/?url=' + enc(u); } }
  ];

  function extractFromUrl() {
    if (busy) return;
    var target = normalizeUrl($('#urlInput').value);
    if (!target.url) { toast('글 주소를 먼저 넣어 주세요.', true); $('#urlInput').focus(); return; }
    busy = true;
    var btn = $('#extractBtn');
    btn.disabled = true; btn.textContent = '가져오는 중…';
    var pName = { blog: '네이버 블로그', cafe: '네이버 카페', insta: '인스타그램' }[target.platform] || '글';

    function attempt(i) {
      if (i >= PROXIES.length) return Promise.resolve(null);
      var p = PROXIES[i];
      setExt(pName + ' 글을 읽는 중… <b>' + p.name + '</b> 경로로 시도합니다.', '', true);
      return fetchText(p.url(target.url), 17000).then(function (txt) {
        var r = p.md ? parseJina(txt, target.url) : parseHtml(txt, target.url);
        r.text = cleanBody(r.text);
        var junk = /(link to this photo or video may be broken|post may have been removed|페이지를 사용할 수 없|게시물이 삭제|Sorry, this page|CAPTCHA|로그인이 필요합니다|카페 이용약관|회원만 볼 수|접근이 제한)/i;
        if (junk.test(r.text) && r.text.length < 1500) throw new Error('차단된 페이지');
        if (/^(sign in|log in|로그인)\s*[-–|:]/i.test(r.title || '')) throw new Error('로그인 페이지');
        if (/(아이디 또는 전화번호|비밀번호 찾기|로그인 상태 유지|다른 방법으로 로그인|NAVER 로그인)/.test(r.text)) throw new Error('로그인 페이지');
        if (target.platform === 'cafe' && /카페\s*이용약관|로그인이 필요|회원만|접근이 제한/.test(r.text) && r.text.length < 600) {
          throw new Error('로그인 필요');
        }
        if (target.platform === 'insta' && r.images.length === 0 && r.text.length < 140) throw new Error('인스타 본문 없음');
        if (r.text.length < 80) throw new Error('본문이 비어 있음');
        return r;
      }).catch(function () { return attempt(i + 1); });
    }

    attempt(0).then(function (r) {
      if (!r) throw new Error('all-failed');
      lastExtract = r;
      if (r.title) { state.title = r.title; $('#titleInput').value = r.title; }
      state.body = r.text; $('#bodyInput').value = r.text; updateBodyCount();
      var n = Math.min(r.images.length, 8);
      setExt('본문을 가져왔습니다. 사진 ' + r.images.length + '장을 찾았습니다. 필요한 사진만 골라 담습니다…', 'ok', true);
      return importImages(r.images, n).then(function (ok) {
        var msg = '<b>' + (r.title || pName + ' 글') + '</b><br>본문 ' + r.text.length.toLocaleString() + '자 · 사진 ' + ok + '장을 담았습니다.';
        if (!ok) msg += '<br>사진을 자동으로 담지 못했습니다. 갤러리에서 직접 넣어 주세요 — 결과는 같습니다.';
        msg += '<br><span style="opacity:.75">사진은 직접 올린 것으로 바꾸거나 지울 수 있습니다.</span>';
        setExt(msg, 'ok');
        renderPhotos();
      });
    }).catch(function (err) {
      var extra = '';
      if (target.platform === 'insta') extra = '인스타그램은 로그인 없이는 대부분 막힙니다. 글은 캡션을 복사해 붙이고, 사진은 저장해서 직접 넣어 주세요.';
      else if (target.platform === 'cafe') extra = '네이버 카페는 회원 공개 글도 로그인 벽에 막히는 경우가 많습니다. 본문을 복사해 붙이고 사진은 직접 넣어 주세요.';
      else extra = '주소가 맞는지 확인하거나, 본문을 복사해 붙여넣고 사진을 직접 넣어 주세요.';
      setExt('<b>자동으로 가져오지 못했습니다.</b><br>' + extra + ' 글과 사진을 직접 넣으면 똑같이 만들 수 있습니다.', 'err');
      toast('자동 읽기가 막혔습니다. 붙여넣기 + 사진 직접 넣기로 진행하세요.', true);
    }).then(function () {
      busy = false; btn.disabled = false; btn.textContent = '가져오기';
    });
  }

  /* ---------------- photos ---------------- */
  function loadImage(url) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = reject;
      im.decoding = 'async';
      im.src = url;
    });
  }

  function addBlobPhoto(blob, name, kind) {
    var url = URL.createObjectURL(blob);
    return loadImage(url).then(function (im) {
      if (state.photos.length >= MAX_PHOTOS) { URL.revokeObjectURL(url); return null; }
      var p = { id: ++photoSeq, name: name || 'photo.jpg', url: url, img: im, kind: kind || 'upload' };
      state.photos.push(p);
      return p;
    }).catch(function () { URL.revokeObjectURL(url); return null; });
  }

  function addFiles(files) {
    var list = Array.prototype.slice.call(files || []).filter(function (f) {
      return /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);
    });
    if (!list.length) { toast('이미지 파일만 넣을 수 있어요.', true); return; }
    var onlyPlaceholders = state.photos.length > 0 && state.photos.every(function (p) { return p.kind === 'placeholder'; });
    if (onlyPlaceholders) {
      state.photos.forEach(function (p) { URL.revokeObjectURL(p.url); });
      state.photos = [];
    }
    var room = MAX_PHOTOS - state.photos.length;
    if (room <= 0) { toast('사진은 ' + MAX_PHOTOS + '장까지입니다.', true); return; }
    if (list.length > room) { toast('사진은 ' + MAX_PHOTOS + '장까지라 ' + room + '장만 담았습니다.'); list = list.slice(0, room); }
    setExt('사진을 불러오는 중…', '', true);
    list.reduce(function (chain, f) {
      return chain.then(function () { return addBlobPhoto(f, f.name, 'upload'); });
    }, Promise.resolve()).then(function () {
      renderPhotos();
      $('#extStatus').className = 'ext-status';
      toast('사진 ' + list.length + '장을 담았습니다.');
    });
  }

  function renderPhotos() {
    var grid = $('#photoGrid');
    var frag = document.createDocumentFragment();
    state.photos.forEach(function (p, i) {
      var fig = document.createElement('figure');
      fig.className = 'ph';
      fig.dataset.id = p.id;
      fig.draggable = true;
      fig.innerHTML = '<img alt="사진 ' + (i + 1) + '" src="' + p.url + '">' +
        '<span class="num">' + (i + 1) + '</span>' +
        '<span class="src">' + (p.kind === 'demo' ? '예시' : p.kind === 'blog' ? '글에서' : p.kind === 'placeholder' ? '임시' : '직접') + '</span>' +
        '<button type="button" class="del" data-act="del" aria-label="빼기" title="빼기">✕</button>' +
        '<div class="ph-acts">' +
        '<button type="button" data-act="left" aria-label="앞으로 옮기기" title="앞으로">◀</button>' +
        '<button type="button" data-act="right" aria-label="뒤로 옮기기" title="뒤로">▶</button>' +
        '</div>';
      frag.appendChild(fig);
    });
    grid.innerHTML = '';
    grid.appendChild(frag);
    var n = state.photos.length;
    $('#photoCount').innerHTML = '<b>' + n + '</b> / ' + MAX_PHOTOS + '장 · ' + (n >= 4 && n <= 10 ? '좋아요' : n === 0 ? '4~10장 권장' : n < 4 ? (4 - n) + '장 더 권장' : '10장 이하 권장');
    $('#photosBox').classList.toggle('has', n > 0);
    if (state.step === 3) draw(0);
  }

  function movePhoto(id, delta) {
    var i = state.photos.findIndex(function (p) { return String(p.id) === String(id); });
    if (i < 0) return;
    var j = clamp(i + delta, 0, state.photos.length - 1);
    if (i === j) return;
    var tmp = state.photos[i]; state.photos[i] = state.photos[j]; state.photos[j] = tmp;
    renderPhotos();
    if (state.step === 3) { syncScenePhotos(); draw(0); }
  }
  function removePhoto(id) {
    var i = state.photos.findIndex(function (p) { return String(p.id) === String(id); });
    if (i < 0) return;
    URL.revokeObjectURL(state.photos[i].url);
    state.photos.splice(i, 1);
    renderPhotos();
    if (state.step === 3) { draw(0); updateMetaLine(); }
  }
  function reorderPhoto(fromId, toId) {
    var a = state.photos.findIndex(function (p) { return String(p.id) === String(fromId); });
    var b = state.photos.findIndex(function (p) { return String(p.id) === String(toId); });
    if (a < 0 || b < 0 || a === b) return;
    var moved = state.photos.splice(a, 1)[0];
    state.photos.splice(b, 0, moved);
    renderPhotos();
  }

  /* ---------------- demo ---------------- */
  var DEMOS = {
    jeju: {
      platform: 'blog',
      title: '제주 2박 3일, 서쪽 코스로 다녀왔습니다',
      body: '제주 2박 3일, 서쪽 코스로 다녀왔습니다\n공항에서 렌터카를 빌리고 바로 협재로 향했습니다. 첫날은 이동만 해도 하루가 다 갑니다.\n숙소는 한림 근처 바다가 보이는 펜션을 잡았습니다. 2박에 18만 원이었고 주차가 편했습니다.\n둘째 날은 협재해수욕장, 금능해수욕장, 수월봉 순서로 돌았습니다. 오전 9시 전에 가면 주차가 쉽습니다.\n점심은 한림의 고기국수집에서 먹었습니다. 한 그릇에 9,000원이고, 11시 30분 전에 들어가야 줄이 짧습니다.\n오후에는 애월 카페거리에서 커피를 마시고 새별오름에서 노을을 봤습니다. 바람이 강해서 겉옷이 꼭 필요합니다.\n셋째 날은 오전에 동문시장에서 간식을 사고 공항으로 갔습니다. 렌터카 반납은 출발 2시간 전이 안전합니다.\n정리하면 서쪽은 하루에 세 곳이 적당합니다. 이동 시간을 넉넉히 잡고 점심은 11시 30분 전에 드세요.\n',
      palette: ['#0f5c6b', '#f2a65a', '#0a2a3a'],
      labels: ['협재 바다', '한림 숙소', '수월봉', '고기국수', '새별오름', '동문시장']
    },
    cafe: {
      platform: 'insta',
      title: '주말에 다녀온 동네 카페, 이 메뉴는 꼭 드세요',
      body: '주말에 다녀온 동네 카페, 이 메뉴는 꼭 드세요\n성수 골목 안쪽에 있는 작은 카페입니다. 12시 전에 가면 창가 자리를 잡을 수 있습니다.\n대표 메뉴는 소금 크림 라떼 6,500원입니다. 크림이 진해서 시럽을 빼도 충분히 달았습니다.\n디저트는 레몬 파운드케이크 5,800원이 가장 잘 어울렸습니다. 산미가 있어 커피와 균형이 좋습니다.\n자리는 12석 정도로 좁고 콘센트는 창가 두 자리에만 있습니다. 노트북 작업은 짧게 하는 걸 추천합니다.\n주차는 건물 뒤에 3대만 가능해서 대중교통을 권합니다. 2호선에서 도보 7분이면 충분합니다.\n주말 오후 2시부터는 대기가 30분 이상입니다. 오전이나 평일 오후 4시 이후가 여유롭습니다.\n',
      palette: ['#6b4a35', '#f0dcc2', '#241812'],
      labels: ['성수 골목', '소금 크림 라떼', '레몬 케이크', '창가 자리', '카페 입구', '주말 오후']
    }
  };

  function makeDemoPhoto(palette, seed, label) {
    var W = 900, H = 1200;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, W * .6, H);
    g.addColorStop(0, palette[0]); g.addColorStop(.55, palette[1]); g.addColorStop(1, palette[2]);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    var rnd = (function (s) { return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; })(seed * 7919 + 13);
    for (var i = 0; i < 14; i++) {
      var r = 60 + rnd() * 300;
      x.beginPath();
      x.fillStyle = 'rgba(' + (200 + Math.floor(rnd() * 55)) + ',' + (190 + Math.floor(rnd() * 60)) + ',' + (160 + Math.floor(rnd() * 80)) + ',' + (0.05 + rnd() * 0.14).toFixed(2) + ')';
      x.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); x.fill();
    }
    var vg = x.createRadialGradient(W / 2, H * .45, H * .15, W / 2, H * .5, H * .78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.38)');
    x.fillStyle = vg; x.fillRect(0, 0, W, H);
    return new Promise(function (resolve) {
      c.toBlob(function (b) { resolve(b); }, 'image/jpeg', 0.9);
    });
  }

  function applyDemo(id) {
    var d = DEMOS[id];
    if (!d) return;
    setPlatform(d.platform === 'insta' ? 'insta' : 'blog');
    state.title = d.title; $('#titleInput').value = d.title;
    state.body = d.body; $('#bodyInput').value = d.body; updateBodyCount();
    state.photos.forEach(function (p) { URL.revokeObjectURL(p.url); });
    state.photos = [];
    renderPhotos();
    setExt('예시 글과 예시 사진을 준비하고 있습니다…', '', true);
    var chain = Promise.resolve();
    for (var i = 0; i < 6; i++) {
      (function (i) {
        chain = chain.then(function () {
          return makeDemoPhoto(d.palette, i + 1, d.labels[i]).then(function (b) {
            return addBlobPhoto(b, 'demo-' + (i + 1) + '.jpg', 'demo');
          });
        });
      })(i);
    }
    chain.then(function () {
      renderPhotos();
      setExt('<b>예시를 불러왔습니다.</b> 사진 6장과 글이 준비됐습니다. 바로 <b>다음: 대본 만들기</b>를 눌러 보세요.<br><span style="opacity:.75">예시 사진은 저작권 걱정 없는 합성 이미지입니다.</span>', 'ok');
      toast('예시 준비 완료 — 사진 6장, 글 1편');
    });
  }

  /* ---------------- keyword placeholder photos ---------------- */
  var KW_PALETTES = [
    ['#22355c', '#5b7fb8', '#0d1426'],
    ['#5c2a3f', '#c86a7c', '#1c0d14'],
    ['#1f4d46', '#6aa89b', '#081c19'],
    ['#4a3a6b', '#9a86c9', '#150f26'],
    ['#6b4a2a', '#d6a56a', '#241408'],
    ['#2c3e50', '#7fa8c3', '#0b1420']
  ];
  function makeKeywordPhoto(kw, idx) {
    var W = 900, H = 1200;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d');
    var pal = KW_PALETTES[idx % KW_PALETTES.length];
    var g = x.createLinearGradient(0, 0, W * 0.7, H);
    g.addColorStop(0, pal[0]); g.addColorStop(0.6, pal[1]); g.addColorStop(1, pal[2]);
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save();
    x.globalAlpha = 0.16; x.fillStyle = '#ffffff';
    x.beginPath(); x.arc(W * 0.82, H * 0.16, 190, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(W * 0.12, H * 0.78, 260, 0, Math.PI * 2); x.fill();
    x.restore();
    x.fillStyle = 'rgba(255,255,255,.92)';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    var size = kw.length > 18 ? 62 : kw.length > 10 ? 78 : 96;
    x.font = '850 ' + size + 'px ' + FONT;
    var tokens = String(kw).split(/\s+/).filter(Boolean);
    var lines = [], cur = '';
    tokens.forEach(function (tk) {
      var test = cur ? cur + ' ' + tk : tk;
      if (x.measureText(test).width > W - 160 && cur) { lines.push(cur); cur = tk; }
      else cur = test;
    });
    if (cur) lines.push(cur);
    while (lines.length > 3) { size -= 10; x.font = '850 ' + size + 'px ' + FONT; lines = [lines[0], lines.slice(1).join(' ')]; }
    var lh = Math.round(size * 1.24);
    var top = H / 2 - (lines.length - 1) * lh / 2 - 30;
    lines.forEach(function (l, i) { x.fillText(l, W / 2, top + i * lh); });
    x.font = '700 26px ' + FONT;
    x.fillStyle = 'rgba(255,255,255,.66)';
    x.fillText('임시 배경 · 사진을 올리면 바뀝니다', W / 2, H - 110);
    return new Promise(function (resolve) {
      c.toBlob(function (b) { resolve(b); }, 'image/jpeg', 0.9);
    });
  }
  function ensureKeywordPhotos(kw) {
    if (state.photos.length) return;
    var chain = Promise.resolve();
    for (var i = 0; i < 6; i++) {
      (function (i) {
        chain = chain.then(function () {
          return makeKeywordPhoto(kw, i).then(function (b) {
            return addBlobPhoto(b, 'keyword-' + (i + 1) + '.jpg', 'placeholder');
          });
        });
      })(i);
    }
    chain.then(function () {
      renderPhotos();
      if (state.step === 2) renderScenes();
      setExt('<b>임시 배경 6장을 넣었습니다.</b><br>사진을 직접 올리면 임시 배경은 자동으로 빠집니다. 대본은 그대로 씁니다.', 'ok');
      toast('사진이 없어 임시 배경 6장으로 먼저 보여 드립니다.');
    });
  }

  /* ---------------- script generation ---------------- */
  function splitSentences(text) {
    var out = [];
    String(text || '').split(/\n+/).forEach(function (line) {
      line = line.replace(/\s+/g, ' ').trim();
      if (!line) return;
      var cur = '';
      for (var i = 0; i < line.length; i++) {
        cur += line[i];
        if ('.!?。？！'.indexOf(line[i]) >= 0) {
          if (cur.trim().length > 3) out.push(cur.trim());
          cur = '';
        }
      }
      if (cur.trim().length > 3) out.push(cur.trim());
    });
    return out.filter(function (s) {
      if (s.length < 8 || s.length > 110) return false;
      if (/^#|^▶|^※/.test(s)) return false;
      if (/^(저도|제가|저는)\s/.test(s) && s.length < 14) return false;
      return true;
    });
  }

  var EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}]/gu;
  function plain(s) {
    return String(s || '')
      .replace(/#[^\s#]+/g, ' ')
      .replace(EMOJI, ' ')
      .replace(/[「」『』<>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function shorten(s, max) {
    s = plain(s);
    if (s.length <= max) return s;
    var cut = s.slice(0, max);
    var sp = cut.lastIndexOf(' ');
    if (sp > max * 0.55) cut = cut.slice(0, sp);
    return cut.replace(/[,.·]$/, '') + '…';
  }

  function rankSentences(sents, need) {
    var scored = sents.map(function (s, i) {
      var v = 0;
      if (/\d/.test(s)) v += 3;
      if (/(원|분|시간|시|개|장|곳|명|km|kg|%|박|일차)/.test(s)) v += 2;
      if (/(추천|주의|팁|중요|필수|결론|정리|방법|순서|비법|포인트)/.test(s)) v += 2;
      if (s.length >= 18 && s.length <= 72) v += 2;
      if (s.length < 12) v -= 3;
      if (/(랑|하고|이고|이며|지만|는데|해서|으로|에서|부터|까지|보다|처럼|라고|다고|면서|거나|든지|면|서|고|며|데|에|은|는|를|가|이|의|와|과|로|만|도|래|려고|려면|니까)$/.test(s.replace(/[.!?。？！]$/, ''))) v -= 4;
      if (/(다|요|니다|습니다|합니다|해요|예요|이에요|죠|네요|군요|음|함)[.!?。？！]?$/.test(s)) v += 3;
      if (i < 3) v += 2;
      if (i === 0) v += 1;
      return { s: s, i: i, v: v };
    });
    scored.sort(function (a, b) { return b.v - a.v; });
    var pick = scored.slice(0, need).sort(function (a, b) { return a.i - b.i; }).map(function (o) { return o.s; });
    return pick;
  }

  function hookLines(title, body) {
    var t = (title || '') + ' ' + (body || '');
    if (/여행|제주|부산|강릉|숙소|호텔|펜션|코스|일정/.test(t)) return ['이 코스, 모르고 가면 하루를 버립니다', '3분이면 일정이 정리됩니다'];
    if (/카페|맛집|메뉴|디저트|커피|베이커리|식당/.test(t)) return ['여기, 줄 서기 전에 꼭 보세요', '메뉴 고민 끝내는 방법'];
    if (/요리|레시피|김치|반찬|베이킹| recipe/i.test(t)) return ['이 순서만 지키면 실패하지 않습니다', '초보도 오늘 바로 됩니다'];
    if (/육아|아이|아기|놀이|숲|체험/.test(t)) return ['아이랑 주말, 이거 하나로 해결됩니다', '준비물은 두 개면 충분합니다'];
    if (/집|인테리어|정리|청소|살림/.test(t)) return ['이거 하나 바꿨더니 집이 달라졌습니다', '10분이면 끝나는 방법'];
    if (/운동|다이어트|건강|병원/.test(t)) return ['처음 시작할 때 이걸 놓쳤습니다', '한 달 뒤 달라지는 방법'];
    return ['처음엔 저도 반신반의했습니다', '끝까지 보면 이유를 알게 됩니다'];
  }

  function buildScenes(style, title, body, photoCount) {
    var sents = splitSentences(body);
    var n = clamp(photoCount || 6, 3, 10);
    var ttl = shorten(title || (sents[0] || '오늘의 이야기'), 40);
    var scenes = [];
    var need = Math.max(1, n - 2);
    var picks = rankSentences(sents, need);
    if (style === 'hook') {
      var h = hookLines(title, body);
      scenes.push(h[0]);
      scenes.push(h[1]);
      picks.slice(0, Math.max(1, n - 3)).forEach(function (s) { scenes.push(shorten(s, 46)); });
      scenes.push('필요할 때 다시 보려고 저장해 두세요');
    } else if (style === 'detail') {
      scenes.push(ttl);
      rankSentences(sents, n - 2).forEach(function (s) { scenes.push(shorten(s, 52)); });
      scenes.push('끝까지 봐주셔서 고맙습니다');
    } else {
      scenes.push(ttl);
      picks.forEach(function (s) { scenes.push(shorten(s, 46)); });
      scenes.push('저장해 두고 필요할 때 다시 보세요');
    }
    scenes = scenes.slice(0, Math.max(3, n));
    while (scenes.length < 3) scenes.push(shorten(sents[scenes.length] || ttl, 40));
    return scenes.map(function (text) {
      return { text: text, dur: durationFor(text, style) };
    });
  }

  function durationFor(text, style) {
    var base = 2.2 + Math.min(3.4, plain(text).length * 0.052);
    if (style === 'hook') base -= 0.2;
    if (style === 'detail') base += 0.25;
    return Math.round(clamp(base, 2.4, 7) * 10) / 10;
  }

  /* ---------------- keyword · photo storyboard ---------------- */
  var KW_CATS = [
    { id: 'cafe', label: '카페', re: /카페|커피|브런치|디저트|베이커리|라떼|케이크|빵/ },
    { id: 'food', label: '맛집', re: /맛집|식당|고기|국수|술집|포차|한식|일식|양식|분식|점심|저녁/ },
    { id: 'travel', label: '여행', re: /여행|제주|부산|강릉|속초|양양|경주|전주|여수|숙소|호텔|펜션|코스|박\s*\d+\s*일|당일치기|드라이브/ },
    { id: 'money', label: '지원금', re: /지원금|보조금|앱테크|부업|재테크|월급|적금|청약|수당|환급/ },
    { id: 'kids', label: '아이와', re: /아이|육아|숲|체험|놀이|유아|초등|가족|키즈/ },
    { id: 'home', label: '집', re: /인테리어|정리|살림|청소|가구|이사|집/ },
    { id: 'beauty', label: '뷰티', re: /화장품|뷰티|피부|메이크업|헤어/ },
    { id: 'health', label: '건강', re: /운동|다이어트|건강|병원|영양|산책/ },
    { id: 'study', label: '공부', re: /공부|시험|자격증|강의|책|독서/ }
  ];
  var KW_REGIONS = ['강남', '서초', '홍대', '연남', '성수', '마포', '합정', '종로', '이태원', '잠실', '판교', '분당', '수원', '인천', '제주', '부산', '강릉', '속초', '양양', '경주', '전주', '여수', '대구', '대전', '광주'];

  function kwInfo(keyword) {
    var k = String(keyword || '').replace(/\s+/g, ' ').trim();
    var cat = null;
    for (var i = 0; i < KW_CATS.length; i++) { if (KW_CATS[i].re.test(k)) { cat = KW_CATS[i]; break; } }
    var region = '';
    for (var j = 0; j < KW_REGIONS.length; j++) { if (k.indexOf(KW_REGIONS[j]) >= 0) { region = KW_REGIONS[j]; break; } }
    return { k: k, cat: cat ? cat.id : 'general', label: cat ? cat.label : '곳', region: region };
  }

  var KW_BODY = {
    summary: {
      cafe: [
        ['위치와 영업시간을 먼저 확인하세요', '위치와 영업시간을 먼저 확인해 두세요. 헛걸음하는 경우가 많습니다.'],
        ['대표 메뉴 하나만 정하면 됩니다', '메뉴가 많아도 대표 메뉴 하나만 정하면 고민이 줄어듭니다.'],
        ['가격은 방문 전에 메뉴판으로 보세요', '가격은 방문 전에 메뉴판이나 예약 화면에서 확인하는 게 정확합니다.'],
        ['주차와 대기 시간을 함께 보세요', '주차가 되는지, 대기 시간이 얼마인지도 같이 확인해 두세요.'],
        ['자리는 시간대에 따라 다릅니다', '창가 자리나 조용한 자리는 시간대에 따라 달라집니다.'],
        ['주말엔 조금 이른 시간이 좋습니다', '주말에는 조금 이른 시간에 움직이면 여유가 있습니다.']
      ],
      travel: [
        ['이동 순서부터 정리했습니다', '이동 순서부터 정리했습니다. 하루에 세 곳이면 충분합니다.'],
        ['숙소는 동선 안쪽이 편합니다', '숙소는 하루 동선 안쪽에 잡으면 이동 시간이 줄어듭니다.'],
        ['첫날은 이동만으로 반나절입니다', '첫날은 이동만으로 반나절이 지나갑니다. 일정을 적게 잡으세요.'],
        ['점심은 조금 이르게 움직이세요', '점심은 조금 이르게 움직이면 줄을 덜 서게 됩니다.'],
        ['예약과 주차는 미리 확인하세요', '예약과 주차 가능 여부는 출발 전에 확인해 두세요.'],
        ['돌아오는 날은 여유 있게 잡으세요', '돌아오는 날은 출발 두 시간 전에 도착하도록 잡으세요.']
      ],
      money: [
        ['신청 조건부터 확인하세요', '신청 조건부터 확인하세요. 나이와 소득 기준이 함께 걸립니다.'],
        ['기간이 지나면 못 받는 경우가 많습니다', '신청 기간이 지나면 받지 못하는 경우가 많습니다.'],
        ['준비 서류를 미리 챙기세요', '신청 전에 준비 서류를 미리 챙겨 두면 한 번에 끝납니다.'],
        ['한 번에 다 받는 건 아닙니다', '한 번에 전액이 들어오는 건 아닐 수 있습니다.'],
        ['중복으로 받을 수 있는지 보세요', '다른 지원과 중복으로 받을 수 있는지도 확인하세요.'],
        ['공식 안내를 마지막으로 보세요', '마지막으로 공식 안내문에서 조건을 다시 확인하세요.']
      ],
      kids: [
        ['준비물은 몇 개면 충분합니다', '준비물은 몇 개면 충분합니다. 많으면 오히려 짐이 됩니다.'],
        ['아이 옷은 더러워질 것을 기준으로', '아이 옷은 더러워질 것을 기준으로 여벌을 챙기세요.'],
        ['화장실과 쉴 곳을 먼저 보세요', '도착하면 화장실과 쉴 곳 위치부터 확인하세요.'],
        ['시간은 짧게 잡으세요', '아이 체험은 짧게 잡는 편이 집중도가 높습니다.'],
        ['사진은 중간에 한 번만', '사진은 중간에 한 번만 찍어도 충분합니다.'],
        ['돌아오는 길에 간식을 챙기세요', '돌아오는 길에 간식을 챙기면 마무리가 편합니다.']
      ],
      general: [
        ['먼저 확인할 것부터 정리했습니다', '먼저 확인할 것부터 순서대로 정리했습니다.'],
        ['핵심만 짧게 보세요', '핵심만 짧게 보세요. 나머지는 필요할 때 찾으면 됩니다.'],
        ['놓치기 쉬운 부분을 짚었습니다', '놓치기 쉬운 부분을 따로 짚었습니다.'],
        ['순서대로 보면 이해가 됩니다', '순서대로 보면 이해가 빠릅니다.'],
        ['내 상황에 맞는지 한 번 더 보세요', '내 상황에 맞는지 한 번 더 확인하세요.'],
        ['모르면 공식 안내를 확인하세요', '정확한 내용은 공식 안내에서 확인하는 게 안전합니다.']
      ]
    },
    hook: {
      cafe: [
        ['첫째, 위치와 영업시간입니다', '첫째, 위치와 영업시간입니다. 출발 전에 지도와 함께 확인하세요.'],
        ['둘째, 대표 메뉴와 가격입니다', '둘째, 대표 메뉴와 가격입니다. 메뉴판에서 먼저 보세요.'],
        ['셋째, 사람이 몰리는 때입니다', '셋째, 사람이 몰리는 때입니다. 그 시간만 피하면 됩니다.'],
        ['이 셋만 피하면 됩니다', '이 셋만 피하면 기다림 없이 즐길 수 있습니다.']
      ],
      travel: [
        ['첫째, 이동 순서입니다', '첫째, 이동 순서입니다. 하루에 세 곳이면 충분합니다.'],
        ['둘째, 숙소 위치입니다', '둘째, 숙소 위치입니다. 동선 안쪽에 잡으세요.'],
        ['셋째, 예약과 주차입니다', '셋째, 예약과 주차입니다. 출발 전에 확인하세요.'],
        ['이 셋만 챙기면 됩니다', '이 셋만 챙기면 나머지는 가서 정해도 됩니다.']
      ],
      money: [
        ['첫째, 나이와 소득 기준입니다', '첫째, 나이와 소득 기준입니다. 여기서 많이 갈립니다.'],
        ['둘째, 신청 기간입니다', '둘째, 신청 기간입니다. 지나면 못 받습니다.'],
        ['셋째, 준비 서류입니다', '셋째, 준비 서류입니다. 미리 챙기면 한 번에 끝납니다.'],
        ['이 셋만 보면 됩니다', '이 셋만 보면 신청할 수 있는지 바로 알 수 있습니다.']
      ],
      kids: [
        ['첫째, 준비물입니다', '첫째, 준비물입니다. 몇 개면 충분합니다.'],
        ['둘째, 화장실과 쉴 곳입니다', '둘째, 화장실과 쉴 곳입니다. 도착하면 먼저 보세요.'],
        ['셋째, 시간대입니다', '셋째, 시간대입니다. 아이 컨디션 좋은 때가 좋습니다.'],
        ['이 셋만 챙기면 됩니다', '이 셋만 챙기면 나머지는 가서 해결됩니다.']
      ],
      general: [
        ['첫째, 먼저 확인할 것', '첫째, 먼저 확인할 것입니다. 이걸 놓치면 다시 해야 합니다.'],
        ['둘째, 놓치기 쉬운 것', '둘째, 놓치기 쉬운 것입니다. 대부분 여기서 걸립니다.'],
        ['셋째, 내 상황에 맞는지', '셋째, 내 상황에 맞는지입니다. 남에게 맞는 게 나에게도 맞지는 않습니다.'],
        ['이 셋만 보면 됩니다', '이 셋만 보면 판단이 빨라집니다.']
      ]
    },
    detail: {
      cafe: [
        ['처음엔 메뉴가 많아 보입니다', '처음엔 메뉴가 많아 보입니다. 사실 고를 건 몇 개 없습니다.'],
        ['하나씩 보면 어렵지 않습니다', '하나씩 보면 어렵지 않습니다.'],
        ['먼저 대표 메뉴를 정합니다', '먼저 대표 메뉴를 정합니다. 실패가 적습니다.'],
        ['다음은 가는 시간입니다', '다음은 가는 시간입니다. 사람이 적을 때가 좋습니다.'],
        ['마지막은 자리입니다', '마지막은 자리입니다. 창가나 안쪽을 미리 생각해 두세요.'],
        ['이 순서면 충분합니다', '이 순서면 충분합니다. 나머지는 가서 즐기면 됩니다.']
      ],
      travel: [
        ['처음엔 볼 게 많아 보입니다', '처음엔 볼 게 많아 보입니다. 다 돌 필요는 없습니다.'],
        ['하나씩 줄이면 됩니다', '하나씩 줄이면 하루가 편해집니다.'],
        ['먼저 이동 순서를 정합니다', '먼저 이동 순서를 정합니다. 왕복을 줄이는 게 핵심입니다.'],
        ['다음은 숙소 위치입니다', '다음은 숙소 위치입니다. 동선 안쪽이 편합니다.'],
        ['마지막은 예약입니다', '마지막은 예약입니다. 미리 하면 기다리지 않습니다.'],
        ['이 순서면 충분합니다', '이 순서면 충분합니다. 나머지는 현지에서 정하세요.']
      ],
      money: [
        ['처음엔 조건이 복잡해 보입니다', '처음엔 조건이 복잡해 보입니다. 나눠 보면 간단합니다.'],
        ['하나씩 보면 어렵지 않습니다', '하나씩 보면 어렵지 않습니다.'],
        ['먼저 나이와 소득 기준', '먼저 나이와 소득 기준을 봅니다.'],
        ['다음은 신청 기간', '다음은 신청 기간입니다. 달력에 표시해 두세요.'],
        ['마지막은 준비 서류', '마지막은 준비 서류입니다. 미리 발급받아 두세요.'],
        ['순서대로 하면 금방 끝납니다', '순서대로 하면 금방 끝납니다.']
      ],
      kids: [
        ['처음엔 준비물이 많아 보입니다', '처음엔 준비물이 많아 보입니다. 정말 필요한 건 몇 개입니다.'],
        ['먼저 갈 곳과 시간', '먼저 갈 곳과 시간을 정합니다.'],
        ['다음은 준비물', '다음은 준비물입니다. 여벌옷과 물이면 충분합니다.'],
        ['마지막은 간식', '마지막은 간식입니다. 돌아오는 길에 도움이 됩니다.'],
        ['이 순서면 충분합니다', '이 순서면 충분합니다.']
      ],
      general: [
        ['처음엔 복잡해 보입니다', '처음엔 복잡해 보입니다. 나눠 보면 간단합니다.'],
        ['하나씩 보면 어렵지 않습니다', '하나씩 보면 어렵지 않습니다.'],
        ['먼저 확인할 것부터', '먼저 확인할 것부터 봅니다. 이게 제일 중요합니다.'],
        ['다음은 놓치기 쉬운 것', '다음은 놓치기 쉬운 것입니다.'],
        ['마지막은 내 상황', '마지막은 내 상황에 맞는지입니다.'],
        ['순서대로 하면 금방 끝납니다', '순서대로 하면 금방 끝납니다.']
      ]
    }
  };

  function kwIntro(style, info) {
    var topic = shorten(info.k, 26);
    if (style === 'hook') {
      if (info.cat === 'money') return '이 지원금, 조건 모르면 못 받습니다';
      if (info.cat === 'kids') return '아이랑 여기, 준비 없이 가면 힘듭니다';
      if (info.cat === 'travel') return '이 코스, 순서 모르면 하루 버립니다';
      if (info.cat === 'cafe' || info.cat === 'food') return '여기, 모르고 가면 시간 버립니다';
      return '이거, 대부분 놓치고 시작합니다';
    }
    if (style === 'detail') return shorten(topic + ', 하나씩 풀어봤습니다', 40);
    return shorten(topic + ', 핵심만 정리했습니다', 40);
  }
  function kwOutro(style, info) {
    if (style === 'hook') return '저장해 두고 가기 전에 한 번 더 보세요';
    if (style === 'detail') return info.cat === 'money' ? '다음에 신청할 때 이 순서대로 해보세요' : '다음에 갈 때 이 순서대로 해보세요';
    return '필요할 때 다시 보려고 저장해 두세요';
  }

  function pairScenes(pairs, style) {
    return pairs.map(function (p) {
      var text = shorten(p[0], 46);
      var narr = String(p[1] || '').trim();
      if (narr.length > 120) narr = narr.slice(0, 120);
      return { text: text, narration: narr, dur: durationFor(text, style) };
    });
  }

  function buildKeywordScenes(style, keyword, photoCount, title) {
    var info = kwInfo(keyword);
    var table = KW_BODY[style] || KW_BODY.summary;
    var body = table[info.cat] || table.general;
    var n = clamp(photoCount || 6, 4, 8);
    var need = Math.max(1, n - 2);
    var pairs = [[title ? shorten(title, 40) : kwIntro(style, info), '']];
    for (var i = 0; i < need; i++) pairs.push(body[i % body.length]);
    pairs.push([kwOutro(style, info), '']);
    return pairScenes(pairs, style);
  }

  var PHOTO_INTRO = {
    summary: '사진으로 남긴 오늘의 기록',
    hook: '이 사진들, 그냥 넘기면 아깝습니다',
    detail: '사진으로 남긴 하루를 순서대로'
  };
  var PHOTO_OUTRO = {
    summary: '사진으로 남긴 하루, 저장해 두세요',
    hook: '저장해 두고 다시 보세요',
    detail: '다음에도 이렇게 남겨 보세요'
  };
  var PHOTO_BODY = {
    summary: ['가장 먼저 눈에 들어온 장면', '잠시 멈춰 바라본 순간', '지나치기 쉬운 디테일', '분위기가 바뀌는 지점', '가까이서 담은 한 컷', '멀리서 본 전체 모습', '다시 보고 싶은 장면', '마지막으로 남긴 한 장'],
    hook: ['첫 장면부터 보세요', '두 번째, 여기입니다', '이건 그냥 지나치면 아깝습니다', '여기서 분위기가 바뀝니다', '가까이 보면 더 다릅니다', '이게 이날의 핵심입니다', '여기서 한 번 더', '마지막 한 장까지 보세요'],
    detail: ['첫 번째로 담은 장면', '조금 더 가까이', '발밑에서 눈에 들어온 것', '잠시 서 있던 자리', '멀리서 한 컷', '뒤돌아보며 한 장', '빛이 바뀌는 순간', '마지막으로 남긴 한 장']
  };

  function buildPhotoScenes(style, count, title) {
    var n = clamp(count || 6, 3, 10);
    var body = PHOTO_BODY[style] || PHOTO_BODY.summary;
    var pairs = [[title ? shorten(title, 40) : PHOTO_INTRO[style], '']];
    for (var i = 0; i < n - 2; i++) pairs.push([body[i % body.length], '']);
    pairs.push([PHOTO_OUTRO[style], '']);
    return pairScenes(pairs, style);
  }

  function sceneSource() {
    if (state.photoOnly && state.photos.length) return 'photo';
    if (state.platform === 'keyword' && (state.keyword || '').trim()) return 'keyword';
    if ((state.body || '').trim() || (state.title || '').trim()) return 'text';
    if (state.photos.length) return 'photo';
    return 'none';
  }

  function rebuildScenes() {
    var src = sceneSource();
    var photos = state.photos.length;
    if (src === 'keyword') state.scenes = buildKeywordScenes(state.style, state.keyword, photos || 6, (state.title || '').trim());
    else if (src === 'text') state.scenes = buildScenes(state.style, state.title || $('#titleInput').value, state.body || $('#bodyInput').value, photos);
    else if (src === 'photo') state.scenes = buildPhotoScenes(state.style, photos, (state.title || '').trim());
    else state.scenes = [];
    state.voices = [];
    state.ttsOn = false;
    state.sceneKey = sourceKey();
    renderScenes();
    renderCompare();
  }

  function renderScenes() {
    var list = $('#sceneList');
    var frag = document.createDocumentFragment();
    var photoCount = state.photos.length;
    state.scenes.forEach(function (sc, i) {
      var ph = photoCount ? state.photos[i % photoCount] : null;
      var row = document.createElement('div');
      row.className = 'scene';
      row.dataset.i = i;
      row.innerHTML =
        (ph
          ? '<div class="thumb"><img alt="장면 ' + (i + 1) + ' 사진" src="' + ph.url + '"><span>' + (i + 1) + '</span></div>'
          : '<div class="thumb ph-empty"><span>' + (i + 1) + '</span><b>사진<br>넣기</b></div>') +
        '<div><textarea class="cap" maxlength="120" aria-label="장면 ' + (i + 1) + ' 자막" placeholder="화면에 크게 나올 자막">' + escapeHtml(sc.text) + '</textarea>' +
        '<div class="narr-label">대본 <span style="font-weight:600;color:#a0a8bd">(음성으로 읽을 문장 · 비우면 자막을 읽습니다)</span></div>' +
        '<textarea class="narr" maxlength="200" aria-label="장면 ' + (i + 1) + ' 대본" placeholder="비우면 자막을 그대로 읽습니다">' + escapeHtml(sc.narration || '') + '</textarea>' +
        '<div class="meta"><span class="dur">' + Math.round(sc.dur * 10) / 10 + '초 · ' + sc.text.length + '자</span><span>' + (i === 0 ? '첫 장면' : i === state.scenes.length - 1 ? '마지막' : '장면 ' + (i + 1)) + '</span></div></div>' +
        '<div class="side"><button type="button" data-move="-1" aria-label="위로">↑</button><button type="button" data-move="1" aria-label="아래로">↓</button><button type="button" class="del" data-del="1" aria-label="장면 빼기">✕</button></div>';
      frag.appendChild(row);
    });
    list.innerHTML = '';
    list.appendChild(frag);
    updateSceneSum();
  }

  function renderCompare() {
    var box = $('#compareBody');
    if (!box) return;
    var src = sceneSource();
    if (src === 'none') {
      box.innerHTML = '<div class="cmp-row"><b>안내</b><span>사진·키워드·글 중 하나를 넣으면 세 스타일이 어떻게 달라지는지 여기에 보여 드립니다.</span></div>';
      return;
    }
    var names = { summary: '요약형', hook: '후킹형', detail: '상세형' };
    var rows = ['summary', 'hook', 'detail'].map(function (st) {
      var arr = src === 'keyword' ? buildKeywordScenes(st, state.keyword, 6, (state.title || '').trim())
        : src === 'photo' ? buildPhotoScenes(st, state.photos.length || 6, (state.title || '').trim())
          : buildScenes(st, state.title, state.body, state.photos.length || 6);
      if (!arr.length) return '';
      var mid = arr[Math.min(1, arr.length - 1)].text;
      return '<div class="cmp-row"><b>' + names[st] + '</b><span>' + escapeHtml(arr[0].text) + ' → ' + escapeHtml(mid) + ' … ' + escapeHtml(arr[arr.length - 1].text) + ' <span style="color:#8b93a7">(' + arr.length + '장면)</span></span></div>';
    });
    box.innerHTML = rows.join('');
  }
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function updateSceneSum() {
    var total = timelineTotal();
    $('#sceneSum').textContent = '장면 ' + state.scenes.length + '개 · ' + total.toFixed(1) + '초';
    if (state.step === 3) updateMetaLine();
  }
  function syncScenePhotos() { renderScenes(); }

  function timelineTotal() {
    return state.scenes.reduce(function (a, s) { return a + (Number(s.dur) || 2.5); }, 0);
  }
  function sceneStart(i) {
    var t = 0;
    for (var k = 0; k < i; k++) t += Number(state.scenes[k].dur) || 2.5;
    return t;
  }
  function sceneAt(t) {
    for (var i = 0; i < state.scenes.length; i++) {
      var st = sceneStart(i), d = Number(state.scenes[i].dur) || 2.5;
      if (t < st + d) return { i: i, start: st, dur: d, p: clamp((t - st) / d, 0, 1) };
    }
    var last = state.scenes.length - 1;
    return { i: last, start: sceneStart(last), dur: state.scenes[last].dur, p: 1 };
  }

  /* ---------------- canvas ---------------- */
  var stage = $('#stage');
  var ctx = stage.getContext('2d');
  var W = 1080, H = 1920;

  function layoutStage() {
    // CSS keeps 9:16; nothing to compute, but repaint for clarity
    if (state.scenes.length) draw(0);
  }

  function drawPhoto(img, p, i) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    var zoom = 1.06 + 0.115 * ease(p);
    var base = Math.max(W / iw, H / ih) * zoom;
    var dw = iw * base, dh = ih * base;
    var dir = i % 2 === 0 ? 1 : -1;
    var panX = dir * (p - 0.5) * 44;
    var panY = (p - 0.5) * 22;
    ctx.drawImage(img, (W - dw) / 2 + panX, (H - dh) / 2 + panY, dw, dh);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function wrapChars(text, maxW) {
    var tokens = String(text || '').split(/(\s+)/).filter(function (t) { return t !== ''; });
    var lines = [], cur = '';
    function push() { if (cur.trim()) lines.push(cur.trim()); cur = ''; }
    function charSplit(word) {
      var chunk = '';
      for (var i = 0; i < word.length; i++) {
        if (ctx.measureText(chunk + word[i]).width > maxW && chunk) { lines.push(chunk); chunk = word[i]; }
        else chunk += word[i];
      }
      cur = chunk;
    }
    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      if (/^\s+$/.test(tk)) { if (cur) cur += ' '; continue; }
      var test = cur ? cur + tk : tk;
      if (ctx.measureText(test).width <= maxW) { cur = test; }
      else if (!cur) { charSplit(tk); }
      else { push(); if (ctx.measureText(tk).width <= maxW) cur = tk; else charSplit(tk); }
    }
    push();
    return lines;
  }

  function draw(t) {
    drawingT = typeof t === 'number' ? t : drawingT;
    var total = timelineTotal();
    if (!state.photos.length || !total) return drawEmpty();
    if (total <= 0.01) return drawEmpty();
    var tt = clamp(drawingT, 0, total - 0.001);
    var sc = sceneAt(tt);
    var photo = state.photos[sc.i % state.photos.length];
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0b0d17'; ctx.fillRect(0, 0, W, H);
    if (photo && photo.img) drawPhoto(photo.img, sc.p, sc.i);
    drawOverlays(tt, sc);
  }
  function drawEmpty() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#101323'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.font = '700 44px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('사진을 넣으면 여기에 미리보기가 나옵니다', W / 2, H / 2);
  }
  function drawOverlays(t, sc) {
    var gTop = ctx.createLinearGradient(0, 0, 0, 300);
    gTop.addColorStop(0, 'rgba(6,8,16,.6)'); gTop.addColorStop(1, 'rgba(6,8,16,0)');
    ctx.fillStyle = gTop; ctx.fillRect(0, 0, W, 300);
    var gBot = ctx.createLinearGradient(0, H * 0.42, 0, H);
    gBot.addColorStop(0, 'rgba(5,7,14,0)'); gBot.addColorStop(0.55, 'rgba(5,7,14,.5)'); gBot.addColorStop(1, 'rgba(5,7,14,.92)');
    ctx.fillStyle = gBot; ctx.fillRect(0, H * 0.42, W, H * 0.58);

    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255,255,255,.86)';
    ctx.font = '800 26px ' + FONT;
    ctx.fillText('SHORTS PICK', 54, 98);

    var n = state.scenes.length;
    var gap = 6, x0 = 40, barW = (W - x0 * 2 - gap * (n - 1)) / n;
    for (var i = 0; i < n; i++) {
      var bx = x0 + i * (barW + gap);
      ctx.fillStyle = 'rgba(255,255,255,.26)';
      roundRect(bx, 36, barW, 7, 4); ctx.fill();
      var fill = clamp((t - sceneStart(i)) / (Number(state.scenes[i].dur) || 2.5), 0, 1);
      if (fill > 0) {
        ctx.fillStyle = 'rgba(255,255,255,.94)';
        roundRect(bx, 36, Math.max(3, barW * fill), 7, 4); ctx.fill();
      }
    }

    var text = state.scenes[sc.i] ? state.scenes[sc.i].text : '';
    if (!text) return;
    var size = text.length <= 12 ? 92 : text.length <= 20 ? 84 : text.length <= 32 ? 74 : text.length <= 46 ? 66 : 60;
    ctx.font = '850 ' + size + 'px ' + FONT;
    var lines = wrapChars(text, 900);
    if (lines.length > 4) {
      size = Math.max(50, size - 10);
      ctx.font = '850 ' + size + 'px ' + FONT;
      lines = wrapChars(text, 900);
    }
    var lineH = Math.round(size * 1.3);
    var maxLineW = 0;
    lines.forEach(function (l) { maxLineW = Math.max(maxLineW, ctx.measureText(l).width); });
    var padX = 34, padY = 26;
    var blockW = Math.min(W - 90, maxLineW + padX * 2);
    var blockH = lines.length * lineH + padY * 2;
    var bx = (W - blockW) / 2;
    var by = 1290 - blockH + 40;

    var appear = clamp((t - sc.start + 0.3) / 0.22, 0, 1);
    ctx.save();
    ctx.globalAlpha = appear;
    ctx.translate(0, (1 - appear) * 26);
    ctx.fillStyle = 'rgba(9,11,20,.66)';
    roundRect(bx, by, blockW, blockH, 26); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.10)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var k = 0; k < lines.length; k++) {
      var t0 = sc.start - 0.2 + k * 0.14;
      var a = clamp((t - t0) / 0.16, 0, 1);
      if (a <= 0) continue;
      ctx.globalAlpha = appear * a;
      ctx.fillStyle = '#ffffff';
      ctx.font = '850 ' + size + 'px ' + FONT;
      var ly = by + padY + lineH * k + lineH / 2 + (1 - a) * 14;
      ctx.fillText(lines[k], W / 2, ly);
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff';
    ctx.font = '800 30px ' + FONT;
    ctx.fillText('쇼츠픽', W - 46, H - 150);
    ctx.restore();
  }
  var drawingT = 0;

  /* ---------------- audio ---------------- */
  var AE = { ctx: null, master: null, dest: null, bgmGain: null, voiceGain: null, bgm: null, bgmKey: '', sources: [] };

  function audioCtx() {
    if (!AE.ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      AE.ctx = new C();
      AE.master = AE.ctx.createGain(); AE.master.gain.value = 1;
      AE.dest = AE.ctx.createMediaStreamDestination();
      AE.bgmGain = AE.ctx.createGain(); AE.bgmGain.gain.value = state.audio.vol;
      AE.voiceGain = AE.ctx.createGain(); AE.voiceGain.gain.value = 1;
      AE.bgmGain.connect(AE.master); AE.voiceGain.connect(AE.master);
      AE.master.connect(AE.ctx.destination);
      AE.master.connect(AE.dest);
    }
    if (AE.ctx.state === 'suspended') { try { AE.ctx.resume(); } catch (e) { } }
    return AE.ctx;
  }

  function tone(c, out, t0, dur, freq, type, peak, opt) {
    if (t0 < 0) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (opt && opt.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.to), t0 + (opt.glide || dur));
    var a = (opt && opt.a) || 0.012, d = (opt && opt.d) || 0.18, s = (opt && opt.s) == null ? 0.0001 : opt.s;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * s), t0 + a + d);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(dur, a + d + 0.04));
    o.connect(g); g.connect(out);
    o.start(t0); o.stop(t0 + Math.max(dur, a + d + 0.06));
  }
  function noiseBuf(c, sec) {
    var n = Math.max(1, Math.floor(c.sampleRate * sec));
    var b = c.createBuffer(1, n, c.sampleRate);
    var d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function drum(c, out, t0, kind, peak) {
    if (kind === 'kick') {
      tone(c, out, t0, 0.3, 120, 'sine', peak || 0.26, { to: 44, glide: 0.22, a: 0.004, d: 0.26, s: 0.02 });
      return;
    }
    var n = c.createBufferSource(); n.buffer = noiseBuf(c, 0.25);
    var f = c.createBiquadFilter();
    var dur;
    if (kind === 'hat') { f.type = 'highpass'; f.frequency.value = 8200; f.Q.value = 0.8; dur = 0.05; }
    else if (kind === 'ride') { f.type = 'highpass'; f.frequency.value = 6800; f.Q.value = 0.7; dur = 0.16; }
    else if (kind === 'shaker') { f.type = 'highpass'; f.frequency.value = 6200; f.Q.value = 0.9; dur = 0.04; }
    else if (kind === 'tick') { f.type = 'highpass'; f.frequency.value = 9500; f.Q.value = 0.9; dur = 0.025; }
    else if (kind === 'snare') { f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 1.1; dur = 0.17; }
    else { f.type = 'bandpass'; f.frequency.value = 1600; f.Q.value = 1.4; dur = 0.14; }
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak || 0.07), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    n.connect(f); f.connect(g); g.connect(out);
    n.start(t0); n.stop(t0 + dur + 0.02);
  }
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  var BGM_INFO = {
    bright: { name: '밝은 브이로그 팝', bpm: 104 },
    lofi: { name: '감성 로파이', bpm: 76 },
    calm: { name: '잔잔한 피아노', bpm: 72 },
    acoustic: { name: '어쿠스틱 기타', bpm: 96 },
    upbeat: { name: '경쾌한 리듬', bpm: 124 },
    jazz: { name: '차분한 재즈', bpm: 92 },
    cinematic: { name: '시네마틱', bpm: 66 },
    news: { name: '뉴스·정보 비트', bpm: 112 }
  };
  var CHORDS = {
    bright: [{ r: 48, q: 'M' }, { r: 55, q: 'M' }, { r: 57, q: 'm' }, { r: 53, q: 'M' }],
    lofi: [{ r: 48, q: 'maj7' }, { r: 45, q: 'm7' }, { r: 50, q: 'm7' }, { r: 43, q: '7' }],
    calm: [{ r: 48, q: 'M' }, { r: 45, q: 'm' }, { r: 41, q: 'M' }, { r: 43, q: 'M' }],
    acoustic: [{ r: 50, q: 'm' }, { r: 48, q: 'M' }, { r: 53, q: 'M' }, { r: 55, q: 'M' }],
    upbeat: [{ r: 50, q: 'm' }, { r: 46, q: 'M' }, { r: 48, q: 'm' }, { r: 43, q: 'M' }],
    jazz: [{ r: 50, q: 'm7' }, { r: 43, q: '7' }, { r: 48, q: 'maj7' }, { r: 45, q: 'm7' }],
    cinematic: [{ r: 36, q: 'm' }, { r: 43, q: 'M' }, { r: 41, q: 'M' }, { r: 38, q: 'M' }],
    news: [{ r: 45, q: 'm' }, { r: 45, q: 'm' }, { r: 41, q: 'M' }, { r: 43, q: 'M' }]
  };
  var QUAL = { M: [0, 4, 7, 12], m: [0, 3, 7, 12], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10] };
  function chord(root, q) { var iv = QUAL[q] || QUAL.M; return iv.map(function (n) { return root + n; }); }

  function pluck(c, out, t0, note, peak, dur) {
    tone(c, out, t0, dur, midi(note), 'triangle', peak, { a: 0.004, d: dur * 0.7, s: 0.03 });
  }
  function piano(c, out, t0, note, peak, dur) {
    tone(c, out, t0, dur, midi(note), 'sine', peak, { a: 0.006, d: dur * 0.55, s: 0.12 });
    tone(c, out, t0, dur * 0.8, midi(note + 12), 'sine', peak * 0.26, { a: 0.006, d: dur * 0.4, s: 0.05 });
  }
  function padNote(c, out, t0, dur, note, peak) {
    tone(c, out, t0, dur, midi(note), 'sine', peak, { a: Math.min(0.8, dur * 0.25), d: dur * 0.7, s: 0.75 });
    tone(c, out, t0, dur, midi(note) * 1.003, 'triangle', peak * 0.32, { a: Math.min(0.9, dur * 0.3), d: dur * 0.7, s: 0.7 });
  }
  function bassNote(c, out, t0, note, peak, dur) {
    tone(c, out, t0, dur, midi(note), 'sine', peak, { a: 0.01, d: dur * 0.7, s: 0.25 });
  }
  function stab(c, out, t0, notes, peak) {
    notes.forEach(function (n, i) { tone(c, out, t0 + i * 0.006, 0.18, midi(n), 'triangle', peak, { a: 0.004, d: 0.14, s: 0.02 }); });
  }
  function vinyl(c, out, total) {
    var src = c.createBufferSource(); src.buffer = noiseBuf(c, Math.min(total + 0.2, 40));
    var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
    var g = c.createGain(); g.gain.value = 0.011;
    src.connect(f); f.connect(g); g.connect(out); src.start(0);
  }
  function swell(c, out, t0, dur, peak) {
    var src = c.createBufferSource(); src.buffer = noiseBuf(c, dur);
    var f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.7;
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + dur * 0.75);
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(out); src.start(t0); src.stop(t0 + dur + 0.02);
  }

  function scheduleBgm(c, out, total, style) {
    if (style === 'off' || style === 'user' || !BGM_INFO[style]) return;
    var beat = 60 / BGM_INFO[style].bpm;
    var bar = beat * 4;
    var bars = Math.min(200, Math.ceil((total + 0.4) / bar));
    var prog = CHORDS[style];
    if (style === 'lofi') vinyl(c, out, total);
    for (var b = 0; b < bars; b++) {
      var t0 = b * bar;
      if (t0 > total + 0.2) break;
      var pc = prog[b % prog.length];
      var ch = chord(pc.r, pc.q);
      var s, q, k;

      if (style === 'bright') {
        for (s = 0; s < 8; s++) pluck(c, out, t0 + s * (bar / 8), ch[s % 4] + 12, 0.075, bar / 8 * 1.15);
        for (q = 0; q < 4; q++) bassNote(c, out, t0 + q * beat, pc.r - 12, 0.13, beat * 0.9);
        for (k = 0; k < 2; k++) drum(c, out, t0 + k * beat * 2, 'kick', 0.2);
        for (s = 0; s < 8; s++) drum(c, out, t0 + s * (bar / 8) + beat / 2, 'hat', 0.03);
        drum(c, out, t0 + beat, 'clap', 0.055); drum(c, out, t0 + beat * 3, 'clap', 0.055);

      } else if (style === 'calm') {
        ch.forEach(function (n, i) { piano(c, out, t0 + i * beat, n, 0.07, beat * 1.7); });
        piano(c, out, t0 + beat * 2, ch[0] + 12, 0.032, bar * 0.95);
        padNote(c, out, t0, bar * 0.98, pc.r, 0.038);
        bassNote(c, out, t0, pc.r - 12, 0.06, bar * 0.95);

      } else if (style === 'lofi') {
        ch.forEach(function (n) { piano(c, out, t0, n, 0.05, 0.85); });
        ch.forEach(function (n) { piano(c, out, t0 + beat * 2.5, n, 0.038, 0.8); });
        bassNote(c, out, t0, pc.r - 12, 0.1, beat * 1.4);
        bassNote(c, out, t0 + beat * 2.5, pc.r - 12, 0.08, beat * 1.2);
        drum(c, out, t0, 'kick', 0.17); drum(c, out, t0 + beat * 2, 'kick', 0.14);
        drum(c, out, t0 + beat, 'snare', 0.04); drum(c, out, t0 + beat * 3, 'snare', 0.04);
        for (k = 0; k < 4; k++) drum(c, out, t0 + k * beat + beat * 0.66, 'hat', 0.024);

      } else if (style === 'acoustic') {
        bassNote(c, out, t0, pc.r - 12, 0.11, beat * 1.8);
        bassNote(c, out, t0 + beat * 2, pc.r - 12, 0.09, beat * 1.6);
        var pat = [1, 2, 3, 2, 1, 3, 2, 1];
        for (s = 0; s < 8; s++) pluck(c, out, t0 + s * (bar / 8), ch[pat[s] % ch.length] + 12, 0.055, 0.5);
        for (s = 0; s < 8; s++) drum(c, out, t0 + s * (bar / 8), 'shaker', 0.022);

      } else if (style === 'upbeat') {
        for (q = 0; q < 4; q++) drum(c, out, t0 + q * beat, 'kick', 0.2);
        for (q = 0; q < 4; q++) drum(c, out, t0 + q * beat + beat / 2, 'hat', 0.034);
        drum(c, out, t0 + beat, 'clap', 0.06); drum(c, out, t0 + beat * 3, 'clap', 0.06);
        for (s = 0; s < 8; s++) bassNote(c, out, t0 + s * (bar / 8), pc.r - 12, 0.09, beat * 0.42);
        for (s = 0; s < 16; s++) tone(c, out, t0 + s * (bar / 16), 0.12, midi(ch[s % 4] + 24), 'square', 0.022, { a: 0.003, d: 0.1, s: 0.01 });

      } else if (style === 'cinematic') {
        ch.forEach(function (n) { padNote(c, out, t0, bar * 1.02, n, 0.045); });
        bassNote(c, out, t0, pc.r - 24, 0.12, bar * 1.02);
        piano(c, out, t0 + beat * 2, ch[0] + 24, 0.045, 1.5);
        if (b % 2 === 0) swell(c, out, t0, bar * 2, 0.05);

      } else if (style === 'jazz') {
        var walk = [pc.r - 12, ch[1] - 12, ch[2] - 12, ch[0] + 9 - 12];
        for (q = 0; q < 4; q++) bassNote(c, out, t0 + q * beat, walk[q], 0.11, beat * 0.85);
        stab(c, out, t0, ch, 0.045);
        stab(c, out, t0 + beat * 2.5, ch, 0.036);
        for (q = 0; q < 4; q++) drum(c, out, t0 + q * beat, 'ride', 0.026);
        for (q = 0; q < 4; q++) drum(c, out, t0 + q * beat + beat * 0.66, 'ride', 0.02);
        drum(c, out, t0 + beat, 'snare', 0.022); drum(c, out, t0 + beat * 3, 'snare', 0.022);

      } else if (style === 'news') {
        for (s = 0; s < 4; s++) stab(c, out, t0 + s * beat + beat * 0.5, [ch[0], ch[2]], 0.05);
        for (q = 0; q < 4; q++) bassNote(c, out, t0 + q * beat, pc.r - 12, 0.13, beat * 0.42);
        for (k = 0; k < 2; k++) drum(c, out, t0 + k * beat * 2, 'kick', 0.18);
        for (s = 0; s < 8; s++) drum(c, out, t0 + s * (bar / 8), 'tick', 0.02);
      }
    }
  }

  function ensureBgm(total) {
    var style = state.audio.style;
    if (style === 'user') { AE.bgm = null; AE.bgmKey = 'user'; return Promise.resolve(state.userBuffer || null); }
    var key = style + ':' + Math.ceil(total * 2);
    if (AE.bgm && AE.bgmKey === key) return Promise.resolve(AE.bgm);
    if (style === 'off') { AE.bgm = null; AE.bgmKey = key; return Promise.resolve(null); }
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var off = new OAC(2, Math.ceil((total + 0.3) * 44100), 44100);
    var master = off.createGain();
    master.gain.setValueAtTime(0.0001, 0);
    master.gain.linearRampToValueAtTime(0.95, 0.12);
    master.gain.setValueAtTime(0.95, Math.max(0.13, total - 0.9));
    master.gain.linearRampToValueAtTime(0.0001, total + 0.25);
    master.connect(off.destination);
    scheduleBgm(off, master, total + 0.25, style);
    return off.startRendering().then(function (buf) {
      AE.bgm = buf; AE.bgmKey = key;
      return buf;
    });
  }

  function stopAudio() {
    AE.sources.forEach(function (s) { try { s.stop(); } catch (e) { } try { s.disconnect(); } catch (e) { } });
    AE.sources = [];
  }

  function startAudio(from) {
    var c = audioCtx();
    if (!c) return;
    stopAudio();
    var when = c.currentTime + 0.07;
    var total = timelineTotal();
    if (state.audio.style === 'user' && state.userBuffer) {
      var us = c.createBufferSource();
      us.buffer = state.userBuffer;
      us.loop = true;
      var pg = c.createGain();
      var remain = Math.max(0.3, total - from);
      pg.gain.setValueAtTime(1, when);
      pg.gain.setValueAtTime(1, when + Math.max(0.2, remain - 1.1));
      pg.gain.linearRampToValueAtTime(0.0001, when + remain);
      us.connect(pg); pg.connect(AE.bgmGain);
      var uoff = state.userBuffer.duration > 0 ? from % state.userBuffer.duration : 0;
      us.start(when, Math.min(uoff, Math.max(0, state.userBuffer.duration - 0.05)));
      AE.sources.push(us);
    } else if (AE.bgm && state.audio.style !== 'off') {
      var s = c.createBufferSource();
      s.buffer = AE.bgm;
      s.connect(AE.bgmGain);
      var off = AE.bgm.duration > 0 ? from % AE.bgm.duration : 0;
      s.start(when, Math.min(off, Math.max(0, AE.bgm.duration - 0.05)));
      AE.sources.push(s);
    }
    if (state.ttsOn) {
      var rate = clamp(state.speed || 1, 0.8, 1.4);
      state.voices.forEach(function (v, i) {
        if (!v || !v.buffer) return;
        var st = sceneStart(i);
        var playDur = v.buffer.duration / rate;
        if (st + playDur <= from) return;
        var delay = Math.max(0, st - from);
        var voff = from > st ? Math.min(v.buffer.duration, (from - st) * rate) : 0;
        var src = c.createBufferSource();
        src.buffer = v.buffer;
        src.playbackRate.value = rate;
        src.connect(AE.voiceGain);
        src.start(when + delay, voff);
        AE.sources.push(src);
      });
    }
  }

  function setVolume(v) {
    state.audio.vol = v;
    if (AE.bgmGain) AE.bgmGain.gain.value = v;
    $('#volTxt').textContent = Math.round(v * 100) + '%';
    try { localStorage.setItem('sp_vol', String(v)); } catch (e) { }
  }

  /* ---------------- playback ---------------- */
  var playing = false, raf = 0, startedAt = 0, drawingTime = 0, recording = false;

  function play(from) {
    var total = timelineTotal();
    if (!state.photos.length || !total) { toast('사진과 대본을 먼저 준비해 주세요.', true); return; }
    audioCtx();
    startAudio(from);
    playing = true;
    startedAt = performance.now() + 70;
    drawingTime = from;
    $('#playBtn').textContent = '❚❚';
    $('#bigPlay') && $('#bigPlay').classList.add('hide');
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }
  function tick() {
    var total = timelineTotal();
    var t = (performance.now() - startedAt) / 1000;
    if (t < 0) { raf = requestAnimationFrame(tick); return; }
    if (t >= total) {
      draw(total - 0.01);
      updateTime(total);
      if (recording) { finishRecording(); return; }
      playing = false;
      $('#playBtn').textContent = '▶';
      stopAudio();
      return;
    }
    drawingTime = t;
    draw(t);
    updateTime(t);
    raf = requestAnimationFrame(tick);
  }
  function updateTime(t) {
    var total = timelineTotal();
    $('#timeTxt').textContent = fmtTime(t) + ' / ' + fmtTime(total);
    var sc = $('#scrub');
    if (sc && document.activeElement !== sc) sc.value = String(Math.round((t / (total || 1)) * 1000));
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    stopAudio();
    $('#playBtn').textContent = '▶';
  }

  $('#playBtn').addEventListener('click', function () {
    if (playing) { pause(); } else { play(drawingTime >= timelineTotal() - 0.05 ? 0 : drawingTime); }
  });
  $('#scrub').addEventListener('input', function (e) {
    pause();
    var total = timelineTotal();
    drawingTime = (Number(e.target.value) / 1000) * total;
    draw(drawingTime);
    updateTime(drawingTime);
  });
  $('#bgmSel').addEventListener('change', function (e) {
    var v = e.target.value;
    if (v === 'user' && !state.userBuffer) {
      toast('먼저 내 음악 파일을 올려 주세요. (MP3·WAV·M4A)', true);
      e.target.value = state.audio.style;
      return;
    }
    state.audio.style = v;
    AE.bgm = null; AE.bgmKey = '';
    try { localStorage.setItem('sp_bgm', v); } catch (err) { }
    updateMetaLine();
    if (!playing) ensureBgm(timelineTotal()).then(function () { draw(drawingTime); });
  });
  $('#vol').addEventListener('input', function (e) { setVolume(Number(e.target.value) / 100); });

  function updateMetaLine() {
    var total = timelineTotal();
    var bgmName = state.audio.style === 'user'
      ? ('내 음악' + (state.userName ? ' · ' + state.userName : ''))
      : (BGM_INFO[state.audio.style] ? BGM_INFO[state.audio.style].name : '음악 없음');
    var vName = VOICES[state.voice] ? VOICES[state.voice].name : state.voice;
    $('#metaLine').innerHTML =
      '<span class="tag">장면 ' + state.scenes.length + '</span>' +
      '<span class="tag">' + fmtTime(total) + '</span>' +
      '<span class="tag">사진 ' + state.photos.length + '장</span>' +
      '<span class="tag">음악 ' + escapeHtml(bgmName) + '</span>' +
      '<span class="tag">목소리 ' + escapeHtml(vName) + ' · ' + state.speed.toFixed(1) + 'x' + (state.ttsOn ? '' : ' (미생성)') + '</span>';
    $('#resTxt').textContent = '1080×1920 · ' + fmtTime(total);
  }

  /* ---------------- recording ---------------- */
  var recorder = null, chunks = [], recMime = '', recHasAudio = false;

  function pickMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    var ua = navigator.userAgent || '';
    var isChrome = /Chrome\/|Chromium\/|Edg\/|OPR\//i.test(ua);
    var list = [];
    if (!isChrome) list = list.concat(['video/mp4;codecs="avc1.42E01E,mp4a.40.2"', 'video/mp4']);
    list = list.concat(['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']);
    for (var i = 0; i < list.length; i++) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(list[i])) return list[i];
    }
    return '';
  }

  function record() {
    if (recording) return;
    if (!state.photos.length) { toast('사진을 먼저 넣어 주세요.', true); return; }
    if (!state.scenes.length) { toast('대본을 먼저 만들어 주세요.', true); return; }
    if (!window.MediaRecorder || !stage.captureStream) {
      toast('이 브라우저는 영상 저장을 지원하지 않습니다. 사파리·크롬 최신 버전으로 열어 주세요.', true); return;
    }
    var mime = pickMime();
    if (!mime) { toast('이 브라우저에서 저장할 수 있는 영상 형식이 없습니다.', true); return; }
    var total = timelineTotal();
    var btn = $('#recordBtn');
    btn.disabled = true; btn.innerHTML = '영상 준비 중…';
    $('#result').classList.remove('show');
    var c = audioCtx();
    ensureBgm(total).then(function () {
      draw(0);
      var vstream = stage.captureStream(30);
      var tracks = vstream.getVideoTracks().slice();
      var audioTrack = (AE.dest && AE.dest.stream) ? AE.dest.stream.getAudioTracks()[0] : null;
      if (audioTrack) tracks.push(audioTrack);
      recHasAudio = !!audioTrack;
      var stream = new MediaStream(tracks);
      var opts = { mimeType: mime, videoBitsPerSecond: 8000000 };
      if (audioTrack) opts.audioBitsPerSecond = 128000;
      recorder = new MediaRecorder(stream, opts);
      recMime = mime;
      chunks = [];
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = function () {
        try { vstream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { }
        stopAudio();
        recording = false;
        playing = false;
        $('#recOverlay').classList.remove('show');
        $('#playBtn').textContent = '▶';
        btn.disabled = false; btn.innerHTML = '⬇ 영상 저장 (MP4·WebM)';
        var ext = /mp4/.test(recMime) ? 'mp4' : 'webm';
        var blob = new Blob(chunks, { type: recMime.split(';')[0] });
        if (!blob.size) { toast('영상 저장에 실패했습니다. 한 번 더 시도해 주세요.', true); $('#stageBadge').textContent = '미리보기'; return; }
        state.lastBlob = blob;
        state.lastName = 'shortspick-' + stamp() + '.' + ext;
        showResult(blob, ext);
        download(blob, state.lastName);
        $('#stageBadge').textContent = recHasAudio ? '🔊 소리 포함' : '⚠️ 소리 없음';
      };
      recording = true;
      $('#recOverlay').classList.add('show');
      $('#recPct').textContent = '0%';
      $('#recMsg').textContent = '영상 길이 ' + fmtTime(total) + ' · 화면을 그대로 녹화합니다.';
      $('#stageBadge').textContent = '● 녹화 중';
      $('#recordBtn').innerHTML = '● 저장 중…';
      recorder.start(250);
      draw(0);
      startAudio(0);
      playing = true;
      startedAt = performance.now() + 70;
      drawingTime = 0;
      $('#playBtn').textContent = '❚❚';
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(recTick);
    }).catch(function (err) {
      recording = false; playing = false;
      $('#recOverlay').classList.remove('show');
      btn.disabled = false; btn.innerHTML = '⬇ 영상 저장 (MP4·WebM)';
      toast('녹화를 시작하지 못했습니다: ' + (err && err.message || '브라우저 제한'), true);
    });
  }

  function recTick() {
    var total = timelineTotal();
    var t = (performance.now() - startedAt) / 1000;
    if (t < 0) { raf = requestAnimationFrame(recTick); return; }
    if (t >= total) {
      draw(total - 0.02);
      $('#recPct').textContent = '100%';
      finishRecording();
      return;
    }
    drawingTime = t;
    draw(t);
    $('#recPct').textContent = Math.round((t / total) * 100) + '%';
    $('#recMsg').textContent = '영상 길이 ' + fmtTime(total) + ' · 남은 시간 ' + fmtTime(total - t);
    raf = requestAnimationFrame(recTick);
  }
  function finishRecording() {
    cancelAnimationFrame(raf);
    stopAudio();
    $('#recMsg').textContent = '파일을 마무리하고 있습니다…';
    setTimeout(function () {
      if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch (e) { } }
    }, 220);
  }
  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
  }
  function showResult(blob, ext) {
    var box = $('#result');
    var url = URL.createObjectURL(blob);
    var v = $('#resultVideo');
    v.src = url;
    box.classList.add('show');
    $('#resultTitle').textContent = '영상이 만들어졌습니다' + (recHasAudio ? ' · 소리 포함' : '');
    var mb = (blob.size / 1048576).toFixed(1);
    $('#resultInfo').innerHTML = '1080×1920 · ' + fmtTime(timelineTotal()) + ' · ' + mb + 'MB · ' + (ext === 'mp4' ? 'MP4' : 'WebM') +
      (recHasAudio ? ' · 오디오 트랙 있음' : ' · 오디오 없음') + '<br>아래에서 미리 보고, 저장되지 않았다면 <b>다시 저장</b>을 누르세요.';
    v.onloadedmetadata = function () {
      var dur = (ext === 'mp4' && isFinite(v.duration) && v.duration > 0) ? v.duration : timelineTotal();
      $('#resultInfo').innerHTML = '1080×1920 · ' + fmtTime(dur) + ' · ' + mb + 'MB · ' + (ext === 'mp4' ? 'MP4' : 'WebM') +
        (recHasAudio ? ' · 오디오 트랙 있음' : ' · 오디오 없음') + '<br>아래에서 미리 보고, 저장되지 않았다면 <b>다시 저장</b>을 누르세요.';
    };
    $('#stageBadge').textContent = '🔊 저장 완료';
    toast('영상 저장 완료 · ' + mb + 'MB' + (recHasAudio ? ' · 소리 포함' : ''));
  }
  $('#recordBtn').addEventListener('click', record);
  $('#dlAgain').addEventListener('click', function () {
    if (state.lastBlob) download(state.lastBlob, state.lastName || 'shortspick.webm');
  });
  $('#newVideo').addEventListener('click', function () {
    pause();
    state.photos.forEach(function (p) { URL.revokeObjectURL(p.url); });
    state.photos = []; state.scenes = []; state.voices = []; state.ttsOn = false;
    state.title = ''; state.body = ''; state.lastBlob = null;
    state.keyword = ''; state.photoOnly = false; state.sceneKey = '';
    if ($('#keywordInput')) $('#keywordInput').value = '';
    setPlatform('blog');
    $('#titleInput').value = ''; $('#bodyInput').value = '';
    $('#result').classList.remove('show');
    $('#extStatus').className = 'ext-status';
    renderPhotos(); updateBodyCount(); goStep(1);
  });

  /* ---------------- AI (Gemini) ---------------- */
  function getKey() {
    state.geminiKey = ($('#geminiKey').value || '').trim();
    if (state.geminiKey) { try { localStorage.setItem('sp_key', state.geminiKey); } catch (e) { } }
    return state.geminiKey;
  }
  function gemini(payload, model) {
    var key = getKey();
    if (!key) return Promise.reject(new Error('Gemini API 키를 넣어 주세요.'));
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + enc(key);
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw new Error((j.error && j.error.message) || ('HTTP ' + r.status));
        return j;
      });
    });
  }
  function aiScript() {
    var key = getKey();
    if (!key) { toast('Gemini API 키를 먼저 넣어 주세요. (없어도 기본 대본은 나옵니다)', true); $('#geminiKey').focus(); return; }
    if (!state.body && !state.title) { toast('글을 먼저 넣어 주세요.', true); return; }
    var btn = $('#aiScriptBtn');
    btn.disabled = true; btn.textContent = 'AI 작성 중…';
    var styleName = { summary: '요약형(핵심 정보를 빠르게)', hook: '후킹형(첫 2초에 끄는 질문·반전)', detail: '상세형(이야기로 풀기)' }[state.style];
    var n = clamp(state.photos.length || 6, 3, 10);
    var prompt = [
      '너는 한국어 세로 쇼츠(9:16) 작가다. 아래 글을 ' + styleName + ' 대본으로 바꿔라.',
      '규칙: 장면 ' + n + '개. 장면마다 자막 text는 40자 이내, 줄바꿈 없이 한 줄. 중학생도 알아듣는 쉬운 말. 이모지·해시태그 금지. 글에 없는 사실을 지어내지 말 것. 첫 장면은 제목 역할, 마지막은 저장을 권하는 한 줄.',
      '출력은 JSON만: {"title":"영상 제목(30자 이내)","scenes":[{"text":"자막","narration":"읽을 문장"}]}',
      '제목: ' + (state.title || '(없음)'),
      '본문:',
      state.body.slice(0, 4000)
    ].join('\n');
    gemini({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.85, responseMimeType: 'application/json' }
    }, 'gemini-2.5-flash').then(function (j) {
      var txt = '';
      try {
        txt = j.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('');
      } catch (e) { }
      var obj = parseJson(txt);
      if (!obj || !obj.scenes || !obj.scenes.length) throw new Error('AI 응답을 읽지 못했습니다. 다시 시도해 주세요.');
      if (obj.title) { state.title = obj.title; $('#titleInput').value = obj.title; }
      state.scenes = obj.scenes.slice(0, 10).map(function (s) {
        var tx = String(s.text || s.narration || '').slice(0, 80);
        return { text: tx, dur: durationFor(tx, state.style), narration: s.narration || tx };
      });
      state.voices = []; state.ttsOn = false;
      renderScenes();
      toast('AI 대본으로 바꿨습니다. 마음에 안 들면 다시 만들 수 있어요.');
    }).catch(function (e) {
      toast('AI 대본 실패: ' + (e.message || '').slice(0, 100), true);
    }).then(function () {
      btn.disabled = false; btn.textContent = 'AI 대본';
    });
  }
  function parseJson(txt) {
    if (!txt) return null;
    var s = txt.replace(/```json/gi, '').replace(/```/g, '').trim();
    var a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b < 0) return null;
    try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
  }

  var VOICES = {
    Kore:   { name: '코레',   desc: '차분한 여성 · 기본', pitch: 1.02, rate: 0.98 },
    Aoede:  { name: '아이오디', desc: '밝은 여성', pitch: 1.18, rate: 1.02 },
    Leda:   { name: '레다',   desc: '부드러운 여성', pitch: 1.08, rate: 0.96 },
    Puck:   { name: '펙',     desc: '경쾌한 남성', pitch: 1.22, rate: 1.05 },
    Charon: { name: '카론',   desc: '묵직한 남성', pitch: 0.82, rate: 0.92 },
    Fenrir: { name: '펜리르', desc: '힘 있는 남성', pitch: 0.92, rate: 1.0 }
  };
  var VOICE_SAMPLE = '안녕하세요. 지금 고른 목소리로 이렇게 읽어 드립니다.';

  function setVoice(id) {
    if (!VOICES[id]) return;
    state.voice = id;
    $$('.voice').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.voice === id ? 'true' : 'false'); });
    var hint = $('#voiceHint');
    if (hint) hint.textContent = VOICES[id].name + ' · ' + state.speed.toFixed(1) + '배';
    try { localStorage.setItem('sp_voice', id); } catch (e) { }
    updateMetaLine();
  }
  function retimeVoices() {
    if (!state.ttsOn) return;
    state.scenes.forEach(function (sc, i) {
      var v = state.voices[i];
      if (v && v.buffer) sc.dur = Math.round(Math.max(2.2, v.buffer.duration / state.speed + 0.45) * 10) / 10;
    });
  }
  function setSpeed(v, quiet) {
    var sp = Math.round(clamp(Number(v) || 1, 0.8, 1.4) * 10) / 10;
    state.speed = sp;
    ['#speedRange', '#speedRange3'].forEach(function (sel) {
      var el = $(sel); if (el && Number(el.value) !== sp) el.value = String(sp);
    });
    ['#speedOut', '#speedOut3'].forEach(function (sel) {
      var el = $(sel); if (el) el.textContent = sp.toFixed(1) + 'x';
    });
    var hint = $('#voiceHint');
    if (hint) hint.textContent = (VOICES[state.voice] ? VOICES[state.voice].name : state.voice) + ' · ' + sp.toFixed(1) + '배';
    try { localStorage.setItem('sp_speed', String(sp)); } catch (e) { }
    retimeVoices();
    if (state.scenes.length && !quiet) renderScenes(); else updateSceneSum();
    if (state.step === 3) { updateMetaLine(); draw(drawingTime); updateTime(drawingTime); }
  }
  function speakPreview(text) {
    if (!('speechSynthesis' in window)) { toast('이 브라우저는 음성 미리듣기를 지원하지 않습니다.', true); return; }
    try {
      window.speechSynthesis.cancel();
      var p = VOICES[state.voice] || VOICES.Kore;
      var u = new SpeechSynthesisUtterance(String(text || VOICE_SAMPLE).slice(0, 220));
      u.lang = 'ko-KR';
      u.rate = clamp(state.speed * p.rate, 0.5, 2);
      u.pitch = p.pitch;
      u.volume = 1;
      var vs = window.speechSynthesis.getVoices().filter(function (v) { return /^ko/i.test(v.lang || ''); });
      if (vs.length) u.voice = vs[0];
      window.speechSynthesis.speak(u);
    } catch (e) { toast('미리듣기를 시작하지 못했습니다.', true); }
  }
  function previewScript() {
    var t = state.scenes.slice(0, 2).map(function (sc) { return sc.narration || sc.text; }).join(' ');
    return t || VOICE_SAMPLE;
  }

  function makeVoice(text) {
    var voice = VOICES[state.voice] ? state.voice : 'Kore';
    var prompt = '다음 문장을 한국어 성우처럼 또렷하고 자연스럽게 읽어 주세요. 감정은 밝고 편안하게, 2초 안에 시작하세요:\n' + text;
    return gemini({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } }
      }
    }, 'gemini-2.5-flash-preview-tts').then(function (j) {
      var part = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts[0];
      var inline = part && (part.inlineData || part.inline_data);
      if (!inline || !inline.data) throw new Error('음성 데이터가 없습니다.');
      var rate = 24000;
      var m = /rate=(\d+)/.exec(inline.mimeType || inline.mime_type || '');
      if (m) rate = Number(m[1]);
      return pcmToBuffer(inline.data, rate);
    });
  }
  function pcmToBuffer(b64, rate) {
    var c = audioCtx();
    var bin = atob(b64);
    var len = bin.length - (bin.length % 2);
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    var samples = new Int16Array(bytes.buffer);
    var buf = c.createBuffer(1, samples.length, rate);
    var ch = buf.getChannelData(0);
    for (var k = 0; k < samples.length; k++) ch[k] = samples[k] / 32768;
    return buf;
  }
  function makeAllVoices() {
    var key = getKey();
    if (!key) { toast('음성은 Gemini API 키가 있어야 만들 수 있어요. 미리듣기(브라우저 음성)는 키 없이도 됩니다.', true); return; }
    if (!state.scenes.length) { toast('대본을 먼저 만들어 주세요.', true); return; }
    var btn = $('#ttsBtn');
    btn.disabled = true;
    state.voices = [];
    var chain = Promise.resolve(), fail = 0, ok = 0;
    state.scenes.forEach(function (sc, i) {
      chain = chain.then(function () {
        btn.textContent = '녹음 중 ' + (i + 1) + '/' + state.scenes.length;
        return makeVoice(sc.narration || sc.text).then(function (buf) {
          state.voices[i] = { buffer: buf, dur: buf.duration };
          sc.dur = Math.round(Math.max(2.2, buf.duration / state.speed + 0.45) * 10) / 10;
          ok++;
        }).catch(function () { fail++; });
      });
    });
    chain.then(function () {
      state.ttsOn = ok > 0;
      renderScenes();
      btn.textContent = '음성 다시 만들기';
      btn.disabled = false;
      if (fail) toast('음성 ' + fail + '개는 만들지 못했습니다. 나머지로 진행합니다.', true);
      else toast(VOICES[state.voice].name + ' 목소리 ' + ok + '개를 만들었습니다.');
      updateMetaLine();
      draw(drawingTime);
    });
  }

  /* ---------------- my music file ---------------- */
  function loadMusicFile(file) {
    if (!file) return;
    var c = audioCtx();
    if (!c) { toast('이 브라우저는 음악 파일을 읽지 못합니다.', true); return; }
    $('#musicName').textContent = '읽는 중…';
    var fr = new FileReader();
    fr.onload = function () {
      var bytes = fr.result;
      try {
        c.decodeAudioData(bytes.slice(0), function (buf) {
          state.userBuffer = buf;
          state.userName = file.name;
          state.audio.style = 'user';
          AE.bgm = null; AE.bgmKey = '';
          $('#bgmSel').value = 'user';
          $('#musicName').textContent = file.name + ' · ' + fmtTime(buf.duration);
          $('#musicClear').classList.remove('hidden');
          try { localStorage.setItem('sp_bgm', 'user'); } catch (e) { }
          updateMetaLine();
          toast('내 음악을 배경음으로 넣었습니다. 영상 길이에 맞춰 반복됩니다.');
          ensureBgm(timelineTotal()).then(function () { if (state.step === 3) draw(drawingTime); });
        }, function () {
          $('#musicName').textContent = 'MP3 · WAV · M4A';
          toast('이 음악 파일은 브라우저에서 읽지 못했습니다. MP3·WAV·M4A로 다시 시도해 주세요.', true);
        });
      } catch (e) {
        $('#musicName').textContent = 'MP3 · WAV · M4A';
        toast('음악 파일을 읽지 못했습니다.', true);
      }
    };
    fr.onerror = function () { $('#musicName').textContent = 'MP3 · WAV · M4A'; toast('파일을 읽지 못했습니다.', true); };
    fr.readAsArrayBuffer(file);
  }
  function clearMusic() {
    state.userBuffer = null; state.userName = '';
    $('#musicName').textContent = 'MP3 · WAV · M4A';
    $('#musicClear').classList.add('hidden');
    if (state.audio.style === 'user') {
      state.audio.style = 'bright';
      $('#bgmSel').value = 'bright';
      AE.bgm = null; AE.bgmKey = '';
      ensureBgm(timelineTotal());
    }
    updateMetaLine();
    toast('내 음악을 뺐습니다.');
  }

  /* ---------------- events ---------------- */
  function collectInputs() {
    state.title = $('#titleInput').value;
    state.body = $('#bodyInput').value;
    if ($('#keywordInput')) state.keyword = $('#keywordInput').value;
  }
  function sourceKey() {
    return sceneSource() + '|' + (state.keyword || '').slice(0, 40);
  }
  function enterStep2(fromKeyword) {
    collectInputs();
    var kw = (state.keyword || '').trim();
    var hasText = !!(state.body.trim() || state.title.trim());
    if (state.platform === 'keyword' && !kw && !hasText && !state.photos.length) {
      toast('키워드를 한 줄 넣어 주세요. 예) 겨울 감성 카페', true);
      try { $('#keywordInput').focus(); } catch (e) { }
      return;
    }
    if (!state.photos.length && !kw && !hasText) {
      toast('사진·키워드·글 중 하나는 있어야 대본을 만들 수 있어요.', true);
      try {
        $('#dropzone').classList.add('over');
        $('#dropzone').scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch (e) { }
      return;
    }
    if (state.platform === 'keyword' && kw) {
      state.photoOnly = false;
      if (!state.photos.length) ensureKeywordPhotos(kw);
    }
    if (!state.scenes.length || fromKeyword || (state.sceneKey && state.sceneKey !== sourceKey())) rebuildScenes();
    else renderScenes();
    goStep(2);
  }
  function keywordStoryboard() {
    var kw = ($('#keywordInput').value || '').trim();
    if (!kw) { toast('키워드를 한 줄 넣어 주세요. 예) 강남 브런치 카페', true); $('#keywordInput').focus(); return; }
    state.keyword = kw;
    state.photoOnly = false;
    if (!state.photos.length) ensureKeywordPhotos(kw);
    rebuildScenes();
    goStep(2);
    toast('키워드로 ' + state.scenes.length + '장면 대본을 만들었습니다.');
  }

  $$('.chip').forEach(function (c) {
    c.addEventListener('click', function () { setPlatform(c.dataset.platform); });
  });
  $('#extractBtn').addEventListener('click', extractFromUrl);
  $('#urlInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); extractFromUrl(); } });
  $$('[data-demo]').forEach(function (b) {
    b.addEventListener('click', function () { applyDemo(b.dataset.demo); });
  });
  $$('[data-kw]').forEach(function (b) {
    b.addEventListener('click', function () {
      setPlatform('keyword');
      $('#keywordInput').value = b.dataset.kw;
      state.keyword = b.dataset.kw;
      state.photoOnly = false;
      keywordStoryboard();
    });
  });
  $('#keywordGo').addEventListener('click', keywordStoryboard);
  $('#keywordInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); keywordStoryboard(); } });
  $('#keywordInput').addEventListener('input', function (e) {
    state.keyword = e.target.value;
    state.photoOnly = false;
    scheduleCompare();
  });
  $('#titleInput').addEventListener('input', function (e) {
    state.title = e.target.value;
    state.photoOnly = false;
    if (state.scenes.length && state.title.trim()) {
      state.scenes[0].text = shorten(state.title, 40);
      renderScenes();
    }
    scheduleCompare();
  });
  $('#bodyInput').addEventListener('input', function (e) {
    state.body = e.target.value;
    state.photoOnly = false;
    updateBodyCount();
    scheduleCompare();
  });
  function updateBodyCount() { $('#bodyCount').textContent = (state.body || '').length.toLocaleString() + '자'; }

  var compareTimer = 0;
  function scheduleCompare() {
    clearTimeout(compareTimer);
    compareTimer = setTimeout(renderCompare, 260);
  }

  $('#pickBtn').addEventListener('click', function (e) { e.stopPropagation(); $('#fileInput').click(); });
  $('#dropzone').addEventListener('click', function () { $('#fileInput').click(); });
  $('#dropzone').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#fileInput').click(); } });
  $('#fileInput').addEventListener('change', function (e) { addFiles(e.target.files); e.target.value = ''; });
  ['dragenter', 'dragover'].forEach(function (ev) {
    $('#dropzone').addEventListener(ev, function (e) { e.preventDefault(); $('#dropzone').classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    $('#dropzone').addEventListener(ev, function (e) { e.preventDefault(); $('#dropzone').classList.remove('over'); });
  });
  $('#dropzone').addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files); });

  $('#photoOnlyBtn').addEventListener('click', function () {
    if (!state.photos.length) {
      toast('사진을 먼저 넣어 주세요. 4~10장이면 가장 좋습니다.', true);
      $('#dropzone').classList.add('over');
      try { $('#dropzone').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { }
      return;
    }
    collectInputs();
    state.photoOnly = true;
    state.sceneKey = '';
    rebuildScenes();
    goStep(2);
    toast('사진 ' + state.photos.length + '장으로 인트로·전개·마무리를 만들었습니다.');
  });

  $('#photoGrid').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-act]');
    if (!btn) return;
    var fig = e.target.closest('.ph');
    if (!fig) return;
    var id = fig.dataset.id;
    if (btn.dataset.act === 'left') movePhoto(id, -1);
    else if (btn.dataset.act === 'right') movePhoto(id, 1);
    else if (btn.dataset.act === 'del') removePhoto(id);
  });
  $('#photoGrid').addEventListener('dragstart', function (e) {
    var fig = e.target.closest('.ph');
    if (!fig) return;
    dragPhotoId = fig.dataset.id;
    fig.classList.add('dragging');
    try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragPhotoId); } catch (err) { }
  });
  $('#photoGrid').addEventListener('dragend', function () {
    dragPhotoId = null;
    $$('.ph.dragging').forEach(function (p) { p.classList.remove('dragging'); });
  });
  $('#photoGrid').addEventListener('dragover', function (e) { e.preventDefault(); });
  $('#photoGrid').addEventListener('drop', function (e) {
    e.preventDefault();
    var fig = e.target.closest('.ph');
    if (fig && dragPhotoId) reorderPhoto(dragPhotoId, fig.dataset.id);
  });

  $$('.style').forEach(function (b) {
    b.addEventListener('click', function () {
      state.style = b.dataset.style;
      $$('.style').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      rebuildScenes();
    });
  });

  $('#sceneList').addEventListener('input', function (e) {
    if (e.target.tagName !== 'TEXTAREA') return;
    var row = e.target.closest('.scene');
    var i = Number(row.dataset.i);
    if (e.target.classList.contains('narr')) {
      state.scenes[i].narration = e.target.value;
      if (state.ttsOn) { state.ttsOn = false; state.voices = []; toast('대본을 고치면 음성을 다시 만들어야 합니다.', true); updateMetaLine(); }
      return;
    }
    state.scenes[i].text = e.target.value;
    if (state.ttsOn) { state.ttsOn = false; state.voices = []; toast('자막을 고치면 음성을 다시 만들어야 합니다.', true); }
    row.querySelector('.dur').textContent = Math.round(state.scenes[i].dur * 10) / 10 + '초 · ' + e.target.value.length + '자';
    updateSceneSum();
    if (state.step === 3) draw(drawingTime);
  });
  $('#sceneList').addEventListener('click', function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;
    var row = e.target.closest('.scene');
    var i = Number(row.dataset.i);
    if (btn.dataset.move) {
      var j = i + Number(btn.dataset.move);
      if (j < 0 || j >= state.scenes.length) return;
      var tmp = state.scenes[i]; state.scenes[i] = state.scenes[j]; state.scenes[j] = tmp;
      if (state.voices.length) {
        var tv = state.voices[i]; state.voices[i] = state.voices[j]; state.voices[j] = tv;
      }
      renderScenes();
    } else if (btn.dataset.del) {
      if (state.scenes.length <= 1) { toast('장면은 하나 이상 있어야 합니다.', true); return; }
      state.scenes.splice(i, 1);
      if (state.voices.length) state.voices.splice(i, 1);
      state.ttsOn = state.voices.some(function (v) { return !!v; });
      renderScenes();
    }
  });

  $('#regenBtn').addEventListener('click', function () { rebuildScenes(); toast('대본을 다시 만들었습니다.'); });
  $('#aiScriptBtn').addEventListener('click', aiScript);
  $('#ttsBtn').addEventListener('click', makeAllVoices);

  $('#voiceList').addEventListener('click', function (e) {
    var prev = e.target.closest('[data-prev]');
    if (prev) {
      e.stopPropagation();
      setVoice(prev.dataset.prev);
      speakPreview(VOICE_SAMPLE);
      return;
    }
    var card = e.target.closest('.voice');
    if (card) setVoice(card.dataset.voice);
  });
  $('#voiceList').addEventListener('keydown', function (e) {
    var prev = e.target.closest('[data-prev]');
    if (prev && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      e.stopPropagation();
      setVoice(prev.dataset.prev);
      speakPreview(VOICE_SAMPLE);
    }
  });
  $('#speakBtn').addEventListener('click', function () { speakPreview(previewScript()); });
  ['#speedRange', '#speedRange3'].forEach(function (sel) {
    $(sel).addEventListener('input', function (e) { setSpeed(e.target.value); });
    $(sel).addEventListener('change', function (e) { setSpeed(e.target.value); });
  });

  $('#musicPickBtn').addEventListener('click', function () { $('#musicInput').click(); });
  $('#musicInput').addEventListener('change', function (e) {
    if (e.target.files && e.target.files[0]) loadMusicFile(e.target.files[0]);
    e.target.value = '';
  });
  $('#musicClear').addEventListener('click', clearMusic);

  $('#toStep2').addEventListener('click', function () { enterStep2(false); });
  $('#back1').addEventListener('click', function () { goStep(1); });
  $('#toStep3').addEventListener('click', function () {
    if (!state.scenes.length) rebuildScenes();
    state.scenes.forEach(function (sc) { if (!sc.text.trim()) sc.text = ' '; });
    goStep(3);
    audioCtx();
    ensureBgm(timelineTotal()).then(function () { drawingTime = 0.35; draw(drawingTime); updateTime(drawingTime); });
  });
  $('#back2').addEventListener('click', function () { pause(); goStep(2); });
  $('#startOver').addEventListener('click', function () {
    pause(); goStep(1);
  });
  $$('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () {
      var n = Number(b.dataset.go);
      if (n === 2) { $('#toStep2').click(); return; }
      if (n === 3) { if (!state.scenes.length) { $('#toStep2').click(); return; } $('#toStep3').click(); return; }
      goStep(1);
    });
  });

  /* ---------------- init ---------------- */
  function init() {
    try {
      var v = localStorage.getItem('sp_vol');
      if (v) { $('#vol').value = String(Math.round(Number(v) * 100)); setVolume(Number(v)); }
      var k = localStorage.getItem('sp_key');
      if (k) { state.geminiKey = k; $('#geminiKey').value = k; }
      var vc = localStorage.getItem('sp_voice');
      if (vc && VOICES[vc]) state.voice = vc;
      var sp = localStorage.getItem('sp_speed');
      if (sp) setSpeed(sp, true);
      var bg = localStorage.getItem('sp_bgm');
      if (bg && bg !== 'user' && (bg === 'off' || BGM_INFO[bg])) {
        state.audio.style = bg;
        $('#bgmSel').value = bg;
      }
    } catch (e) { }
    try { setVoice(state.voice); } catch (e) { }
    try { setSpeed(state.speed, true); } catch (e) { }
    renderPhotos();
    updateBodyCount();
    drawEmpty();
    renderCompare();
    setExt('주소를 넣고 <b>가져오기</b>를 누르면 글을 읽어 옵니다. 막히면 본문을 붙여넣거나 키워드·사진만으로도 만들 수 있습니다.', '');

  }
  init();
})();
