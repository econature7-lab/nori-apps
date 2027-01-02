/* 인테리어픽 — 셀프인테리어 견적·자재·공정 도우미 (순수 JS · localStorage only) */
(function () {
  'use strict';

  var LS_KEY = 'interior_pick_v1';
  var M2 = 3.305785;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var nf = new Intl.NumberFormat('ko-KR');

  /* ============================================================
     데이터 (참고용 시세 범위 · 단위: 원)
     ============================================================ */
  var SPACES = {
    apt:  { name: '아파트',    factor: 1.0,  note: '' },
    villa:{ name: '빌라·주택', factor: 1.05, note: '계단 운반·주차 조건 반영' },
    offi: { name: '오피스텔',  factor: 1.0,  note: '' },
    comm: { name: '상가·사무실', factor: 1.05, note: '상업용 마감·철거 조건 반영' }
  };
  var SPACE_ORDER = ['apt', 'villa', 'offi', 'comm'];

  var EXPANDS = {
    none: { name: '확장 안 함', short: '안 함', sub: '확장 없음', matLo: 0, matHi: 0, laborLo: 0, laborHi: 0 },
    part: { name: '일부 확장', short: '일부', sub: '주방·거실 중 1곳', matLo: 1500000, matHi: 3000000, laborLo: 2000000, laborHi: 4000000 },
    full: { name: '전체 확장', short: '전체', sub: '거실+주방 등', matLo: 3000000, matHi: 6000000, laborLo: 4000000, laborHi: 8000000 }
  };
  var EXPAND_ORDER = ['none', 'part', 'full'];

  var OCCS = {
    empty: { name: '빈집', short: '빈집', sub: '짐 없는 상태', factor: 1.0 },
    live:  { name: '거주 중', short: '거주 중', sub: '살면서 공사', factor: 1.12 }
  };

  var WALLS = {
    habji: { name: '합지', short: '합지', sub: '가장 저렴', matLo: 12000, matHi: 18000, laborLo: 9000, laborHi: 13000, roll: 5, extraRoll: 1, tip: '가장 저렴해요 · 임대·오피스텔에 무난' },
    silk:  { name: '실크', short: '실크', sub: '도톰·오래감', matLo: 25000, matHi: 40000, laborLo: 14000, laborHi: 20000, roll: 5, extraRoll: 1, tip: '도톰하고 오래가요 · 살면서 쓰는 집에 추천' },
    point: { name: '부분 도배(포인트벽)', short: '포인트벽', sub: '한쪽 벽만', matLo: 26000, matHi: 42000, laborLo: 20000, laborHi: 28000, roll: 5, extraRoll: 0, ratio: 0.22, tip: '거실·침실 한쪽 벽만 포인트 색으로 바꿔요' }
  };
  var WALL_ORDER = ['habji', 'silk', 'point'];

  var FLOORS = {
    p18:  { name: '장판 1.8T', group: 'vinyl', matLo: 8000,  matHi: 12000,  laborLo: 5000,  laborHi: 8000,  tip: '가장 저렴 · 임대·원룸에 무난' },
    p22:  { name: '장판 2.2T', group: 'vinyl', matLo: 12000, matHi: 16000,  laborLo: 6000,  laborHi: 9000,  tip: '기본 장판 · 가성비가 좋아요' },
    p45:  { name: '장판 4.5T', group: 'vinyl', matLo: 18000, matHi: 26000,  laborLo: 7000,  laborHi: 10000, tip: '도톰해서 충격·소음에 강해요' },
    p50:  { name: '장판 5.0T', group: 'vinyl', matLo: 22000, matHi: 32000,  laborLo: 8000,  laborHi: 11000, tip: '가장 도톰 · 층간소음·아이 있는 집' },
    ghwa: { name: '강화마루',  group: 'wood',  matLo: 28000, matHi: 45000,  laborLo: 9000,  laborHi: 13000, tip: '가성비 마루 · 물에 약한 편' },
    ggang:{ name: '강마루',    group: 'wood',  matLo: 55000, matHi: 85000,  laborLo: 12000, laborHi: 16000, tip: '무난한 마루 · 관리가 쉬워요' },
    won:  { name: '원목마루',  group: 'wood',  matLo: 90000, matHi: 150000, laborLo: 15000, laborHi: 25000, tip: '고급스러움 · 습기 관리가 필요해요' },
    deco: { name: '데코타일',  group: 'wood',  matLo: 12000, matHi: 20000,  laborLo: 8000,  laborHi: 12000, tip: '사각 타일 · 주방·상가에 좋아요' }
  };
  var FLOOR_ORDER_VINYL = ['p18', 'p22', 'p45', 'p50'];
  var FLOOR_ORDER_WOOD = ['ghwa', 'ggang', 'won', 'deco'];

  var EXTRAS = [
    { id: 'paint', name: '페인트(방문·몰딩·탄성코트)', tip: '문·몰딩·베란다 탄성코트', matLo: 3000, matHi: 5000, laborLo: 9000, laborHi: 18000 },
    { id: 'film',  name: '필름(문·틀·몰딩)',           tip: '시트지로 문·문틀 새것처럼', matLo: 8000, matHi: 15000, laborLo: 10000, laborHi: 20000 },
    { id: 'light', name: '조명(LED)',                   tip: 'LED 등·등기구 교체',     matLo: 6000, matHi: 12000, laborLo: 3000, laborHi: 6000 },
    { id: 'demo',  name: '철거·폐기물',                 tip: '기존 마감 철거 + 폐기물 처리', matLo: 2000, matHi: 4000, laborLo: 10000, laborHi: 18000 },
    { id: 'clean', name: '입주청소',                    tip: '소모품 + 청소 인건비',   matLo: 1000, matHi: 2000, laborLo: 4000, laborHi: 8000 }
  ];

  /* ---------- 컬러 조합 데이터 ---------- */
  var WALL_TONES = [
    { id: 'white', name: '화이트', sub: '가장 밝은 기본', hex: '#F6F2EA', light: 0.96,
      pros: '가장 밝고 어떤 가구·바닥과도 잘 어울려요.', cons: '때·얼룩이 눈에 잘 띄고 단독으로는 밋밋해요.',
      deco: { sofa: '#E2D8CA', seat: '#EDE6DC', arm: '#DBD0C1', c1: '#C2603F', c2: '#F4EFE7', rug: '#E9DFCF', art: '#C2603F', dot: '#FFFFFF' } },
    { id: 'ivory', name: '웜아이보리', sub: '은은한 따뜻함', hex: '#F1E4CE', light: 0.88,
      pros: '은은하게 따뜻해서 저녁 조명 아래 특히 예뻐요.', cons: '노란 조명이 강하면 누렇게 떠 보일 수 있어요.',
      deco: { sofa: '#D8C7B0', seat: '#E6D8C4', arm: '#D1BFA7', c1: '#A8553A', c2: '#F2EADB', rug: '#E6D8C0', art: '#7A8B6F', dot: '#FFFFFF' } },
    { id: 'gray', name: '라이트그레이', sub: '모던·깔끔', hex: '#D9D9D5', light: 0.83,
      pros: '모던하고 깔끔해 가구 색이 잘 살아나요.', cons: '서늘한 느낌이 있어 우드·패브릭 소품이 필요해요.',
      deco: { sofa: '#EFEDE8', seat: '#F7F5F0', arm: '#E6E3DC', c1: '#33574A', c2: '#D7DAD9', rug: '#D2D4D3', art: '#33574A', dot: '#FFFFFF' } },
    { id: 'sage', name: '세이지그린', sub: '차분한 초록', hex: '#B5C3B0', light: 0.72,
      pros: '초록빛이 눈을 편하게 해 식물·우드와 잘 어울려요.', cons: '색이 있는 벽이라 가구·커튼 색을 가려야 해요.',
      deco: { sofa: '#EDE4D5', seat: '#F4EDE2', arm: '#E3D8C6', c1: '#C98A5B', c2: '#F4EFE5', rug: '#DCD5C3', art: '#F6F1E6', dot: '#C98A5B' } },
    { id: 'cream', name: '크림베이지', sub: '포근한 카페톤', hex: '#EBDFC9', light: 0.86,
      pros: '부드럽고 포근해 따뜻한 카페 같은 분위기가 나요.', cons: '베이지끼리 겹치면 밋밋해 포인트 소품이 필요해요.',
      deco: { sofa: '#C9B29A', seat: '#D8C4AE', arm: '#BFA68C', c1: '#7B5B44', c2: '#F1E8D8', rug: '#F2E9D9', art: '#B8764F', dot: '#FFFFFF' } },
    { id: 'navy', name: '포인트네이비', kw: '네이비', sub: '포인트 벽', hex: '#2E3F5C', light: 0.25,
      pros: '포인트 벽으로 쓰면 공간에 깊이와 고급스러움이 생겨요.', cons: '전체로 바르면 좁아 보여요 — 한쪽 벽만 추천!',
      deco: { sofa: '#EFE6D6', seat: '#F7F1E4', arm: '#E6DAC5', c1: '#D08A5A', c2: '#3E5372', rug: '#D8CDBC', art: '#E8B04B', dot: '#2E3F5C' } }
  ];

  var FLOOR_TONES = [
    { id: 'oak', name: '내추럴오크', sub: '무난한 기본', hex: '#C9A46B', pattern: 'plank', light: 0.62,
      pros: '따뜻한 우드 느낌으로 어떤 벽 색과도 무난해요.', cons: '진한 가구엔 다소 묻힐 수 있어요.' },
    { id: 'ash', name: '라이트애쉬', sub: '밝고 화사', hex: '#DCCFBB', pattern: 'plank', light: 0.80,
      pros: '밝고 화사해 좁은 집을 넓어 보이게 해요.', cons: '밝은 색이라 오염에 약해요.' },
    { id: 'walnut', name: '월넛', sub: '깊고 고급', hex: '#6E4B33', pattern: 'plank', light: 0.32,
      pros: '고급스럽고 차분한 분위기를 만들어요.', cons: '방이 좁으면 더 좁아 보일 수 있어요.' },
    { id: 'whiteoak', name: '화이트오크', sub: '밝은 우드결', hex: '#E6D8C3', pattern: 'plank', light: 0.82,
      pros: '밝으면서도 우드 결이 살아 있어 깔끔해요.', cons: '때가 보이기 쉬워 자주 닦아야 해요.' },
    { id: 'terrazzo', name: '테라조', sub: '무늬로 얼룩 커버', hex: '#D3CDC3', pattern: 'speck', light: 0.78,
      pros: '무늬가 있어 얼룩·오염이 덜 보여요.', cons: '차가운 느낌이 있어 러그·우드 가구로 보완해요.' },
    { id: 'concrete', name: '콘크리트그레이', sub: '모던 그레이', hex: '#9DA0A0', pattern: 'plain', light: 0.55,
      pros: '모던·인더스트리얼 분위기로 카페 같은 공간에 잘 맞아요.', cons: '차갑고 어둡게 느껴질 수 있어 조명이 중요해요.' }
  ];

  /* ---------- 브랜드·라인 카탈로그 (실존 대표 라인만 · 품번·실시간 가격 없음) ---------- */
  var CATALOG = {
    wallpaper: [
      { id: 'w-jiafabric', brand: 'LX하우시스', line: '지아패브릭', title: '지아패브릭', kind: '실크', mapTo: 'silk', tex: 'fabric',
        texName: '패브릭 질감', spec: '폭 106cm · 1롤 약 5평 · 실크(무광)',
        space: '거실 · 침실 · 아이방', care: '마른 천으로 가볍게 닦기 · 스크래치에 강해요',
        note: '실제 원단을 만지는 듯한 도톰한 패브릭 질감과 무광 표면. 식물성 수지 코팅 라인이에요.' },
      { id: 'w-bestie', brand: 'LX하우시스', line: '베스띠', title: '베스띠', kind: '실크', mapTo: 'silk', tex: 'plaster',
        texName: '회벽·페인트 질감', spec: '폭 106cm · 표준형 실크(두께 0.39~0.46mm)',
        space: '거실 · 침실 (모던·미니멀)', care: '물티슈는 약하게 · 오염은 바로 닦기',
        note: '2000년부터 이어온 스테디셀러. 회벽·페인트·패브릭 등 질감 종류가 가장 다양해요.' },
      { id: 'w-therapy', brand: 'LX하우시스', line: '테라피', title: '테라피', kind: '실크', mapTo: 'silk', tex: 'paint',
        texName: '부드러운 페인트 질감', spec: '폭 106cm · 실크',
        space: '침실 · 서재 · 작은 방', care: '밝은 색은 때가 보이니 자주 닦아 주세요',
        note: '부드러운 표면과 심플한 색감 — 차분하고 무난한 기본 실크 라인이에요.' },
      { id: 'w-living', brand: '신한벽지', line: '리빙', title: '리빙', kind: '실크', mapTo: 'silk', tex: 'emboss',
        texName: '엠보 질감', spec: '폭 106cm · 실크(두툼한 편)',
        space: '거실 · 현관 · 공용 공간', care: '두툼해서 오염 닦아내기가 편해요',
        note: '모던·심플·내추럴까지 디자인 폭이 넓고 두께감이 있는 실크예요.' },
      { id: 'w-sketch', brand: '신한벽지', line: '스케치', title: '스케치', kind: '실크', mapTo: 'silk', tex: 'paint',
        texName: '고른 페인트 질감', spec: '폭 106cm · 표준형 실크',
        space: '전체 도배 · 가성비 실크', care: '찢어짐·물에 약한 편 — 걸레는 마른 천으로',
        note: '표준형 실크 중 가격이 착한 편 · 색상 종류가 많아요.' },
      { id: 'w-lohas', brand: '개나리벽지', line: '로하스', title: '로하스', kind: '실크', mapTo: 'silk', tex: 'emboss',
        texName: '입체 엠보 질감', spec: '폭 106cm · 표준형 실크',
        space: '거실 · 침실 (표준 실크)', care: '오염은 바로 닦기 · 물이 오래 고이지 않게',
        note: '엠보싱 두께감이 있는 표준형 실크 · 가격과 품질의 균형형이에요.' },
      { id: 'w-style', brand: '개나리벽지', line: '스타일', title: '스타일', kind: '합지', mapTo: 'habji', tex: 'emboss',
        texName: '종이 엠보 질감', spec: '폭 93cm · 합지',
        space: '임대 · 오피스텔 · 단기 거주', care: '물걸레 금지! 마른 천으로만 가볍게',
        note: '가장 저렴한 합지 계열 · 임대나 단기 거주에 부담 없는 선택이에요.' }
    ],
    vinyl: [
      { id: 'v-jayeonae', brand: 'LX하우시스', line: '지아자연애 2.2T', title: '지아자연애 2.2T', kind: '장판 2.2T', mapTo: 'p22', tex: 'vinyl',
        texName: '우드·스톤 동조엠보', spec: '두께 2.2mm · 폭 1830mm · 5겹 쿠션 구조',
        space: '원룸 · 실거주 기본값', care: '찍힘에 약한 편 — 가구 밑 받침을 붙여요',
        note: '실거주 기본 장판. 최근 이름이 ‘시트 프리미엄 2.2’로 바뀌었어요.' },
      { id: 'v-sorijam', brand: 'LX하우시스', line: '지아소리잠 4.5T', title: '지아소리잠 4.5T', kind: '장판 4.5T', mapTo: 'p45', tex: 'vinyl',
        texName: '고탄성 쿠션', spec: '두께 4.5mm · 폭 1830mm · 고탄성 쿠션층',
        space: '아이·반려동물 있는 거실', care: '문 아래 틈 확인 · 무거운 가구 자리 눌림 주의',
        note: '푹신한 쿠션감. 최근 개편으로 ‘엑스컴포트 4.5’로 부르기도 해요.' },
      { id: 'v-xcomfort', brand: 'LX하우시스', line: '엑스컴포트 5.0T', title: '엑스컴포트 5.0T', kind: '장판 5.0T', mapTo: 'p50', tex: 'vinyl',
        texName: '2중 쿠션', spec: '두께 5.0mm · 폭 1830mm · 고탄성 2중 쿠션층',
        space: '오래 머무는 거실 · 아이 방', care: '도톰한 만큼 문 아래 틈·걸레받이를 꼭 확인',
        note: '가장 도톰한 2중 쿠션 장판. 층간소음(쿵쿵)은 두께보다 바닥 구조 영향이 커요.' },
      { id: 'v-soopgreen', brand: 'KCC', line: '숲 그린 1.8T·2.2T', title: '숲 그린 1.8T·2.2T', kind: '장판', mapTo: 'p22', tex: 'vinyl',
        texName: '슬림 시트', spec: '두께 1.8mm / 2.2mm · 폭 1830mm급',
        space: '임대 · 원룸 · 가성비', care: '얇은 1.8T는 바닥 요철이 그대로 보여요',
        note: '가성비 장판 — 1.8T는 임대·단기, 2.2T는 실거주에 무난해요. 1.8T는 계산기에서 ‘장판 1.8T’를 직접 골라 주세요.' }
    ],
    wood: [
      { id: 'f-natusjin', brand: '동화', line: '나투스진', title: '나투스진', kind: '강마루', mapTo: 'ggang', tex: 'wood',
        texName: '우드결 (일반폭)', spec: '강마루 · 일반폭 · 클릭 시공',
        space: '거실 · 침실 · 온돌', care: '물기 바로 닦기 · 스팀청소기 자제',
        note: '동화의 대표 강마루 — 무난한 우드결과 관리 쉬운 표면이에요.' },
      { id: 'f-jingrande', brand: '동화', line: '진 그란데', title: '진 그란데', kind: '강마루', mapTo: 'ggang', tex: 'wide',
        texName: '광폭 우드결', spec: '강마루 · 광폭(넓은 폭)',
        space: '넓은 거실 · 주방', care: '광폭은 이음새가 적어 관리가 편해요',
        note: '폭이 넓어 이음매가 적고 공간이 더 넓어 보이는 광폭 강마루예요.' },
      { id: 'f-marvelous', brand: '구정', line: '마뷸러스', title: '마뷸러스', kind: '강마루', mapTo: 'ggang', tex: 'stone',
        texName: '강마루 · 스톤 무늬', spec: '강마루 · 우드 / 스톤 디자인',
        space: '거실 · 주방 · 상가', care: '무거운 가구는 패드 필수 · 물기 바로 닦기',
        note: '우드결과 스톤(타일) 무늬를 함께 고르는 강마루 라인이에요.' },
      { id: 'f-praha', brand: '구정', line: '프라하', title: '프라하', kind: '강마루', mapTo: 'ggang', tex: 'herringbone',
        texName: '헤링본 패턴', spec: '강마루 · 헤링본(물고기뼈) 배열',
        space: '거실 포인트 · 카페 감성', care: '시공 난도가 높아 시공비가 더 들 수 있어요',
        note: '헤링본 무늬로 고급스러운 카페·호텔 감성 — 일반 시공보다 단가가 높아요.' },
      { id: 'f-sera', brand: '이건', line: '세라', title: '세라', kind: '강마루', mapTo: 'ggang', tex: 'wood',
        texName: '우드결 강마루', spec: '강마루 · 온돌용',
        space: '거실 · 침실', care: '물기 관리 기본 · 무거운 가구 패드',
        note: '난방(온돌)에 강한 강마루 — 깔끔한 우드결이에요.' },
      { id: 'f-dectile', brand: '데코타일', line: '', title: '상가·사무실용', kind: '데코타일', mapTo: 'deco', tex: 'tile', kwName: '데코타일',
        texName: '사각 타일', spec: '정사각 타일 · 접착식 시공',
        space: '상가 · 사무실 · 주방', care: '물·오염에 강해요 · 시공 후 들뜸만 확인',
        note: '상가·사무실 바닥의 기본 — 물과 오염에 강하고 부분 교체가 쉬워요.' }
    ]
  };
  var CAT_FLAT = [];
  ['wallpaper', 'vinyl', 'wood'].forEach(function (g) {
    CATALOG[g].forEach(function (it) {
      it.group = g;
      it.full = it.line ? (it.brand + ' ' + it.line) : it.brand;
      CAT_FLAT.push(it);
    });
  });
  var CAT_BY_ID = {};
  CAT_FLAT.forEach(function (it) { CAT_BY_ID[it.id] = it; });

  /* ---------- 공식 실물 보기 링크 (2027-01-02 직접 열어 HTTP 200 확인 · 제휴 코드 0건) ----------
     · LX하우시스  : LX Z:IN 공식 홈페이지(lxzin.com) 제품 검색 · 제품컬렉션
     · 신한벽지    : KCC신한벽지 공식 홈페이지 브랜드 페이지
     · 개나리벽지  : 공식 홈페이지(gniwallpaper.com)가 열리지 않아 공식 네이버 블로그
     · KCC글라스   : 홈씨씨 공식 e-카달로그(숲그린 1.8/2.0)
     · 동화자연마루 : 공식 홈페이지 ‘진’ 브랜드 페이지
     · 구정마루    : 공식 홈페이지 제품 카테고리
     · 이건마루    : 이건 공식 스토어 강마루 카테고리(세라)
     모두 새 창(target="_blank" rel="noopener noreferrer")으로 열림 */
  var LX_S = 'https://www.lxzin.com/search?currentTab=%EC%9D%B8%ED%85%8C%EB%A6%AC%EC%96%B4%EC%A0%9C%ED%92%88&searchKeyword=';
  var OFFICIAL = {
    'w-jiafabric': 'https://www.zincatalog.com/articleLoad?SEQ=60',
    'w-bestie': LX_S + '%EB%B2%A0%EC%8A%A4%EB%9D%A0',
    'w-therapy': LX_S + '%ED%85%8C%EB%9D%BC%ED%94%BC',
    'w-living': 'https://www.shinhanwall.co.kr/brands/view.html?depth1=1&depth2=4',
    'w-sketch': 'https://www.shinhanwall.co.kr/brands/view.html?depth1=1&depth2=5',
    'w-lohas': 'https://m.blog.naver.com/gni_wallpaper',
    'w-style': 'https://m.blog.naver.com/gni_wallpaper',
    'v-jayeonae': LX_S + '%EC%A7%80%EC%95%84%EC%9E%90%EC%97%B0%EC%95%A0',
    'v-sorijam': LX_S + '%EC%A7%80%EC%95%84%EC%86%8C%EB%A6%AC%EC%9E%A0',
    'v-xcomfort': LX_S + '%EC%97%91%EC%8A%A4%EC%BB%B4%ED%8F%AC%ED%8A%B8',
    'v-soopgreen': 'https://www.homecc.com/catalog/sheet/sup_green/hcc.do?/tjqvi/mtsg',
    'f-natusjin': 'https://www.greendongwha.com/product/brand/jin',
    'f-jingrande': 'https://www.greendongwha.com/product/brand/jin',
    'f-marvelous': 'https://www.kujungmaru.com/product?category_id=70',
    'f-praha': 'https://www.kujungmaru.com/product?category_id=81',
    'f-sera': 'http://www.eagonstore.com/product/displayProductList.do?displayCateCode=002002&parentCateCode=002'
  };
  CAT_FLAT.forEach(function (it) { it.off = OFFICIAL[it.id] || ''; });

  /* ---------- 공정 순서 ---------- */
  var FLOW = [
    { id: 'demo',  ico: '🧨', name: '철거', dLo: 1, dHi: 2,
      points: ['낡은 벽지·장판·가구를 먼저 걷어내요.', '폐기물 처리 방법과 비용을 미리 확인하세요.'] },
    { id: 'util',  ico: '🔌', name: '설비·전기', dLo: 1, dHi: 2,
      points: ['콘센트·스위치 위치를 생활 동선에 맞게 정해요.', '수도·에어컨 배관 위치는 이 단계에서 확정!'] },
    { id: 'sash',  ico: '🪟', name: '샷시·단열', dLo: 1, dHi: 2,
      points: ['창호(샷시) 교체는 비 오는 날을 피해서 해요.', '틈새 시공 상태를 직접 확인하세요.'] },
    { id: 'wood',  ico: '🔨', name: '목공', dLo: 2, dHi: 3,
      points: ['몰딩·문틀·붙박이장 등 목공 범위를 정리해요.', '가벽·확장은 이 단계에서 끝내야 해요.'] },
    { id: 'finish', ico: '🎨', name: '필름·페인트', dLo: 2, dHi: 3,
      points: ['문·몰딩·가구 표면을 필름이나 페인트로 마감해요.', '도배 전에 마르는 시간(양생)을 꼭 지켜요.'] },
    { id: 'paper', ico: '🩹', name: '도배', dLo: 1, dHi: 2, order: '순서 주의',
      points: ['바닥보다 도배를 먼저! 순서가 바뀌면 장판이 망가져요.', '초배 후 본배 사이에 충분히 말려 주세요.'] },
    { id: 'floor', ico: '🪵', name: '장판·마루', dLo: 1, dHi: 1, order: '도배 다음!', orderGreen: true,
      points: ['도배가 끝난 뒤 시공 — 먼저 깔면 도배 물·풀에 훼손돼요.', '문 여닫는 간섭(문 물림)을 확인하세요.'] },
    { id: 'light', ico: '💡', name: '조명·수전', dLo: 1, dHi: 1,
      points: ['LED 등·등기구와 수전·욕실 용품을 설치해요.', '방마다 조명 밝기와 색온도를 다르게 골라 보세요.'] },
    { id: 'clean', ico: '🧹', name: '입주청소', dLo: 1, dHi: 1,
      points: ['공사 먼지가 다 가라앉은 뒤 마지막에 해요.', '입주 전 최종 점검 목록을 들고 꼼꼼히 확인!'] }
  ];

  /* ============================================================
     상태 · 저장
     ============================================================ */
  function defaultState() {
    return {
      v: 1,
      tab: 'calc',
      calc: { space: 'apt', area: 24, unit: 'pyeong', rooms: 3, baths: 1, expand: 'none', occ: 'empty', wall: 'habji', floor: 'p22', extras: [] },
      color: { wall: 'white', floor: 'oak' },
      mat: { wall: null, floor: null },
      custom: { wall: '', floor: '', memo: '' },
      flow: { done: [] },
      quote: { region: '', moveIn: '' },
      quotes: { A: null, B: null }
    };
  }

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  function sanitize(raw) {
    var d = defaultState();
    if (!raw || typeof raw !== 'object') return d;
    var c = (raw.calc && typeof raw.calc === 'object') ? raw.calc : {};
    var col = (raw.color && typeof raw.color === 'object') ? raw.color : {};
    var fl = (raw.flow && typeof raw.flow === 'object') ? raw.flow : {};
    var q = (raw.quote && typeof raw.quote === 'object') ? raw.quote : {};

    d.tab = ['calc', 'color', 'flow', 'quote'].indexOf(raw.tab) >= 0 ? raw.tab : 'calc';

    d.calc.space = SPACES[c.space] ? c.space : d.calc.space;
    d.calc.unit = (c.unit === 'm2' || c.unit === 'pyeong') ? c.unit : d.calc.unit;
    var a = Number(c.area);
    d.calc.area = (isFinite(a) && a > 0) ? a : (a === 0 ? 0 : d.calc.area);
    d.calc.rooms = clamp(Math.round(Number(c.rooms) || 3), 1, 5);
    d.calc.baths = clamp(Math.round(Number(c.baths) || 1), 1, 3);
    d.calc.expand = EXPANDS[c.expand] ? c.expand : d.calc.expand;
    d.calc.occ = OCCS[c.occ] ? c.occ : d.calc.occ;
    d.calc.wall = WALLS[c.wall] ? c.wall : d.calc.wall;
    d.calc.floor = FLOORS[c.floor] ? c.floor : d.calc.floor;
    d.calc.extras = Array.isArray(c.extras) ? c.extras.filter(function (id) { return EXTRAS.some(function (e) { return e.id === id; }); }) : [];

    d.color.wall = WALL_TONES.some(function (t) { return t.id === col.wall; }) ? col.wall : d.color.wall;
    d.color.floor = FLOOR_TONES.some(function (t) { return t.id === col.floor; }) ? col.floor : d.color.floor;

    var mt = (raw.mat && typeof raw.mat === 'object') ? raw.mat : {};
    var wPick = CAT_BY_ID[mt.wall];
    var fPick = CAT_BY_ID[mt.floor];
    d.mat.wall = (wPick && wPick.group === 'wallpaper') ? mt.wall : null;
    d.mat.floor = (fPick && fPick.group !== 'wallpaper') ? mt.floor : null;

    var cu = (raw.custom && typeof raw.custom === 'object') ? raw.custom : {};
    d.custom.wall = typeof cu.wall === 'string' ? cu.wall.trim().slice(0, 60) : '';
    d.custom.floor = typeof cu.floor === 'string' ? cu.floor.trim().slice(0, 60) : '';
    d.custom.memo = typeof cu.memo === 'string' ? cu.memo.trim().slice(0, 120) : '';

    d.flow.done = Array.isArray(fl.done) ? fl.done.filter(function (id) { return FLOW.some(function (f) { return f.id === id; }); }) : [];

    d.quote.region = typeof q.region === 'string' ? q.region.slice(0, 30) : '';
    d.quote.moveIn = (typeof q.moveIn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(q.moveIn)) ? q.moveIn : '';

    ['A', 'B'].forEach(function (k) {
      var s = raw.quotes && raw.quotes[k];
      if (s && typeof s === 'object' && isFinite(Number(s.lo)) && isFinite(Number(s.hi)) && Number(s.pyeong) > 0) {
        d.quotes[k] = s;
      } else { d.quotes[k] = null; }
    });
    return d;
  }

  var state = defaultState();
  try {
    var saved = localStorage.getItem(LS_KEY);
    if (saved) state = sanitize(JSON.parse(saved));
  } catch (e) { state = defaultState(); }

  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* 저장 불가 환경은 조용히 넘어감 */ }
  }

  /* 담은 자재(2번 탭) 정보 — 색 톤은 지금 고른 톤을 따라감 */
  function pickedInfo(surface) {
    var id = state.mat && state.mat[surface];
    var it = id ? CAT_BY_ID[id] : null;
    if (!it) return null;
    if (surface === 'wall' && it.group !== 'wallpaper') return null;
    if (surface === 'floor' && it.group === 'wallpaper') return null;
    var tones = (surface === 'wall') ? WALL_TONES : FLOOR_TONES;
    var tid = (surface === 'wall') ? state.color.wall : state.color.floor;
    var t = tones.filter(function (x) { return x.id === tid; })[0] || tones[0];
    return { item: it, full: it.full, kind: it.kind, tone: t.kw || t.name, toneId: t.id, hex: t.hex, tex: it.tex };
  }

  /* ============================================================
     숫자·금액 포맷
     ============================================================ */
  function trim0(v) { var s = v.toFixed(1); return s.slice(-2) === '.0' ? s.slice(0, -2) : s; }

  function man(n) {
    var m = n / 10000;
    if (m < 9.95) return trim0(Math.round(m * 10) / 10) + '만';
    return nf.format(Math.round(m)) + '만';
  }
  function won(n) { return nf.format(Math.round(n / 1000) * 1000) + '원'; }
  function shortRange(lo, hi) {
    if (Math.abs(hi - lo) < 1) return man(lo) + ' 원';
    return man(lo) + '~' + man(hi) + ' 원';
  }
  function pyeongOf(c) {
    var v = Number(c.area);
    if (!isFinite(v) || v <= 0) return 0;
    var p = c.unit === 'm2' ? v / M2 : v;
    return clamp(p, 0, 300);
  }
  function fmtP(p) { return trim0(Math.round(p * 10) / 10); }
  function fmtM2(p) { return (p * M2).toFixed(1); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  /* ============================================================
     1. 계산기 로직
     ============================================================ */
  function computeCalc(c) {
    var pyeong = pyeongOf(c);
    if (!(pyeong > 0)) return null;

    var space = SPACES[c.space], occ = OCCS[c.occ], exp = EXPANDS[c.expand];
    var fac = space.factor * occ.factor;

    /* --- 벽지(도배) --- */
    var wall = WALLS[c.wall];
    var baseArea = pyeong * 3.15 + c.rooms * 0.6;           // 벽+천장 도배 면적(평), 욕실·베란다 제외 근사
    var isPoint = (c.wall === 'point');
    var wallArea = isPoint ? baseArea * wall.ratio : baseArea;
    var rolls = isPoint ? Math.max(1, Math.ceil(wallArea / wall.roll)) : Math.ceil(wallArea / wall.roll) + wall.extraRoll;
    var wallMat = { lo: rolls * wall.matLo, hi: rolls * wall.matHi };
    var wallLabor = { lo: wallArea * wall.laborLo, hi: wallArea * wall.laborHi };

    /* --- 바닥재 --- */
    var floor = FLOORS[c.floor];
    var floorArea = pyeong * 1.1;                            // 로스율 10% 반영
    var floorMat = { lo: floorArea * floor.matLo, hi: floorArea * floor.matHi };
    var floorLabor = { lo: floorArea * floor.laborLo, hi: floorArea * floor.laborHi };

    /* --- 추가 공정 --- */
    var extrasOn = EXTRAS.filter(function (e) { return c.extras.indexOf(e.id) >= 0; });
    var extras = extrasOn.map(function (e) {
      return {
        id: e.id, name: e.name, tip: e.tip,
        mat: { lo: pyeong * e.matLo, hi: pyeong * e.matHi },
        labor: { lo: pyeong * e.laborLo, hi: pyeong * e.laborHi }
      };
    });

    /* --- 확장(별도 참고) --- */
    var expLine = null;
    if (c.expand !== 'none') {
      expLine = {
        id: 'expand', name: '확장 · ' + exp.name, tip: exp.sub,
        mat: { lo: exp.matLo, hi: exp.matHi },
        labor: { lo: exp.laborLo, hi: exp.laborHi }
      };
    }

    /* --- 담은 자재(2번 탭) --- */
    var pw = pickedInfo('wall'), pf = pickedInfo('floor');
    var cu = state.custom || { wall: '', floor: '', memo: '' };
    var wallCodeTx = cu.wall ? '품번 ' + cu.wall + ' · ' : '';
    var floorCodeTx = cu.floor ? '품번 ' + cu.floor + ' · ' : '';

    /* --- 줄 구성 --- */
    var lines = [];
    lines.push({
      key: 'wall', name: '도배 · ' + wall.name,
      detail: (pw ? pw.full + ' · ' + pw.tone + ' 톤 · ' : '') + wallCodeTx + (isPoint ? '포인트벽 약 ' + fmtP(wallArea) + '평' : '약 ' + fmtP(wallArea) + '평') + ' · ' + rolls + '롤',
      mat: { lo: wallMat.lo, hi: wallMat.hi }, labor: { lo: wallLabor.lo, hi: wallLabor.hi }
    });
    lines.push({
      key: 'floor', name: '바닥 · ' + floor.name,
      detail: (pf ? pf.full + ' · ' + pf.tone + ' 톤 · ' : '') + floorCodeTx + '약 ' + fmtP(floorArea) + '평 (로스율 10% 포함)',
      mat: { lo: floorMat.lo, hi: floorMat.hi }, labor: { lo: floorLabor.lo, hi: floorLabor.hi }
    });
    extras.forEach(function (e) {
      lines.push({ key: 'extra-' + e.id, name: e.name, detail: '추가 공정 · ' + e.tip, mat: e.mat, labor: e.labor, extra: true });
    });
    if (expLine) {
      lines.push({ key: 'expand', name: expLine.name, detail: expLine.tip + ' · 별도 공사 참고 범위', mat: expLine.mat, labor: expLine.labor, extra: true });
    }

    /* --- 배수(공간 유형·거주 중) 반영 --- */
    var matLo = 0, matHi = 0, laborLo = 0, laborHi = 0;
    lines.forEach(function (l) {
      l.mat = { lo: l.mat.lo * fac, hi: l.mat.hi * fac };
      l.labor = { lo: l.labor.lo * fac, hi: l.labor.hi * fac };
      l.total = { lo: l.mat.lo + l.labor.lo, hi: l.mat.hi + l.labor.hi };
      matLo += l.mat.lo; matHi += l.mat.hi; laborLo += l.labor.lo; laborHi += l.labor.hi;
    });

    var total = { lo: matLo + laborLo, hi: matHi + laborHi };
    return {
      pyeong: pyeong, areaM2: pyeong * M2, fac: fac, space: space, occ: occ, exp: exp, wall: wall, floor: floor,
      wallArea: wallArea, rolls: rolls, isPoint: isPoint, floorArea: floorArea,
      extras: extras, expLine: expLine, lines: lines,
      mat: { lo: matLo, hi: matHi }, labor: { lo: laborLo, hi: laborHi }, total: total,
      perPyeong: { lo: total.lo / pyeong, hi: total.hi / pyeong }
    };
  }

  /* ============================================================
     DOM 빌드 (계산기)
     ============================================================ */
  var el = {};
  var els = {};

  function cacheEls() {
    [
      'tabbar', 'spaceChips', 'areaInput', 'areaConv', 'quickArea', 'roomsVal', 'bathsVal',
      'expandChips', 'expandHint', 'occChips', 'wallChips', 'wallOut', 'floorChipsVinyl', 'floorChipsWood',
      'floorOut', 'extraList', 'totalRange', 'totalExact', 'splitBars', 'perPyeong', 'breakdown', 'calcNotes',
      'saveA', 'saveB', 'cmpBox', 'roomSvg', 'svgWall', 'svgFloor', 'floorPattern', 'wallTexture', 'svgArtFill', 'svgArtDot',
      'svgSofaBack', 'svgSofaSeat', 'svgSofaL', 'svgSofaR', 'svgCushion1', 'svgCushion2', 'svgRug', 'svgSkirt',
      'comboName', 'comboTips', 'wallTones', 'floorTones', 'flowCount', 'flowDays', 'flowBar', 'flowFill',
      'flowList', 'flowReset', 'quoteSummary', 'regionInput', 'moveInInput', 'msgOut', 'copyBtn', 'copyBtnTx', 'copyMsg',
      'pickedBox', 'pickedBar', 'catWallpaper', 'catVinyl', 'catWood', 'catWallToneName', 'catFloorToneName', 'toast',
      'wallCode', 'floorCode', 'memoInput'
    ].forEach(function (id) { el[id] = document.getElementById(id); });
  }

  function chipHTML(val, name, sub, on, cls) {
    return '<button type="button" class="chip' + (cls ? ' ' + cls : '') + '" role="radio" data-val="' + esc(val) + '" aria-checked="' + (on ? 'true' : 'false') + '">' +
      esc(name) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</button>';
  }

  function buildChips() {
    var c = state.calc;
    el.spaceChips.innerHTML = SPACE_ORDER.map(function (id) {
      return chipHTML(id, SPACES[id].name, '', c.space === id);
    }).join('');
    el.expandChips.innerHTML = EXPAND_ORDER.map(function (id) {
      return chipHTML(id, EXPANDS[id].short, EXPANDS[id].sub, c.expand === id);
    }).join('');
    el.occChips.innerHTML = ['empty', 'live'].map(function (id) {
      return chipHTML(id, OCCS[id].short, OCCS[id].sub, c.occ === id, id === 'live' ? 'chip-green' : '');
    }).join('');
    el.wallChips.innerHTML = WALL_ORDER.map(function (id) {
      return chipHTML(id, WALLS[id].short, WALLS[id].sub, c.wall === id);
    }).join('');
    el.floorChipsVinyl.innerHTML = FLOOR_ORDER_VINYL.map(function (id) {
      return chipHTML(id, FLOORS[id].name, '', c.floor === id);
    }).join('');
    el.floorChipsWood.innerHTML = FLOOR_ORDER_WOOD.map(function (id) {
      return chipHTML(id, FLOORS[id].name, '', c.floor === id);
    }).join('');

    el.extraList.innerHTML = EXTRAS.map(function (e) {
      var on = c.extras.indexOf(e.id) >= 0;
      return '<label class="extra-item" for="ex-' + e.id + '">' +
        '<input type="checkbox" id="ex-' + e.id + '" data-extra="' + e.id + '"' + (on ? ' checked' : '') + '>' +
        '<span class="extra-check" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.2 3.2L13 4.8" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        '<span class="extra-main"><span class="extra-name">' + esc(e.name) + '</span><span class="extra-tip">' + esc(e.tip) + '</span></span>' +
        '<span class="extra-cost" id="excost-' + e.id + '"></span>' +
        '</label>';
    }).join('');
  }

  function syncCalcControls() {
    var c = state.calc;
    function mark(container, val) {
      $$('.chip', container).forEach(function (b) {
        b.setAttribute('aria-checked', b.getAttribute('data-val') === val ? 'true' : 'false');
      });
    }
    mark(el.spaceChips, c.space);
    mark(el.expandChips, c.expand);
    mark(el.occChips, c.occ);
    mark(el.wallChips, c.wall);
    $$('.chip', el.floorChipsVinyl).concat($$('.chip', el.floorChipsWood)).forEach(function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-val') === c.floor ? 'true' : 'false');
    });
    el.roomsVal.textContent = String(c.rooms);
    el.bathsVal.textContent = String(c.baths);
    $$('.step-btn[data-step="rooms"]').forEach(function (b) { b.disabled = (b.getAttribute('data-delta') === '-1' && c.rooms <= 1) || (b.getAttribute('data-delta') === '1' && c.rooms >= 5); });
    $$('.step-btn[data-step="baths"]').forEach(function (b) { b.disabled = (b.getAttribute('data-delta') === '-1' && c.baths <= 1) || (b.getAttribute('data-delta') === '1' && c.baths >= 3); });
    $$('.unit').forEach(function (b) {
      var on = b.getAttribute('data-unit') === c.unit;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    /* 확장 힌트 */
    if (c.expand === 'none') {
      el.expandHint.textContent = '확장은 인허가·구조 검토가 필요한 별도 공사예요. 고르면 참고 범위를 같이 보여 드려요.';
    } else {
      var ex = EXPANDS[c.expand];
      el.expandHint.textContent = ex.name + '(' + ex.sub + ') 참고 범위는 약 ' + man(ex.matLo + ex.laborLo) + '~' + man(ex.matHi + ex.laborHi) + ' 원이에요. 꼭 따로 견적을 받으세요.';
    }
  }

  function setAreaInputFromState() {
    var c = state.calc;
    if (document.activeElement !== el.areaInput) {
      el.areaInput.value = c.area > 0 ? (c.unit === 'pyeong' ? fmtP(c.area) : String(Math.round(c.area * 10) / 10)) : '';
    }
  }

  function renderPickedBox() {
    if (!el.pickedBox) return;
    var w = pickedInfo('wall'), f = pickedInfo('floor');
    var cu = state.custom || { wall: '', floor: '', memo: '' };
    var hasCu = !!(cu.wall || cu.floor || cu.memo);
    if (!w && !f && !hasCu) {
      el.pickedBox.innerHTML = '<span class="picked-empty">🧱🪵 2번 <b>컬러·자재</b> 탭에서 브랜드·라인을 담거나 품번을 적으면 여기에 표시되고, 견적 문자에도 들어가요.</span>';
      return;
    }
    function row(surface, ico, p) {
      return '<div class="picked-row">' +
        '<span class="picked-ico" aria-hidden="true">' + ico + '</span>' +
        '<span class="picked-main"><b>' + esc(p.full) + '</b><span class="picked-tone"> · ' + esc(p.tone) + ' 톤</span> <small>' + esc(p.kind) + '</small></span>' +
        '<button type="button" class="picked-x" data-unpick="' + surface + '" aria-label="담은 ' + (surface === 'wall' ? '벽지' : '바닥재') + ' 빼기">✕</button>' +
        '</div>';
    }
    function codeRow(ico, label, val) {
      return '<div class="picked-code">' +
        '<span class="picked-ico" aria-hidden="true">' + ico + '</span>' +
        '<span class="picked-code-main"><b>' + esc(label) + '</b> ' + esc(val) + '</span>' +
        '</div>';
    }
    var h = (w || f) ? '<div class="picked-title">🧺 담은 자재</div>' : '';
    h += (w ? row('wall', '🧱', w) : '') + (f ? row('floor', '🪵', f) : '');
    if (cu.wall) h += codeRow('🏷️', '벽지 품번', cu.wall);
    if (cu.floor) h += codeRow('🏷️', '바닥재 품번', cu.floor);
    if (cu.memo) h += codeRow('📝', '메모', cu.memo);
    el.pickedBox.innerHTML = h;
  }

  function renderCalc() {
    var c = state.calc;
    var p = pyeongOf(c);
    var res = computeCalc(c);

    /* 면적 변환 · 퀵버튼 */
    if (p > 0) {
      el.areaConv.textContent = '= ' + fmtP(p) + '평 · ' + fmtM2(p) + '㎡';
    } else {
      el.areaConv.textContent = '면적을 입력해 주세요';
    }
    $$('.quick', el.quickArea).forEach(function (b) {
      b.classList.toggle('is-on', p > 0 && Math.abs(p - Number(b.getAttribute('data-pyeong'))) < 0.05);
    });

    if (!res) {
      el.wallOut.className = 'mini-result is-empty';
      el.wallOut.innerHTML = '<div class="mr-main">면적을 입력하면 필요 롤 수와 금액이 나와요.</div>';
      el.floorOut.className = 'mini-result is-empty';
      el.floorOut.innerHTML = '<div class="mr-main">면적을 입력하면 필요 평수와 금액이 나와요.</div>';
      EXTRAS.forEach(function (e) { var n = document.getElementById('excost-' + e.id); if (n) n.textContent = ''; });
      el.totalRange.textContent = '면적을 입력해 주세요';
      el.totalExact.textContent = '';
      el.splitBars.innerHTML = '';
      el.perPyeong.textContent = '';
      el.perPyeong.style.display = 'none';
      el.breakdown.innerHTML = '';
      el.calcNotes.innerHTML = '<div class="note">면적을 입력하면 예상 비용을 계산해 드려요.</div>';
      el.saveA.disabled = true; el.saveB.disabled = true;
      renderPickedBox();
      renderCompare();
      return;
    }
    el.saveA.disabled = false; el.saveB.disabled = false;

    /* 벽지 결과 */
    var wallLine = res.lines[0];
    var wallTip = res.wall.tip + (res.isPoint ? ' · 소량 출장 할증 포함' : '');
    el.wallOut.className = 'mini-result';
    el.wallOut.innerHTML =
      '<div class="mr-main">필요 롤 약 <b>' + res.rolls + '롤</b> · 합계 <b>' + shortRange(wallLine.total.lo, wallLine.total.hi) + '</b></div>' +
      '<div class="mr-sub">' + (res.isPoint ? '포인트벽 약 ' + fmtP(res.wallArea) + '평 (전체 ' + fmtP(res.pyeong * 3.15 + c.rooms * 0.6) + '평의 22%)' : '도배 면적 약 ' + fmtP(res.wallArea) + '평 (벽+천장)') + ' · 자재 ' + shortRange(wallLine.mat.lo, wallLine.mat.hi) + ' + 시공 ' + shortRange(wallLine.labor.lo, wallLine.labor.hi) + '</div>' +
      '<div class="mr-tip">💡 ' + esc(wallTip) + ' · 1롤 = ' + res.wall.roll + '평 기준' + (res.isPoint ? '' : ', 여분 1롤 포함') + '</div>';

    /* 바닥 결과 */
    var floorLine = res.lines[1];
    el.floorOut.className = 'mini-result';
    el.floorOut.innerHTML =
      '<div class="mr-main">필요 평수 약 <b>' + fmtP(res.floorArea) + '평</b> · 합계 <b>' + shortRange(floorLine.total.lo, floorLine.total.hi) + '</b></div>' +
      '<div class="mr-sub">로스율 10% 포함 · 자재 ' + shortRange(floorLine.mat.lo, floorLine.mat.hi) + ' + 시공 ' + shortRange(floorLine.labor.lo, floorLine.labor.hi) + '</div>' +
      '<div class="mr-tip">💡 ' + esc(res.floor.tip) + '</div>';

    /* 추가 공정 라벨 */
    EXTRAS.forEach(function (e) {
      var n = document.getElementById('excost-' + e.id);
      if (!n) return;
      n.textContent = shortRange(res.pyeong * e.matLo + res.pyeong * e.laborLo, res.pyeong * e.matHi + res.pyeong * e.laborHi);
    });

    /* 총 예상 비용 */
    el.totalRange.textContent = '약 ' + man(res.total.lo) + ' ~ ' + man(res.total.hi) + ' 원';
    el.totalExact.textContent = won(res.total.lo) + ' ~ ' + won(res.total.hi) + ' (자재·시공 포함)';

    var mMid = (res.mat.lo + res.mat.hi) / 2, lMid = (res.labor.lo + res.labor.hi) / 2, totMid = mMid + lMid;
    var mPct = clamp(Math.round(mMid / totMid * 100), 3, 97);
    el.splitBars.innerHTML =
      '<div class="split-row"><div class="split-top"><span class="split-name"><i class="dot dot-mat"></i>자재비</span><span class="split-val">' + shortRange(res.mat.lo, res.mat.hi) + '</span></div><div class="split-track"><div class="bar-mat" style="width:' + mPct + '%"></div></div></div>' +
      '<div class="split-row"><div class="split-top"><span class="split-name"><i class="dot dot-labor"></i>인건비(시공비)</span><span class="split-val">' + shortRange(res.labor.lo, res.labor.hi) + '</span></div><div class="split-track"><div class="bar-labor" style="width:' + (100 - mPct) + '%"></div></div></div>';

    el.perPyeong.style.display = '';
    el.perPyeong.textContent = '평당 약 ' + man(res.perPyeong.lo) + ' ~ ' + man(res.perPyeong.hi) + ' 원 (' + fmtP(res.pyeong) + '평 기준)';

    el.breakdown.innerHTML = res.lines.map(function (l) {
      return '<li><span class="bd-name">' + esc(l.name) + '<small>' + esc(l.detail) + '</small></span><span class="bd-val' + (l.extra ? ' bd-extra' : '') + '">' + shortRange(l.total.lo, l.total.hi) + '</span></li>';
    }).join('') + (state.custom.memo ? '<li class="bd-memo"><span class="bd-name">📝 메모<small>' + esc(state.custom.memo) + '</small></span></li>' : '');

    /* 참고 안내 */
    var notes = [];
    if (c.occ === 'live') notes.push('<div class="note">거주 중 시공: 가구 정리·보양·분할 시공이 필요해 약 12% 더 잡았어요.</div>');
    if (SPACES[c.space].factor > 1) notes.push('<div class="note">' + SPACES[c.space].name + '은 ' + SPACES[c.space].note + '으로 약 5% 더 잡았어요.</div>');
    if (c.expand !== 'none') notes.push('<div class="note">확장은 인허가·구조 검토가 필요한 별도 공사예요 — 꼭 따로 견적을 받으세요.</div>');
    if (res.isPoint) notes.push('<div class="note">포인트벽은 소량 출장 할증이 붙어 평당 단가가 일반 도배보다 높아요.</div>');
    if (!notes.length) notes.push('<div class="note note-ok">기본 조건(아파트 · 빈집 · 확장 없음)으로 계산했어요.</div>');
    el.calcNotes.innerHTML = notes.join('');

    renderPickedBox();
    renderCompare();
  }

  /* ============================================================
     견적 비교 (2개 저장)
     ============================================================ */
  function snapshot() {
    var c = state.calc, r = computeCalc(c);
    if (!r) return null;
    var pw = pickedInfo('wall'), pf = pickedInfo('floor');
    return {
      pyeong: Math.round(r.pyeong * 10) / 10,
      space: SPACES[c.space].name,
      rooms: c.rooms, baths: c.baths,
      wall: WALLS[c.wall].name,
      floor: FLOORS[c.floor].name,
      wallMat: (pw ? pw.full + ' · ' + pw.tone : '') + (state.custom.wall ? (pw ? ' / ' : '') + '품번 ' + state.custom.wall : ''),
      floorMat: (pf ? pf.full + ' · ' + pf.tone : '') + (state.custom.floor ? (pf ? ' / ' : '') + '품번 ' + state.custom.floor : ''),
      extras: EXTRAS.filter(function (e) { return c.extras.indexOf(e.id) >= 0; }).map(function (e) { return e.name; }),
      expand: EXPANDS[c.expand].name,
      occ: OCCS[c.occ].name,
      lo: Math.round(r.total.lo), hi: Math.round(r.total.hi),
      plo: Math.round(r.perPyeong.lo), phi: Math.round(r.perPyeong.hi),
      ts: Date.now()
    };
  }

  function slotLabel(btn, key) {
    var q = state.quotes[key];
    if (q) {
      btn.classList.add('is-filled');
      btn.textContent = '✓ 비교 ' + (key === 'A' ? '1' : '2') + ' 저장됨';
      btn.setAttribute('title', '누르면 지금 조건으로 덮어써요');
    } else {
      btn.classList.remove('is-filled');
      btn.textContent = '비교 ' + (key === 'A' ? '1' : '2') + '에 저장';
      btn.removeAttribute('title');
    }
  }

  function renderCompare() {
    slotLabel(el.saveA, 'A');
    slotLabel(el.saveB, 'B');
    var A = state.quotes.A, B = state.quotes.B;
    var head = '<div class="cmp-title">📊 견적 비교</div>';

    if (!A && !B) {
      el.cmpBox.innerHTML = head + '<div class="cmp-empty">조건을 바꿔서 <b>비교 1·2</b>에 저장해 보세요. 두 견적의 차이를 나란히 보여 드려요.</div>';
      return;
    }

    function singleTxt(k, q) {
      return '<b>비교 ' + (k === 'A' ? '1' : '2') + '</b> · ' + esc(q.space) + ' ' + fmtP(q.pyeong) + '평 · ' + esc(q.wall) + ' + ' + esc(q.floor) +
        (q.extras.length ? ' · 추가 ' + q.extras.length + '개' : '') + ' → <b>약 ' + man(q.lo) + '~' + man(q.hi) + ' 원</b>';
    }

    if (!A || !B) {
      var k = A ? 'A' : 'B', q = A || B;
      el.cmpBox.innerHTML = head + '<div class="cmp-single">' + singleTxt(k, q) + '<br>하나 더 저장하면 나란히 비교해 드려요.</div>' +
        '<div class="cmp-clear"><button type="button" data-clear="' + k + '">비교 ' + (k === 'A' ? '1' : '2') + ' 지우기</button></div>';
      return;
    }

    function extrasTxt(q) { return q.extras.length ? q.extras.join(', ') : '없음'; }
    function td(q, other, key) {
      var cls = '';
      if (key === 'total') cls = q.hi < other.hi ? ' class="is-lower"' : '';
      return cls;
    }
    var diffMid = (B.lo + B.hi) / 2 - (A.lo + A.hi) / 2;
    var diffTxt;
    if (Math.abs(diffMid) < 30000) {
      diffTxt = '두 견적은 거의 비슷해요. 조건이 비슷하다면 <b>든든한 업체</b>를 골라 보세요.';
    } else if (diffMid > 0) {
      diffTxt = '비교 2가 비교 1보다 약 <b>' + man(Math.abs(diffMid)) + ' 원</b> 비싸요. (평균값 기준)';
    } else {
      diffTxt = '비교 2가 비교 1보다 약 <b>' + man(Math.abs(diffMid)) + ' 원</b> 저렴해요. (평균값 기준)';
    }

    el.cmpBox.innerHTML = head +
      '<div class="cmp-wrap"><table class="cmp-table">' +
      '<thead><tr><th scope="col">항목</th><th scope="col">비교 1</th><th scope="col">비교 2</th></tr></thead><tbody>' +
      '<tr><th scope="row">공간</th><td>' + esc(A.space) + ' ' + fmtP(A.pyeong) + '평<small>방 ' + A.rooms + ' · 화장실 ' + A.baths + '</small></td><td>' + esc(B.space) + ' ' + fmtP(B.pyeong) + '평<small>방 ' + B.rooms + ' · 화장실 ' + B.baths + '</small></td></tr>' +
      '<tr><th scope="row">도배</th><td>' + esc(A.wall) + (A.wallMat ? '<small>' + esc(A.wallMat) + '</small>' : '') + '</td><td>' + esc(B.wall) + (B.wallMat ? '<small>' + esc(B.wallMat) + '</small>' : '') + '</td></tr>' +
      '<tr><th scope="row">바닥</th><td>' + esc(A.floor) + (A.floorMat ? '<small>' + esc(A.floorMat) + '</small>' : '') + '</td><td>' + esc(B.floor) + (B.floorMat ? '<small>' + esc(B.floorMat) + '</small>' : '') + '</td></tr>' +
      '<tr><th scope="row">추가 공정</th><td>' + esc(extrasTxt(A)) + '</td><td>' + esc(extrasTxt(B)) + '</td></tr>' +
      '<tr><th scope="row">확장·상태</th><td>' + esc(A.expand) + ' · ' + esc(A.occ) + '</td><td>' + esc(B.expand) + ' · ' + esc(B.occ) + '</td></tr>' +
      '<tr><th scope="row">총 비용</th><td' + td(A, B, 'total') + '>약 ' + man(A.lo) + '~' + man(A.hi) + ' 원</td><td' + td(B, A, 'total') + '>약 ' + man(B.lo) + '~' + man(B.hi) + ' 원</td></tr>' +
      '<tr><th scope="row">평당 단가</th><td>' + shortRange(A.plo, A.phi) + '</td><td>' + shortRange(B.plo, B.phi) + '</td></tr>' +
      '</tbody></table></div>' +
      '<div class="cmp-diff">' + diffTxt + '</div>' +
      '<div class="cmp-clear"><button type="button" data-clear="A">비교 1 지우기</button><button type="button" data-clear="B">비교 2 지우기</button></div>';
  }

  /* ============================================================
     2. 컬러 조합
     ============================================================ */
  function buildFloorPattern(pattern) {
    var s = '', y, x, row;
    if (pattern === 'plank') {
      for (y = 174; y < 240; y += 22) {
        s += '<line x1="0" y1="' + y + '" x2="360" y2="' + y + '" stroke="#000" stroke-opacity=".11" stroke-width="1"/>';
      }
      for (row = 0; row < 4; row++) {
        var y0 = 152 + row * 22;
        var off = (row % 2) ? 36 : 96;
        for (x = off; x < 360; x += 120) {
          s += '<line x1="' + x + '" y1="' + y0 + '" x2="' + x + '" y2="' + (y0 + 22) + '" stroke="#000" stroke-opacity=".09" stroke-width="1"/>';
        }
      }
      s += '<rect x="0" y="152" width="360" height="88" fill="#FFFFFF" opacity=".05"/>';
    } else if (pattern === 'wide') {
      /* 광폭(넓은 폭) 우드결 */
      for (y = 186; y < 240; y += 30) {
        s += '<line x1="0" y1="' + y + '" x2="360" y2="' + y + '" stroke="#000" stroke-opacity=".12" stroke-width="1"/>';
      }
      for (row = 0; row < 3; row++) {
        var wy = 152 + row * 30;
        var wx = (row % 2) ? 150 : 60;
        s += '<line x1="' + (wx + 150) + '" y1="' + wy + '" x2="' + (wx + 150) + '" y2="' + (wy + 30) + '" stroke="#000" stroke-opacity=".10" stroke-width="1"/>';
        s += '<path d="M' + wx + ' ' + (wy + 12) + ' q 30 -4 60 0 t 60 0" fill="none" stroke="#000" stroke-opacity=".06" stroke-width="1"/>';
      }
      s += '<rect x="0" y="152" width="360" height="88" fill="#FFFFFF" opacity=".05"/>';
    } else if (pattern === 'herringbone') {
      /* 헤링본(물고기뼈) 무늬 */
      for (y = 156; y < 262; y += 13) {
        s += '<path d="M0 ' + y + ' L90 ' + (y - 13) + ' L180 ' + y + ' L270 ' + (y - 13) + ' L360 ' + y + '" fill="none" stroke="#000" stroke-opacity=".15" stroke-width="1"/>';
      }
      s += '<line x1="90" y1="152" x2="90" y2="240" stroke="#000" stroke-opacity=".10" stroke-width="1"/>';
      s += '<line x1="270" y1="152" x2="270" y2="240" stroke="#000" stroke-opacity=".10" stroke-width="1"/>';
      s += '<rect x="0" y="152" width="360" height="88" fill="#FFFFFF" opacity=".04"/>';
    } else if (pattern === 'speck' || pattern === 'stone') {
      var seed = 7;
      var rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
      var counts = pattern === 'stone' ? 60 : 78;
      for (var i = 0; i < counts; i++) {
        var cx = Math.round(rnd() * 360), cy = Math.round(152 + rnd() * 88), r = +(1 + rnd() * (pattern === 'stone' ? 3.4 : 2.2)).toFixed(1);
        var col = i % 3 === 0 ? '#FFFFFF' : (i % 3 === 1 ? '#8A8378' : '#B9A88F');
        s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + col + '" opacity="' + (0.3 + rnd() * 0.35).toFixed(2) + '"/>';
      }
      if (pattern === 'stone') {
        s += '<line x1="0" y1="196" x2="360" y2="196" stroke="#000" stroke-opacity=".08" stroke-width="1"/>';
      } else {
        for (var vx = 45; vx < 360; vx += 45) {
          s += '<line x1="' + vx + '" y1="152" x2="' + vx + '" y2="240" stroke="#000" stroke-opacity=".08" stroke-width="1"/>';
        }
        s += '<line x1="0" y1="196" x2="360" y2="196" stroke="#000" stroke-opacity=".08" stroke-width="1"/>';
      }
    } else if (pattern === 'tile') {
      /* 데코타일: 사각 타일 그리드 */
      for (x = 40; x < 360; x += 40) {
        s += '<line x1="' + x + '" y1="152" x2="' + x + '" y2="240" stroke="#000" stroke-opacity=".16" stroke-width="1"/>';
      }
      for (y = 152; y < 240; y += 29) {
        s += '<line x1="0" y1="' + y + '" x2="360" y2="' + y + '" stroke="#000" stroke-opacity=".16" stroke-width="1"/>';
      }
      for (x = 0; x < 360; x += 80) {
        for (y = 152; y < 240; y += 58) {
          s += '<rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="36" height="25" fill="#FFFFFF" opacity=".06"/>';
        }
      }
    } else if (pattern === 'vinyl') {
      /* 장판: 부드러운 시트 결 */
      for (y = 180; y < 240; y += 28) {
        s += '<line x1="0" y1="' + y + '" x2="360" y2="' + y + '" stroke="#000" stroke-opacity=".07" stroke-width="1"/>';
      }
      s += '<line x1="180" y1="152" x2="180" y2="180" stroke="#000" stroke-opacity=".06" stroke-width="1"/>';
      s += '<path d="M0 158 Q180 150 360 160" fill="none" stroke="#FFFFFF" stroke-opacity=".14" stroke-width="6"/>';
    } else {
      s += '<ellipse cx="70" cy="186" rx="52" ry="14" fill="#000" opacity=".05"/>' +
           '<ellipse cx="285" cy="212" rx="70" ry="16" fill="#000" opacity=".05"/>' +
           '<ellipse cx="190" cy="230" rx="42" ry="9" fill="#FFFFFF" opacity=".08"/>';
    }
    el.floorPattern.innerHTML = s;
  }

  /* 벽 질감(패브릭·회벽·엠보·페인트) SVG 레이어 */
  function buildWallTexture(tex) {
    var s = '', x, y, i;
    if (tex === 'fabric') {
      for (y = 0; y < 152; y += 4) s += '<line x1="0" y1="' + y + '" x2="360" y2="' + y + '" stroke="#000" stroke-opacity=".05" stroke-width="1"/>';
      for (x = 0; x < 360; x += 4) s += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="152" stroke="#FFFFFF" stroke-opacity=".10" stroke-width="1"/>';
    } else if (tex === 'emboss') {
      for (y = 6; y < 152; y += 12) {
        for (x = ((Math.floor(y / 12) % 2) ? 6 : 12); x < 360; x += 12) {
          s += '<circle cx="' + x + '" cy="' + y + '" r="1.3" fill="#000" fill-opacity=".08"/>';
        }
      }
    } else if (tex === 'plaster') {
      var seed = 11;
      var rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
      for (i = 0; i < 28; i++) {
        var cx = Math.round(rnd() * 360), cy = Math.round(rnd() * 152);
        var rx = Math.round(10 + rnd() * 26), ry = Math.round(5 + rnd() * 12);
        s += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + (i % 2 ? '#000' : '#FFFFFF') + '" opacity="' + (0.03 + rnd() * 0.045).toFixed(2) + '"/>';
      }
    } else if (tex === 'paint') {
      s += '<rect x="0" y="0" width="360" height="152" fill="#FFFFFF" opacity=".05"/>';
    }
    el.wallTexture.innerHTML = s;
  }

  /* ---------- 카탈로그 카드 ---------- */
  function catCard(it, hex, pickedId) {
    var picked = (pickedId === it.id);
    var offBtn = it.off
      ? '<a class="btn-mat btn-official" href="' + esc(it.off) + '" target="_blank" rel="noopener noreferrer" data-off="' + it.id + '" title="' + esc(it.brand + ' ' + it.title) + ' 공식 페이지 — 새 창에서 열림">공식 실물 보기 ↗</a>'
      : '<span class="btn-mat btn-official is-none">브랜드가 정해지지 않은 품목 · 검색어로 찾아보세요</span>';
    return '<article class="mat-card' + (picked ? ' is-picked' : '') + '" data-mat="' + it.id + '">' +
      '<div class="mat-top">' +
        '<div class="mat-swatch tex-' + it.tex + '" style="background-color:' + hex + '" aria-hidden="true"></div>' +
        '<div class="mat-meta">' +
          '<span class="mat-brand">' + esc(it.brand) + '</span>' +
          '<h3 class="mat-name">' + esc(it.title) + '</h3>' +
          '<div class="mat-tags"><span class="mat-tag tag-kind">' + esc(it.kind) + '</span><span class="mat-tag tag-tex">' + esc(it.texName) + '</span></div>' +
        '</div>' +
      '</div>' +
      '<p class="mat-note">' + esc(it.note) + '</p>' +
      '<dl class="mat-info">' +
        '<div><dt>규격·소재</dt><dd>' + esc(it.spec) + '</dd></div>' +
        '<div><dt>추천 공간</dt><dd>' + esc(it.space) + '</dd></div>' +
        '<div><dt>관리 팁</dt><dd>' + esc(it.care) + '</dd></div>' +
      '</dl>' +
      '<div class="mat-actions">' +
        offBtn +
        '<button type="button" class="btn-mat btn-pick' + (picked ? ' is-picked' : '') + '" data-pick="' + it.id + '" aria-pressed="' + (picked ? 'true' : 'false') + '">' + (picked ? '✓ 담음' : '이 자재 담기') + '</button>' +
        '<button type="button" class="btn-mat btn-kw" data-kw="' + it.id + '">🔍 검색어 복사</button>' +
      '</div>' +
    '</article>';
  }

  function renderCatalog() {
    if (!el.catWallpaper) return;
    var w = WALL_TONES.filter(function (t) { return t.id === state.color.wall; })[0] || WALL_TONES[0];
    var f = FLOOR_TONES.filter(function (t) { return t.id === state.color.floor; })[0] || FLOOR_TONES[0];
    el.catWallToneName.textContent = w.kw || w.name;
    el.catFloorToneName.textContent = f.kw || f.name;
    el.catWallpaper.innerHTML = CATALOG.wallpaper.map(function (it) { return catCard(it, w.hex, state.mat.wall); }).join('');
    el.catVinyl.innerHTML = CATALOG.vinyl.map(function (it) { return catCard(it, f.hex, state.mat.floor); }).join('');
    el.catWood.innerHTML = CATALOG.wood.map(function (it) { return catCard(it, f.hex, state.mat.floor); }).join('');
  }

  function renderPickedBar() {
    if (!el.pickedBar) return;
    var w = pickedInfo('wall'), f = pickedInfo('floor');
    if (!w && !f) {
      el.pickedBar.innerHTML = '<div class="pb-empty">👇 마음에 드는 브랜드·라인을 찾았으면 <b>[이 자재 담기]</b>를 눌러 보세요. 담은 자재는 1번 계산기 요약과 4번 견적 문자에 자동으로 들어가요.</div>';
      return;
    }
    var h = '<div class="pb-title">🧺 담은 자재</div><div class="pb-list">';
    if (w) h += '<span class="pb-item"><span aria-hidden="true">🧱</span> <b>' + esc(w.full) + '</b> · ' + esc(w.tone) + ' 톤</span>';
    if (f) h += '<span class="pb-item"><span aria-hidden="true">🪵</span> <b>' + esc(f.full) + '</b> · ' + esc(f.tone) + ' 톤</span>';
    h += '</div><button type="button" class="pb-go" id="pbGoQuote">견적 문자에 들어간 것 보기 →</button>';
    el.pickedBar.innerHTML = h;
  }

  function showToast(msg) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.classList.add('is-on');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () { el.toast.classList.remove('is-on'); }, 2800);
  }

  function pickMaterial(id) {
    var it = CAT_BY_ID[id];
    if (!it) return;
    var surface = (it.group === 'wallpaper') ? 'wall' : 'floor';
    state.mat[surface] = id;
    if (surface === 'wall') state.calc.wall = it.mapTo; else state.calc.floor = it.mapTo;
    save();
    syncCalcControls();
    renderCalc();
    renderColor();
    renderQuote(false);
    var p = pickedInfo(surface);
    showToast('담았어요! 계산기와 견적 문자에 ‘' + p.full + ' · ' + p.tone + ' 톤’을 반영했어요.');
  }

  function copyKeyword(id, btn) {
    var it = CAT_BY_ID[id];
    if (!it) return;
    var surface = (it.group === 'wallpaper') ? 'wall' : 'floor';
    var tones = (surface === 'wall') ? WALL_TONES : FLOOR_TONES;
    var tid = (surface === 'wall') ? state.color.wall : state.color.floor;
    var t = tones.filter(function (x) { return x.id === tid; })[0] || tones[0];
    var kw = (it.kwName || it.full) + ' ' + (t.kw || t.name);
    copyText(kw).then(function (ok) {
      if (ok) {
        showToast('검색어 ‘' + kw + '’ 복사 완료! 네이버·오늘의집·공식 샘플북에서 검색해 보세요.');
        if (btn && btn.tagName === 'BUTTON') {
          var old = btn.getAttribute('data-old') || btn.textContent;
          btn.setAttribute('data-old', old);
          btn.textContent = '✓ 복사됨';
          clearTimeout(btn._t);
          btn._t = setTimeout(function () { btn.textContent = old; }, 1800);
        }
      } else {
        showToast('복사가 안 되면 검색어를 직접 적어 보세요: ' + kw);
      }
    });
  }

  function comboOf(w, f) {
    var wl = w.light, fl = f.light, tip, where;
    if (w.id === 'navy') {
      tip = '네이비는 한쪽 벽만 포인트로 쓰고 나머지는 화이트·아이보리로 두면 가장 세련돼요.';
      where = '포인트 벽 · 서재 · 사무실';
    } else if (w.id === 'sage' && (f.id === 'oak' || f.id === 'whiteoak')) {
      tip = '세이지그린 + 우드 바닥은 식물이 많은 집처럼 싱그럽고 편안해요.';
      where = '침실 · 서재 · 아이 방';
    } else if (wl >= 0.8 && fl >= 0.75) {
      tip = '둘 다 밝아 공간이 넓어 보여요. 쿠션·러그·액자로 포인트 색을 꼭 넣어 주세요.';
      where = '좁은 집 · 오피스텔 · 임대';
    } else if (wl >= 0.8 && fl < 0.5) {
      tip = '밝은 벽과 깊은 바닥의 대비로 안정적이고 고급스러운 느낌이 나요.';
      where = '넓은 거실 · 사무실 · 서재';
    } else if (wl < 0.5 && fl >= 0.7) {
      tip = '어두운 벽과 밝은 바닥은 포인트가 확실해요. 넓은 집에서 한쪽 벽만 써 보세요.';
      where = '포인트 벽 · 서재';
    } else if (wl < 0.5 && fl < 0.5) {
      tip = '둘 다 어두우면 답답해 보여요. 조명을 밝게 하고 밝은 소파·러그를 꼭 함께 쓰세요.';
      where = '넓은 상가 · 스튜디오';
    } else {
      tip = '따뜻한 베이지·우드 계열은 가장 무난하고 포근한 조합이에요. 커튼·소품으로 분위기를 바꿔 보세요.';
      where = '거실 · 침실 · 아이 있는 집';
    }
    return { title: w.name + ' 벽 + ' + f.name + ' 바닥', tip: tip, where: where };
  }

  function buildTones() {
    el.wallTones.innerHTML = WALL_TONES.map(function (t) {
      return '<button type="button" class="tone" role="radio" data-val="' + t.id + '" aria-checked="false">' +
        '<span class="swatch" style="background:' + t.hex + '" aria-hidden="true"></span>' +
        '<span class="tone-main"><span class="tone-name">' + esc(t.name) + '</span><span class="tone-sub">' + esc(t.sub) + '</span></span></button>';
    }).join('');
    el.floorTones.innerHTML = FLOOR_TONES.map(function (t) {
      var sw = t.pattern === 'speck' ? ' sw-speck' : (t.pattern === 'plank' ? ' sw-plank' : '');
      return '<button type="button" class="tone" role="radio" data-val="' + t.id + '" aria-checked="false">' +
        '<span class="swatch' + sw + '" style="background:' + t.hex + '" aria-hidden="true"></span>' +
        '<span class="tone-main"><span class="tone-name">' + esc(t.name) + '</span><span class="tone-sub">' + esc(t.sub) + '</span></span></button>';
    }).join('');
  }

  function renderColor() {
    var w = WALL_TONES.filter(function (t) { return t.id === state.color.wall; })[0] || WALL_TONES[0];
    var f = FLOOR_TONES.filter(function (t) { return t.id === state.color.floor; })[0] || FLOOR_TONES[0];
    var d = w.deco;

    el.svgWall.setAttribute('fill', w.hex);
    el.svgFloor.setAttribute('fill', f.hex);
    el.svgSofaBack.setAttribute('fill', d.sofa);
    el.svgSofaSeat.setAttribute('fill', d.seat);
    el.svgSofaL.setAttribute('fill', d.arm);
    el.svgSofaR.setAttribute('fill', d.arm);
    el.svgCushion1.setAttribute('fill', d.c1);
    el.svgCushion2.setAttribute('fill', d.c2);
    el.svgRug.setAttribute('fill', d.rug);
    el.svgArtFill.setAttribute('fill', d.art);
    el.svgArtDot.setAttribute('fill', d.dot);

    /* 담은 자재가 있으면 그 질감·패턴으로 미리보기 (없으면 고른 톤 기본 패턴) */
    var pw = pickedInfo('wall'), pf = pickedInfo('floor');
    buildWallTexture(pw ? pw.tex : 'plain');
    buildFloorPattern(pf ? pf.tex : f.pattern);

    $$('.tone', el.wallTones).forEach(function (b) { b.setAttribute('aria-checked', b.getAttribute('data-val') === w.id ? 'true' : 'false'); });
    $$('.tone', el.floorTones).forEach(function (b) { b.setAttribute('aria-checked', b.getAttribute('data-val') === f.id ? 'true' : 'false'); });

    var combo = comboOf(w, f);
    el.comboName.textContent = combo.title;
    el.roomSvg.setAttribute('aria-label', combo.title + ' 거실 미리보기');

    el.comboTips.innerHTML =
      '<div class="tip-block">' +
        '<span class="tip-k">🧱 벽지 · ' + esc(w.name) + '</span>' +
        '<div class="tip-row pros-tx"><span class="tip-ico" aria-hidden="true">👍</span><span class="tip-main"><b>장점</b> ' + esc(w.pros) + '</span></div>' +
        '<div class="tip-row cons-tx"><span class="tip-ico" aria-hidden="true">👎</span><span class="tip-main"><b>단점</b> ' + esc(w.cons) + '</span></div>' +
      '</div>' +
      '<div class="tip-block">' +
        '<span class="tip-k">🪵 바닥재 · ' + esc(f.name) + '</span>' +
        '<div class="tip-row pros-tx"><span class="tip-ico" aria-hidden="true">👍</span><span class="tip-main"><b>장점</b> ' + esc(f.pros) + '</span></div>' +
        '<div class="tip-row cons-tx"><span class="tip-ico" aria-hidden="true">👎</span><span class="tip-main"><b>단점</b> ' + esc(f.cons) + '</span></div>' +
      '</div>' +
      '<div class="tip-final">💡 ' + esc(combo.tip) + '</div>' +
      '<div><span class="tip-where">🏠 어울리는 곳 · ' + esc(combo.where) + '</span></div>';

    renderCatalog();
    renderPickedBar();
    renderPickedBox();
  }

  /* ============================================================
     3. 공정 순서표
     ============================================================ */
  function renderFlow() {
    var done = state.flow.done;
    var html = FLOW.map(function (s, i) {
      var isDone = done.indexOf(s.id) >= 0;
      var prevMissing = [];
      if (isDone) {
        for (var j = 0; j < i; j++) {
          if (done.indexOf(FLOW[j].id) < 0) prevMissing.push(FLOW[j].name);
        }
      }
      return '<li class="flow-item' + (isDone ? ' is-done' : '') + '" data-flow="' + s.id + '">' +
        '<button type="button" class="flow-head" role="checkbox" aria-checked="' + (isDone ? 'true' : 'false') + '" data-flow-btn="' + s.id + '" aria-label="' + esc(s.name) + ' ' + (isDone ? '완료 해제' : '완료 체크') + '">' +
          '<span class="flow-step" aria-hidden="true">' + (i + 1) + '</span>' +
          '<span class="flow-check" aria-hidden="true"></span>' +
          '<span class="flow-ico" aria-hidden="true">' + s.ico + '</span>' +
          '<span class="flow-main"><span class="flow-name">' + esc(s.name) +
            (s.order ? '<em class="badge-order' + (s.orderGreen ? ' badge-green' : '') + '">' + esc(s.order) + '</em>' : '') +
          '</span><span class="flow-days">약 ' + (s.dLo === s.dHi ? s.dLo : s.dLo + '~' + s.dHi) + '일</span></span>' +
        '</button>' +
        '<div class="flow-body">' +
          '<ul>' + s.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
          (prevMissing.length ? '<div class="flow-warn">⚠️ 앞 공정(' + esc(prevMissing.join(', ')) + ')이 아직 안 끝났어요. 순서가 바뀌면 재시공이 생길 수 있어요.</div>' : '') +
        '</div>' +
      '</li>';
    }).join('');
    el.flowList.innerHTML = html;

    var n = done.length;
    var pct = Math.round(n / FLOW.length * 100);
    el.flowCount.textContent = n + ' / ' + FLOW.length + ' 완료' + (n === FLOW.length ? ' 🎉' : '');
    el.flowFill.style.width = pct + '%';
    el.flowBar.setAttribute('aria-valuenow', String(pct));

    var rLo = 0, rHi = 0;
    FLOW.forEach(function (s) { if (done.indexOf(s.id) < 0) { rLo += s.dLo; rHi += s.dHi; } });
    if (n === FLOW.length) el.flowDays.textContent = '모든 공정 완료! 새집 생활을 즐겨요 🎉';
    else if (n === 0) el.flowDays.textContent = '전체 예상 기간 약 ' + rLo + '~' + rHi + '일';
    else el.flowDays.textContent = '남은 예상 기간 약 ' + (rLo === rHi ? rLo : rLo + '~' + rHi) + '일';
  }

  function toggleFlow(id) {
    var i = state.flow.done.indexOf(id);
    if (i >= 0) state.flow.done.splice(i, 1);
    else state.flow.done.push(id);
    save();
    renderFlow();
  }

  /* ============================================================
     4. 견적 문자
     ============================================================ */
  var lastMsgSig = null;

  function koDate(s) {
    if (!s) return '미정 · 협의 가능';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return s;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    var wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return Number(m[1]) + '년 ' + Number(m[2]) + '월 ' + Number(m[3]) + '일 (' + wd + ')';
  }

  function quoteSig() {
    var c = state.calc;
    return JSON.stringify([c.space, c.area, c.unit, c.rooms, c.baths, c.expand, c.occ, c.wall, c.floor, c.extras, state.quote.region, state.quote.moveIn, state.mat.wall, state.mat.floor, state.color.wall, state.color.floor, state.custom.wall, state.custom.floor, state.custom.memo]);
  }

  function buildMsg() {
    var c = state.calc;
    var res = computeCalc(c);
    if (!res) {
      return '1번 계산기 탭에서 면적을 먼저 입력하면 견적 요청 문자가 완성돼요.\n\n(면적을 입력하고 이 탭으로 다시 오면 자동으로 만들어 드려요.)';
    }
    var region = (state.quote.region || '').trim();
    var extras = res.extras.length ? res.extras.map(function (e) { return e.name; }).join(', ') : '없음';
    var expandTxt = c.expand === 'none' ? '없음' : res.exp.name + '(' + res.exp.sub + ')';
    var L = [];
    L.push('안녕하세요. 셀프인테리어 견적 문의드립니다.');
    L.push('');
    L.push('[공간] ' + res.space.name + ' · 전용 ' + fmtP(res.pyeong) + '평(' + fmtM2(res.pyeong) + '㎡) · 방 ' + c.rooms + '개 · 화장실 ' + c.baths + '개');
    L.push('[확장] ' + expandTxt + ' / [집 상태] ' + res.occ.name);
    var pw = pickedInfo('wall'), pf = pickedInfo('floor');
    var cu = state.custom || { wall: '', floor: '', memo: '' };
    /* 품번을 적었으면 톤 대신 품번을 넣어요 — 예: LX하우시스 지아패브릭 (실크) · 품번: 82463-01 · 약 13롤 */
    var wallTail = cu.wall ? '품번: ' + cu.wall : (pw ? pw.tone + ' 톤' : '');
    var floorTail = cu.floor ? '품번: ' + cu.floor : (pf ? pf.tone + ' 톤' : '');
    L.push('[벽지] ' + (pw ? pw.full + ' (' + res.wall.name + ')' : res.wall.name) + (wallTail ? ' · ' + wallTail : '') + ' · 약 ' + res.rolls + '롤');
    L.push('[바닥] ' + (pf ? pf.full + ' (' + res.floor.name + ')' : res.floor.name) + (floorTail ? ' · ' + floorTail : '') + ' · 약 ' + fmtP(res.floorArea) + '평(로스율 10% 포함)');
    L.push('[추가 공정] ' + extras);
    if (cu.memo) L.push('[메모] ' + cu.memo);
    L.push('[지역] ' + (region || '(지역을 적어 주세요)'));
    L.push('[희망 입주일] ' + koDate(state.quote.moveIn));
    L.push('');
    L.push('자재비·시공비 포함 견적과 예상 공사 기간을 알려 주세요. 가능하면 도배·바닥·추가 공정 항목별 금액도 함께 부탁드립니다. 감사합니다.');
    return L.join('\n');
  }

  function renderQuoteChips() {
    var c = state.calc;
    var res = computeCalc(c);
    var html = '';
    if (!res) {
      html = '<span class="qs-chip qs-terra">✏️ 계산기에서 면적을 먼저 입력해 주세요</span>';
      el.quoteSummary.innerHTML = html;
      return;
    }
    var extrasN = res.extras.length;
    html += '<span class="qs-chip">' + esc(res.space.name) + ' ' + fmtP(res.pyeong) + '평</span>';
    html += '<span class="qs-chip">방 ' + c.rooms + ' · 화장실 ' + c.baths + '</span>';
    var pw = pickedInfo('wall'), pf = pickedInfo('floor');
    html += '<span class="qs-chip">' + esc(res.wall.name) + '</span>';
    html += '<span class="qs-chip">' + esc(res.floor.name) + '</span>';
    var cu = state.custom || { wall: '', floor: '', memo: '' };
    if (pw) html += '<span class="qs-chip qs-mat">🧱 ' + esc(pw.full) + ' · ' + esc(pw.tone) + ' 톤</span>';
    if (pf) html += '<span class="qs-chip qs-mat">🪵 ' + esc(pf.full) + ' · ' + esc(pf.tone) + ' 톤</span>';
    if (cu.wall) html += '<span class="qs-chip qs-code">🏷️ 벽지 품번 ' + esc(cu.wall) + '</span>';
    if (cu.floor) html += '<span class="qs-chip qs-code">🏷️ 바닥재 품번 ' + esc(cu.floor) + '</span>';
    if (cu.memo) html += '<span class="qs-chip qs-code">📝 ' + esc(cu.memo) + '</span>';
    html += '<span class="qs-chip">' + (extrasN ? '추가 공정 ' + extrasN + '개' : '추가 공정 없음') + '</span>';
    if (c.expand !== 'none') html += '<span class="qs-chip qs-terra">' + esc(res.exp.name) + '</span>';
    if (c.occ === 'live') html += '<span class="qs-chip qs-terra">거주 중 공사</span>';
    html += '<button type="button" class="qs-chip qs-terra" id="editCalcBtn">✏️ 계산기에서 바꾸기</button>';
    el.quoteSummary.innerHTML = html;
    var eb = document.getElementById('editCalcBtn');
    if (eb) eb.addEventListener('click', function () { switchTab('calc', true); });
  }

  function renderQuote(force) {
    renderQuoteChips();
    if (el.regionInput.value !== state.quote.region) el.regionInput.value = state.quote.region;
    if (el.moveInInput.value !== state.quote.moveIn) el.moveInInput.value = state.quote.moveIn;
    var sig = quoteSig();
    if (force || sig !== lastMsgSig || !el.msgOut.value.trim()) {
      el.msgOut.value = buildMsg();
      lastMsgSig = sig;
      el.msgOut.dataset.edited = '';
    }
  }

  /* ============================================================
     탭
     ============================================================ */
  function switchTab(name, doScroll) {
    if (['calc', 'color', 'flow', 'quote'].indexOf(name) < 0) name = 'calc';
    state.tab = name;
    save();
    $$('.tab', el.tabbar).forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
    });
    ['calc', 'color', 'flow', 'quote'].forEach(function (n) {
      var p = document.getElementById('panel-' + n);
      var on = (n === name);
      p.classList.toggle('is-on', on);
      if (on) p.removeAttribute('hidden'); else p.setAttribute('hidden', '');
    });
    if (doScroll) {
      var panel = document.getElementById('panel-' + name);
      if (panel && panel.scrollIntoView) {
        var r = panel.getBoundingClientRect();
        if (r.top < 100 || r.top > window.innerHeight * 0.6) {
          try { panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { panel.scrollIntoView(); }
        }
      }
    }
  }

  /* ============================================================
     이벤트 연결
     ============================================================ */
  function refreshCalcAndQuote() {
    renderCalc();
    renderQuote(false);
  }

  function bind() {
    /* 탭 */
    el.tabbar.addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target.closest('.tab') : null;
      if (!t) return;
      switchTab(t.getAttribute('data-tab'), true);
    });
    el.tabbar.addEventListener('keydown', function (ev) {
      var keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
      if (keys.indexOf(ev.key) < 0) return;
      ev.preventDefault();
      var tabs = $$('.tab', el.tabbar);
      var idx = tabs.indexOf(document.activeElement);
      if (idx < 0) idx = tabs.findIndex(function (t) { return t.getAttribute('aria-selected') === 'true'; });
      if (ev.key === 'ArrowLeft') idx = (idx - 1 + tabs.length) % tabs.length;
      else if (ev.key === 'ArrowRight') idx = (idx + 1) % tabs.length;
      else if (ev.key === 'Home') idx = 0;
      else if (ev.key === 'End') idx = tabs.length - 1;
      tabs[idx].focus();
      switchTab(tabs[idx].getAttribute('data-tab'), true);
    });

    /* 라디오 칩 그룹 */
    function bindRadio(container, key) {
      container.addEventListener('click', function (ev) {
        var b = ev.target.closest ? ev.target.closest('.chip') : null;
        if (!b) return;
        state.calc[key] = b.getAttribute('data-val');
        /* 계산기에서 종류를 바꿔 담은 자재와 안 맞게 되면 담은 자재를 풀어줌 */
        if (key === 'wall' && state.mat.wall) {
          var iw = CAT_BY_ID[state.mat.wall];
          if (!iw || iw.mapTo !== state.calc.wall) state.mat.wall = null;
        }
        if (key === 'floor' && state.mat.floor) {
          var ifl = CAT_BY_ID[state.mat.floor];
          if (!ifl || ifl.mapTo !== state.calc.floor) state.mat.floor = null;
        }
        save();
        syncCalcControls();
        renderCalc();
        renderColor();
        renderQuote(false);
      });
    }
    bindRadio(el.spaceChips, 'space');
    bindRadio(el.expandChips, 'expand');
    bindRadio(el.occChips, 'occ');
    bindRadio(el.wallChips, 'wall');
    bindRadio(el.floorChipsVinyl, 'floor');
    bindRadio(el.floorChipsWood, 'floor');

    /* 면적 입력 */
    el.areaInput.addEventListener('input', function () {
      var v = parseFloat(el.areaInput.value);
      var maxInUnit = state.calc.unit === 'pyeong' ? 300 : 300 * M2;
      state.calc.area = (isFinite(v) && v > 0) ? clamp(v, 0.5, maxInUnit) : 0;
      save();
      refreshCalcAndQuote();
    });
    el.areaInput.addEventListener('blur', function () { setAreaInputFromState(); });
    el.areaInput.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { el.areaInput.blur(); } });

    $$('.unit').forEach(function (b) {
      b.addEventListener('click', function () {
        var nu = b.getAttribute('data-unit');
        if (nu === state.calc.unit) return;
        var v = parseFloat(el.areaInput.value);
        if (!isFinite(v) || v <= 0) v = state.calc.area;
        if (isFinite(v) && v > 0) {
          var nv = nu === 'm2' ? v * M2 : v / M2;
          state.calc.area = Math.round(nv * 10) / 10;
        }
        state.calc.unit = nu;
        save();
        el.areaInput.value = state.calc.area > 0 ? (nu === 'pyeong' ? fmtP(state.calc.area) : String(Math.round(state.calc.area * 10) / 10)) : '';
        syncCalcControls();
        refreshCalcAndQuote();
      });
    });

    el.quickArea.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.quick') : null;
      if (!b) return;
      state.calc.unit = 'pyeong';
      state.calc.area = Number(b.getAttribute('data-pyeong'));
      save();
      el.areaInput.value = fmtP(state.calc.area);
      syncCalcControls();
      refreshCalcAndQuote();
    });

    /* 스테퍼 */
    $$('.step-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-step');
        var delta = Number(b.getAttribute('data-delta'));
        var v = state.calc[key] + delta;
        state.calc[key] = key === 'rooms' ? clamp(v, 1, 5) : clamp(v, 1, 3);
        save();
        syncCalcControls();
        refreshCalcAndQuote();
      });
    });

    /* 추가 공정 체크박스 */
    el.extraList.addEventListener('change', function (ev) {
      var cb = ev.target;
      if (!cb || !cb.getAttribute) return;
      var id = cb.getAttribute('data-extra');
      if (!id) return;
      var i = state.calc.extras.indexOf(id);
      if (cb.checked && i < 0) state.calc.extras.push(id);
      if (!cb.checked && i >= 0) state.calc.extras.splice(i, 1);
      save();
      refreshCalcAndQuote();
    });

    /* 비교 저장 */
    el.saveA.addEventListener('click', function () { var s = snapshot(); if (!s) return; state.quotes.A = s; save(); renderCompare(); flashSaved(el.saveA); });
    el.saveB.addEventListener('click', function () { var s = snapshot(); if (!s) return; state.quotes.B = s; save(); renderCompare(); flashSaved(el.saveB); });
    el.cmpBox.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-clear]') : null;
      if (!b) return;
      state.quotes[b.getAttribute('data-clear')] = null;
      save();
      renderCompare();
    });

    /* 컬러 조합 */
    el.wallTones.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.tone') : null;
      if (!b) return;
      state.color.wall = b.getAttribute('data-val');
      save();
      renderCalc();
      renderColor();
      renderQuote(false);
    });
    el.floorTones.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('.tone') : null;
      if (!b) return;
      state.color.floor = b.getAttribute('data-val');
      save();
      renderCalc();
      renderColor();
      renderQuote(false);
    });

    /* 브랜드·라인 카탈로그: [이 자재 담기] · [검색어 복사] · [견적 문자 보기] */
    var panelColor = document.getElementById('panel-color');
    panelColor.addEventListener('click', function (ev) {
      if (!ev.target.closest) return;
      var pk = ev.target.closest('[data-pick]');
      if (pk) { pickMaterial(pk.getAttribute('data-pick')); return; }
      var kw = ev.target.closest('[data-kw]');
      if (kw) { copyKeyword(kw.getAttribute('data-kw'), kw); return; }
      var go = ev.target.closest('#pbGoQuote');
      if (go) { switchTab('quote', true); }
    });

    /* 1번 요약의 담은 자재 빼기(✕) */
    if (el.pickedBox) {
      el.pickedBox.addEventListener('click', function (ev) {
        var x = ev.target.closest ? ev.target.closest('[data-unpick]') : null;
        if (!x) return;
        state.mat[x.getAttribute('data-unpick')] = null;
        save();
        syncCalcControls();
        renderCalc();
        renderColor();
        renderQuote(false);
        showToast('담은 자재를 뺐어요. 필요하면 2번 탭에서 다시 담아 보세요.');
      });
    }

    /* 공정 체크 */
    el.flowList.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-flow-btn]') : null;
      if (!b) return;
      toggleFlow(b.getAttribute('data-flow-btn'));
    });
    el.flowReset.addEventListener('click', function () {
      state.flow.done = [];
      save();
      renderFlow();
    });

    /* 공식 사이트에서 고른 품번·제품명·메모 (2번 탭) — 바로 저장하고 1번 요약·4번 문자에 반영 */
    function bindSpec(input, key, max) {
      if (!input) return;
      input.addEventListener('input', function () {
        state.custom[key] = input.value.slice(0, max);
        save();
        renderCalc();
        renderQuote(false);
      });
      input.addEventListener('blur', function () {
        state.custom[key] = input.value.trim().slice(0, max);
        input.value = state.custom[key];
        save();
        renderCalc();
        renderQuote(false);
      });
      input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); input.blur(); } });
    }
    bindSpec(el.wallCode, 'wall', 60);
    bindSpec(el.floorCode, 'floor', 60);
    bindSpec(el.memoInput, 'memo', 120);

    /* 견적 문자 */
    el.regionInput.addEventListener('input', function () {
      state.quote.region = el.regionInput.value.slice(0, 30);
      save();
      renderQuote(false);
    });
    el.moveInInput.addEventListener('change', function () {
      state.quote.moveIn = /^\d{4}-\d{2}-\d{2}$/.test(el.moveInInput.value) ? el.moveInInput.value : '';
      save();
      renderQuote(false);
    });
    el.msgOut.addEventListener('input', function () { el.msgOut.dataset.edited = '1'; });

    el.copyBtn.addEventListener('click', function () {
      var text = el.msgOut.value;
      copyText(text, el.msgOut).then(function (ok) {
        if (ok) {
          el.copyMsg.textContent = '복사됐어요! 카톡·문자·숨고에 붙여넣기 하세요.';
          el.copyMsg.classList.remove('is-err');
          el.copyBtn.classList.add('is-done');
          el.copyBtnTx.textContent = '✓ 복사 완료';
          clearTimeout(el.copyBtn._t);
          el.copyBtn._t = setTimeout(function () {
            el.copyBtn.classList.remove('is-done');
            el.copyBtnTx.textContent = '원터치 복사';
          }, 2200);
        } else {
          el.copyMsg.textContent = '자동 복사가 안 되면 글을 길게 눌러 전체 선택 → 복사해 주세요.';
          el.copyMsg.classList.add('is-err');
        }
      });
    });
  }

  function flashSaved(btn) {
    btn.style.transform = 'scale(.95)';
    setTimeout(function () { btn.style.transform = ''; }, 140);
  }

  function copyText(text, fallbackEl) {
    return new Promise(function (resolve) {
      var done = false;
      function finish(ok) { if (!done) { done = true; resolve(ok); } }
      function fallback() {
        var ta = fallbackEl || document.createElement('textarea');
        var temp = !fallbackEl;
        try {
          if (temp) {
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.left = '0'; ta.style.opacity = '0';
            document.body.appendChild(ta);
          }
          ta.focus();
          if (ta.select) ta.select();
          try { ta.setSelectionRange(0, text.length); } catch (e2) {}
          var ok = document.execCommand('copy');
          if (temp && ta.parentNode) document.body.removeChild(ta);
          finish(!!ok);
        } catch (e) {
          if (temp && ta.parentNode) document.body.removeChild(ta);
          finish(false);
        }
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(function () { finish(true); }, fallback);
          setTimeout(function () { if (!done) fallback(); }, 900);
        } else {
          fallback();
        }
      } catch (e) { fallback(); }
    });
  }

  /* ============================================================
     시작
     ============================================================ */
  function init() {
    cacheEls();
    buildChips();
    buildTones();
    syncCalcControls();
    setAreaInputFromState();
    el.msgOut.value = '';
    el.regionInput.value = state.quote.region;
    el.moveInInput.value = state.quote.moveIn;
    if (el.wallCode) el.wallCode.value = state.custom.wall;
    if (el.floorCode) el.floorCode.value = state.custom.floor;
    if (el.memoInput) el.memoInput.value = state.custom.memo;

    bind();
    renderCalc();
    renderColor();
    renderFlow();
    renderQuote(true);

    var hash = (location.hash || '').replace('#', '');
    var startTab = (['calc', 'color', 'flow', 'quote'].indexOf(hash) >= 0) ? hash : state.tab;
    switchTab(startTab, false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
