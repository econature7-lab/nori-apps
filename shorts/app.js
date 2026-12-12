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
    shop: { name: '', price: '', deal: '', points: '', review: '', brand: '', topOn: true, bottomOn: true },
    family: { title: '', place: '', date: '', note: '' },
    photos: [],
    style: 'summary',
    scenes: [],
    voices: [],           // { buffer, dur } per scene
    ttsOn: false,
    voice: 'Kore',
    speed: 1,
    userBuffer: null,
    userName: '',
    watermark: '',        // 내 채널명·이니셜 (비우면 영상에 아무것도 그리지 않음)
    audio: { style: 'bright', vol: 0.65 },
    geminiKey: '',
    lastBlob: null,
    lastName: ''
  };
  var photoSeq = 0;
  var dragPhotoId = null;
  var busy = false;
  var shopBusy = false;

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
    var sb = $('#shopBadges');
    if (sb) sb.classList.toggle('hidden', state.platform !== 'shop');
    if (n === 3) { updateShopPreview(); layoutStage(); drawingTime = 0.28; draw(drawingTime); updateTime(drawingTime); updateMetaLine(); }
  }

  /* ---------------- platform & url ---------------- */
  function setPlatform(p) {
    state.platform = p;
    state.photoOnly = false;
    $$('.chip').forEach(function (c) { c.setAttribute('aria-pressed', c.dataset.platform === p ? 'true' : 'false'); });
    var isText = p === 'text';
    var isKw = p === 'keyword';
    var isShop = p === 'shop';
    var isFamily = p === 'family';
    $('#urlField').classList.toggle('hidden', isText || isKw || isShop || isFamily);
    var kwField = $('#keywordField');
    if (kwField) kwField.classList.toggle('hidden', !isKw);
    var shopField = $('#shopField');
    if (shopField) shopField.classList.toggle('hidden', !isShop);
    var famField = $('#familyField');
    if (famField) famField.classList.toggle('hidden', !isFamily);
    ['#titleField', '#bodyField', '#examplesRow', '#photoOnlyRow'].forEach(function (sel) {
      var el = $(sel); if (el) el.classList.toggle('hidden', isShop || isFamily);
    });
    if (isFamily) {
      var prev = state.audio.style;
      state.audio.style = 'calm';
      if ($('#bgmSel')) $('#bgmSel').value = 'calm';
      AE.bgm = null; AE.bgmKey = '';
      try { syncBgmUI(); } catch (e) { }
      if (prev !== 'calm') toast('가족 추억 모드 — 잔잔한 피아노를 기본 음악으로 골랐습니다.');
    }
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
    if (isShop) setTimeout(function () { try { $('#productName').focus(); } catch (e) { } }, 60);
    if (isFamily) setTimeout(function () { try { $('#familyTitle').focus(); } catch (e) { } }, 60);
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

  /* ---------------- shop: review analysis · url · blog search ---------------- */
  function analyzeReview(text) {
    var raw = String(text || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
    if (!raw) return { points: [], price: '', deal: '', quote: '' };
    var sents = raw.split(/[.!?。？！\n]+/).map(function (s) {
      return s.replace(/^[-•*\s]+/, '').trim();
    }).filter(function (s) { return s.length >= 10 && s.length <= 120; });
    var scored = sents.map(function (s) {
      var v = 0;
      if (/가볍|무게|휴대|접이|수납|크기|부피|들고/.test(s)) v += 3;
      if (/편하|편리|쉽|간단|빠르|깔끔|깨끗|세척|씻|분리/.test(s)) v += 3;
      if (/튼튼|견고|오래|내구|고장/.test(s)) v += 2;
      if (/조용|소음|진동|바람|세기|성능|출력/.test(s)) v += 2;
      if (/디자인|색|이쁘|예쁘|고급|고급스|깔끔/.test(s)) v += 2;
      if (/써보니|사용해보니|써보|사용해|느낌|생각보다|만족|좋아요|좋습니다/.test(s)) v += 3;
      if (/배송|포장/.test(s)) v += 1;
      if (/가격|원|할인|쿠폰|가성비|혜택|무료배송/.test(s)) v += 1;
      if (s.length >= 16 && s.length <= 70) v += 2;
      if (/후기$|리뷰$/.test(s) || /\|/.test(s)) v -= 2;
      if (/(요|니다|습니다|해요|돼요|었어요|더라고요)[.!?~]*$/.test(s)) v += 2;
      if (s.length > 90) v -= 2;
      return { s: s, v: v };
    });
    scored.sort(function (a, b) { return b.v - a.v; });
    var points = scored.slice(0, 3).map(function (o) { return shorten(o.s, 34); });
    var priceM = raw.match(/(?:상품|판매|할인)\s*가격\s*([\d,]{3,})\s*원/) || raw.match(/(?:판매가|할인가|상품가)\s*([\d,]{3,})\s*원/) || raw.match(/([\d,]{3,})\s*원/);
    var priceVal = priceM ? (priceM[1] ? priceM[1] + '원' : priceM[0]) : '';
    var dealM = raw.match(/\d{1,2}\s*%\s*(?:할인|off)?/i);
    var ship = /로켓배송/.test(raw) ? '로켓배송' : (/무료\s*배송/.test(raw) ? '무료배송' : '');
    var deal = [dealM ? dealM[0] : '', ship].filter(Boolean).join(' · ');
    return {
      points: points,
      price: priceVal,
      deal: deal,
      quote: scored.length ? shorten(scored[0].s, 48) : ''
    };
  }

  function shopPointsList() {
    var pts = String(state.shop.points || '').split(/\n+/).map(function (s) {
      return s.replace(/^[-•*\s]+/, '').trim();
    }).filter(function (s) { return s.length > 1; }).slice(0, 3);
    if (!pts.length && String(state.shop.review || '').trim()) {
      pts = analyzeReview(state.shop.review).points.slice(0, 3);
    }
    return pts;
  }

  function setShopStatus(msg, kind, withBar) {
    var el = $('#shopStatus');
    if (!el) return;
    el.className = 'ext-status show' + (kind ? ' ' + kind : '');
    el.innerHTML = msg + (withBar ? '<div class="bar"><i></i></div>' : '');
  }
  function shopHost(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }
  function looksLikeBlockedPage(r) {
    var t = (r.title || '') + ' ' + (r.text || '');
    if (!r.text || r.text.length < 40) return true;
    if (/captcha|자동 입력|비정상|접근이 제한|서비스 이용이 제한|잠시 후 다시|보안|로그인이 필요합니다|회원만 볼 수/.test(t)) return true;
    if (/access denied|forbidden|blocked/i.test(t) && r.text.length < 1200) return true;
    return false;
  }

  function extractShopUrl() {
    if (shopBusy) return;
    var raw = ($('#shopUrl').value || '').trim();
    if (!raw) { toast('상품 URL을 먼저 넣어 주세요.', true); $('#shopUrl').focus(); return; }
    if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
    var host = shopHost(raw);
    var btn = $('#shopExtract');
    shopBusy = true;
    btn.disabled = true; btn.textContent = '가져오는 중…';
    var tries = /coupang|naver/.test(host) ? 2 : 3;
    var candidates = /coupang|naver/.test(host) ? [PROXIES[0], PROXIES[2]] : PROXIES;
    setShopStatus('상품 페이지를 읽는 중… <b>' + (PROXIES[0].name) + '</b> 경로로 시도합니다.', '', true);

    function attempt(i) {
      if (i >= tries) return Promise.resolve(null);
      var p = candidates[i];
      return withTimeout(fetchText(p.url(raw), 9000), 9500).then(function (txt) {
        var r = p.md ? parseJina(txt, raw) : parseHtml(txt, raw);
        r.text = cleanBody(r.text || '');
        if (looksLikeBlockedPage(r)) throw new Error('blocked');
        return r;
      }).catch(function () { return attempt(i + 1); });
    }

    attempt(0).then(function (r) {
      if (!r) throw new Error('all-failed');
      var title = (r.title || '').replace(/\s*[:\-|]\s*(쿠팡|네이버\s*쇼핑|스마트스토어|Coupang|NAVER).*$/i, '').trim();
      if (title && !$('#productName').value.trim()) {
        state.shop.name = title;
        $('#productName').value = title;
        updateShopPreview();
      }
      if (r.text && !$('#shopReview').value.trim()) {
        var txt = r.text.slice(0, 2500);
        state.shop.review = txt;
        $('#shopReview').value = txt;
      }
      var imgs = (r.images || []).length;
      setShopStatus('<b>상품 페이지를 읽었습니다.</b><br>상품명' + (title ? ': ' + escapeHtml(title) : '은 직접 확인해 주세요') + ' · 사진 ' + imgs + '장을 찾았습니다. 필요한 사진만 담습니다…', 'ok', true);
      return importImages(r.images || [], 6).then(function (ok) {
        setShopStatus('<b>상품 페이지를 읽었습니다.</b><br>상품명' + (title ? ': ' + escapeHtml(title) : '은 직접 입력해 주세요') + ' · 사진 ' + ok + '장을 담았습니다.<br><span style="opacity:.75">가격·혜택은 상품 페이지에서 확인해 직접 넣어 주세요. 자동으로 지어내지 않습니다.</span>', 'ok');
        if (String(state.shop.review || '').trim()) runReviewAnalysis(true);
      });
    }).catch(function () {
      var link = raw;
      setShopStatus('<b>쿠팡·네이버쇼핑 자동 읽기가 막혔습니다.</b><br>상품 페이지의 <b>특징·후기</b>를 복사해 아래 칸에 붙여넣고, 사진을 직접 올려 주세요. 상품명으로 만든 대본은 바로 쓸 수 있습니다.<br><a href="' + escapeHtml(link) + '" target="_blank" rel="noopener">상품 페이지 직접 열기 →</a>', 'err');
      collectInputs();
      if (state.shop.name.trim()) {
        rebuildScenes();
        toast('상품명으로 쇼핑 대본을 미리 만들어 두었습니다.');
      } else {
        toast('자동 읽기가 막혔습니다. 상품명과 후기를 직접 넣어 주세요.', true);
        try { $('#productName').focus(); } catch (e) { }
      }
    }).then(function () {
      shopBusy = false;
      btn.disabled = false; btn.textContent = '가져오기';
    });
  }

  function naverBlogSearchUrl(q) {
    return 'https://search.naver.com/search.naver?ssc=tab.blog.all&query=' + enc(q + ' 후기');
  }
  function parseSearchSnippets(txt, query) {
    var body = String(txt || '').split(/Markdown Content:\s*/)[1] || String(txt || '');
    body = body.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    var tokens = String(query || '').split(/\s+/).filter(function (t) { return t.length >= 2; });
    var reviewRe = /가볍|무게|소음|편하|편리|좋|만족|배송|가격|원|할인|사용|후기|생각보다|써보|튼튼|조용|빠르|수납|접이|배터리|세척|디자인|바람|충전|휴대/;
    var junk = /설정이 초기화|도움말|자동완성|검색어 저장|최근 검색어|정보를 표시할 수 없|재시도|바로가기|입력도구|전체삭제|새 창 열림|로그인이 필요|접근이 제한/;
    var lines = body.split('\n').map(function (s) {
      var l = s.replace(/^\s*(?:[#>*\-•]+|\d+[.)])\s*/, '').replace(/\s+/g, ' ').replace(/\s*새 창 열림$/, '').trim();
      if (l.length > 140) l = l.split(/\s#/)[0].trim();
      if (l.length > 140) {
        var m = l.match(/^(.{20,140}?[.!?。？！])\s/);
        l = m ? m[1] : l.slice(0, 140).trim();
      }
      return l;
    }).filter(function (l) {
      if (l.length < 20 || l.length > 200) return false;
      if (/^(naver|네이버|블로그|카페|뉴스|지식iN|쇼핑|로그인|전체|옵션|정확도|최신순|이웃|홈|메뉴|검색|도움말|고객센터)/i.test(l)) return false;
      if (/검색\s*결과$/.test(l)) return false;
      if (junk.test(l)) return false;
      var hit = tokens.some(function (t) { return l.indexOf(t) >= 0; });
      var rv = reviewRe.test(l);
      return hit || (rv && l.length >= 25);
    });
    var seen = {}, out = [];
    lines.forEach(function (l) {
      var k = l.slice(0, 36);
      if (!seen[k]) { seen[k] = 1; out.push(l); }
    });
    return out.slice(0, 8);
  }
  function fetchBlogSnippets(query) {
    var target = naverBlogSearchUrl(query);
    var list = [
      { md: true, url: 'https://r.jina.ai/' + target },
      { md: false, url: 'https://api.codetabs.com/v1/proxy?quest=' + target },
      { md: false, url: 'https://corsproxy.io/?url=' + enc(target) }
    ];
    function attempt(i) {
      if (i >= list.length) return Promise.resolve(null);
      var p = list[i];
      return withTimeout(fetchText(p.url, 9000), 9500).then(function (txt) {
        var snippets = p.md ? parseSearchSnippets(txt, query) : parseSearchSnippets(parseHtml(txt, target).text, query);
        if (snippets.length < 2) throw new Error('no-result');
        return snippets;
      }).catch(function () { return attempt(i + 1); });
    }
    return attempt(0);
  }

  var searchBusy = false;
  function importBlogReviews() {
    if (searchBusy) return;
    collectInputs();
    var q = (state.shop.name || '').trim();
    if (!q) { toast('상품명을 먼저 넣어 주세요. 그 이름으로 후기를 찾습니다.', true); $('#productName').focus(); return; }
    var btn = $('#reviewSearch');
    searchBusy = true;
    btn.disabled = true; btn.textContent = '찾는 중…';
    setShopStatus('네이버 블로그에서 <b>' + escapeHtml(q) + ' 후기</b>를 찾는 중…', '', true);
    fetchBlogSnippets(q).then(function (snips) {
      if (!snips || !snips.length) throw new Error('none');
      var cur = ($('#shopReview').value || '').trim();
      var val = (cur ? cur + '\n' : '') + snips.join('\n');
      if (val.length > 4000) val = val.slice(0, 4000);
      $('#shopReview').value = val;
      state.shop.review = val;
      setShopStatus('<b>블로그 후기에서 문장 ' + snips.length + '개를 담았습니다.</b><br>아래 <b>후기에서 장점 뽑기</b>를 누르면 장점 3개로 정리합니다. 후기에 있는 문장만 쓰고, 없는 내용은 만들지 않습니다.', 'ok');
      runReviewAnalysis(true);
    }).catch(function () {
      var link = naverBlogSearchUrl(q);
      setShopStatus('<b>블로그 후기 검색이 막혔습니다.</b><br>아래 버튼으로 네이버 블로그 후기를 직접 열어 보고, 마음에 드는 문장을 복사해 <b>상품 특징·후기</b> 칸에 붙여넣어 주세요. 상품명으로 만든 쇼핑 대본은 그대로 쓸 수 있습니다.<br><a href="' + escapeHtml(link) + '" target="_blank" rel="noopener">네이버 블로그 후기 검색 열기 →</a>', 'err');
      collectInputs();
      if (state.shop.name.trim()) {
        rebuildScenes();
        toast('후기 없이 상품명으로 쇼핑 대본을 만들어 두었습니다.');
      }
    }).then(function () {
      searchBusy = false;
      btn.disabled = false; btn.textContent = '🔍 블로그 후기 가져오기';
    });
  }

  function runReviewAnalysis(quiet) {
    collectInputs();
    var box = $('#shopAnalysis');
    var raw = (state.shop.review || '').trim();
    if (!raw) {
      box.classList.add('hidden');
      if (!quiet) toast('후기 텍스트를 먼저 붙여넣어 주세요.', true);
      return;
    }
    var a = analyzeReview(raw);
    box.classList.remove('hidden');
    var html = '<b>후기에서 뽑은 포인트</b>';
    if (a.points.length) {
      html += '<ol>' + a.points.map(function (p) { return '<li>' + escapeHtml(p) + '</li>'; }).join('') + '</ol>';
    } else {
      html += '<div class="meta">장점으로 쓸 만한 문장을 찾지 못했습니다. 후기를 조금 더 붙여넣어 보세요.</div>';
    }
    html += '<div class="meta">가격: ' + (a.price ? escapeHtml(a.price) : '찾지 못함') + ' · 혜택: ' + (a.deal ? escapeHtml(a.deal) : '찾지 못함') + '</div>';
    html += '<div class="row"><button class="btn btn-sm btn-soft" type="button" id="applyAnalysis">장점·가격 칸에 넣기</button><span class="hint">넣은 뒤 직접 고칠 수 있습니다.</span></div>';
    box.innerHTML = html;
    var ap = $('#applyAnalysis');
    if (ap) ap.addEventListener('click', applyReviewAnalysis);
    if (!quiet) toast(a.points.length ? '후기에서 장점 ' + a.points.length + '개를 뽑았습니다.' : '후기에서 뽑을 문장을 찾지 못했습니다.', !a.points.length);
  }
  function applyReviewAnalysis() {
    collectInputs();
    var a = analyzeReview(state.shop.review || '');
    if (a.points.length) $('#productPoints').value = a.points.join('\n');
    if (a.price && !$('#productPrice').value.trim()) $('#productPrice').value = a.price;
    if (a.deal && !$('#productDeal').value.trim()) $('#productDeal').value = a.deal;
    collectInputs();
    updateShopPreview();
    toast('후기에서 뽑은 내용을 칸에 넣었습니다. 직접 고쳐 주세요.');
    $('#productPoints').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function prefillShopFromReview() {
    var raw = ($('#shopReview').value || '').trim();
    if (!raw) return;
    var a = analyzeReview(raw);
    var added = [];
    if (a.price && !$('#productPrice').value.trim()) { $('#productPrice').value = a.price; added.push('가격 ' + a.price); }
    if (a.deal && !$('#productDeal').value.trim()) { $('#productDeal').value = a.deal; added.push('혜택 ' + a.deal); }
    if (added.length) {
      collectInputs();
      updateShopPreview();
      toast('후기에서 ' + added.join(', ') + '을 찾아 넣었습니다. 확인해 주세요.');
    }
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

  function buildShopScenes(style, shop, photoCount, title) {
    var name = shorten(shop.name || title || '이 상품', 30);
    var price = String(shop.price || '').trim();
    var deal = String(shop.deal || '').trim();
    var pts = shopPointsList().map(function (p) { return shorten(p, 36); });
    var money = price && deal ? price + ' · ' + deal : (price || deal);
    var cta = '가격과 혜택은 고정댓글에서 확인하세요';
    var pairs = [];
    if (style === 'hook') {
      pairs.push([pts.length ? name + ', 사기 전에 이 ' + pts.length + '가지만 보세요' : name + ', 사진으로 먼저 보세요', '']);
      if (pts.length) pts.forEach(function (p) { pairs.push([p, '']); });
      else pairs.push(['사진으로 자세히 보여드립니다', '']);
      pairs.push([money || cta, '']);
      pairs.push([cta, '']);
    } else if (style === 'detail') {
      pairs.push([name + ', 왜 골랐는지 정리했습니다', '']);
      pairs.push(['매일 쓰는 물건이라 기준이 중요합니다', '']);
      if (pts.length) pts.forEach(function (p) { pairs.push([p, '']); });
      else pairs.push(['사진으로 자세히 보여드립니다', '']);
      var q = String(shop.review || '').trim() ? analyzeReview(shop.review).quote : '';
      if (q && !pts.some(function (p) { return p.indexOf(q.slice(0, 10)) >= 0 || q.indexOf(p.slice(0, 10)) >= 0; })) {
        pairs.push(['"' + shorten(q, 32) + '"', '']);
      }
      pairs.push([money || '가격과 혜택은 판매처에서 확인하세요', '']);
      pairs.push([cta, '']);
    } else {
      pairs.push([name, '']);
      if (pts.length) pts.forEach(function (p) { pairs.push([p, '']); });
      else pairs.push(['사진으로 자세히 보여드립니다', '']);
      pairs.push([money || '가격·혜택은 고정댓글 확인', '']);
      pairs.push(['프로필 링크에서 확인하세요', '']);
    }
    return pairScenes(pairs.slice(0, 10), style);
  }

  var FAMILY_BODY = {
    summary: ['함께라서 더 빛난 순간', '웃음이 번진 한 장면', '잠시 쉬어 간 시간', '손끝에 남은 온기', '서로를 바라보던 눈빛', '계절이 담긴 하루', '말없이도 통했던 순간', '다시 돌아보고 싶은 장면'],
    hook: ['이날, 우리는 여기 있었습니다', '첫 장면부터 보세요', '두 번째, 이 표정', '세 번째, 이 순간', '가까이 보면 더 좋습니다', '이게 오늘의 하이라이트', '한 장 더 남겼습니다', '마지막까지 보세요'],
    detail: ['오늘 하루를 사진으로 남깁니다', '천천히 시작한 하루', '걸음을 맞춰 걷던 시간', '잠깐 앉아 나눈 이야기', '빛이 좋아 한 장 더', '해가 기울 때까지 함께', '집으로 돌아오는 길', '오늘을 오래 기억하려고']
  };

  function buildFamilyScenes(style, family, photoCount, fallbackTitle) {
    var title = shorten(family.title || fallbackTitle || '우리 가족의 오늘', 34);
    var place = String(family.place || '').trim();
    var date = String(family.date || '').trim();
    var note = String(family.note || '').trim();
    var n = clamp(photoCount || 6, 5, 10);
    var open = style === 'hook'
      ? ((place ? place + '에서, ' : '') + '우리 가족')
      : style === 'detail' ? (title || '오늘 하루를 사진으로 남깁니다')
        : title;
    var pairs = [[shorten(open, 40), '']];
    var infoParts = [];
    if (place && style !== 'hook') infoParts.push(place);
    if (date) infoParts.push(date);
    var info = infoParts.join(' · ');
    if (info && n > 3) pairs.push([shorten(info, 40), '']);
    var body = FAMILY_BODY[style] || FAMILY_BODY.summary;
    var i = 0;
    while (pairs.length < n - 1) {
      pairs.push([body[i % body.length], '']);
      i++;
    }
    var outro = note ? shorten(note, 44)
      : style === 'hook' ? '저장해 두고 다시 보세요'
        : style === 'detail' ? (place ? place + '에서의 하루, 오래 기억할게요' : '함께한 오늘, 오래 기억할게요')
          : '함께한 오늘, 오래 기억할게요';
    pairs.push([outro, '']);
    return pairScenes(pairs.slice(0, 10), style);
  }

  function sceneSource() {
    if (state.photoOnly && state.photos.length) return 'photo';
    if (state.platform === 'family' && (state.photos.length || (state.family.title || '').trim() || (state.family.note || '').trim())) return 'family';
    if (state.platform === 'shop' && (state.shop.name || '').trim()) return 'shop';
    if (state.platform === 'keyword' && (state.keyword || '').trim()) return 'keyword';
    if ((state.body || '').trim() || (state.title || '').trim()) return 'text';
    if (state.photos.length) return 'photo';
    return 'none';
  }

  function rebuildScenes() {
    var src = sceneSource();
    var photos = state.photos.length;
    if (src === 'keyword') state.scenes = buildKeywordScenes(state.style, state.keyword, photos || 6, (state.title || '').trim());
    else if (src === 'shop') state.scenes = buildShopScenes(state.style, state.shop, photos || 6, (state.title || '').trim());
    else if (src === 'family') state.scenes = buildFamilyScenes(state.style, state.family, photos || 6, (state.title || '').trim());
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
        : src === 'shop' ? buildShopScenes(st, state.shop, 6, (state.title || '').trim())
          : src === 'family' ? buildFamilyScenes(st, state.family, 6, (state.title || '').trim())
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
    drawWatermark();
  }
  function drawShopTop() {
    if (state.platform !== 'shop' || !state.shop.topOn) return;
    var name = (state.shop.name || '').trim();
    var brand = (state.shop.brand || '').trim();
    if (!name && !brand) return;
    var label = brand || 'SHOP';
    var x = 40, y = 116, h = 58, pad = 18;
    ctx.save();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = '800 26px ' + FONT;
    var lw = ctx.measureText(label).width;
    var size = 34, tw = 0;
    if (name) {
      ctx.font = '850 ' + size + 'px ' + FONT;
      tw = ctx.measureText(name).width;
      while (pad * 2 + lw + 14 + tw > W - 80 && size > 20) {
        size -= 2; ctx.font = '850 ' + size + 'px ' + FONT; tw = ctx.measureText(name).width;
      }
    }
    var w = Math.min(W - 80, pad * 2 + lw + (name ? 14 + tw : 0));
    ctx.fillStyle = 'rgba(255,255,255,.94)';
    roundRect(x, y, w, h, 16); ctx.fill();
    ctx.fillStyle = '#ff3d6e';
    ctx.font = '800 26px ' + FONT;
    ctx.fillText(label, x + pad, y + h / 2 + 1);
    if (name) {
      ctx.fillStyle = '#141826';
      ctx.font = '850 ' + size + 'px ' + FONT;
      ctx.fillText(name, x + pad + lw + 14, y + h / 2 + 1);
    }
    ctx.restore();
  }

  function drawShopBottom() {
    if (state.platform !== 'shop' || !state.shop.bottomOn) return;
    var price = (state.shop.price || '').trim(), deal = (state.shop.deal || '').trim();
    if (!price && !deal) return;
    var x = 40, y = H - 520, w = W - 80, h = 88;
    var g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'rgba(255,213,112,.97)'); g.addColorStop(1, 'rgba(255,178,40,.97)');
    ctx.save();
    ctx.fillStyle = g; roundRect(x, y, w, h, 20); ctx.fill();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    var px = 24, py = y + h / 2 + 2, priceW = 0;
    if (price) {
      var ps = 48;
      ctx.font = '900 ' + ps + 'px ' + FONT;
      while (ctx.measureText(price).width > w * 0.55 && ps > 28) { ps -= 2; ctx.font = '900 ' + ps + 'px ' + FONT; }
      ctx.fillStyle = '#201508'; ctx.fillText(price, x + px, py);
      priceW = ctx.measureText(price).width;
    }
    if (deal) {
      var ds = 28;
      ctx.font = '800 ' + ds + 'px ' + FONT;
      var sx = x + px + priceW + (priceW ? 18 : 0);
      while (sx + ctx.measureText(deal).width > x + w - 18 && ds > 18) { ds -= 2; ctx.font = '800 ' + ds + 'px ' + FONT; }
      ctx.fillStyle = '#3a2708'; ctx.fillText(deal, sx, py);
    }
    ctx.restore();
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

    drawShopTop();
    drawShopBottom();

    var text = state.scenes[sc.i] ? state.scenes[sc.i].text : '';
    if (!text) { drawWatermark(); return; }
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

    drawWatermark();
  }

  /* 영상 하단 안전 영역의 워터마크 — 입력한 채널명이 있을 때만 그립니다. */
  function drawWatermark() {
    var name = String(state.watermark || '').trim();
    if (!name) return;
    var size = 34, letterGap = 1.5;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = letterGap + 'px';
    ctx.font = '800 ' + size + 'px ' + FONT;
    var tw = ctx.measureText(name).width;
    var maxW = W - 260;
    while (tw > maxW && size > 19) {
      size -= 2;
      ctx.font = '800 ' + size + 'px ' + FONT;
      tw = ctx.measureText(name).width;
    }
    var padX = 30, ph = size + 30;
    var pw = Math.min(W - 120, tw + padX * 2);
    var px = (W - pw) / 2, py = H - 196;

    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 6;
    ctx.fillStyle = 'rgba(10,12,22,.34)';
    roundRect(px, py, pw, ph, ph / 2); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(255,255,255,.26)'; ctx.lineWidth = 1.5;
    roundRect(px, py, pw, ph, ph / 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.93)';
    ctx.fillText(name, W / 2, py + ph / 2 + 1);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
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
    bright: { name: '밝은 브이로그', bpm: 104 },
    pop: { name: '톡톡 팝비트', bpm: 118 },
    dance: { name: '신나는 댄스', bpm: 128 },
    funky: { name: '펑키 그루브', bpm: 108 },
    tropical: { name: '트로피컬 하우스', bpm: 120 },
    hook: { name: '빠른 숏폼 훅', bpm: 140 },
    synth: { name: '트렌디 신스', bpm: 112 },
    news: { name: '뉴스·정보', bpm: 112 },
    calm: { name: '잔잔한 피아노', bpm: 72 },
    lofi: { name: '감성 로파이', bpm: 76 },
    acoustic: { name: '새벽 어쿠스틱', bpm: 88 },
    jazz: { name: '차분한 재즈', bpm: 92 },
    bossa: { name: '보사노바', bpm: 96 },
    ambient: { name: '앰비언트', bpm: 60 },
    guitar: { name: '따뜻한 기타', bpm: 84 },
    cinematic: { name: '시네마틱', bpm: 66 }
  };
  var CHORDS = {
    bright: [{ r: 48, q: 'M' }, { r: 55, q: 'M' }, { r: 57, q: 'm' }, { r: 53, q: 'M' }],
    pop: [{ r: 48, q: 'M' }, { r: 55, q: 'M' }, { r: 57, q: 'm' }, { r: 53, q: 'M' }],
    dance: [{ r: 45, q: 'm' }, { r: 41, q: 'M' }, { r: 48, q: 'M' }, { r: 43, q: 'M' }],
    funky: [{ r: 50, q: 'm7' }, { r: 55, q: '7' }, { r: 48, q: 'maj7' }, { r: 45, q: '7' }],
    tropical: [{ r: 48, q: 'M' }, { r: 55, q: 'M' }, { r: 57, q: 'm' }, { r: 53, q: 'M' }],
    hook: [{ r: 48, q: 'M' }, { r: 55, q: 'M' }, { r: 57, q: 'm' }, { r: 53, q: 'M' }],
    synth: [{ r: 45, q: 'm' }, { r: 41, q: 'M' }, { r: 48, q: 'M' }, { r: 43, q: 'M' }],
    news: [{ r: 45, q: 'm' }, { r: 45, q: 'm' }, { r: 41, q: 'M' }, { r: 43, q: 'M' }],
    calm: [{ r: 48, q: 'M' }, { r: 45, q: 'm' }, { r: 41, q: 'M' }, { r: 43, q: 'M' }],
    lofi: [{ r: 48, q: 'maj7' }, { r: 45, q: 'm7' }, { r: 50, q: 'm7' }, { r: 43, q: '7' }],
    acoustic: [{ r: 50, q: 'm' }, { r: 48, q: 'M' }, { r: 55, q: 'M' }, { r: 57, q: 'm' }],
    jazz: [{ r: 50, q: 'm7' }, { r: 43, q: '7' }, { r: 48, q: 'maj7' }, { r: 45, q: 'm7' }],
    bossa: [{ r: 48, q: 'maj7' }, { r: 45, q: '7' }, { r: 50, q: 'm7' }, { r: 55, q: '7' }],
    ambient: [{ r: 48, q: 'maj7' }, { r: 45, q: 'm7' }, { r: 41, q: 'maj7' }, { r: 43, q: 'M' }],
    guitar: [{ r: 43, q: 'M' }, { r: 50, q: 'M' }, { r: 52, q: 'm' }, { r: 48, q: 'M' }],
    cinematic: [{ r: 36, q: 'm' }, { r: 43, q: 'M' }, { r: 41, q: 'M' }, { r: 38, q: 'M' }]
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
  function stab(c, out, t0, notes, peak, type, dur) {
    notes.forEach(function (n, i) {
      tone(c, out, t0 + i * 0.005, dur || 0.18, midi(n), type || 'triangle', peak, { a: 0.004, d: (dur || 0.18) * 0.8, s: 0.02 });
    });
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
    var bars = Math.min(240, Math.ceil((total + 0.4) / bar));
    var prog = CHORDS[style];
    if (style === 'lofi') vinyl(c, out, total);
    for (var b = 0; b < bars; b++) {
      var t0 = b * bar;
      if (t0 > total + 0.2) break;
      var pc = prog[b % prog.length];
      var ch = chord(pc.r, pc.q);
      var s, q, k, i;

      if (style === 'bright') {
        for (s = 0; s < 8; s++) pluck(c, out, t0 + s * (bar / 8), ch[s % 4] + 12, 0.075, bar / 8 * 1.15);
        for (q = 0; q < 4; q++) bassNote(c, out, t0 + q * beat, pc.r - 12, 0.13, beat * 0.9);
        for (k = 0; k < 2; k++) drum(c, out, t0 + k * beat * 2, 'kick', 0.2);
        for (s = 0; s < 8; s++) drum(c, out, t0 + s * (bar / 8) + beat / 2, 'hat', 0.03);
        drum(c, out, t0 + beat, 'clap', 0.055); drum(c, out, t0 + beat * 3, 'clap', 0.055);

      } else if (style === 'pop') {
        for (q = 0; q < 4; q++) stab(c, out, t0 + q * beat, ch, 0.045, 'triangle', beat * 0.55);
        for (s = 0; s < 8; s++) bassNote(c, out, t0 + s * (bar / 8), pc.r - 12, 0.1, beat * 0.42);
        for (k = 0; k < 2; k++) drum(c, out, t0 + k * beat * 2, 'kick', 0.19);
        for (s = 0; s < 8; s++) drum(c, out, t0 + s * (bar / 8) + beat / 2, 'hat', 0.024);
        drum(c, out, t0 + beat, 'clap', 0.055); drum(c, out, t0 + beat * 3, 'clap', 0.055);
        pluck(c, out, t0 + beat * 3.5, ch[2] + 24, 0.035, 0.3);

      } else if (style === 'dance') {
        for (q = 0; q < 4; q++) drum(c, out, t0 + q * beat, 'kick', 0.21);
        for (q = 0; q < 4; q++) drum(c, out, t0 + q * beat + beat / 2, 'hat', 0.045);
        drum(c, out, t0 + beat, 'clap', 0.06); drum(c, out, t0 + beat * 3, 'clap', 0.06);
        for (s = 0; s < 8; s++) bassNote(c, out, t0 + s * (bar / 8), pc.r - 12, 0.09, beat * 0.4);
        for (s = 0; s < 16; s++) tone(c, out, t0 + s * (bar / 16), 0.11, midi(ch[s % 4] + 24), 'sawtooth', 0.016, { a: 0.003, d: 0.09, s: 0.01 });

      } else if (style === 'funky') {
        var sp = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
        var bp = [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1];
        for (s = 0; s < 16; s++) {
          if (sp[s]) stab(c, out, t0 + s * (bar / 16), [ch[1], ch[2], ch[3]], 0.032, 'triangle', 0.09);
          if (bp[s]) bassNote(c, out, t0 + s * (bar / 16), pc.r - 12 + (s % 3 === 0 ? 12 : 0), 0.095, beat * 0.22);
        }
        drum(c, out, t0 + beat, 'snare', 0.035); drum(c, out, t0 + beat * 3, 'snare', 0.035);
        for (s = 0; s < 8; s++) drum(c, out, t0 + s * (bar / 8), 'hat', s % 2 ? 0.014 : 0.024);

      } else if (style === 'tropical') {
        var mel = [0, 2, 1, 3, 2, 1, 3, 2];
        for (s = 0; s < 8; s++) piano(c, out, t0 + s * (bar / 8), ch[mel[s] % 4] + 12, 0.05, 0.45);
        bassNote(c, out, t0, pc.r - 12, 0.1, beat * 1.6);
        bassNote(c, out, t0 + beat * 2.5, pc.r - 12, 0.085, beat * 1.2);
        drum(c, out, t0, 'kick', 0.14); drum(c, out, t0 + beat * 2, 'kick', 0.12);
        for (s = 0; s < 16; s++) drum(c, out, t0 + s * (bar / 16), 'shaker', 0.014);
        for (q = 0; q < 4; q++) drum(c, out, t0 + q * beat + beat / 2, 'hat', 0.026);

      } else if (style === 'hook') {
        for (s = 0; s < 8; s++) stab(c, out, t0 + s * (bar / 8), [ch[0], ch[2]], 0.038, 'sawtooth', 0.09);
        for (k = 0; k < 2; k++) drum(c, out, t0 + k * beat * 2, 'kick', 0.21);
        drum(c, out, t0 + beat * 3.5, 'kick', 0.16);
        drum(c, out, t0 + beat, 'clap', 0.06); drum(c, out, t0 + beat * 3, 'clap', 0.06);
        for (s = 0; s < 8; s++) bassNote(c, out, t0 + s * (bar / 8), pc.r - 12, 0.085, beat * 0.32);
        tone(c, out, t0 + beat * 3.75, 0.12, midi(ch[1] + 24), 'square', 0.022, { a: 0.003, d: 0.1, s: 0.01 });

      } else if (style === 'synth') {
        ch.forEach(function (n) { tone(c, out, t0, bar * 0.98, midi(n), 'sawtooth', 0.028, { a: 0.15, d: bar * 0.6, s: 0.7 }); });
        for (s = 0; s < 16; s++) tone(c, out, t0 + s * (bar / 16), 0.12, midi(ch[s % 4] + 24), 'triangle', 0.024, { a: 0.003, d: 0.1, s: 0.01 });
        bassNote(c, out, t0, pc.r - 12, 0.11, bar * 0.95);
        for (k = 0; k < 2; k++) drum(c, out, t0 + k * beat * 2, 'kick', 0.18);
        drum(c, out, t0 + beat, 'snare', 0.04); drum(c, out, t0 + beat * 3, 'snare', 0.04);
        for (s = 0; s < 8; s++) drum(c, out, t0 + s * (bar / 8), 'hat', 0.018);

      } else if (style === 'news') {
        for (s = 0; s < 4; s++) stab(c, out, t0 + s * beat + beat * 0.5, [ch[0], ch[2]], 0.05, 'triangle', 0.14);
        for (q = 0; q < 4; q++) bassNote(c, out, t0 + q * beat, pc.r - 12, 0.13, beat * 0.42);
        for (k = 0; k < 2; k++) drum(c, out, t0 + k * beat * 2, 'kick', 0.18);
        for (s = 0; s < 8; s++) drum(c, out, t0 + s * (bar / 8), 'tick', 0.02);

      } else if (style === 'calm') {
        ch.forEach(function (n, ii) { piano(c, out, t0 + ii * beat, n, 0.07, beat * 1.7); });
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

      } else if (style === 'jazz') {
        var walk = [pc.r - 12, ch[1] - 12, ch[2] - 12, ch[0] + 9 - 12];
        for (q = 0; q < 4; q++) bassNote(c, out, t0 + q * beat, walk[q], 0.11, beat * 0.85);
        stab(c, out, t0, ch, 0.045, 'triangle', 0.5);
        stab(c, out, t0 + beat * 2.5, ch, 0.036, 'triangle', 0.5);
        for (q = 0; q < 4; q++) drum(c, out, t0 + q * beat, 'ride', 0.026);
        for (q = 0; q < 4; q++) drum(c, out, t0 + q * beat + beat * 0.66, 'ride', 0.02);
        drum(c, out, t0 + beat, 'snare', 0.022); drum(c, out, t0 + beat * 3, 'snare', 0.022);

      } else if (style === 'bossa') {
        var bpat = [0.5, 1.5, 2.5, 3.5];
        bpat.forEach(function (bt, ii) {
          pluck(c, out, t0 + beat * bt, ch[(ii + 1) % 4] + 12, 0.05, 0.45);
          pluck(c, out, t0 + beat * bt + 0.08, ch[(ii + 2) % 4] + 12, 0.032, 0.4);
        });
        bassNote(c, out, t0, pc.r - 12, 0.1, beat * 1.7);
        bassNote(c, out, t0 + beat * 2, pc.r - 12, 0.08, beat * 1.4);
        bassNote(c, out, t0 + beat * 3.5, ch[2] - 12, 0.06, beat * 0.4);
        for (s = 0; s < 8; s++) drum(c, out, t0 + s * (bar / 8), 'shaker', 0.016);
        drum(c, out, t0 + beat, 'snare', 0.014); drum(c, out, t0 + beat * 3, 'snare', 0.014);

      } else if (style === 'ambient') {
        ch.forEach(function (n) { padNote(c, out, t0, bar * 1.03, n, 0.05); });
        bassNote(c, out, t0, pc.r - 24, 0.11, bar * 1.03);
        piano(c, out, t0 + beat * 2, ch[0] + 24, 0.04, 2.2);
        if (b % 4 === 0) swell(c, out, t0, bar * 4, 0.045);

      } else if (style === 'guitar') {
        bassNote(c, out, t0, pc.r - 12, 0.1, beat * 1.8);
        bassNote(c, out, t0 + beat * 2, pc.r - 12, 0.085, beat * 1.6);
        var gpat = [1, 2, 3, 2, 1, 2, 3, 2];
        for (s = 0; s < 8; s++) pluck(c, out, t0 + s * (bar / 8), ch[gpat[s] % ch.length] + 12, 0.05, 0.55);
        for (s = 0; s < 8; s++) drum(c, out, t0 + s * (bar / 8), 'shaker', 0.014);

      } else if (style === 'cinematic') {
        ch.forEach(function (n) { padNote(c, out, t0, bar * 1.02, n, 0.045); });
        bassNote(c, out, t0, pc.r - 24, 0.12, bar * 1.02);
        piano(c, out, t0 + beat * 2, ch[0] + 24, 0.045, 1.5);
        if (b % 2 === 0) swell(c, out, t0, bar * 2, 0.05);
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
  function bgmLabel(id) {
    if (id === 'user') return state.userName ? '내 음악 · ' + state.userName : '내 음악 파일';
    if (id === 'off') return '음악 없음';
    return BGM_INFO[id] ? BGM_INFO[id].name : '음악 없음';
  }
  function syncBgmUI() {
    var id = state.audio.style;
    var sel = $('#bgmSel');
    if (sel && sel.value !== id) sel.value = id;
    $$('.bgm-card').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.bgm === id ? 'true' : 'false'); });
    $$('.bgm-extra button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.bgm === id ? 'true' : 'false'); });
    var ub = $('.bgm-extra [data-bgm="user"]');
    if (ub) ub.disabled = !state.userBuffer;
    var now = $('#bgmNow');
    if (now) now.textContent = bgmLabel(id);
    var drop = $('#musicDrop');
    if (drop) drop.classList.toggle('has', !!state.userBuffer);
  }
  function applyBgm(v) {
    if (v === 'user' && !state.userBuffer) { toast('먼저 내 음악 파일을 첨부해 주세요. (MP3·WAV·M4A·AAC)', true); return; }
    if (v !== 'user' && v !== 'off' && !BGM_INFO[v]) return;
    state.audio.style = v;
    AE.bgm = null; AE.bgmKey = '';
    try { localStorage.setItem('sp_bgm', v); } catch (e) { }
    syncBgmUI();
    updateMetaLine();
    if (!playing) ensureBgm(timelineTotal()).then(function () { draw(drawingTime); });
  }
  $('#bgmSel').addEventListener('change', function (e) {
    var v = e.target.value;
    applyBgm(v);
    if (state.audio.style !== v) e.target.value = state.audio.style;
  });
  $('#bgmGrid').addEventListener('click', function (e) {
    var b = e.target.closest('.bgm-card');
    if (b) applyBgm(b.dataset.bgm);
  });
  var bgmExtra = $('.bgm-extra');
  if (bgmExtra) bgmExtra.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-bgm]');
    if (b) applyBgm(b.dataset.bgm);
  });
  $('#vol').addEventListener('input', function (e) { setVolume(Number(e.target.value) / 100); });
  $('#wmInput').addEventListener('input', function (e) {
    var v = String(e.target.value || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    state.watermark = v;
    try { localStorage.setItem('sp_wm', v); } catch (err) { }
    var note = $('#wmNote');
    if (note) {
      note.innerHTML = v
        ? '<b>' + escapeHtml(v) + '</b> — 영상 하단에 작게 표시됩니다.'
        : '입력하면 영상 <b>하단에 작게</b> 표시됩니다. 비워두면 워터마크 없이 저장됩니다.';
    }
    if (state.step === 3) draw(drawingTime);
  });

  function updateMetaLine() {
    var total = timelineTotal();
    var bgmName = bgmLabel(state.audio.style);
    var vName = VOICES[state.voice] ? VOICES[state.voice].name : state.voice;
    $('#metaLine').innerHTML =
      '<span class="tag">장면 ' + state.scenes.length + '</span>' +
      '<span class="tag">' + fmtTime(total) + '</span>' +
      '<span class="tag">사진 ' + state.photos.length + '장</span>' +
      '<span class="tag">음악 ' + escapeHtml(bgmName) + '</span>' +
      '<span class="tag">목소리 ' + escapeHtml(vName) + ' · ' + state.speed.toFixed(1) + 'x' + (state.ttsOn ? '' : ' (미생성)') + '</span>' +
      (state.platform === 'shop' ? '<span class="tag">쇼핑</span>' : '') +
      (state.platform === 'family' ? '<span class="tag">가족 추억</span>' : '');
    $('#resTxt').textContent = '1080×1920 · ' + fmtTime(total);
  }

  function updateShopPreview() {
    var el = $('#sbPreview');
    if (!el) return;
    var s = state.shop;
    var parts = [];
    if (s.name) parts.push(escapeHtml(s.name));
    if (s.price) parts.push(escapeHtml(s.price));
    if (s.deal) parts.push(escapeHtml(s.deal));
    el.innerHTML = parts.length
      ? parts.join(' · ') + '<br><span style="color:#a37a3a">상단 배지 ' + (s.topOn ? '켜짐' : '꺼짐') + ' · 하단 리본 ' + (s.bottomOn ? '켜짐' : '꺼짐') + '</span>'
      : '상품명과 가격을 넣으면 영상 위에 그대로 표시됩니다.';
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
    state.shop = { name: '', price: '', deal: '', points: '', review: '', brand: '', topOn: true, bottomOn: true };
    state.family = { title: '', place: '', date: '', note: '' };
    if ($('#keywordInput')) $('#keywordInput').value = '';
    ['#productName', '#productPrice', '#productDeal', '#productPoints', '#productBrand', '#shopReview', '#shopUrl', '#familyTitle', '#familyPlace', '#familyDate', '#familyNote'].forEach(function (sel) { var el = $(sel); if (el) el.value = ''; });
    ['#badgeTop', '#badgeBottom'].forEach(function (sel) { var el = $(sel); if (el) el.checked = true; });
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
          syncBgmUI();
          try { localStorage.setItem('sp_bgm', 'user'); } catch (e) { }
          updateMetaLine();
          toast('내 음악을 배경음으로 넣었습니다. 영상 길이에 맞춰 반복됩니다.');
          ensureBgm(timelineTotal()).then(function () { if (state.step === 3) draw(drawingTime); });
        }, function () {
          $('#musicName').textContent = 'MP3 · WAV · M4A · AAC · 영상 길이에 맞춰 반복됩니다';
          toast('이 음악 파일은 브라우저에서 읽지 못했습니다. MP3·WAV·M4A로 다시 시도해 주세요.', true);
        });
      } catch (e) {
        $('#musicName').textContent = 'MP3 · WAV · M4A · AAC · 영상 길이에 맞춰 반복됩니다';
        toast('음악 파일을 읽지 못했습니다.', true);
      }
    };
    fr.onerror = function () { $('#musicName').textContent = 'MP3 · WAV · M4A · AAC · 영상 길이에 맞춰 반복됩니다'; toast('파일을 읽지 못했습니다.', true); };
    fr.readAsArrayBuffer(file);
  }
  function clearMusic() {
    state.userBuffer = null; state.userName = '';
    $('#musicName').textContent = 'MP3 · WAV · M4A · AAC · 영상 길이에 맞춰 반복됩니다';
    $('#musicClear').classList.add('hidden');
    if (state.audio.style === 'user') applyBgm('bright');
    syncBgmUI();
    updateMetaLine();
    toast('내 음악을 뺐습니다.');
  }

  /* ---------------- events ---------------- */
  function collectInputs() {
    state.title = $('#titleInput').value;
    state.body = $('#bodyInput').value;
    if ($('#keywordInput')) state.keyword = $('#keywordInput').value;
    if ($('#productName')) {
      state.shop.name = $('#productName').value;
      state.shop.price = $('#productPrice').value;
      state.shop.deal = $('#productDeal').value;
      state.shop.points = $('#productPoints').value;
      state.shop.review = $('#shopReview').value;
      state.shop.brand = $('#productBrand').value;
    }
    if ($('#familyTitle')) {
      state.family.title = $('#familyTitle').value;
      state.family.place = $('#familyPlace').value;
      state.family.date = $('#familyDate').value;
      state.family.note = $('#familyNote').value;
    }
  }
  function sourceKey() {
    if (sceneSource() === 'shop') {
      return 'shop|' + state.shop.name + '|' + state.shop.price + '|' + state.shop.deal + '|' + state.shop.points + '|' + state.shop.review.length;
    }
    if (sceneSource() === 'family') {
      return 'family|' + state.family.title + '|' + state.family.place + '|' + state.family.date + '|' + state.family.note;
    }
    return sceneSource() + '|' + (state.keyword || '').slice(0, 40);
  }
  function enterStep2(fromKeyword) {
    collectInputs();
    if (state.platform === 'family') {
      if (!state.photos.length && !(state.family.title || '').trim() && !(state.family.note || '').trim()) {
        toast('가족 사진을 올리거나 제목·메모를 먼저 넣어 주세요.', true);
        try { $('#familyTitle').focus(); } catch (e) { }
        return;
      }
      if (!state.photos.length) ensureKeywordPhotos(state.family.title || '우리 가족');
      if (!state.scenes.length || fromKeyword || (state.sceneKey && state.sceneKey !== sourceKey())) rebuildScenes();
      else renderScenes();
      goStep(2);
      return;
    }
    if (state.platform === 'shop') {
      if (!state.shop.name.trim()) {
        toast('상품명을 먼저 넣어 주세요. 예) 접이식 무선 선풍기', true);
        try { $('#productName').focus(); } catch (e) { }
        return;
      }
      prefillShopFromReview();
      if (!state.photos.length) ensureKeywordPhotos(state.shop.name);
      if (!state.scenes.length || fromKeyword || (state.sceneKey && state.sceneKey !== sourceKey())) rebuildScenes();
      else renderScenes();
      goStep(2);
      return;
    }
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
  ['#productName', '#productPrice', '#productDeal', '#productPoints', '#productBrand', '#shopReview'].forEach(function (sel) {
    var el = $(sel);
    if (!el) return;
    el.addEventListener('input', function () {
      collectInputs();
      updateShopPreview();
      scheduleCompare();
    });
  });
  ['#familyTitle', '#familyPlace', '#familyDate', '#familyNote'].forEach(function (sel) {
    var el = $(sel);
    if (!el) return;
    el.addEventListener('input', function () {
      collectInputs();
      scheduleCompare();
    });
  });
  $('#familyGo').addEventListener('click', function () { enterStep2(true); });
  $('#shopGo').addEventListener('click', function () { enterStep2(true); });
  $('#shopExtract').addEventListener('click', extractShopUrl);
  $('#shopUrl').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); extractShopUrl(); } });
  $('#reviewSearch').addEventListener('click', importBlogReviews);
  $('#reviewAnalyze').addEventListener('click', function () { runReviewAnalysis(false); });
  ['#badgeTop', '#badgeBottom'].forEach(function (sel) {
    var el = $(sel);
    if (!el) return;
    el.addEventListener('change', function (e) {
      if (sel === '#badgeTop') state.shop.topOn = e.target.checked;
      else state.shop.bottomOn = e.target.checked;
      updateShopPreview();
      if (state.step === 3) draw(drawingTime);
    });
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
      var wm = localStorage.getItem('sp_wm');
      if (wm) {
        state.watermark = String(wm).slice(0, 24);
        var wmEl = $('#wmInput');
        if (wmEl) wmEl.value = state.watermark;
        var wmNote = $('#wmNote');
        if (wmNote) wmNote.innerHTML = '<b>' + escapeHtml(state.watermark) + '</b> — 영상 하단에 작게 표시됩니다.';
      }
    } catch (e) { }
    try { setVoice(state.voice); } catch (e) { }
    try { setSpeed(state.speed, true); } catch (e) { }
    try { syncBgmUI(); } catch (e) { }
    renderPhotos();
    updateBodyCount();
    drawEmpty();
    renderCompare();
    setExt('주소를 넣고 <b>가져오기</b>를 누르면 글을 읽어 옵니다. 막히면 본문을 붙여넣거나 키워드·사진만으로도 만들 수 있습니다.', '');

  }
  init();
})();
