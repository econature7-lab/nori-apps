/* 쇼츠픽 SHORTS PICK — 글·사진 → 9:16 쇼츠 (서버 없음, 전부 브라우저에서) */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var MAX_PHOTOS = 50;         // 사진 최대 50장 (폰·PC 같은 상한)
  var PHOTO_EDGE = 1280;       // 올릴 때 긴 변 1280px로 줄여 메모리 절약 (iOS 사파리 대비)
  var PHOTO_Q = 0.82;          // JPEG 품질
  var THUMB_EDGE = 360;        // 목록용 작은 썸네일
  var MAX_TOTAL_SEC = 150;     // 사진이 아주 많아도 영상은 2분 반을 넘기지 않게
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
    template: 't01',        // 템플릿 24종 중 선택
    titleL1: '',            // 상단 고정 제목 1줄(흰색)
    titleL2: '',            // 상단 고정 제목 2줄(포인트 색)
    voiceMode: 'nokey',     // 'nokey' = 자막+음악 / 'key' = 내 Gemini 키로 AI 성우·대본
    voices: [],           // { buffer, dur } per scene
    ttsOn: false,
    voice: 'Kore',
    speed: 1,
    userBuffer: null,
    userName: '',
    watermark: '',        // 내 채널명·이니셜 (비우면 영상에 아무것도 그리지 않음)
    photoFit: 'contain',  // 'contain' = 흐린 배경 + 원본 전체 보기 / 'cover' = 꽉 채우기
    brandOn: true,        // 상단 SHORTS PICK 로고 표시
    audio: { style: 'bright', vol: 0.85 },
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
    if (n === 3) {
      updateShopPreview();
      fillTitleInputs(false);
      syncTemplateUI();
      drawingTime = 0.28; draw(drawingTime); updateTime(drawingTime); updateMetaLine();
    }
    if (n === 2) { fillTitleInputs(false); syncVoiceMode(); }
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
        var prox = 'https://wsrv.nl/?url=' + enc(u) + '&w=1280&output=jpg&q=85&we';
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

  function canvasJpeg(cv, q) {
    return new Promise(function (res) {
      try { cv.toBlob(function (b) { res(b || null); }, 'image/jpeg', q); }
      catch (e) { res(null); }
    });
  }

  /* 폰 원본(4000×3000 등)을 그대로 메모리에 올리면 50장에서도 iOS 사파리가 버티지 못합니다.
     긴 변 1280px JPEG(0.82)로 줄인 본사진 + 360px 목록용 썸네일을 따로 만들어 담습니다.
     원본은 한 장씩만 잠깐 디코딩하고 바로 놓아 줍니다. */
  function preparePhoto(file) {
    var url = URL.createObjectURL(file);
    return loadImage(url).then(function (im) {
      var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
      if (!iw || !ih) throw new Error('size');
      var edge = Math.max(iw, ih);
      var small = edge <= PHOTO_EDGE && file.size <= 600 * 1024 && /image\/(jpe?g|webp|png)/i.test(file.type || '');
      if (small) { URL.revokeObjectURL(url); return { main: file, thumb: null, w: iw, h: ih, small: true }; }
      var scale = Math.min(1, PHOTO_EDGE / edge);
      var w = Math.max(1, Math.round(iw * scale)), h = Math.max(1, Math.round(ih * scale));
      var cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      var c2 = cv.getContext('2d');
      c2.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in c2) c2.imageSmoothingQuality = 'high';
      c2.drawImage(im, 0, 0, w, h);
      var ts = Math.min(1, THUMB_EDGE / Math.max(w, h));
      var tv = document.createElement('canvas');
      tv.width = Math.max(1, Math.round(w * ts)); tv.height = Math.max(1, Math.round(h * ts));
      var tc = tv.getContext('2d');
      tc.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in tc) tc.imageSmoothingQuality = 'high';
      tc.drawImage(cv, 0, 0, tv.width, tv.height);
      return Promise.all([canvasJpeg(cv, PHOTO_Q), canvasJpeg(tv, 0.78)]).then(function (bs) {
        URL.revokeObjectURL(url);
        try { im.removeAttribute('src'); } catch (e) { }
        if (!bs[0]) throw new Error('encode');
        cv.width = cv.height = 0; tv.width = tv.height = 0;
        return { main: bs[0], thumb: bs[1], w: w, h: h, small: false };
      });
    }, function () { URL.revokeObjectURL(url); throw new Error('decode'); });
  }

  function addBlobPhoto(blob, name, kind) {
    if (state.photos.length >= MAX_PHOTOS) return Promise.resolve(null);
    return preparePhoto(blob).then(function (r) {
      if (state.photos.length >= MAX_PHOTOS) return null;
      var url = URL.createObjectURL(r.main);
      var turl = r.thumb ? URL.createObjectURL(r.thumb) : url;
      return loadImage(url).then(function (im) {
        var p = {
          id: ++photoSeq, name: name || 'photo.jpg', url: url, thumb: turl, img: im,
          kind: kind || 'upload', w: r.w, h: r.h, bytes: r.main.size, shortened: !r.small
        };
        state.photos.push(p);
        return p;
      }).catch(function () {
        URL.revokeObjectURL(url);
        if (r.thumb) URL.revokeObjectURL(turl);
        return null;
      });
    }).catch(function () { return null; });
  }

  function addFiles(files) {
    var list = Array.prototype.slice.call(files || []).filter(function (f) {
      return /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);
    });
    if (!list.length) { toast('이미지 파일만 넣을 수 있어요.', true); return; }
    var onlyPlaceholders = state.photos.length > 0 && state.photos.every(function (p) { return p.kind === 'placeholder'; });
    if (onlyPlaceholders) {
      state.photos.forEach(function (p) { releasePhoto(p); });
      state.photos = [];
    }
    var room = MAX_PHOTOS - state.photos.length;
    if (room <= 0) { toast('사진은 ' + MAX_PHOTOS + '장까지입니다.', true); return; }
    if (list.length > room) { toast('사진은 ' + MAX_PHOTOS + '장까지라 ' + room + '장만 담았습니다.'); list = list.slice(0, room); }
    var total = list.length, done = 0, failed = 0;
    setExt('<b>0 / ' + total + '</b>장 · 사진을 줄여 담는 중입니다…', '', true);
    list.reduce(function (chain, f) {
      return chain.then(function () {
        return addBlobPhoto(f, f.name, 'upload').then(function (p) {
          done++;
          if (!p) failed++;
          if (done === total || done % 2 === 0) {
            setExt('<b>' + done + ' / ' + total + '</b>장 · 긴 변 1280px로 줄여 담는 중입니다.', '', true);
          }
        });
      });
    }, Promise.resolve()).then(function () {
      renderPhotos();
      $('#extStatus').className = 'ext-status';
      var msg = '사진 ' + (total - failed) + '장을 담았습니다.';
      if (failed) msg = '사진 ' + (total - failed) + '장을 담았습니다. ' + failed + '장은 읽지 못했어요(HEIC·용량 확인).';
      toast(msg, failed > 0);
    });
  }

  function releasePhoto(p) {
    if (!p) return;
    try { URL.revokeObjectURL(p.url); } catch (e) { }
    if (p.thumb && p.thumb !== p.url) { try { URL.revokeObjectURL(p.thumb); } catch (e) { } }
  }

  function renderPhotos() {
    try { syncFitUI(); } catch (e) { }
    var grid = $('#photoGrid');
    var frag = document.createDocumentFragment();
    state.photos.forEach(function (p, i) {
      var fig = document.createElement('figure');
      fig.className = 'ph';
      fig.dataset.id = p.id;
      fig.draggable = true;
      fig.innerHTML = '<img alt="사진 ' + (i + 1) + '" loading="lazy" src="' + (p.thumb || p.url) + '">' +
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
    var note = n === 0 ? '4~10장이면 가장 좋아요'
      : n < 4 ? (4 - n) + '장 더 권장'
        : n <= 10 ? '좋아요'
          : n <= 20 ? '많아요 · 2초 남짓으로 넘깁니다'
            : n <= 35 ? '많아요 · 1.5초 남짓으로 넘깁니다'
            : '아주 많아요 · 1초 남짓으로 넘깁니다';
    $('#photoCount').innerHTML = '<b>' + n + '</b> / ' + MAX_PHOTOS + '장 · ' + note;
    grid.classList.toggle('many', n > 24);
    $('#photosBox').classList.toggle('has', n > 0);
    if (state.step === 3) draw(0);
    var tg = $('#tplGrid');
    if (tg && tg.dataset.built === '1') paintTemplateThumbs();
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
    releasePhoto(state.photos[i]);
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
    state.photos.forEach(releasePhoto);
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
  /* 말줄임표로 자르지 않습니다. 넘치면 어절 경계에서 끊고, 남는 조각은 장면을 나눠 담습니다. */
  function shorten(s, max) {
    s = plain(s);
    if (s.length <= max) return s;
    var cut = s.slice(0, max);
    var sp = cut.lastIndexOf(' ');
    if (sp > max * 0.55) cut = cut.slice(0, sp);
    return cut.replace(/[,.·…\s]+$/, '');
  }

  /* ---------------- 자막 큐 (9~15자 한 줄) ---------------- */
  var CUE_MIN_CHARS = 9, CUE_MAX_CHARS = 15;
  var CUE_SEC_PER_CHAR = 0.16, CUE_MIN_SEC = 1.1, CUE_MAX_SEC = 3.0;

  /* 원문 순서를 지키며 어절 경계에서 9~15자 한 줄로 나눕니다. 글자를 잘라 버리지 않습니다. */
  function captionCues(text) {
    var s = plain(text).replace(/\s+/g, ' ').trim();
    if (!s) return [];
    var words = [];
    s.split(' ').filter(Boolean).forEach(function (w) {
      var rest = w;
      while (rest.length > CUE_MAX_CHARS) { words.push(rest.slice(0, CUE_MAX_CHARS)); rest = rest.slice(CUE_MAX_CHARS); }
      if (rest) words.push(rest);
    });
    if (words.length < 2) return [words.join(' ')];
    var parts = packCues(words, CUE_MAX_CHARS, 12);
    var out = [];
    parts.forEach(function (p) {
      var prev = out[out.length - 1];
      if (prev && (p.length < 6 || prev.length < 6) && prev.length + 1 + p.length <= CUE_MAX_CHARS) out[out.length - 1] = prev + ' ' + p;
      else out.push(p);
    });
    return out;
  }

  /* 어절을 몇 개의 큐로 나눌지 정하고, 길이가 고른 어절 경계를 찾습니다. */
  function packCues(words, maxLen, target) {
    var N = words.length;
    var total = words.join(' ').length;
    if (total <= maxLen) return [words.join(' ')];
    var pref = [0];
    for (var i = 0; i < N; i++) pref.push(pref[i] + words[i].length + (i ? 1 : 0));
    function segLen(a, b) { return pref[b + 1] - pref[a]; }
    var k = Math.max(2, Math.round(total / target));
    if (k > N) k = N;
    var ideal = total / k;
    var best = null;
    function rec(start, used, acc, cost) {
      if (used === k) {
        if (start === N && (!best || cost < best.cost)) best = { cost: cost, parts: acc.slice() };
        return;
      }
      for (var end = start; end < N; end++) {
        var L = segLen(start, end);
        if (L > maxLen) break;
        if (N - end - 1 < k - used - 1) break;
        var d = L - ideal;
        var c = d * d + (L < CUE_MIN_CHARS ? (CUE_MIN_CHARS - L) * (CUE_MIN_CHARS - L) * 1.5 : 0);
        acc.push(words.slice(start, end + 1).join(' '));
        rec(end + 1, used + 1, acc, cost + c);
        acc.pop();
      }
    }
    rec(0, 0, [], 0);
    return best ? best.parts : [words.join(' ')];
  }
  function cueDur(text) {
    return clamp(String(text || '').length * CUE_SEC_PER_CHAR, CUE_MIN_SEC, CUE_MAX_SEC);
  }
  /* 장면 하나의 큐 타임라인(장면 시작 기준 상대 시각) — 글자 수에 비례해 배분합니다. */
  function sceneCues(sc) {
    if (!sc) return [];
    var key = sc.text + '|' + sc.dur;
    if (sc._cueKey === key && sc._cues) return sc._cues;
    var texts = captionCues(sc.text);
    var dur = Number(sc.dur) || 2.5;
    var weights = texts.map(cueDur);
    var sum = weights.reduce(function (a, b) { return a + b; }, 0) || 1;
    var list = [], acc = 0;
    texts.forEach(function (t, i) {
      var d = dur * (weights[i] / sum);
      list.push({ text: t, start: acc, dur: d });
      acc += d;
    });
    sc._cues = list; sc._cueKey = key;
    return list;
  }

  /* 46자를 넘는 문장은 어절 경계에서 두 장면으로 나눕니다(… 금지). 두 동강이 비슷한 길이가 되게 끊습니다. */
  function splitLongSentence(s, max) {
    var w = plain(s).replace(/\s+/g, ' ').trim();
    max = max || 46;
    if (!w) return [];
    if (w.length <= max) return [w];
    var words = w.split(' ');
    var n = Math.max(2, Math.ceil(w.length / max));
    var targetLen = w.length / n;
    var parts = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var t = words[i];
      if (t.length > max) {
        if (cur) { parts.push(cur); cur = ''; }
        for (var k = 0; k < t.length; k += max) parts.push(t.slice(k, k + max));
        continue;
      }
      var test = cur ? cur + ' ' + t : t;
      if (test.length > max) { parts.push(cur); cur = t; continue; }
      cur = test;
      var left = words.length - i - 1;
      var needParts = n - parts.length - 1;
      if (needParts > 0 && cur.length >= targetLen * 0.9 && left >= needParts) { parts.push(cur); cur = ''; }
    }
    if (cur) parts.push(cur);
    var merged = [];
    parts.forEach(function (p) {
      var prev = merged[merged.length - 1];
      if (prev && (p.length < 8 || prev.length < 8) && prev.length + 1 + p.length <= max + 8) merged[merged.length - 1] = prev + ' ' + p;
      else merged.push(p);
    });
    return merged;
  }

  function scoreSentence(s) {
    var v = 0;
    if (/\d/.test(s)) v += 3;
    if (/(원|분|시간|시|개|장|곳|명|km|kg|%|박|일차)/.test(s)) v += 2;
    if (/(추천|주의|팁|중요|필수|결론|정리|방법|순서|비법|포인트)/.test(s)) v += 2;
    if (s.length >= 18 && s.length <= 72) v += 2;
    if (s.length < 12) v -= 3;
    if (/(랑|하고|이고|이며|지만|는데|해서|으로|에서|부터|까지|보다|처럼|라고|다고|면서|거나|든지)$/.test(s.replace(/[.!?。？！]$/, ''))) v -= 4;
    if (/(다|요|니다|습니다|합니다|해요|예요|이에요|죠|네요|군요)[.!?。？！]?$/.test(s)) v += 3;
    return v;
  }
  /* 원문 순서를 지킵니다. 중간에 빠지는 문장은 한 번에 하나까지만 허용합니다. */
  function pickSequential(sents, need) {
    if (!sents.length) return [];
    need = clamp(need, 1, sents.length);
    if (need >= sents.length) return sents.slice(0, need);
    var scores = sents.map(scoreSentence);
    var best = null;
    for (var start = 0; start < sents.length; start++) {
      var picks = [], skipRun = 0, i = 0;
      while (picks.length < need && i < sents.length) {
        var idx = (start + i) % sents.length;
        var remaining = sents.length - i - 1;
        var canSkip = skipRun < 1 && remaining >= (need - picks.length);
        if (canSkip && scores[idx] < 1) { skipRun++; i++; continue; }
        picks.push(idx); skipRun = 0; i++;
      }
      if (picks.length < need) continue;
      var total = picks.reduce(function (a, idx) { return a + scores[idx]; }, 0);
      if (!best || total > best.total) best = { picks: picks, total: total };
    }
    if (!best) return sents.slice(0, need);
    return best.picks.sort(function (a, b) { return a - b; }).map(function (idx) { return sents[idx]; });
  }

  function toScenes(texts, style) {
    return texts.filter(Boolean).map(function (text) {
      var t = plain(text);
      return { text: t, narration: '', dur: durationFor(t, style) };
    });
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
    var ttl = plain(title || (sents[0] || '')).trim();
    if (!sents.length && !ttl) return [];
    if (!sents.length) sents = [ttl];

    var bodyLines = [];
    pickSequential(sents, Math.max(1, n - 1)).forEach(function (s) {
      splitLongSentence(s, 46).forEach(function (p) { bodyLines.push(p); });
    });
    if (bodyLines.length > n - 1) bodyLines = bodyLines.slice(0, n - 1);

    var out = [];
    if (style === 'hook') {
      var h = hookLines(title, body);
      out.push(h[0]);
      bodyLines.slice(0, Math.max(1, n - 2)).forEach(function (s) { out.push(s); });
      out.push(bodyLines.length ? '저장해 두고 필요할 때 다시 보세요' : h[1]);
    } else if (style === 'detail') {
      bodyLines.forEach(function (s) { out.push(s); });
      out.push('끝까지 봐주셔서 고맙습니다');
    } else {
      bodyLines.forEach(function (s) { out.push(s); });
      out.push('저장해 두고 필요할 때 다시 보세요');
    }
    if (!out.length) out = [ttl];
    return toScenes(out.slice(0, Math.max(3, n)), style);
  }

  /* 장면 길이는 표시될 큐(9~15자)의 호흡으로 정합니다. */
  function durationFor(text, style) {
    var cues = captionCues(text);
    if (!cues.length) return 2.4;
    var sum = 0;
    cues.forEach(function (t) { sum += cueDur(t); });
    var base = sum + 0.25;
    if (style === 'hook') base -= 0.15;
    if (style === 'detail') base += 0.2;
    return Math.round(clamp(base, 2.0, 6.5) * 10) / 10;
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
    var out = [];
    pairs.forEach(function (p) {
      var narr = String(p[1] || '').trim();
      if (narr.length > 200) narr = narr.slice(0, 200);
      splitLongSentence(p[0], 46).forEach(function (text) {
        out.push({ text: text, narration: narr, dur: durationFor(text, style) });
      });
    });
    return out;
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

  /* 사진 장수에 맞는 한 장당 호흡(초). 사진이 적으면 자막 읽는 시간을 그대로 쓰고,
     많아질수록 짧게 넘겨 하이라이트처럼 보이게 합니다. */
  function photoTempo(n) {
    if (n <= 8) return 2.2;
    if (n <= 12) return 1.9;
    if (n <= 20) return 1.8;
    if (n <= 35) return 1.5;
    if (n <= 60) return 1.3;
    return 1.1;
  }

  /* 사진이 대본 장면보다 많으면 사진 한 장에 장면 하나로 늘리고,
     자막은 사진들 사이에 고르게 나눠 끼웁니다. (빈 자막 장면은 사진만 조용히 넘어감)
     전체 길이가 너무 길어지면 2분 반을 넘지 않게 한 장당 길이를 조금 더 조입니다. */
  function spreadToPhotos(scenes, pc) {
    if (!scenes || !scenes.length || !pc || pc < 2 || pc <= scenes.length) return scenes;
    var k = scenes.length, tempo = photoTempo(pc);
    var at = {};
    for (var j = 0; j < k; j++) {
      var pos = k === 1 ? 0 : Math.round(j * (pc - 1) / (k - 1));
      var guard = 0;
      while (at[pos] !== undefined && guard++ < pc) { pos = (pos + 1) % pc; }
      at[pos] = scenes[j];
    }
    var out = [];
    for (var i = 0; i < pc; i++) {
      var b = at[i];
      out.push({
        text: b ? b.text : '',
        narration: b ? (b.narration || '') : '',
        dur: Math.max(1, Math.round((b ? Math.max(tempo, Number(b.dur) || tempo) : tempo) * 10) / 10)
      });
    }
    var total = out.reduce(function (a, s) { return a + s.dur; }, 0);
    if (total > MAX_TOTAL_SEC) {
      var k2 = MAX_TOTAL_SEC / total;
      out.forEach(function (s) { s.dur = Math.max(0.9, Math.round(s.dur * k2 * 10) / 10); });
    }
    return out;
  }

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
    dropTitleDuplicate();
    state.scenes = spreadToPhotos(state.scenes, photos);
    state.voices = [];
    state.ttsOn = false;
    state.sceneKey = sourceKey();
    renderScenes();
    renderCompare();
  }

  /* 상단 제목과 첫 장면 자막이 같은 말이면 자막을 하나 줄입니다. */
  function dropTitleDuplicate() {
    if (state.scenes.length < 2) return;
    var t = (titleLines().join(' ') || defaultTitle() || '').replace(/\s+/g, ' ').trim();
    if (!t) return;
    var first = plain(state.scenes[0].text).replace(/\s+/g, ' ').trim();
    if (!first) return;
    if (first === t || (first.length >= 6 && t.indexOf(first) >= 0) || (t.length >= 6 && first.indexOf(t) >= 0)) state.scenes.shift();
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
          ? '<div class="thumb"><img alt="장면 ' + (i + 1) + ' 사진" loading="lazy" src="' + (ph.thumb || ph.url) + '"><span>' + (i + 1) + '</span></div>'
          : '<div class="thumb ph-empty"><span>' + (i + 1) + '</span><b>사진<br>넣기</b></div>') +
        '<div><textarea class="cap" maxlength="120" aria-label="장면 ' + (i + 1) + ' 자막" placeholder="화면에 크게 나올 자막">' + escapeHtml(sc.text) + '</textarea>' +
        '<div class="narr-label">대본 <span style="font-weight:600;color:#a0a8bd">(음성으로 읽을 문장 · 비우면 자막을 읽습니다)</span></div>' +
        '<textarea class="narr" maxlength="200" aria-label="장면 ' + (i + 1) + ' 대본" placeholder="비우면 자막을 그대로 읽습니다">' + escapeHtml(sc.narration || '') + '</textarea>' +
        '<div class="meta"><span class="dur">' + (sc.text
          ? Math.round(sc.dur * 10) / 10 + '초 · ' + sc.text.length + '자 · 한 줄 ' + Math.max(1, captionCues(sc.text).length) + '큐'
          : Math.round(sc.dur * 10) / 10 + '초 · 사진만') + '</span><span>' + (i === 0 ? '첫 장면' : i === state.scenes.length - 1 ? '마지막' : '장면 ' + (i + 1)) + '</span></div></div>' +
        '<div class="side"><button type="button" data-move="-1" aria-label="위로">↑</button><button type="button" data-move="1" aria-label="아래로">↓</button><button type="button" class="del" data-del="1" aria-label="장면 빼기">✕</button></div>';
      frag.appendChild(row);
    });
    list.innerHTML = '';
    list.appendChild(frag);
    list.classList.toggle('many', state.scenes.length > 12);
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
      arr = spreadToPhotos(arr, state.photos.length);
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
  var SERIF = '"Nanum Myeongjo", "Noto Serif KR", Georgia, "Times New Roman", serif';
  var dbg = (window.__shortsPick = window.__shortsPick || {});

  /* ── 프레임 5종 — 사진 자리와 여백만 다릅니다 ───────────────── */
  var FRAMES = {
    full: { id: 'full', name: '풀스크린 9:16', photo: null, bg: '#0a0c14', light: false, titleY: 132, titleSize: 84 },
    cine: { id: 'cine', name: '시네마 와이드 4:5', photo: [0, 96, 1080, 1350], bg: '#06070c', light: false, titleY: 128, titleSize: 82, scrimTop: true },
    mag: { id: 'mag', name: '매거진 화이트', photo: [60, 392, 960, 1040], bg: '#f6f3ec', light: true, titleY: 132, titleSize: 82 },
    dark: { id: 'dark', name: '다크 에디토리얼', photo: [70, 322, 940, 1120], bg: '#0d0f12', light: false, titleY: 132, titleSize: 80, radius: 26, hairline: true },
    card: { id: 'card', name: '폴라로이드 카드', photo: [116, 300, 848, 780], bg: '#e9e2d6', light: true, titleY: 1112, titleSize: 60, card: [92, 246, 896, 1080], radius: 6 }
  };

  /* ── 자막 스타일 8종 — 한 줄 자막의 모양만 바꿉니다 ─────────── */
  var CAPS = {
    clean: { id: 'clean', name: '클린 섀도우', ink: '#ffffff', lightInk: '#15161d', accent: '#ffd54a', lightAccent: '#c8552e', box: null, shadow: true },
    strip: { id: 'strip', name: '다크 스트립', ink: '#ffffff', accent: '#ffd54a', box: 'strip' },
    yellow: { id: 'yellow', name: '옐로우 하이라이트', ink: '#1b1403', accent: '#ff9f43', box: '#ffd84d' },
    coral: { id: 'coral', name: '코랄 팝', ink: '#ff6b8a', lightInk: '#e33a5f', accent: '#ffd54a', lightAccent: '#c8552e', box: null, shadow: true },
    mint: { id: 'mint', name: '네온 민트', ink: '#5ff2c4', lightInk: '#0f9c76', accent: '#5ff2c4', lightAccent: '#0f8f6c', box: null, glow: '#3fe8b0' },
    memo: { id: 'memo', name: '크림 메모', ink: '#2a2620', accent: '#c8552e', box: 'rgba(255,250,238,.96)' },
    sunset: { id: 'sunset', name: '선셋 오렌지', ink: '#ffb15c', lightInk: '#d2721f', accent: '#ff8a3d', lightAccent: '#c8552e', box: 'rgba(26,12,2,.66)' },
    gold: { id: 'gold', name: '골드 세리프', ink: '#f3d79a', lightInk: '#9c7420', accent: '#e8c37a', lightAccent: '#9c7420', box: null, serif: true, shadow: true }
  };

  /* ── 쇼츠픽 자체 제작 템플릿 24종 (이름·디자인 자체 제작) ──── */
  var TEMPLATES = [
    { id: 't01', name: '새벽 브이로그', frame: 'full', cap: 'clean' },
    { id: 't02', name: '정오 뉴스룸', frame: 'full', cap: 'strip' },
    { id: 't03', name: '옐로 체크', frame: 'full', cap: 'yellow' },
    { id: 't04', name: '민트 나이트', frame: 'full', cap: 'mint' },
    { id: 't05', name: '노을 한 줄', frame: 'full', cap: 'sunset' },
    { id: 't06', name: '시네마 나이트', frame: 'cine', cap: 'clean' },
    { id: 't07', name: '필름 스트립', frame: 'cine', cap: 'strip' },
    { id: 't08', name: '코랄 시네마', frame: 'cine', cap: 'coral' },
    { id: 't09', name: '골드 스크린', frame: 'cine', cap: 'gold' },
    { id: 't10', name: '크림 필름', frame: 'cine', cap: 'memo' },
    { id: 't11', name: '매거진 데이', frame: 'mag', cap: 'clean' },
    { id: 't12', name: '옐로 매거진', frame: 'mag', cap: 'yellow' },
    { id: 't13', name: '코랄 매거진', frame: 'mag', cap: 'coral' },
    { id: 't14', name: '크림 매거진', frame: 'mag', cap: 'memo' },
    { id: 't15', name: '골드 매거진', frame: 'mag', cap: 'gold' },
    { id: 't16', name: '다크 에디토리얼', frame: 'dark', cap: 'strip' },
    { id: 't17', name: '네온 다크', frame: 'dark', cap: 'mint' },
    { id: 't18', name: '선셋 다크', frame: 'dark', cap: 'sunset' },
    { id: 't19', name: '골드 다크', frame: 'dark', cap: 'gold' },
    { id: 't20', name: '코랄 다크', frame: 'dark', cap: 'coral' },
    { id: 't21', name: '폴라로이드 크림', frame: 'card', cap: 'memo' },
    { id: 't22', name: '폴라로이드 데이', frame: 'card', cap: 'clean' },
    { id: 't23', name: '폴라로이드 옐로', frame: 'card', cap: 'yellow' },
    { id: 't24', name: '폴라로이드 노을', frame: 'card', cap: 'sunset' }
  ];
  var FRAME_TABS = [
    { id: 'all', name: '전체' },
    { id: 'full', name: '풀스크린' },
    { id: 'cine', name: '시네마' },
    { id: 'mag', name: '매거진' },
    { id: 'dark', name: '다크' },
    { id: 'card', name: '카드' }
  ];

  function tplDef() {
    for (var i = 0; i < TEMPLATES.length; i++) if (TEMPLATES[i].id === state.template) return TEMPLATES[i];
    return TEMPLATES[0];
  }
  function frameDef() { return FRAMES[tplDef().frame] || FRAMES.full; }
  function capDef() { return CAPS[tplDef().cap] || CAPS.clean; }

  /* ── 제목 두 줄 ─────────────────────────────────────────────── */
  function defaultTitle() {
    var t = plain(state.title || '').trim();
    if (t) return t;
    if (state.platform === 'shop' && plain(state.shop.name || '').trim()) return plain(state.shop.name);
    if (state.platform === 'family' && plain(state.family.title || '').trim()) return plain(state.family.title);
    if (state.platform === 'keyword' && plain(state.keyword || '').trim()) return plain(state.keyword);
    if (state.scenes.length) return plain(state.scenes[0].text);
    return '오늘의 기록';
  }
  function splitTitle(t) {
    t = String(t || '').replace(/\s+/g, ' ').trim();
    if (!t) return ['', ''];
    if (t.length <= 14) return [t, ''];
    var words = t.split(' ');
    if (words.length < 2) return [t.slice(0, 14), t.slice(14)];
    var mid = t.length / 2, best = 0, bestDiff = 1e9, acc = 0;
    for (var i = 0; i < words.length - 1; i++) {
      acc += words[i].length + (i ? 1 : 0);
      var d = Math.abs(acc - mid);
      if (d < bestDiff) { bestDiff = d; best = i; }
    }
    var l1 = words.slice(0, best + 1).join(' ');
    var l2 = words.slice(best + 1).join(' ');
    if (l1.length > 16) l1 = l1.slice(0, 16).replace(/[\s,]+$/, '');
    if (l2.length > 16) l2 = l2.slice(0, 16).replace(/[\s,]+$/, '');
    return [l1, l2];
  }
  function titleLines() {
    var l1 = plain(state.titleL1 || '').trim();
    var l2 = plain(state.titleL2 || '').trim();
    if (!l1 && !l2) { var s = splitTitle(defaultTitle()); return [s[0], s[1]]; }
    return [l1, l2];
  }
  function fillTitleInputs(force) {
    if (!state.titleL1 && !state.titleL2 || force) {
      var s = splitTitle(defaultTitle());
      state.titleL1 = s[0]; state.titleL2 = s[1];
      if ($('#titleL1')) $('#titleL1').value = s[0];
      if ($('#titleL2')) $('#titleL2').value = s[1];
    }
  }

  function layoutStage() {
    // CSS keeps 9:16; nothing to compute, but repaint for clarity
    if (state.scenes.length) draw(0);
  }

  function drawPhotoIn(img, p, i, rect, radius, fit) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    var x = rect ? rect[0] : 0, y = rect ? rect[1] : 0, w = rect ? rect[2] : W, h = rect ? rect[3] : H;
    if ((fit || state.photoFit) === 'contain') { drawPhotoContain(img, p, i, x, y, w, h, rect, radius); return; }
    var zoom = (rect ? 1.02 : 1.06) + (rect ? 0.06 : 0.115) * ease(p);
    var base = Math.max(w / iw, h / ih) * zoom;
    var dw = iw * base, dh = ih * base;
    var dir = i % 2 === 0 ? 1 : -1;
    var panX = dir * (p - 0.5) * (rect ? 26 : 44);
    var panY = (p - 0.5) * (rect ? 14 : 22);
    ctx.save();
    if (rect) {
      ctx.beginPath();
      if (radius && ctx.roundRect) ctx.roundRect(x, y, w, h, radius); else ctx.rect(x, y, w, h);
      ctx.clip();
    }
    ctx.drawImage(img, x + (w - dw) / 2 + panX, y + (h - dh) / 2 + panY, dw, dh);
    ctx.restore();
  }

  /* 흐린 배경 — 작은 캔버스로 줄였다가 크게 그려서 흐리게 만듭니다(iOS 사파리에서도 동작) */
  var blurCanvas = null, blurCtx = null;
  var fitLayer = null;   /* { key, cv } — 사진·크기가 바뀔 때만 다시 만드는 배경+그림자 레이어 */

  function rr(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    g.beginPath();
    if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  function drawBlurBackdrop(g, img, x, y, w, h) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    var bw = 96, bh = Math.max(2, Math.round(bw * h / w));
    if (!blurCanvas) { blurCanvas = document.createElement('canvas'); blurCtx = blurCanvas.getContext('2d'); }
    if (blurCanvas.width !== bw || blurCanvas.height !== bh) { blurCanvas.width = bw; blurCanvas.height = bh; }
    blurCtx.clearRect(0, 0, bw, bh);
    blurCtx.imageSmoothingEnabled = true;
    var s = Math.max(bw / iw, bh / ih) * 1.18;
    blurCtx.drawImage(img, (bw - iw * s) / 2, (bh - ih * s) / 2, iw * s, ih * s);
    g.save();
    g.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
    g.drawImage(blurCanvas, x, y, w, h);
    g.fillStyle = 'rgba(9,11,18,.30)';
    g.fillRect(x, y, w, h);
    g.restore();
  }

  /* 배경 + 사진 그림자를 한 장으로 합성해 둡니다(매 프레임 다시 그리지 않아 프레임이 빨라집니다) */
  var fitIdSeq = 0;
  function containLayerFor(img, x, y, w, h, iw, ih) {
    if (!img.__fitId) { try { img.__fitId = ++fitIdSeq; } catch (e) { img.__fitId = 0; } }
    var key = (img.__fitId || 0) + '|' + Math.round(x) + ',' + Math.round(y) + ',' + Math.round(w) + ',' + Math.round(h) + '|' + iw + 'x' + ih;
    if (fitLayer && fitLayer.key === key) return fitLayer.cv;
    var cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.round(w));
    cv.height = Math.max(2, Math.round(h));
    var g = cv.getContext('2d');
    drawBlurBackdrop(g, img, 0, 0, cv.width, cv.height);
    var s = Math.min(cv.width / iw, cv.height / ih);
    var dw = iw * s, dh = ih * s;
    var fx = (cv.width - dw) / 2, fy = (cv.height - dh) / 2;
    var rad = 26;
    g.save();
    g.shadowColor = 'rgba(0,0,0,.46)';
    g.shadowBlur = 44; g.shadowOffsetY = 16;
    g.fillStyle = 'rgba(6,8,14,.55)';
    rr(g, fx, fy, dw, dh, rad); g.fill();
    g.restore();
    fitLayer = { key: key, cv: cv };
    return cv;
  }

  /* 전체 보기 — 배경은 같은 사진을 확대·블러, 가운데는 원본 비율 그대로 깨끗하게 */
  function drawPhotoContain(img, p, i, x, y, w, h, rect, radius) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    var inRect = !!(rect && (x || y || w !== W || h !== H));
    ctx.save();
    if (inRect) {
      ctx.beginPath();
      if (radius && ctx.roundRect) ctx.roundRect(x, y, w, h, radius); else ctx.rect(x, y, w, h);
      ctx.clip();
    }
    var layer = containLayerFor(img, x, y, w, h, iw, ih);
    ctx.drawImage(layer, x, y);
    var zoom = 1 + 0.026 * ease(p);
    var s = Math.min(w / iw, h / ih) * zoom;
    var dw = iw * s, dh = ih * s;
    var dir = i % 2 === 0 ? 1 : -1;
    var cx = x + w / 2 + dir * (p - 0.5) * 8;
    var cy = y + h / 2 + (p - 0.5) * 6;
    var fx = cx - dw / 2, fy = cy - dh / 2;
    var rad = rect ? Math.max(0, Math.min(radius || 14, 30)) : 26;
    ctx.save();
    rr(ctx, fx, fy, dw, dh, rad); ctx.clip();
    ctx.drawImage(img, fx, fy, dw, dh);
    ctx.restore();
    /* 아주 얇은 밝은 테두리 — 흐린 배경 위에서 사진 경계를 깔끔하게 */
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.20)'; ctx.lineWidth = 2;
    rr(ctx, fx + 1, fy + 1, dw - 2, dh - 2, Math.max(0, rad - 1)); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawFrameBase(fr) {
    ctx.fillStyle = fr.bg; ctx.fillRect(0, 0, W, H);
    if (fr.light) {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(255,255,255,.55)');
      g.addColorStop(1, 'rgba(0,0,0,.06)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (fr.id === 'dark' || fr.id === 'cine') {
      var vg = ctx.createRadialGradient(W / 2, H * 0.42, 120, W / 2, H * 0.5, H * 0.85);
      vg.addColorStop(0, 'rgba(255,255,255,.05)');
      vg.addColorStop(1, 'rgba(0,0,0,.55)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }
  }

  function drawCardPlate(fr) {
    var c = fr.card;
    ctx.save();
    ctx.shadowColor = 'rgba(40,30,18,.30)';
    ctx.shadowBlur = 46; ctx.shadowOffsetY = 18;
    ctx.fillStyle = '#fffdf8';
    roundRect(c[0], c[1], c[2], c[3], 10); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(60,50,40,.10)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(c[0] + 44, fr.titleY - 30); ctx.lineTo(c[0] + c[2] - 44, fr.titleY - 30); ctx.stroke();
  }

  function draw(t) {
    drawingT = typeof t === 'number' ? t : drawingT;
    var total = timelineTotal();
    if (!state.photos.length || !total) return drawEmpty();
    var tt = clamp(drawingT, 0, Math.max(0, total - 0.001));
    var sc = sceneAt(tt);
    var photo = state.photos[sc.i % state.photos.length];
    var fr = frameDef(), cp = capDef();
    ctx.clearRect(0, 0, W, H);
    drawFrameBase(fr);
    if (fr.card) drawCardPlate(fr);
    if (photo && photo.img) drawPhotoIn(photo.img, sc.p, sc.i, fr.photo, fr.radius);
    drawChrome(tt, sc, fr, cp);
  }
  function drawEmpty() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#101323'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.font = '700 44px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('사진을 넣으면 여기에 미리보기가 나옵니다', W / 2, H / 2);
    drawWatermark(FRAMES.full);
  }

  function drawProgress(t, light) {
    var n = state.scenes.length;
    if (!n) return;
    if (n > 30) {
      /* 장면이 아주 많을 때 — 한 칸씩은 너무 촘촘해서 전체 진행 한 줄로 보여 줍니다. */
      var x0 = 40, y0 = 30, bw = W - x0 * 2, bh = 7, tot = timelineTotal() || 1;
      ctx.fillStyle = light ? 'rgba(20,22,30,.15)' : 'rgba(255,255,255,.26)';
      roundRect(x0, y0, bw, bh, 4); ctx.fill();
      var f = clamp(t / tot, 0, 1);
      if (f > 0) {
        ctx.fillStyle = light ? 'rgba(20,22,30,.62)' : 'rgba(255,255,255,.94)';
        roundRect(x0, y0, Math.max(6, bw * f), bh, 4); ctx.fill();
      }
      return;
    }
    var gap = n > 24 ? 3 : 6, x1 = 40, barW = (W - x1 * 2 - gap * (n - 1)) / n;
    for (var i = 0; i < n; i++) {
      var bx = x1 + i * (barW + gap);
      ctx.fillStyle = light ? 'rgba(20,22,30,.15)' : 'rgba(255,255,255,.26)';
      roundRect(bx, 30, barW, 7, 4); ctx.fill();
      var fill = clamp((t - sceneStart(i)) / (Number(state.scenes[i].dur) || 2.5), 0, 1);
      if (fill > 0) {
        ctx.fillStyle = light ? 'rgba(20,22,30,.60)' : 'rgba(255,255,255,.94)';
        roundRect(bx, 30, Math.max(2, barW * fill), 7, 4); ctx.fill();
      }
    }
  }

  function drawBrandTag(light) {
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '800 22px ' + FONT;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.fillStyle = light ? 'rgba(24,26,34,.52)' : 'rgba(255,255,255,.80)';
    ctx.fillText('SHORTS PICK', 42, 84);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.restore();
  }

  /* 영상 내내 같은 자리에 남는 제목 — 1줄 흰색, 2줄 포인트 색 */
  function drawTitle(fr, cp) {
    var lines = titleLines();
    if (!lines[0] && !lines[1]) return;
    var size = fr.titleSize || 82;
    var weight = cp.serif ? '700' : '900';
    var fam = cp.serif ? SERIF : FONT;
    var maxW = fr.card ? fr.card[2] - 110 : 950;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = weight + ' ' + size + 'px ' + fam;
    [lines[0], lines[1]].forEach(function (l) {
      if (!l) return;
      while (ctx.measureText(l).width > maxW && size > 32) { size -= 2; ctx.font = weight + ' ' + size + 'px ' + fam; }
    });
    var lineH = Math.round(size * 1.16);
    var top = fr.titleY + lineH / 2;
    var ink1 = fr.light ? '#15161d' : '#ffffff';
    var ink2 = (fr.light && cp.lightAccent) ? cp.lightAccent : (cp.accent || '#ffd54a');
    [lines[0], lines[1]].forEach(function (l, i) {
      if (!l) return;
      ctx.font = weight + ' ' + size + 'px ' + fam;
      ctx.fillStyle = i === 0 ? ink1 : ink2;
      if (fr.light) { ctx.shadowColor = 'rgba(255,255,255,.55)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 0; }
      else { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4; }
      ctx.fillText(l, W / 2, top + i * lineH);
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    });
    ctx.restore();
    dbg.titleBox = { y: fr.titleY, size: size, lines: [lines[0], lines[1]] };
  }

  /* 하단 안전 영역(77~81%)의 한 줄 자막 — 큐 하나만 그립니다 */
  function drawCaption(t, sc, fr, cp) {
    var scene = state.scenes[sc.i] || null;
    var cues = scene ? sceneCues(scene) : [];
    if (!cues.length) { dbg.captionBox = null; dbg.cueCount = 0; return; }
    var rel = t - sc.start;
    var cue = cues[cues.length - 1];
    for (var i = 0; i < cues.length; i++) { if (rel < cues[i].start + cues[i].dur) { cue = cues[i]; break; } }
    var onLight = !!fr.light;
    var ink = (onLight && cp.lightInk) ? cp.lightInk : cp.ink;
    if (cp.id === 'strip') ink = '#ffffff';
    var weight = cp.serif ? '700' : '900';
    var fam = cp.serif ? SERIF : FONT;
    var size = 78;
    ctx.save();
    ctx.font = weight + ' ' + size + 'px ' + fam;
    while (ctx.measureText(cue.text).width > 880 && size > 38) { size -= 2; ctx.font = weight + ' ' + size + 'px ' + fam; }
    var lh = Math.round(size * 1.22);
    var cy = 1520;
    var appear = clamp((rel - cue.start) / 0.10, 0, 1);
    var slide = (1 - appear) * 6;
    ctx.globalAlpha = appear;
    var box = null;
    if (cp.box === 'strip') {
      box = { x: 0, y: cy - lh / 2 - 20, w: W, h: lh + 40, r: 0, fill: 'rgba(8,9,14,.76)' };
    } else if (cp.box) {
      var tw = ctx.measureText(cue.text).width;
      var bw = Math.min(W - 80, tw + 76);
      box = { x: (W - bw) / 2, y: cy - lh / 2 - 16, w: bw, h: lh + 32, r: 20, fill: cp.box };
    }
    if (box) {
      ctx.fillStyle = box.fill;
      roundRect(box.x, box.y + slide, box.w, box.h, box.r); ctx.fill();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = weight + ' ' + size + 'px ' + fam;
    if (cp.glow) { ctx.shadowColor = cp.glow; ctx.shadowBlur = 26; ctx.shadowOffsetY = 0; }
    else if (cp.shadow) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 3; }
    ctx.fillStyle = ink;
    ctx.fillText(cue.text, W / 2, cy + slide);
    ctx.restore();
    dbg.captionBox = { y: cy, size: size, text: cue.text, box: box ? { y: box.y, h: box.h } : null };
    dbg.cueCount = cues.length;
  }

  function drawChrome(t, sc, fr, cp) {
    var light = !!fr.light;
    if (!fr.photo || fr.scrimTop) {
      var gTop = ctx.createLinearGradient(0, 0, 0, 500);
      gTop.addColorStop(0, 'rgba(6,8,16,.76)');
      gTop.addColorStop(0.45, 'rgba(6,8,16,.34)');
      gTop.addColorStop(1, 'rgba(6,8,16,0)');
      ctx.fillStyle = gTop; ctx.fillRect(0, 0, W, 500);
    }
    if (!fr.photo) {
      var gBot = ctx.createLinearGradient(0, H * 0.44, 0, H);
      gBot.addColorStop(0, 'rgba(5,7,14,0)');
      gBot.addColorStop(0.52, 'rgba(5,7,14,.42)');
      gBot.addColorStop(0.78, 'rgba(5,7,14,.80)');
      gBot.addColorStop(1, 'rgba(5,7,14,.94)');
      ctx.fillStyle = gBot; ctx.fillRect(0, H * 0.44, W, H * 0.56);
    }
    drawProgress(t, light);
    if (state.brandOn !== false) drawBrandTag(light);
    drawTitle(fr, cp);
    drawShopTop();
    drawShopBottom();
    drawCaption(t, sc, fr, cp);
    drawWatermark(fr);
  }

  function drawShopTop() {
    if (state.platform !== 'shop' || !state.shop.topOn) return;
    var name = (state.shop.name || '').trim();
    var brand = (state.shop.brand || '').trim();
    if (!name && !brand) return;
    var label = brand || 'SHOP';
    var x = 40, y = 344, h = 58, pad = 18;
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
    var x = 40, y = 1318, w = W - 80, h = 88;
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

  /* 영상 하단 안전 영역의 워터마크 — 입력한 채널명이 있을 때만 그립니다. */
  function drawWatermark(fr) {
    var name = String(state.watermark || '').trim();
    if (!name) return;
    var light = !!(fr && fr.light);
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
    ctx.fillStyle = light ? 'rgba(255,255,255,.72)' : 'rgba(10,12,22,.34)';
    roundRect(px, py, pw, ph, ph / 2); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = light ? 'rgba(30,30,40,.22)' : 'rgba(255,255,255,.26)'; ctx.lineWidth = 1.5;
    roundRect(px, py, pw, ph, ph / 2); ctx.stroke();
    ctx.fillStyle = light ? 'rgba(24,24,32,.82)' : 'rgba(255,255,255,.93)';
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
    /* 예전에는 -30dB 수준으로 너무 작았습니다 — 컴프레서로 피크를 눌러 평균 음량을 올리고
       리미터로 찢어짐만 막은 뒤, 렌더 결과의 피크를 다시 정규화합니다. */
    var comp = off.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 2;
    comp.attack.value = 0.006; comp.release.value = 0.3;
    var drive = off.createGain(); drive.gain.value = 1.5;
    var limiter = off.createDynamicsCompressor();
    limiter.threshold.value = -0.8; limiter.knee.value = 0; limiter.ratio.value = 6;
    limiter.attack.value = 0.001; limiter.release.value = 0.08;
    master.connect(comp); comp.connect(drive); drive.connect(limiter); limiter.connect(off.destination);
    scheduleBgm(off, master, total + 0.25, style);
    return off.startRendering().then(function (buf) {
      normalizeBuffer(buf, 0.106, 0.93);
      AE.bgm = buf; AE.bgmKey = key;
      return buf;
    });
  }

  /* 렌더가 끝난 배경음악을 "작은 소리" 지적에 맞춰 정규화합니다.
     평균(RMS)을 -19.5dBFS 근처로 맞춰 16종이 서로 비슷한 음량이 되게 하고,
     피크가 0.93을 넘지 않게 막아 찢어짐을 방지합니다. */
  function normalizeBuffer(buf, rmsTarget, peakCeil) {
    var pk = 0, sum = 0, n = 0, i, ch, d, a;
    for (ch = 0; ch < buf.numberOfChannels; ch++) {
      d = buf.getChannelData(ch);
      for (i = 0; i < d.length; i++) {
        a = d[i] < 0 ? -d[i] : d[i];
        if (a > pk) pk = a;
        sum += d[i] * d[i];
      }
      n += d.length;
    }
    if (!n || !pk || !isFinite(pk)) return buf;
    var rms = Math.sqrt(sum / n);
    var g = rms > 0.00001 ? rmsTarget / rms : 1;
    if (pk * g > peakCeil) g = peakCeil / pk;
    if (g > 32) g = 32;
    if (Math.abs(g - 1) < 0.02) return buf;
    for (ch = 0; ch < buf.numberOfChannels; ch++) {
      d = buf.getChannelData(ch);
      for (i = 0; i < d.length; i++) d[i] = d[i] * g;
    }
    return buf;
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
    applyBgmLevel(c, when, from);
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
    if (voiceActive()) {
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

  /* 배경음악 음량 — 목소리(AI 성우)가 나오는 구간에서는 자동으로 줄이는 덕킹 */
  function applyBgmLevel(c, when, from) {
    var g = AE.bgmGain.gain, vol = state.audio.vol;
    try { g.cancelScheduledValues(c.currentTime); } catch (e) { }
    g.setValueAtTime(vol, when);
    if (!voiceActive()) return;
    var rate = clamp(state.speed || 1, 0.8, 1.4);
    var duck = Math.max(0.02, vol * 0.40);
    var cursor = when;
    state.voices.forEach(function (v, i) {
      if (!v || !v.buffer) return;
      var st = sceneStart(i) - from;
      var en = st + v.buffer.duration / rate;
      if (en <= 0.02) return;
      var s = Math.max(cursor, when + Math.max(0, st) - 0.10);
      var e = Math.max(s + 0.06, when + en);
      var down = Math.min(s + 0.14, e);
      g.setValueAtTime(vol, s);
      g.linearRampToValueAtTime(duck, down);
      if (e > down) g.setValueAtTime(duck, e);
      cursor = Math.max(e, down) + 0.30;
      g.linearRampToValueAtTime(vol, cursor);
    });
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

  /* 사진 맞춤 — 전체 보기(흐린 배경) / 꽉 채우기 */
  function syncFitUI() {
    var fit = state.photoFit === 'cover' ? 'cover' : 'contain';
    $$('#fitSeg .fit-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.fit === fit ? 'true' : 'false'); });
    var note = $('#fitNote');
    if (!note) return;
    var wide = 0;
    state.photos.forEach(function (ph) {
      var im = ph && ph.img;
      if (!im) return;
      var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
      if (iw && ih && iw / ih > 1.05) wide++;
    });
    var auto = wide ? '<b>가로 사진 ' + wide + '장</b>이 있어 <b>전체 보기</b>를 추천합니다. ' : '';
    note.innerHTML = auto + (fit === 'contain'
      ? '원본이 잘리지 않게 흐린 배경 위에 담깁니다.'
      : '화면을 가득 채우는 대신 사진 가장자리(머리·발)가 잘릴 수 있습니다.');
  }
  function setPhotoFit(v) {
    state.photoFit = v === 'cover' ? 'cover' : 'contain';
    try { localStorage.setItem('sp_fit', state.photoFit); } catch (e) { }
    syncFitUI();
    if (state.scenes.length) draw(drawingTime);
  }
  var fitSeg = $('#fitSeg');
  if (fitSeg) fitSeg.addEventListener('click', function (e) {
    var b = e.target.closest('.fit-btn');
    if (b) setPhotoFit(b.dataset.fit);
  });
  var brandEl = $('#brandOn');
  if (brandEl) brandEl.addEventListener('change', function (e) {
    state.brandOn = !!e.target.checked;
    try { localStorage.setItem('sp_brand', state.brandOn ? '1' : '0'); } catch (err) { }
    if (state.step === 3) draw(drawingTime);
  });

  function updateMetaLine() {
    var total = timelineTotal();
    var bgmName = bgmLabel(state.audio.style);
    var vName = VOICES[state.voice] ? VOICES[state.voice].name : state.voice;
    var vTag = voiceActive()
      ? '목소리 ' + escapeHtml(vName) + ' · ' + state.speed.toFixed(1) + 'x'
      : '목소리 없음 · 자막+음악';
    $('#metaLine').innerHTML =
      '<span class="tag">' + escapeHtml(tplDef().name) + '</span>' +
      '<span class="tag">장면 ' + state.scenes.length + '</span>' +
      '<span class="tag">' + fmtTime(total) + '</span>' +
      '<span class="tag">사진 ' + state.photos.length + '장</span>' +
      '<span class="tag">음악 ' + escapeHtml(bgmName) + '</span>' +
      '<span class="tag">' + vTag + '</span>' +
      (state.platform === 'shop' ? '<span class="tag">쇼핑</span>' : '') +
      (state.platform === 'family' ? '<span class="tag">가족 추억</span>' : '');
    $('#resTxt').textContent = '1080×1920 · ' + fmtTime(total);
    var warn = $('#voiceWarn');
    if (warn) warn.classList.toggle('hidden', voiceActive());
    var sp3 = $('#speed3Row');
    if (sp3) sp3.classList.toggle('hidden', !voiceActive());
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
  var recTimer = 0, recFrames = 0, recLastDraw = 0, recBigGap = 0, recHidden = 0, recHiddenAt = 0;
  var recExpect = 0, recStartWall = 0, recWall = 0, recTrack = null, finishing = false;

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
    ensureBgm(total).catch(function () {
      AE.bgm = null; AE.bgmKey = '';
      toast('배경음악 준비를 건너뜁니다. 영상은 그대로 저장됩니다.');
      return null;
    }).then(function () {
      draw(0);
      /* 프레임 공급 방식
         · requestFrame을 지원하는 브라우저(크롬·엣지): captureStream(0) + 매 틱 requestFrame()
           → 창이 가려지거나 다른 앱으로 전환해도 화면을 직접 밀어 넣어 영상이 멈추지 않습니다.
         · 사파리 등: captureStream(30)으로 기존과 같이 자동 캡처 */
      var vstream = null, vtrack = null, manual = false;
      try {
        vstream = stage.captureStream(0);
        vtrack = vstream.getVideoTracks()[0];
        manual = !!(vtrack && typeof vtrack.requestFrame === 'function');
      } catch (e) { manual = false; }
      if (!manual) {
        try { if (vstream) vstream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { }
        vstream = stage.captureStream(30);
        vtrack = vstream.getVideoTracks()[0];
      }
      recTrack = manual ? vtrack : null;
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
      recFrames = 0; recLastDraw = 0; recBigGap = 0; recHidden = 0; recHiddenAt = 0;
      recExpect = total; recWall = 0; finishing = false;
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = function () {
        stopRecPump();
        try { vstream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { }
        stopAudio();
        if (recHiddenAt) { recHidden += (performance.now() - recHiddenAt) / 1000; recHiddenAt = 0; }
        recWall = Math.max(0.1, (performance.now() - recStartWall) / 1000);
        recording = false;
        finishing = false;
        playing = false;
        $('#recOverlay').classList.remove('show');
        $('#playBtn').textContent = '▶';
        btn.disabled = false; btn.innerHTML = '⬇ 영상 저장 (MP4·WebM)';
        var ext = /mp4/.test(recMime) ? 'mp4' : 'webm';
        var blob = new Blob(chunks, { type: recMime.split(';')[0] });
        if (!blob.size) { toast('영상 저장에 실패했습니다. 한 번 더 시도해 주세요.', true); $('#stageBadge').textContent = '미리보기'; return; }
        state.lastBlob = blob;
        state.lastName = 'shortspick-' + stamp() + '.' + ext;
        showResult(blob, ext, { frames: recFrames, wall: recWall, fps: recFrames / recWall, bigGap: recBigGap / 1000, hidden: recHidden, expect: recExpect });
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
      pushRecFrame();
      startAudio(0);
      playing = true;
      startedAt = performance.now() + 70;
      recStartWall = performance.now();
      drawingTime = 0;
      $('#playBtn').textContent = '❚❚';
      startRecPump();
    }).catch(function (err) {
      recording = false; playing = false; finishing = false;
      stopRecPump();
      $('#recOverlay').classList.remove('show');
      btn.disabled = false; btn.innerHTML = '⬇ 영상 저장 (MP4·WebM)';
      toast('녹화를 시작하지 못했습니다: ' + (err && err.message || '브라우저 제한'), true);
    });
  }

  /* 화면을 한 장 캡처해 영상 트랙에 직접 넣습니다(requestFrame 지원 시) */
  function pushRecFrame() {
    if (recTrack && typeof recTrack.requestFrame === 'function') {
      try { recTrack.requestFrame(); } catch (e) { }
    }
  }

  function recDraw() {
    if (!recording) return;
    var now = performance.now();
    var t = (now - startedAt) / 1000;
    if (t < 0) return;
    if (recLastDraw && now - recLastDraw < 26) return;   /* 최대 30fps로 제한 */
    if (recLastDraw) {
      var gap = now - recLastDraw;
      if (gap > recBigGap) recBigGap = gap;
    }
    recLastDraw = now;
    var total = recExpect || timelineTotal();
    if (t >= total) {
      drawingTime = Math.max(0, total - 0.02);
      draw(drawingTime);
      pushRecFrame();
      recFrames++;
      $('#recPct').textContent = '100%';
      finishRecording();
      return;
    }
    drawingTime = t;
    draw(t);
    pushRecFrame();
    recFrames++;
    $('#recPct').textContent = Math.round((t / total) * 100) + '%';
    $('#recMsg').textContent = '영상 길이 ' + fmtTime(total) + ' · 남은 시간 ' + fmtTime(total - t);
  }

  /* requestAnimationFrame은 창이 가려지면 멈춥니다.
     타이머로도 같이 그려서 다른 앱으로 전환해도 프레임이 끊기지 않게 합니다. */
  function startRecPump() {
    stopRecPump();
    var loop = function () {
      if (!recording) return;
      recDraw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    recTimer = setInterval(function () { if (recording) recDraw(); }, 33);
  }
  function stopRecPump() {
    if (recTimer) { clearInterval(recTimer); recTimer = 0; }
    cancelAnimationFrame(raf);
  }
  document.addEventListener('visibilitychange', function () {
    if (!recording) return;
    if (document.hidden) {
      recHiddenAt = performance.now();
      $('#recMsg').textContent = '⚠️ 화면이 가려졌습니다 — 이대로 두면 영상이 끊길 수 있습니다. 이 화면으로 돌아와 주세요.';
    } else if (recHiddenAt) {
      recHidden += (performance.now() - recHiddenAt) / 1000;
      recHiddenAt = 0;
    }
  });

  function finishRecording() {
    if (finishing) return;
    finishing = true;
    stopRecPump();
    stopAudio();
    $('#recMsg').textContent = '파일을 마무리하고 있습니다…';
    setTimeout(function () {
      if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch (e) { } }
    }, 220);
  }

  /* 저장된 파일의 실제 영상 길이를 읽어 옵니다(WebM은 끝으로 점프시켜 확인) */
  function probeDuration(blob) {
    return new Promise(function (res) {
      var v = document.createElement('video');
      var url = URL.createObjectURL(blob);
      var done = function (d) {
        clearTimeout(to);
        try { URL.revokeObjectURL(url); } catch (e) { }
        res(isFinite(d) && d > 0 ? d : 0);
      };
      var to = setTimeout(function () { done(0); }, 7000);
      v.muted = true; v.preload = 'metadata'; v.setAttribute('playsinline', '');
      v.onloadedmetadata = function () {
        if (isFinite(v.duration) && v.duration > 0) return done(v.duration);
        v.onseeked = function () { done(isFinite(v.duration) ? v.duration : 0); };
        try { v.currentTime = 1e101; } catch (e) { done(0); }
      };
      v.onerror = function () { done(0); };
      v.src = url;
    });
  }

  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
  }
  /* EBML 가변길이 정수 */
  function ebmlVint(u8, p) {
    var b = u8[p], L = 1, m = 0x80;
    while (L <= 8 && !(b & m)) { L++; m >>= 1; }
    if (L > 8 || p + L > u8.length) return null;
    var val = b & (0xFF >> L);
    for (var k = 1; k < L; k++) val = val * 256 + u8[p + k];
    return { len: L, val: val };
  }

  /* 저장된 파일에서 '영상 트랙이 실제로 어디까지 담겼는지' 확인합니다.
     WebM의 마지막 비디오 블록 시간을 읽어 봅니다(영상만 중간에 멈춘 경우는
     소리 길이·컨테이너 길이로는 알 수 없기 때문). */
  function webmVideoEnd(blob) {
    var win = Math.min(blob.size, 4194304);
    return blob.slice(blob.size - win).arrayBuffer().then(function (ab) {
      var u8 = new Uint8Array(ab), best = -1, i;
      for (i = 0; i + 12 < u8.length; i++) {
        if (!(u8[i] === 0x1F && u8[i + 1] === 0x43 && u8[i + 2] === 0xB6 && u8[i + 3] === 0x75)) continue;
        var end = readWebmCluster(u8, i);
        if (end > best) best = end;
      }
      return best > 0 ? best / 1000 : 0;
    }).catch(function () { return 0; });
  }

  /* Cluster 하나를 앞에서부터 걸어가며 비디오(트랙 1) 블록의 마지막 시간(ms)을 구합니다 */
  function readWebmCluster(u8, i) {
    var sz = ebmlVint(u8, i + 4);
    if (!sz) return -1;
    var p = i + 4 + sz.len, base = -1, best = -1, guard = 0, ts, v, k, trk, rel, q, end, g, cid, cs, cpay;
    while (p + 4 < u8.length && guard++ < 8000) {
      var id = u8[p];
      if (id === 0x1F && u8[p + 1] === 0x43 && u8[p + 2] === 0xB6 && u8[p + 3] === 0x75) break;
      if (id === 0xE7) {                       /* Timecode */
        ts = ebmlVint(u8, p + 1);
        if (!ts || ts.val < 1 || ts.val > 8) return best;
        v = 0;
        for (k = 0; k < ts.val; k++) v = v * 256 + u8[p + 1 + ts.len + k];
        base = v;
        p = p + 1 + ts.len + ts.val;
        continue;
      }
      if (id !== 0xA3 && id !== 0xA0 && id !== 0xEC && id !== 0xBF) return best;  /* 모르는 요소면 중단 */
      var es = ebmlVint(u8, p + 1);
      if (!es) return best;
      var pay = p + 1 + es.len;
      if (id === 0xA3) {                       /* SimpleBlock */
        trk = ebmlVint(u8, pay);
        if (!trk || pay + trk.len + 2 > u8.length) return best;
        rel = (u8[pay + trk.len] << 8) | u8[pay + trk.len + 1];
        if (rel > 32767) rel -= 65536;
        if (trk.val === 1 && base >= 0) {
          var t1 = base + rel;
          if (t1 > best) best = t1;
        }
      } else if (id === 0xA0) {                /* BlockGroup 안의 Block */
        end = pay + es.val; g = 0; q = pay;
        while (q + 3 < end && q + 3 < u8.length && g++ < 300) {
          cid = u8[q];
          cs = ebmlVint(u8, q + 1);
          if (!cs) break;
          cpay = q + 1 + cs.len;
          if (cid === 0xA1) {
            trk = ebmlVint(u8, cpay);
            if (trk && cpay + trk.len + 2 <= u8.length) {
              rel = (u8[cpay + trk.len] << 8) | u8[cpay + trk.len + 1];
              if (rel > 32767) rel -= 65536;
              if (trk.val === 1 && base >= 0) {
                var t2 = base + rel;
                if (t2 > best) best = t2;
              }
            }
          }
          q = cpay + cs.val;
        }
      }
      if (es.val <= 0 || es.val > 20000000) return best;
      p = pay + es.val;
    }
    return best;
  }

  function probeTrackEnds(blob, ext) {
    return probeDuration(blob).then(function (dur) {
      if (ext !== 'webm') return { video: dur, sound: dur };
      return webmVideoEnd(blob).then(function (ve) {
        return { video: ve > 0.2 ? ve : dur, sound: dur };
      });
    }).catch(function () { return { video: 0, sound: 0 }; });
  }

  function showResult(blob, ext, stats) {
    var box = $('#result');
    var url = URL.createObjectURL(blob);
    var v = $('#resultVideo');
    v.src = url;
    box.classList.add('show');
    var mb = (blob.size / 1048576).toFixed(1);
    var expect = (stats && stats.expect) ? stats.expect : timelineTotal();
    var fps = stats ? stats.fps : 0;
    var fmtTxt = ext === 'mp4' ? 'MP4' : 'WebM';
    function fill(tracks) {
      var vEnd = tracks ? tracks.video : 0;
      var sEnd = tracks ? tracks.sound : 0;
      $('#resultInfo').innerHTML = '1080×1920 · ' + (sEnd > 0.2 ? fmtTime(sEnd) : fmtTime(expect)) + ' · ' + mb + 'MB · ' + fmtTxt +
        (recHasAudio ? ' · 오디오 트랙 있음' : ' · 오디오 없음') +
        '<br>아래에서 미리 보고, 저장되지 않았다면 <b>다시 저장</b>을 누르세요.';
      $('#resultStat').innerHTML = '예상 길이 ' + fmtTime(expect) +
        ' · 실제 영상 ' + (vEnd > 0.2 ? fmtTime(vEnd) : '확인 중') +
        (sEnd > 0.2 ? ' · 소리 ' + fmtTime(sEnd) : '') +
        (stats ? ' · 화면 ' + Math.max(1, Math.round(fps)) + 'fps' : '');
      if (!vEnd) { $('#resultWarn') && $('#resultWarn').classList.add('hidden'); return; }
      var short = vEnd > 0.2 && vEnd < expect * 0.85;
      var jerky = !!stats && (stats.fps < 15 || stats.bigGap > 1.5);
      var warn = $('#resultWarn');
      if (!warn) return;
      if (short || jerky) {
        var why = [];
        if (short) why.push('영상이 ' + fmtTime(vEnd) + '까지만 담겼습니다(예상 ' + fmtTime(expect) + '). 영상 트랙이 중간에 멈춘 것 같습니다');
        if (jerky) why.push('녹화 중 프레임이 ' + Math.max(1, Math.round(stats.fps)) + 'fps까지 떨어졌습니다' + (stats.bigGap > 1.5 ? ' (' + stats.bigGap.toFixed(1) + '초 동안 멈춤)' : ''));
        warn.innerHTML = '<b>영상이 끊겼을 수 있습니다</b>' + why.join('. ') + '. ' +
          '저장 중에는 <b>화면을 닫거나 다른 앱으로 전환하지 마세요</b>. 폰 화면을 켜 둔 채로 기다리고, 그래도 짧게 담긴다면 <b>다시 저장</b>을 눌러 주세요.' +
          (stats && stats.hidden > 0.5 ? ' (이번에 화면이 ' + Math.round(stats.hidden) + '초 가려졌습니다)' : '');
        warn.classList.remove('hidden');
        $('#resultTitle').textContent = '영상은 저장했지만 끊김 확인이 필요합니다';
      } else {
        warn.classList.add('hidden');
        warn.innerHTML = '';
        $('#resultTitle').textContent = '영상이 만들어졌습니다' + (recHasAudio ? ' · 소리 포함' : '');
      }
    }
    fill(null);
    probeTrackEnds(blob, ext).then(function (r) { fill(r); });
    $('#stageBadge').textContent = '🔊 저장 완료';
    toast('영상 저장 완료 · ' + mb + 'MB' + (recHasAudio ? ' · 소리 포함' : ''));
  }
  $('#recordBtn').addEventListener('click', record);
  $('#dlAgain').addEventListener('click', function () {
    if (state.lastBlob) download(state.lastBlob, state.lastName || 'shortspick.webm');
  });
  $('#newVideo').addEventListener('click', function () {
    pause();
    state.photos.forEach(releasePhoto);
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
    state.titleL1 = ''; state.titleL2 = ''; state.titleLinesEdited = false;
    if ($('#titleL1')) $('#titleL1').value = '';
    if ($('#titleL2')) $('#titleL2').value = '';
    $('#result').classList.remove('show');
    $('#extStatus').className = 'ext-status';
    renderPhotos(); updateBodyCount(); goStep(1);
  });

  /* ---------------- AI (Gemini) ---------------- */
  /* 키 형식은 가리지 않습니다 — AIza… / AQ.Ab8… 둘 다 그대로 씁니다.
     앞뒤 공백·줄바꿈·따옴표만 정리하고, 검사에서 막지 않습니다. */
  function cleanKey(raw) {
    return String(raw || '').replace(/[\s"']+/g, '').replace(/^["']|["']$/g, '');
  }
  function getKey() {
    state.geminiKey = cleanKey($('#geminiKey').value);
    if (state.geminiKey) { try { localStorage.setItem('sp_key', state.geminiKey); } catch (e) { } }
    return state.geminiKey;
  }

  /* ---------- 🔑 내 키 — 1·2·3단계 어디서나 (헤더 버튼 + 모달) ----------
     2단계의 🎙️ 내 Gemini 키 칸과 localStorage(sp_key)를 양방향으로 맞춥니다. */
  function maskKey(k) {
    k = String(k || '');
    if (!k) return '';
    if (k.length <= 10) return k.slice(0, 3) + '…';
    return k.slice(0, 6) + '…' + k.slice(-4);
  }
  function storedKey() {
    var k = '';
    try { k = cleanKey(localStorage.getItem('sp_key') || ''); } catch (e) { }
    return k || cleanKey(state.geminiKey || '');
  }
  function refreshKeyUI() {
    var k = storedKey();
    var btn = $('#keyTopBtn');
    if (btn) {
      btn.classList.toggle('on', !!k);
      var lab = $('#keyTopLabel');
      if (lab) lab.textContent = k ? '🔑 AI 켜짐' : '🔑 내 키';
      btn.setAttribute('aria-label', k ? '내 Gemini 키 저장됨 — 눌러서 바꾸기' : '내 Gemini 키 넣기');
      btn.setAttribute('title', k ? '내 Gemini 키가 저장되어 있어요 — 눌러서 바꾸기' : '내 Gemini 키 넣기 (AI 대본·AI 성우)');
    }
    var st = $('#keyState');
    if (st) {
      if (k) {
        st.className = 'key-state on';
        st.innerHTML = '✅ <b>' + escapeHtml(maskKey(k)) + '</b> 저장됨 · 이 브라우저에만 있고 서버로 보내지 않습니다.';
      } else {
        st.className = 'key-state';
        st.textContent = '아직 키가 없습니다. 키 없이도 자막·음악으로 영상은 그대로 만들어집니다.';
      }
    }
    var del = $('#keyDelete');
    if (del) del.classList.toggle('hidden', !k);
  }
  function setEye(show) {
    var inp = $('#keyModalInput');
    if (inp) inp.type = show ? 'text' : 'password';
    var eye = $('#keyEye');
    if (eye) {
      eye.setAttribute('aria-pressed', show ? 'true' : 'false');
      eye.setAttribute('aria-label', show ? '키 가리기' : '키 보이게 하기');
      var ico = $('#keyEyeIco'), txt = $('#keyEyeTxt');
      if (ico) ico.textContent = show ? '🙈' : '👁';
      if (txt) txt.textContent = show ? '가리기' : '보기';
    }
  }
  function openKeyModal() {
    var m = $('#keyModal');
    if (!m) return;
    var inp = $('#keyModalInput');
    if (inp) inp.value = storedKey();
    setEye(false);
    refreshKeyUI();
    m.classList.add('show');
    document.body.classList.add('modal-open');
    if (inp) setTimeout(function () { try { inp.focus(); var n = inp.value.length; inp.setSelectionRange(n, n); } catch (e) { } }, 40);
  }
  function closeKeyModal() {
    var m = $('#keyModal');
    if (!m) return;
    m.classList.remove('show');
    var sm = $('#sampleModal');
    if (!sm || !sm.classList.contains('show')) document.body.classList.remove('modal-open');
  }
  /* 키 저장·삭제 한 곳으로 모읍니다. 키가 있으면 2단계 '내 Gemini 키' 모드가 켜집니다. */
  function applyKey(raw) {
    var k = cleanKey(raw);
    state.geminiKey = k;
    var stepInput = $('#geminiKey');
    if (stepInput) stepInput.value = k;
    var minput = $('#keyModalInput');
    if (minput && minput !== document.activeElement) minput.value = k;
    try { if (k) localStorage.setItem('sp_key', k); else localStorage.removeItem('sp_key'); } catch (e) { }
    if (k) setVoiceMode('key');
    refreshKeyUI();
    return k;
  }
  function saveKeyModal() {
    var inp = $('#keyModalInput');
    var k = cleanKey(inp ? inp.value : '');
    if (!k) {
      toast('Gemini API 키를 넣어 주세요. (AIza... 또는 AQ....)', true);
      if (inp) inp.focus();
      return;
    }
    applyKey(k);
    closeKeyModal();
    toast('키를 저장했어요. 이제 어느 단계에서나 AI 대본·AI 성우를 쓸 수 있습니다.');
  }
  function deleteKeyModal() {
    applyKey('');
    var inp = $('#keyModalInput');
    if (inp) inp.value = '';
    setEye(false);
    toast('저장된 키를 지웠습니다. 이제 키 없이 자막·음악으로 만들어집니다.');
  }
  /* 2026-12-18 종료 대비: 2.5 preview 모델 대신 3.8 세대로 올렸습니다. */
  var AI_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
  function geminiCall(model, payload) {
    var key = getKey();
    if (!key) return Promise.reject(new Error('Gemini API 키를 넣어 주세요.'));
    var base = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
    var body = JSON.stringify(payload);
    function parse(r) {
      return r.json().then(function (j) {
        if (!r.ok) {
          var e = new Error((j.error && j.error.message) || ('HTTP ' + r.status));
          e.status = r.status;
          throw e;
        }
        return j;
      });
    }
    /* 1) 키를 헤더로 — AIza… 와 AQ.Ab8… 새 형식 키 모두 통합니다. */
    return fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: body
    }).then(parse).catch(function (e) {
      if (e && e.status) throw e;   /* 서버가 답한 오류는 그대로 전달 */
      /* 2) 브라우저가 헤더를 막는 경우(CORS)에만 주소 키 방식으로 한 번 더 */
      return fetch(base + '?key=' + enc(key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body
      }).then(parse);
    });
  }
  /* 모델명이 바뀜·종료된 경우에만 다음 모델로 한 번 더 시도합니다. */
  function geminiText(payload) {
    var i = 0;
    function attempt() {
      return geminiCall(AI_MODELS[i], payload).catch(function (e) {
        var msg = String(e && e.message || '');
        i++;
        if (i < AI_MODELS.length && /not found|not supported|deprecat|invalid|404|400/i.test(msg)) return attempt();
        throw e;
      });
    }
    return attempt();
  }
  function aiScript() {
    var key = getKey();
    if (!key) { toast('AI 대본은 내 Gemini 키를 켰을 때 쓸 수 있어요. 키 없이도 기본 대본은 그대로 나옵니다.', true); $('#geminiKey').focus(); return; }
    if (!state.body && !state.title) { toast('글을 먼저 넣어 주세요.', true); return; }
    var btn = $('#aiScriptBtn');
    btn.disabled = true; btn.textContent = 'AI 작성 중…';
    var styleName = { summary: '요약형(핵심 정보를 빠르게)', hook: '후킹형(첫 2초에 끄는 질문·반전)', detail: '상세형(이야기로 풀기)' }[state.style];
    var n = clamp(state.photos.length || 6, 3, 12);
    var prompt = [
      '너는 한국어 세로 쇼츠(9:16) 작가다. 아래 글을 ' + styleName + ' 대본으로 바꿔라.',
      '규칙: 장면 ' + n + '개. 장면마다 자막 text는 공백 포함 26자 이내 한 줄(화면에서 9~15자씩 끊어 보여 준다). 중학생도 알아듣는 쉬운 말. 이모지·해시태그·따옴표 금지. 글에 없는 사실을 지어내지 말 것. 첫 장면은 바로 궁금증을 만들고, 마지막은 저장을 권하는 한 줄.',
      '내레이션 narration은 자막보다 조금 길어도 되지만 70자 이내로 자연스럽게 읽히게 써라.',
      '출력은 JSON만: {"title":"영상 제목(30자 이내)","title2":"제목 둘째 줄(12자 이내, 없으면 빈 문자열)","scenes":[{"text":"자막","narration":"읽을 문장"}]}',
      '제목: ' + (state.title || '(없음)'),
      '본문:',
      state.body.slice(0, 4000)
    ].join('\n');
    geminiText({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.85, responseMimeType: 'application/json' }
    }).then(function (j) {
      var txt = '';
      try {
        txt = j.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('');
      } catch (e) { }
      var obj = parseJson(txt);
      if (!obj || !obj.scenes || !obj.scenes.length) throw new Error('AI 응답을 읽지 못했습니다. 다시 시도해 주세요.');
      if (obj.title) {
        state.title = plain(obj.title).slice(0, 40);
        $('#titleInput').value = state.title;
        var sp = obj.title2 ? [plain(obj.title).slice(0, 24), plain(obj.title2).slice(0, 16)] : splitTitle(state.title);
        state.titleL1 = sp[0]; state.titleL2 = sp[1];
        if ($('#titleL1')) $('#titleL1').value = sp[0];
        if ($('#titleL2')) $('#titleL2').value = sp[1];
        state.titleLinesEdited = true;
      }
      var built = [];
      obj.scenes.slice(0, 10).forEach(function (s) {
        var tx = plain(String(s.text || s.narration || ''));
        var narr = plain(String(s.narration || ''));
        splitLongSentence(tx || narr, 46).forEach(function (part, k) {
          built.push({
            text: part,
            narration: k === 0 ? (narr.length > 200 ? narr.slice(0, 200) : narr) : '',
            dur: durationFor(part, state.style)
          });
        });
      });
      if (!built.length) throw new Error('AI 대본이 비었습니다. 다시 시도해 주세요.');
      state.scenes = spreadToPhotos(built.slice(0, 12), state.photos.length);
      state.voices = []; state.ttsOn = false;
      renderScenes(); renderCompare();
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
    Kore: { name: '코레', desc: '차분한 여성 · 기본', pitch: 1.02, rate: 0.98, style: '차분하고 따뜻하게, 또렷한 발음으로' },
    Aoede: { name: '아이오디', desc: '밝은 여성', pitch: 1.18, rate: 1.02, style: '밝고 경쾌하게, 친구에게 말하듯이' },
    Leda: { name: '레다', desc: '부드러운 여성', pitch: 1.08, rate: 0.96, style: '부드럽고 편안하게, 천천히' },
    Puck: { name: '펙', desc: '경쾌한 남성', pitch: 1.22, rate: 1.05, style: '경쾌하고 생기 있게' },
    Charon: { name: '카론', desc: '묵직한 남성', pitch: 0.82, rate: 0.92, style: '묵직하고 신뢰감 있게, 낮은 톤으로' },
    Fenrir: { name: '펜리르', desc: '힘 있는 남성', pitch: 0.92, rate: 1.0, style: '힘 있고 자신감 있게, 리듬감 있게' }
  };
  var VOICE_SAMPLE = '안녕하세요. 지금 고른 목소리로 이렇게 읽어 드립니다.';

  /* 음성 서비스 — 브라우저에 저장된 내 키로만 부릅니다.
     (나중에 Cloudflare Worker 같은 프록시를 붙이려면 window.NORI_VOICE.endpoint 에
      주소를 넣고 enabled 를 true 로 바꾸면 됩니다. 응답은 { audio_base64, mime_type }.) */
  var VOICE_SERVICE = {
    model: 'gemini-3.8-flash-tts',   // 2026-12-18 종료되는 2.5 preview 대신 3.8 세대
    rate: 24000,
    endpoint: function () {
      var cfg = window.NORI_VOICE || {};
      return cfg.enabled && cfg.endpoint ? String(cfg.endpoint) : '';
    },
    request: function (text, voiceId) {
      var body = String(text || '').replace(/\s+/g, ' ').trim();
      if (!body) return Promise.reject(new Error('읽을 문장이 없습니다.'));
      var voice = VOICES[voiceId] || VOICES.Kore;
      var ep = VOICE_SERVICE.endpoint();
      if (ep) {
        return fetch(ep, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: body, voice: voiceId, style: voice.style, mime: 'audio/l16', rate: VOICE_SERVICE.rate })
        }).then(function (r) {
          if (!r.ok) throw new Error('음성 서버 ' + r.status);
          return r.json();
        }).then(function (j) {
          if (!j || !j.audio_base64) throw new Error('음성 응답이 비었습니다.');
          return decodeAudio(j.audio_base64, j.mime_type || 'audio/wav');
        });
      }
      if (!getKey()) return Promise.reject(new Error('Gemini API 키를 넣어 주세요.'));
      var payload = {
        contents: [{ role: 'user', parts: [{ text: body, speechMetadata: { style: voice.style } }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          responseFormat: [{ audio: { mimeType: 'AUDIO_L16', sampleRate: VOICE_SERVICE.rate } }],
          speechConfig: { voiceConfig: { voice: voiceId } }
        }
      };
      return geminiCall(VOICE_SERVICE.model, payload).catch(function (e) {
        var msg = String(e && e.message || '');
        /* 예전 voiceConfig 형식만 받는 환경이면 한 번만 다시 시도합니다. */
        if (!/voice|speechConfig|Unknown name/i.test(msg)) throw e;
        payload.generationConfig.speechConfig = { voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceId } } };
        return geminiCall(VOICE_SERVICE.model, payload);
      }).then(function (j) {
        var part = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts[0];
        var inline = part && (part.inlineData || part.inline_data);
        if (!inline || !inline.data) throw new Error('음성 데이터가 없습니다.');
        return decodeAudio(inline.data, inline.mimeType || inline.mime_type || 'audio/l16');
      });
    }
  };

  /* 3.8은 WAV(RIFF)로 돌아옵니다. PCM·WAV 둘 다 안전하게 풀어 넣습니다. */
  function decodeAudio(b64, mime) {
    var c = audioCtx();
    var bin = atob(String(b64 || ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (bytes.length > 44 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
      return wavToBuffer(c, bytes);
    }
    var rate = VOICE_SERVICE.rate;
    var m = /rate=(\d+)/i.exec(mime || '');
    if (m) rate = Number(m[1]);
    return pcm16ToBuffer(c, bytes, rate);
  }
  function pcm16ToBuffer(c, bytes, rate) {
    var n = Math.floor(bytes.length / 2);
    var buf = c.createBuffer(1, n, rate);
    var ch = buf.getChannelData(0);
    for (var i = 0; i < n; i++) {
      var v = (bytes[i * 2] | (bytes[i * 2 + 1] << 8));
      if (v & 0x8000) v -= 0x10000;
      ch[i] = v / 32768;
    }
    return buf;
  }
  function wavToBuffer(c, bytes) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var pos = 12, fmt = null, dataOff = -1, dataLen = 0;
    while (pos + 8 <= bytes.length) {
      var id = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
      var size = dv.getUint32(pos + 4, true);
      var body = pos + 8;
      if (id === 'fmt ') {
        fmt = { channels: dv.getUint16(body + 2, true), rate: dv.getUint32(body + 4, true), bits: dv.getUint16(body + 14, true) };
      } else if (id === 'data') {
        dataOff = body; dataLen = Math.min(size, bytes.length - body); break;
      }
      pos = body + size + (size % 2);
    }
    if (!fmt || dataOff < 0) throw new Error('음성(WAV) 형식을 읽지 못했습니다.');
    if ((fmt.bits || 16) !== 16) throw new Error('지원하지 않는 음성 형식입니다.');
    var chn = fmt.channels || 1;
    var frames = Math.floor(dataLen / (2 * chn));
    var buf = c.createBuffer(1, Math.max(1, frames), fmt.rate || VOICE_SERVICE.rate);
    var out = buf.getChannelData(0);
    for (var i = 0; i < frames; i++) {
      var sum = 0;
      for (var k = 0; k < chn; k++) sum += dv.getInt16(dataOff + i * 2 * chn + k * 2, true);
      out[i] = (sum / chn) / 32768;
    }
    return buf;
  }

  /* ── 음성 사용 방식: 키 없이(기본) / 내 키로 AI ── */
  function voiceActive() { return state.voiceMode === 'key' && state.ttsOn; }
  function setVoiceMode(m) {
    state.voiceMode = (m === 'key') ? 'key' : 'nokey';
    try { localStorage.setItem('sp_vmode', state.voiceMode); } catch (e) { }
    syncVoiceMode();
  }
  function syncVoiceMode() {
    var key = state.voiceMode === 'key';
    var off = $('#modeNoKey'), on = $('#modeKey');
    if (off) off.setAttribute('aria-pressed', key ? 'false' : 'true');
    if (on) on.setAttribute('aria-pressed', key ? 'true' : 'false');
    var panel = $('#aiPanel');
    if (panel) panel.classList.toggle('hidden', !key);
    var note = $('#noKeyNote');
    if (note) note.classList.toggle('hidden', key);
    updateMetaLine();
    if (state.step === 3) draw(drawingTime);
  }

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
    if (!voiceActive()) return;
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
    /* 3.8 TTS는 본문을 그대로 읽습니다. 지시문을 본문에 붙이지 않고 speechMetadata.style로 넘깁니다. */
    return VOICE_SERVICE.request(text, VOICES[state.voice] ? state.voice : 'Kore');
  }
  function makeAllVoices() {
    if (!getKey() && !VOICE_SERVICE.endpoint()) {
      toast('AI 성우는 내 Gemini 키를 켰을 때 만들 수 있어요. 「키 없이」 모드는 자막 + 음악으로 저장됩니다.', true);
      setVoiceMode('key');
      return;
    }
    if (!state.scenes.length) { toast('대본을 먼저 만들어 주세요.', true); return; }
    if (state.voiceMode !== 'key') setVoiceMode('key');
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
          sc._cueKey = '';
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

  /* ---------------- 템플릿 24종 갤러리 ---------------- */
  var tplTab = 'all';
  function buildTemplateGrid() {
    var grid = $('#tplGrid');
    if (!grid || grid.dataset.built === '1') return;
    var frag = document.createDocumentFragment();
    TEMPLATES.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tpl-card';
      b.dataset.tpl = t.id;
      b.dataset.frame = t.frame;
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<canvas class="tpl-th" width="96" height="171" aria-hidden="true"></canvas>' +
        '<b>' + escapeHtml(t.name) + '</b><small>' + escapeHtml(FRAMES[t.frame].name) + '</small>';
      frag.appendChild(b);
    });
    grid.appendChild(frag);
    grid.dataset.built = '1';
    paintTemplateThumbs();
  }
  function paintTemplateThumbs() {
    $$('.tpl-card').forEach(function (b) {
      var t = null;
      for (var i = 0; i < TEMPLATES.length; i++) if (TEMPLATES[i].id === b.dataset.tpl) t = TEMPLATES[i];
      var cv = b.querySelector('canvas');
      if (t && cv) drawTplThumb(cv, t);
    });
  }
  function drawTplThumb(cv, t) {
    var c = cv.getContext('2d');
    var w = cv.width, h = cv.height;
    var fr = FRAMES[t.frame], cp = CAPS[t.cap];
    c.clearRect(0, 0, w, h);
    c.fillStyle = fr.bg; c.fillRect(0, 0, w, h);
    if (fr.light) { c.fillStyle = 'rgba(0,0,0,.05)'; c.fillRect(0, h * .6, w, h * .4); }
    if (fr.card) {
      c.fillStyle = 'rgba(40,30,18,.18)'; c.fillRect(6, 14, w - 12, h * .74);
      c.fillStyle = '#fffdf8'; c.fillRect(4, 10, w - 8, h * .74);
    }
    var rect = fr.photo ? [fr.photo[0] / W * w, fr.photo[1] / H * h, fr.photo[2] / W * w, fr.photo[3] / H * h] : [0, 0, w, h];
    var img = state.photos[0] && state.photos[0].img;
    c.save();
    c.beginPath(); c.rect(rect[0], rect[1], rect[2], rect[3]); c.clip();
    if (img) {
      var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      var base = Math.max(rect[2] / iw, rect[3] / ih);
      c.drawImage(img, rect[0] + (rect[2] - iw * base) / 2, rect[1] + (rect[3] - ih * base) / 2, iw * base, ih * base);
    } else {
      var g = c.createLinearGradient(rect[0], rect[1], rect[0] + rect[2], rect[1] + rect[3]);
      g.addColorStop(0, '#3c4a6b'); g.addColorStop(.6, '#7e6b9c'); g.addColorStop(1, '#1b2236');
      c.fillStyle = g; c.fillRect(rect[0], rect[1], rect[2], rect[3]);
    }
    c.restore();
    /* 제목 두 줄 */
    var ty = fr.titleY / H * h;
    c.fillStyle = fr.light ? 'rgba(20,22,30,.86)' : 'rgba(255,255,255,.92)';
    c.fillRect(w * .18, ty, w * .64, 4);
    c.fillStyle = (fr.light && cp.lightAccent) ? cp.lightAccent : (cp.accent || '#ffd54a');
    c.fillRect(w * .26, ty + 7, w * .48, 4);
    /* 자막 한 줄 */
    var cy = 1520 / H * h, cbw = w * .66, cbx = (w - cbw) / 2, cbh = 9;
    if (cp.box === 'strip') { c.fillStyle = 'rgba(8,9,14,.8)'; c.fillRect(0, cy - cbh / 2, w, cbh); c.fillStyle = '#fff'; }
    else if (cp.box) { c.fillStyle = cp.box; c.fillRect(cbx, cy - cbh / 2, cbw, cbh); c.fillStyle = (fr.light && cp.lightInk) ? cp.lightInk : cp.ink; }
    else { c.fillStyle = (fr.light && cp.lightInk) ? cp.lightInk : cp.ink; }
    if (cp.box === 'strip') c.fillStyle = '#fff';
    c.fillRect(cbx + 6, cy - 1.5, cbw - 12, 3);
  }
  function syncTemplateUI() {
    buildTemplateGrid();
    var cur = tplDef();
    $$('.tpl-tab').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.tab === tplTab ? 'true' : 'false'); });
    $$('.tpl-card').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.tpl === cur.id ? 'true' : 'false');
      b.classList.toggle('hidden', tplTab !== 'all' && b.dataset.frame !== tplTab);
    });
    var now = $('#tplNow');
    if (now) now.textContent = cur.name + ' · ' + FRAMES[cur.frame].name + ' · ' + CAPS[cur.cap].name;
    paintTemplateThumbs();
  }
  function applyTemplate(id, quiet) {
    var t = null;
    for (var i = 0; i < TEMPLATES.length; i++) if (TEMPLATES[i].id === id) t = TEMPLATES[i];
    if (!t) return;
    state.template = t.id;
    try { localStorage.setItem('sp_tpl', t.id); } catch (e) { }
    syncTemplateUI();
    updateMetaLine();
    if (state.step === 3) { draw(drawingTime); updateTime(drawingTime); }
    if (!quiet) toast('「' + t.name + '」 템플릿으로 바꿨습니다.');
  }
  function randomTemplate() {
    var pool = TEMPLATES.filter(function (t) { return t.id !== state.template && (tplTab === 'all' || t.frame === tplTab); });
    if (!pool.length) pool = TEMPLATES.filter(function (t) { return t.id !== state.template; });
    var t = pool[Math.floor(Math.random() * pool.length)];
    applyTemplate(t.id, true);
    toast('🎲 「' + t.name + '」 으로 바꿨어요.');
    var card = $('.tpl-card[data-tpl="' + t.id + '"]');
    if (card && card.scrollIntoView) { try { card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { } }
  }

  /* ---------------- 샘플 2종 (방문자용 데모) ---------------- */
  var SAMPLE = {
    who: '① 키 없이 (자막 + 음악)',
    key: '② 내 Gemini 키 (AI 대본 + 성우)'
  };
  function openSamples() {
    var m = $('#sampleModal');
    if (!m) return;
    m.classList.add('show');
    document.body.classList.add('modal-open');
  }
  function closeSamples() {
    var m = $('#sampleModal');
    if (!m) return;
    m.classList.remove('show');
    document.body.classList.remove('modal-open');
    $$('#sampleModal video').forEach(function (v) { try { v.pause(); } catch (e) { } });
    try { window.speechSynthesis.cancel(); } catch (e) { }
  }
  /* 샘플 ②의 목소리: 방문자 기기의 한국어 음성으로 읽어 들려드립니다. */
  function speakSample(sel) {
    if (!('speechSynthesis' in window)) { toast('이 브라우저는 음성 미리듣기를 지원하지 않습니다.', true); return; }
    var text = $(sel) ? $(sel).textContent : '';
    try {
      window.speechSynthesis.cancel();
      var p = VOICES[state.voice] || VOICES.Kore;
      var u = new SpeechSynthesisUtterance(text.slice(0, 220));
      u.lang = 'ko-KR'; u.rate = clamp(state.speed * p.rate, 0.5, 2); u.pitch = p.pitch;
      var vs = window.speechSynthesis.getVoices().filter(function (v) { return /^ko/i.test(v.lang || ''); });
      if (vs.length) u.voice = vs[0];
      window.speechSynthesis.speak(u);
    } catch (e) { toast('미리듣기를 시작하지 못했습니다.', true); }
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
    fillTitleInputs(false);
    syncVoiceMode();
    /* 사진을 더 담고 다시 들어와도 고쳐 둔 자막은 그대로 두고, 사진 장수만큼 장면을 늘립니다. */
    if (state.scenes.length && state.photos.length > state.scenes.length) {
      state.scenes = spreadToPhotos(state.scenes, state.photos.length);
    }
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
    if (!state.titleLinesEdited) {
      var s = splitTitle(defaultTitle());
      state.titleL1 = s[0]; state.titleL2 = s[1];
      if ($('#titleL1')) $('#titleL1').value = s[0];
      if ($('#titleL2')) $('#titleL2').value = s[1];
    }
    if (state.step === 3) draw(drawingTime);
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
      toast('사진을 먼저 넣어 주세요. 4~10장이면 가장 좋습니다(최대 50장).', true);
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

  /* 음성 방식 선택 */
  if ($('#modeNoKey')) $('#modeNoKey').addEventListener('click', function () { setVoiceMode('nokey'); toast('자막 + 배경음악으로 영상을 만듭니다.'); });
  if ($('#modeKey')) $('#modeKey').addEventListener('click', function () { setVoiceMode('key'); });

  /* 🔑 내 키 — 헤더 버튼 · 모달 · 2단계 입력란 양방향 동기화 */
  if ($('#keyTopBtn')) $('#keyTopBtn').addEventListener('click', openKeyModal);
  if ($('#keyClose')) $('#keyClose').addEventListener('click', closeKeyModal);
  if ($('#keyModal')) $('#keyModal').addEventListener('click', function (e) { if (e.target.id === 'keyModal') closeKeyModal(); });
  if ($('#keySave')) $('#keySave').addEventListener('click', saveKeyModal);
  if ($('#keyModalInput')) $('#keyModalInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveKeyModal(); } });
  if ($('#keyDelete')) $('#keyDelete').addEventListener('click', function () {
    if (window.confirm('저장된 Gemini 키를 지울까요? 지우면 AI 대본·AI 성우를 쓰려면 키를 다시 넣어야 합니다.')) deleteKeyModal();
  });
  if ($('#keyEye')) $('#keyEye').addEventListener('click', function () {
    var inp = $('#keyModalInput');
    if (!inp) return;
    setEye(inp.type === 'password');
  });
  if ($('#geminiKey')) {
    /* 2단계에서 직접 넣거나 지우면 바로 저장·헤더 표시에 반영 */
    $('#geminiKey').addEventListener('input', function () {
      var k = cleanKey(this.value);
      state.geminiKey = k;
      try { if (k) localStorage.setItem('sp_key', k); else localStorage.removeItem('sp_key'); } catch (e) { }
      refreshKeyUI();
    });
    $('#geminiKey').addEventListener('change', function () {
      var k = cleanKey(this.value);
      if (this.value !== k) this.value = k;
      refreshKeyUI();
    });
  }

  /* 템플릿 24종 */
  if ($('#tplGrid')) $('#tplGrid').addEventListener('click', function (e) {
    var b = e.target.closest('.tpl-card');
    if (b) applyTemplate(b.dataset.tpl);
  });
  if ($('#tplTabs')) $('#tplTabs').addEventListener('click', function (e) {
    var b = e.target.closest('.tpl-tab');
    if (!b) return;
    tplTab = b.dataset.tab;
    syncTemplateUI();
  });
  if ($('#tplRandom')) $('#tplRandom').addEventListener('click', randomTemplate);

  /* 샘플 2종 */
  $$('[data-samples]').forEach(function (b) { b.addEventListener('click', openSamples); });
  if ($('#sampleClose')) $('#sampleClose').addEventListener('click', closeSamples);
  if ($('#sampleModal')) $('#sampleModal').addEventListener('click', function (e) {
    if (e.target.id === 'sampleModal') closeSamples();
  });
  $$('[data-sample-voice]').forEach(function (b) {
    b.addEventListener('click', function () { speakSample(b.dataset.sampleVoice); });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeSamples(); closeKeyModal(); } });

  /* 상단 고정 제목 두 줄 */
  ['#titleL1', '#titleL2'].forEach(function (sel) {
    var el = $(sel);
    if (!el) return;
    el.addEventListener('input', function (e) {
      if (sel === '#titleL1') state.titleL1 = e.target.value; else state.titleL2 = e.target.value;
      state.titleLinesEdited = true;
      if (state.step === 3) draw(drawingTime);
    });
  });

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
    try { syncFitUI(); } catch (e) { }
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
      var tp = localStorage.getItem('sp_tpl');
      if (tp) { for (var ti = 0; ti < TEMPLATES.length; ti++) if (TEMPLATES[ti].id === tp) state.template = tp; }
      var vm = localStorage.getItem('sp_vmode');
      if (vm === 'key') state.voiceMode = 'key';
      var v = localStorage.getItem('sp_vol');
      if (v != null && v !== '') {
        var vn = Number(v);
        /* 음량을 키운 뒤(2026-12-12) — 예전 기본값 그대로면 새 기본값으로 한 번만 올립니다 */
        if (!localStorage.getItem('sp_vol_v2')) {
          vn = Math.max(vn, 0.85);
          try { localStorage.setItem('sp_vol_v2', '1'); localStorage.setItem('sp_vol', String(vn)); } catch (e2) { }
        }
        $('#vol').value = String(Math.round(vn * 100));
        setVolume(vn);
      }
      var k = localStorage.getItem('sp_key');
      if (k) { state.geminiKey = cleanKey(k); $('#geminiKey').value = state.geminiKey; }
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
      var ft = localStorage.getItem('sp_fit');
      if (ft === 'cover' || ft === 'contain') state.photoFit = ft;
      var br = localStorage.getItem('sp_brand');
      if (br === '0') state.brandOn = false;
    } catch (e) { }
    try { refreshKeyUI(); } catch (e) { }
    try { setVoice(state.voice); } catch (e) { }
    try { setSpeed(state.speed, true); } catch (e) { }
    try { syncBgmUI(); } catch (e) { }
    try { buildTemplateGrid(); syncTemplateUI(); } catch (e) { }
    try { syncVoiceMode(); } catch (e) { }
    try { var bEl = $('#brandOn'); if (bEl) bEl.checked = state.brandOn !== false; syncFitUI(); } catch (e) { }
    renderPhotos();
    updateBodyCount();
    drawEmpty();
    renderCompare();
    dbg.version = '2026-12-12-v10';
    dbg.state = state;
    dbg.draw = draw;
    dbg.captionCues = captionCues;
    dbg.templates = TEMPLATES;
    setExt('주소를 넣고 <b>가져오기</b>를 누르면 글을 읽어 옵니다. 막히면 본문을 붙여넣거나 키워드·사진만으로도 만들 수 있습니다.', '');

  }
  init();
})();
