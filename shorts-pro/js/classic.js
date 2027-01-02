// 쇼츠픽 Pro — 클래식 소스 모드 (사진만 · 키워드 한 줄 · 쇼핑 후기 · 가족 사진)
// 2027-01-02: 쇼츠픽(/shorts/)의 고유 기능(사진만·키워드·쇼핑 배지·가족·후기 분석)을
// 쇼츠픽 Pro 안으로 옮겨 온 모듈. 외부 의존성 없음 · 서버 없음 · 전부 브라우저에서.
// 문장·표(KW_CATS·KW_BODY·PHOTO_BODY·FAMILY_BODY)는 /shorts/ 에서 그대로 가져왔다.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}]/gu;

export const KW_CATS = [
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
export const KW_REGIONS = ['강남', '서초', '홍대', '연남', '성수', '마포', '합정', '종로', '이태원', '잠실', '판교', '분당', '수원', '인천', '제주', '부산', '강릉', '속초', '양양', '경주', '전주', '여수', '대구', '대전', '광주'];
export const KW_BODY = {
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
export const PHOTO_OUTRO = {
    summary: '사진으로 남긴 하루, 저장해 두세요',
    hook: '저장해 두고 다시 보세요',
    detail: '다음에도 이렇게 남겨 보세요'
  };
export const PHOTO_BODY = {
    summary: ['가장 먼저 눈에 들어온 장면', '잠시 멈춰 바라본 순간', '지나치기 쉬운 디테일', '분위기가 바뀌는 지점', '가까이서 담은 한 컷', '멀리서 본 전체 모습', '다시 보고 싶은 장면', '마지막으로 남긴 한 장'],
    hook: ['첫 장면부터 보세요', '두 번째, 여기입니다', '이건 그냥 지나치면 아깝습니다', '여기서 분위기가 바뀝니다', '가까이 보면 더 다릅니다', '이게 이날의 핵심입니다', '여기서 한 번 더', '마지막 한 장까지 보세요'],
    detail: ['첫 번째로 담은 장면', '조금 더 가까이', '발밑에서 눈에 들어온 것', '잠시 서 있던 자리', '멀리서 한 컷', '뒤돌아보며 한 장', '빛이 바뀌는 순간', '마지막으로 남긴 한 장']
  };
export const FAMILY_BODY = {
    summary: ['함께라서 더 빛난 순간', '웃음이 번진 한 장면', '잠시 쉬어 간 시간', '손끝에 남은 온기', '서로를 바라보던 눈빛', '계절이 담긴 하루', '말없이도 통했던 순간', '다시 돌아보고 싶은 장면'],
    hook: ['이날, 우리는 여기 있었습니다', '첫 장면부터 보세요', '두 번째, 이 표정', '세 번째, 이 순간', '가까이 보면 더 좋습니다', '이게 오늘의 하이라이트', '한 장 더 남겼습니다', '마지막까지 보세요'],
    detail: ['오늘 하루를 사진으로 남깁니다', '천천히 시작한 하루', '걸음을 맞춰 걷던 시간', '잠깐 앉아 나눈 이야기', '빛이 좋아 한 장 더', '해가 기울 때까지 함께', '집으로 돌아오는 길', '오늘을 오래 기억하려고']
  };

export const CLASSIC_MODES = ['photo', 'keyword', 'shop', 'family'];

/** 이모지·태그·꺾쇠를 걷어 낸 평문 */
export function plain(s) {
  return String(s || '')
    .replace(/#[^\s#]+/g, ' ')
    .replace(EMOJI, ' ')
    .replace(/[「」『』<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
/* 말줄임표로 자르지 않습니다. 넘치면 어절 경계에서 끊습니다. (/shorts/ 와 같은 규칙) */
export function shorten(s, max) {
  s = plain(s);
  if (s.length <= max) return s;
  let cut = s.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  if (sp > max * 0.55) cut = cut.slice(0, sp);
  return cut.replace(/[,.·…\s]+$/, '');
}
/** 제목 한 줄 → 두 줄 (14자 넘으면 어절 가운데에서 나눈다) */
export function splitTitle(t) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  if (!t) return ['', ''];
  if (t.length <= 14) return [t, ''];
  const words = t.split(' ');
  if (words.length < 2) return [t.slice(0, 14), t.slice(14)];
  const mid = t.length / 2;
  let best = 0, bestDiff = 1e9, acc = 0;
  for (let i = 0; i < words.length - 1; i++) {
    acc += words[i].length + (i ? 1 : 0);
    const d = Math.abs(acc - mid);
    if (d < bestDiff) { bestDiff = d; best = i; }
  }
  let l1 = words.slice(0, best + 1).join(' ');
  let l2 = words.slice(best + 1).join(' ');
  if (l1.length > 16) l1 = l1.slice(0, 16).replace(/[\s,]+$/, '');
  if (l2.length > 16) l2 = l2.slice(0, 16).replace(/[\s,]+$/, '');
  return [l1, l2];
}

/** 키워드 → 분야(카페·여행·지원금…)와 지역 */
export function kwInfo(keyword) {
  const k = String(keyword || '').replace(/\s+/g, ' ').trim();
  let cat = null;
  for (let i = 0; i < KW_CATS.length; i++) { if (KW_CATS[i].re.test(k)) { cat = KW_CATS[i]; break; } }
  let region = '';
  for (let j = 0; j < KW_REGIONS.length; j++) { if (k.indexOf(KW_REGIONS[j]) >= 0) { region = KW_REGIONS[j]; break; } }
  return { k, cat: cat ? cat.id : 'general', label: cat ? cat.label : '곳', region };
}

/** 상품 후기 글에서 장점 3개·가격·혜택·대표 인용을 뽑는다 (/shorts/ 규칙 그대로) */
export function analyzeReview(text) {
  const raw = String(text || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
  if (!raw) return { points: [], price: '', deal: '', quote: '' };
  const sents = raw.split(/[.!?。？！\n]+/).map((s) => s.replace(/^[-•*\s]+/, '').trim()).filter((s) => s.length >= 10 && s.length <= 120);
  const scored = sents.map((s) => {
    let v = 0;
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
    return { s, v };
  });
  scored.sort((a, b) => b.v - a.v);
  const points = scored.slice(0, 3).map((o) => shorten(o.s, 34));
  const priceM = raw.match(/(?:상품|판매|할인)\s*가격\s*([\d,]{3,})\s*원/) || raw.match(/(?:판매가|할인가|상품가)\s*([\d,]{3,})\s*원/) || raw.match(/([\d,]{3,})\s*원/);
  const priceVal = priceM ? (priceM[1] ? priceM[1] + '원' : priceM[0]) : '';
  const dealM = raw.match(/\d{1,2}\s*%\s*(?:할인|off)?/i);
  const ship = /로켓배송/.test(raw) ? '로켓배송' : (/무료\s*배송/.test(raw) ? '무료배송' : '');
  const deal = [dealM ? dealM[0] : '', ship].filter(Boolean).join(' · ');
  return { points, price: priceVal, deal, quote: scored.length ? shorten(scored[0].s, 48) : '' };
}

/** 핵심 장점 목록 — 직접 적은 '핵심 장점' 3줄, 없으면 후기에서 뽑은 장점 3개 */
export function shopPoints(shop) {
  let pts = String((shop && shop.points) || '').split(/\n+/).map((s) => s.replace(/^[-•*\s]+/, '').trim()).filter((s) => s.length > 1).slice(0, 3);
  if (!pts.length && String((shop && shop.review) || '').trim()) pts = analyzeReview(shop.review).points.slice(0, 3);
  return pts;
}

/* ───────────── 대본(장면 글) 만들기 ─────────────
   Pro 는 장면 글 한 문장을 9~15자 자막 큐로 저절로 나누므로, 여기서는
   /shorts/ 의 '대본(narration) 문장'을 그대로 장면 글로 쓴다. */

const STYLES = ['summary', 'hook', 'detail'];
/* 두 줄 제목의 둘째 줄(포인트색) — 말투별 */
const TITLE_SUFFIX = {
  keyword: { summary: '핵심만 정리', hook: '모르고 가면 손해', detail: '하나씩 풀어봤어요' },
  photo: { summary: '오늘의 기록', hook: '그냥 넘기면 아깝습니다', detail: '순서대로' },
  family: { summary: '함께한 순간', hook: '이날을 기억해', detail: '오늘을 사진으로' },
  shop: { summary: '후기 정리', hook: '사기 전에 보세요', detail: '왜 골랐는지' },
};
const PHOTO_TITLE1 = { summary: '사진으로 남긴', hook: '이 사진들', detail: '사진으로 남긴 하루를' };

function titleFrom(mode, userTitle, style, fallback1) {
  const suf = (TITLE_SUFFIX[mode] || {})[style] || '';
  const t = plain(userTitle || '');
  if (t) {
    const sp = splitTitle(t);
    return sp[1] ? [sp[0], sp[1]] : [sp[0], suf];
  }
  return [fallback1, suf];
}

function kwOutro(style, info) {
  if (style === 'hook') return '저장해 두고 가기 전에 한 번 더 보세요';
  if (style === 'detail') return info.cat === 'money' ? '다음에 신청할 때 이 순서대로 해보세요' : '다음에 갈 때 이 순서대로 해보세요';
  return '필요할 때 다시 보려고 저장해 두세요';
}
function kwLines(style, keyword, count) {
  const info = kwInfo(keyword);
  const table = KW_BODY[style] || KW_BODY.summary;
  const body = table[info.cat] || table.general;
  const n = clamp(count || 6, 4, 8);
  const need = Math.max(1, n - 2);
  const lines = [];
  for (let i = 0; i < need; i++) lines.push(body[i % body.length][1]);
  lines.push(kwOutro(style, info));
  return lines;
}
function photoLines(style, count) {
  const n = clamp(count || 6, 4, 10);
  const body = PHOTO_BODY[style] || PHOTO_BODY.summary;
  const lines = [];
  for (let i = 0; i < n - 2; i++) lines.push(body[i % body.length]);
  lines.push(PHOTO_OUTRO[style] || PHOTO_OUTRO.summary);
  return lines;
}
function familyLines(style, family, count) {
  const place = String(family.place || '').trim();
  const date = String(family.date || '').trim();
  const note = String(family.note || '').trim();
  const n = clamp(count || 6, 5, 10);
  // '·'를 따로 떼어 쓰면 자막이 "성수동 브런치 ·"에서 끓긴다 — 쉼표로 이어 한 줄에 붙게 한다
  const info = [place && style !== 'hook' ? place : '', date].filter(Boolean).join(', ');
  const lines = [];
  if (info && n > 3) lines.push(shorten(info, 40));
  const body = FAMILY_BODY[style] || FAMILY_BODY.summary;
  let i = 0;
  while (lines.length < n - 1) { lines.push(body[i % body.length]); i++; }
  const outro = note ? shorten(note, 44)
    : style === 'hook' ? '저장해 두고 다시 보세요'
      : style === 'detail' ? (place ? place + '에서의 하루, 오래 기억할게요' : '함께한 오늘, 오래 기억할게요')
        : '함께한 오늘, 오래 기억할게요';
  lines.push(outro);
  return lines.slice(0, 10);
}
function shopLines(style, shop) {
  const price = String(shop.price || '').trim();
  const deal = String(shop.deal || '').trim();
  const pts = shopPoints(shop).map((p) => shorten(p, 36));
  const money = price && deal ? price + ' · ' + deal : (price || deal);
  const cta = '가격과 혜택은 고정댓글에서 확인하세요';
  const out = [];
  if (style === 'hook') {
    // 맨 앞의 상품명은 위쪽 두 줄 제목이 보여 주므로 첫 장면 글에서는 뺀다
    out.push(pts.length ? '사기 전에 이 ' + pts.length + '가지만 보세요' : '사진으로 먼저 보세요');
    if (pts.length) pts.forEach((p) => out.push(p)); else out.push('사진으로 자세히 보여드립니다');
    out.push(money || cta); out.push(cta);
  } else if (style === 'detail') {
    out.push('왜 골랐는지 정리했습니다');
    out.push('매일 쓰는 물건이라 기준이 중요합니다');
    if (pts.length) pts.forEach((p) => out.push(p)); else out.push('사진으로 자세히 보여드립니다');
    const q = String(shop.review || '').trim() ? analyzeReview(shop.review).quote : '';
    if (q && !pts.some((p) => p.indexOf(q.slice(0, 10)) >= 0 || q.indexOf(p.slice(0, 10)) >= 0)) out.push('"' + shorten(q, 32) + '"');
    out.push(money || '가격과 혜택은 판매처에서 확인하세요'); out.push(cta);
  } else {
    // 정리형 — 맨 앞의 상품명은 위쪽 두 줄 제목이 보여 주므로 장면 글에서는 뺀다
    if (pts.length) pts.forEach((p) => out.push(p)); else out.push('사진으로 자세히 보여드립니다');
    out.push(money || '가격·혜택은 고정댓글 확인');
    out.push('프로필 링크에서 확인하세요');
  }
  return out.slice(0, 10);
}

/** 모드별 대본 + 두 줄 제목
 *  m = { mode, style, keyword, title, shop, family, count(사진 장수) }
 *  → { texts: [장면 글…], titles: [제목1줄, 제목2줄] } */
export function storyboard(m) {
  const mode = m.mode;
  const style = STYLES.includes(m.style) ? m.style : 'summary';
  const count = Number(m.count) || 0;
  const shop = m.shop || {};
  const family = m.family || {};
  if (mode === 'keyword') {
    const kw = String(m.keyword || '').trim();
    if (!kw) return { texts: [], titles: [] };
    return { texts: kwLines(style, kw, count), titles: titleFrom('keyword', m.title, style, shorten(kw, 16)) };
  }
  if (mode === 'photo') {
    return { texts: photoLines(style, count), titles: titleFrom('photo', m.title, style, PHOTO_TITLE1[style] || PHOTO_TITLE1.summary) };
  }
  if (mode === 'family') {
    return { texts: familyLines(style, family, count), titles: titleFrom('family', family.title || m.title, style, '우리 가족의 오늘') };
  }
  if (mode === 'shop') {
    const name = String(shop.name || '').trim();
    if (!name) return { texts: [], titles: [] };
    return { texts: shopLines(style, shop), titles: titleFrom('shop', '', style, shorten(name, 16)) };
  }
  return { texts: [], titles: [] };
}

/** 다음 단계로 가기 전에 이 모드에 꼭 있어야 하는 재료 — 없으면 안내 문구, 있으면 '' */
export function needHint(mode, photos, classic) {
  const c = classic || {};
  if (mode === 'photo') return photos > 0 ? '' : '사진을 1장 이상 넣어 주세요. 사진 순서대로 자막을 붙여 드려요.';
  if (mode === 'family') return photos > 0 ? '' : '가족 사진을 1장 이상 넣어 주세요.';
  if (mode === 'keyword') return String(c.keyword || '').trim() ? '' : '키워드를 한 줄 넣어 주세요. 예) 강남 브런치 카페';
  if (mode === 'shop') return String((c.shop && c.shop.name) || '').trim() ? '' : '상품명을 넣어 주세요. 상품명만 있어도 대본이 나와요.';
  return '';
}

/** 대본을 만들었다는 안내에 쓰는 말머리 */
export const DONE_LABEL = { photo: '사진 순서대로', keyword: '키워드로', shop: '상품 정보로', family: '가족 사진으로' };

/** 모드별 안내 한 줄 (1단계 클래식 카드 위) */
export const HELP_TEXT = {
  photo: '사진만 있으면 순서대로 자막을 만들어 드려요',
  keyword: '키워드 한 줄이면 대본이 나와요',
  shop: '상품명·후기로 쇼핑 쇼츠를 만들어요 (배지 포함)',
  family: '가족 사진으로 따뜻한 추억 영상을 만들어요',
};
