#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
bid-lab 자동 갱신 스크립트 (무료 공개 소스 · API 키 불필요)

  · 소스: 공공일감(work.00data.kr / work-api.00data.kr) — 조달청 나라장터 공개 입찰공고와
    「입찰진행정보」를 그대로 물려받은 공개 서비스. 유료 API·인증키를 쓰지 않는다.
  · 하는 일
      1) 이미 등록된 공고(수동 분석값 포함)의 일정·기초금액·낙찰하한율을 최신값으로 갱신
      2) 보유 업종(건축사사무소 4817·4442) 조건에 맞는 신규 공고를 수집해 판정용 필드와 함께 추가
      3) 투찰·개찰·선행 마감이 모두 지난 공고는 data-archive.json 으로 옮기고 data.json 에서 제외
  · 보존 원칙: 사람이 넣은 분석값(groups·jv·method·note·hold·force·category·regions)은 건드리지 않는다.
    바뀌는 것은 시간에 따라 변하는 값(일정·마감·기초금액·낙찰하한율)과 추천 입찰가(산식 재계산)뿐이다.

사용:
    python3 update_bids.py                # 갱신 후 data.json 기록(변경 없으면 그대로 둠)
    python3 update_bids.py --dry-run      # 파일을 쓰지 않고 무엇이 바뀔지만 출력
    python3 update_bids.py --only-new     # 기존 공고 상세 조회 생략(빠른 점검)
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

KST = timezone(timedelta(hours=9))
ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT / "data.json"
ARCHIVE_PATH = ROOT / "data-archive.json"

API = "https://work-api.00data.kr"
SITE = "https://work.00data.kr"
UA = "everylab-bidlab/1.0 (+https://everylab.kr/bid-lab/)"

# 스캔할 공공일감 분류 코드 — 00data '용역' 대분류. svc-arch 는 건축 설계·감리·CM·계획 전체를 포함한다.
DIVISION = "용역"
SCAN_CODES = ["svc-arch"]

PAGE_SIZE = 50
MAX_PAGES = 12          # 안전 상한 (svc-arch 는 현재 6페이지)
MAX_DETAIL_FETCH = 48   # 신규 후보 상세 조회 상한(1회 실행당)
MAX_NEW_PER_RUN = 8     # 신규 추가 상한
MAX_CAPITAL_NEW = 2     # 그중 경기·인천(지역무제한) 상한
MAX_REMOTE_NEW = 2      # 그중 지방 발주처(지역무제한 · 출장 부담) 상한
MAX_TOTAL_BIDS = 60     # data.json 총 공고 상한
SLEEP = 0.25            # 서버 예의상 간격(초)

# 나라장터 업종명 → 업종코드 (data.json codeNames 의 역방향 + 표기 흔들림 보정)
def build_industry_map(code_names: dict) -> dict:
    m = {}
    for code, name in code_names.items():
        m[name] = code
    m.update({
        "학술.연구용역": "1169",
        "학술·연구용역": "1169",
        "건축사사무소": "4817",
        "산업디자인전문회사(환경디자인)": "4442",
        "산업디자인전문회사(종합디자인)": "4444",
        "공공디자인 전문회사": "6484",
        "건설엔지니어링업(종합)": "4966",
        "건설엔지니어링업(설계,사업관리-일반)": "4967",
        "건설엔지니어링업(설계,사업관리-설계등용역-일반)": "4968",
        "건설엔지니어링업(설계,사업관리-건설사업관리)": "4969",
        "엔지니어링사업(정보통신)": "3572",
        "엔지니어링사업(설비)": "3591",
        "엔지니어링사업(전기설비)": "3570",
        "기술사사무소(정보통신)": "1320",
        "전문소방시설설계업": "1489",
        "일반소방시설설계업(기계)": "1490",
        "일반소방시설설계업(전기)": "1491",
        "전문소방공사감리업": "1492",
        "일반소방공사감리업(기계)": "1493",
        "일반소방공사감리업(전기)": "1494",
        "감리업(종합감리)": "1108",
        "감리업(전문감리)": "1109",
        "설계업(종합설계)": "1105",
        "설계업(전문설계1종)": "1106",
    })
    return m


OWN_CODES = {"4817", "4442", "4444", "6484"}   # 사무소가 직접 보유한 업종
CAPITAL_KEYWORDS = ("서울",)                     # 지역제한이 서울이거나 없을 때만 신규 수집
MIN_BUDGET = 20_000_000
MAX_BUDGET = 600_000_000

GATE_LABELS = {
    "participate": "설계공모 참가신청",
    "pq": "PQ심사 신청",
    "reg": "입찰참가자격 등록",
    "jv": "공동수급협정서 제출",
    "desc": "현장설명회",
    "submit": "입찰서 제출",
    "eval": "평가",
    "open": "개찰",
}
WEEKDAY = ["월", "화", "수", "목", "금", "토", "일"]


# ------------------------------------------------------------------ utils
def log(msg: str) -> None:
    print(msg, flush=True)


def http_get(url: str, tries: int = 3, timeout: int = 30) -> str:
    last = None
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Referer": SITE + "/",
                "Accept": "application/json,text/html;q=0.9,*/*;q=0.8",
            })
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read()
                return raw.decode("utf-8", "replace")
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, OSError) as e:
            last = e
            time.sleep(1.2 * (attempt + 1))
    raise RuntimeError(f"fetch 실패 {url}: {last}")


def parse_dt(s):
    if not s:
        return None
    s = str(s).strip()
    try:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
            return datetime.fromisoformat(s).replace(tzinfo=KST)
        d = datetime.fromisoformat(s)
        return d.replace(tzinfo=KST) if d.tzinfo is None else d
    except ValueError:
        return None


def iso(dt) -> str | None:
    return dt.strftime("%Y-%m-%dT%H:%M") if dt else None


def md_hm(dt, past: bool) -> str:
    s = f"{dt.month}/{dt.day:02d}({WEEKDAY[dt.weekday()]}) {dt:%H:%M}"
    return s + (" (지남)" if past else "")


def kround(x: float) -> int:
    """JS Math.round 와 같은 반올림(0.5 올림)."""
    return int(math.floor(x + 0.5))


def rec_of(base, rate):
    """화면(app)과 같은 산식: 기초×100.25%×낙찰하한율 + 기초×0.02%."""
    if not base or rate is None:
        return None
    ep = base * 100.25 / 100
    low = ep * rate / 100
    rec = kround(low + base * 0.0002)
    return {"ep": kround(ep), "low": kround(low), "rec": rec,
            "bidRate": round(rec / base * 100, 4)}


def split_industries(text: str) -> list[str]:
    """'건축사사무소,건설엔지니어링업(설계,사업관리-일반)' → 괄호 안 쉼표는 쪼개지 않는다."""
    out, buf, depth = [], "", 0
    for ch in text.replace("|", ","):
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        if ch == "," and depth == 0:
            if buf.strip():
                out.append(buf.strip())
            buf = ""
        else:
            buf += ch
    if buf.strip():
        out.append(buf.strip())
    return out


def map_industries(text, imap):
    """업종명 목록 → 코드 목록. 하나라도 모르는 이름이면 None(안전하게 수집 제외)."""
    if not text:
        return []
    codes = []
    for name in split_industries(str(text)):
        code = imap.get(name)
        if code is None:
            return None
        if code not in codes:
            codes.append(code)
    return codes


# ------------------------------------------------------------------ collectors
def list_notices(code: str, imap: dict) -> list[dict]:
    """공공일감 분류의 '공고' 목록을 끝까지 읽는다."""
    items, page = [], 1
    while page <= MAX_PAGES:
        url = (f"{API}/api/rebrand/list?division={urllib.parse.quote(DIVISION)}"
               f"&code={urllib.parse.quote(code)}&page={page}&pageSize={PAGE_SIZE}")
        data = json.loads(http_get(url))
        chunk = data.get("items") or []
        items.extend(chunk)
        last = int(data.get("lastPage") or 1)
        log(f"  · {code} p{page}/{last} — {len(chunk)}건")
        if page >= last or not chunk:
            break
        page += 1
        time.sleep(SLEEP)
    return items


def fetch_detail(notice_id: str) -> dict | None:
    """공고 상세 페이지의 내장 JSON(rebrand-seed) — 일정(PQ·협정서·설명회)까지 들어 있다."""
    url = f"{SITE}/projects/{urllib.parse.quote(notice_id)}"
    html = http_get(url)
    m = re.search(r'<script id="rebrand-seed" type="application/json">(.*?)</script>', html, re.S)
    if not m:
        return None
    try:
        seed = json.loads(m.group(1))
    except json.JSONDecodeError:
        return None
    node = seed.get("notice") or {}
    return node.get("notice") or None


# ------------------------------------------------------------------ sched
def sched_from_detail(n: dict) -> dict:
    """상세 JSON → 앱의 sched 게이트 값. (초 단위는 떼고 분 단위로 맞춘다 — 불필요한 diff 방지)"""
    def at(v):
        return iso(parse_dt(v))

    g = {}
    if n.get("pqDeadline"):
        g["pq"] = {"at": at(n["pqDeadline"])}
    if n.get("qualifyDeadline"):
        g["reg"] = {"at": at(n["qualifyDeadline"])}
    if n.get("agreementDeadline"):
        g["jv"] = {"at": at(n["agreementDeadline"])}
    if n.get("briefingAt"):
        g["desc"] = {"at": at(n["briefingAt"])}
    if n.get("deadline") or n.get("bidBeginAt"):
        g["submit"] = {}
        if n.get("deadline"):
            g["submit"]["to"] = at(n["deadline"])
        if n.get("bidBeginAt"):
            g["submit"]["from"] = at(n["bidBeginAt"])
    if n.get("presentationAt"):
        g["present"] = {"at": at(n["presentationAt"])}
    # 설계공모(비예가)는 deadline이 비어 있고 openAt이 곧 '작품 제출 마감'이다 → 개찰 게이트를 만들지 않는다
    if n.get("openAt") and n.get("deadline") and at(n["openAt"]) != at(n["deadline"]):
        g["open"] = {"at": at(n["openAt"])}
    return {k: {kk: vv for kk, vv in v.items() if vv} for k, v in g.items()}


def merge_sched(old: list, gates: dict, keep_extra_from: list | None = None) -> list:
    """기존 일정(수동으로 채운 참가신청·평가 등)은 살리고, 소스에 있는 값만 덮어쓴다."""
    out = [dict(x) for x in (old or [])]
    by_key = {x.get("k"): x for x in out}
    for key, val in gates.items():
        if key == "present":
            continue  # '제안서 제출'로 오해하기 쉬워 앱에는 넣지 않는다
        cur = by_key.get(key)
        if not cur:
            cur = {"k": key, "label": GATE_LABELS.get(key, key)}
            out.append(cur)
            by_key[key] = cur
        for f in ("at", "from", "to"):
            if val.get(f):
                cur[f] = val[f]
    # 순서: 참가신청 → PQ → 자격등록 → 협정서 → 설명회 → 제출 → 평가 → 개찰
    order = {k: i for i, k in enumerate(["participate", "pq", "reg", "jv", "desc", "submit", "eval", "present", "open"])}
    out.sort(key=lambda x: order.get(x.get("k"), 99))
    return out


def bid_end_at(bid: dict):
    """이 공고가 완전히 끝났는지 판단할 기준 시각(가장 늦은 유효 일정)."""
    dates = []
    submit_to = None
    for g in bid.get("sched") or []:
        k = g.get("k")
        if g.get("to"):
            d = parse_dt(g.get("to"))
            if d:
                dates.append(d)
                if k == "submit":
                    submit_to = d
        elif g.get("at") and k != "jv":
            d = parse_dt(g.get("at"))
            if d:
                dates.append(d)
    # 협정서는 계약·당선 이후로 잡히는 경우가 있어 투찰 마감보다 뒤일 때만 무시
    for g in bid.get("sched") or []:
        if g.get("k") == "jv" and g.get("at"):
            d = parse_dt(g["at"])
            if d and (submit_to is None or d <= submit_to):
                dates.append(d)
    if bid.get("deadline"):
        d = parse_dt(bid["deadline"])
        if d:
            dates.append(d)
    return max(dates) if dates else None


# ------------------------------------------------------------------ new bids
def category_of(n: dict) -> str:
    mid = (n.get("classMid") or "").strip()
    small = (n.get("classSmall") or "").strip()
    title = n.get("title") or ""
    method = n.get("bidMethod") or ""
    if "공모" in method:
        return "건축설계(설계공모)"
    if mid == "감리" or "감리" in small:
        return "건축감리" + ("(상주)" if "상주" in title else "")
    if "건설사업관리" in title or re.search(r"\bCM\b", title):
        return "건축 CM" + ("(상주)" if "상주" in title else "")
    if mid == "설계":
        return "건축설계"
    if small == "기타기술용역":
        return "건축 기술용역"
    return small or mid or "용역"


def make_bid(n: dict, detail: dict | None, imap: dict, now: datetime) -> dict | None:
    """상세 JSON → data.json 의 bid 객체(판정 엔진이 그대로 먹는 모양)."""
    src = detail or n
    nid = n["id"]
    deadline = iso(parse_dt(src.get("deadline") or src.get("openAt")))
    if not deadline or parse_dt(deadline) < now:
        return None

    # 해외 현장(재외공관 등)은 제외 — 00data의 isInternational 플래그는 오탐이 있어 제목·외화로 판단
    if n.get("foreignBudget") or n.get("foreignCurrency") or src.get("foreignCurrency"):
        return None
    if re.search(r"총영사관|대사관|해외사무소|재외", n.get("title") or src.get("title") or ""):
        return None

    codes = map_industries(src.get("industryLimit"), imap)
    if codes is None:
        return None
    if codes and not (OWN_CODES & set(codes)):
        return None

    budget = src.get("budget") or src.get("estimatedPrice") or n.get("budget") or 0
    if not (MIN_BUDGET <= budget <= MAX_BUDGET):
        return None

    region = (src.get("regionLimit") or "").strip()
    if region and not any(k in region for k in CAPITAL_KEYWORDS):
        return None

    # 사무소 업무 범위: 건축 설계·감리만. 도시계획·학술연구·기타기술용역은 수집하지 않는다.
    if (src.get("classLarge") or "") != "기술용역":
        return None
    mid = (src.get("classMid") or "").strip()
    small = (src.get("classSmall") or "").strip()
    title = src.get("title") or ""
    if mid not in ("설계", "감리") and not (mid == "기타" and any(k in title for k in ("건축", "한옥", "시설", "증축", "신축", "리모델링"))):
        return None
    if small in ("도시계획용역", "기타기술용역") and not any(k in title for k in ("건축", "한옥")):
        return None

    pq = bool(src.get("pqDeadline")) or bool(src.get("hasPqEval")) or "PQ" in (src.get("bidMethod") or "")
    rate = src.get("lowestBidRate")
    method = src.get("bidMethod") or ""
    base = budget or None
    base_amount = src.get("baseAmount") or {}
    ev = None
    if isinstance(base_amount, dict) and base_amount.get("amount") and base_amount.get("rangeLo") is not None:
        ev = f"예비가격 {int(base_amount['rangeLo']):+d}% ~ {int(base_amount['rangeHi']):+d}%"

    gates = sched_from_detail(src)
    if "submit" not in gates:                       # 설계공모 등 deadline만 있는 공고
        gates["submit"] = {"to": deadline}
    sched = merge_sched([], gates)
    # 설계공모는 참가신청(작품 제출 전 별도 등록)이 공고문에만 있는 경우가 많다 — 빈칸으로 두고 '공고서 참조'로 표시
    if "공모" in method and not any(g["k"] == "participate" for g in sched):
        sched.insert(0, {"k": "participate", "label": "설계공모 참가신청", "at": None,
                         "note": "나라장터 진행정보에 없음 — 공고문 확인"})

    reg_dt = next((parse_dt(g["at"]) for g in sched if g["k"] == "reg" and g.get("at")), None) \
        or next((parse_dt(g["at"]) for g in sched if g["k"] == "participate" and g.get("at")), None)

    jv = (src.get("jointMethod") or "").replace("(전자)", "").replace("(수기)", "") or "공고서 확인"
    industry_note = src.get("industryLimit") or "없음"

    org = (src.get("agency") or n.get("agency") or "").strip()
    category = category_of(src)
    if re.search(r"부산|대구|광주|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주", org):
        category += " · 원거리"

    bid = {
        "no": nid,
        "title": (src.get("title") or n.get("title") or "").strip(),
        "org": org,
        "category": category,
        "base": base,
        "est": src.get("estimatedPrice") or n.get("estimatedPrice"),
        "rate": rate,
        "ev": ev,
        "deadline": deadline,
        "regClose": md_hm(reg_dt, reg_dt < now) if reg_dt else "-",
        "jv": jv,
        "regions": [r.strip() for r in region.split(",") if r.strip()] if region else [],
        "groups": [{"g": "A", "codes": codes}],
        "groupSource": "나라장터 업종제한" if codes else "업종제한 없음",
        "method": method or "공고서 확인",
        "contract": src.get("contractType") or "총액계약",
        "pq": pq,
        "note": (f"자동 수집 · 업종제한 {industry_note} · {method}"
                 + (" · PQ(사업수행능력) 평가" if pq else "")
                 + (" · 복수 업종은 공고문 허용업종 표 확인" if len(codes) > 1 else "")),
        "hold": None,
        "seq": str(src.get("noticeOrd") or n.get("noticeOrd") or 0).zfill(3),
        "link": f"{SITE}/projects/{nid}",
        "g2b": src.get("url") or (f"https://www.g2b.go.kr/link/PNPE027_01/single/?bidPbancNo={nid.split('-')[0]}&bidPbancOrd=000"),
        "methodKind": "price" if rate else "no-price",
        "rec": rec_of(base, rate),
        "baseDerived": False,
        "force": None,
        "forceLabel": None,
        "sched": sched,
        "source": "auto",
        "autoAddedAt": now.strftime("%Y-%m-%d %H:%M KST"),
    }
    if not bid["title"]:
        return None
    return bid


# ------------------------------------------------------------------ privacy guard
PUBLIC_HOWJAE = {
    "name": "비공개", "bizno": "", "ceo": "", "staff": "", "phone": "", "tel": "",
    "email": "", "addr": "", "codes": ["4817", "4442"], "pending": ["1169"], "other": "",
}


def enforce_public_privacy(data: dict) -> None:
    """공개 저장소 보호: howjae 실정보와 partners(업체·연락처·내부 영업 메모)는 매 실행 뒤에도 남기지 않는다.

    · howjae  — '비공개' 자리표시자 + 보유 업종코드(codes·pending)만 유지
    · partners — 항상 빈 배열 (비공개 거래처 데이터는 공개 data.json에 싣지 않는다)
    · meta.source — 내부 시트 이름이 들어가지 않도록 호출부에서 고정 문구로 쓴다
    """
    cur = data.get("howjae") or {}
    codes = cur.get("codes") if isinstance(cur.get("codes"), list) and cur.get("codes") else PUBLIC_HOWJAE["codes"]
    pending = cur.get("pending") if isinstance(cur.get("pending"), list) and cur.get("pending") else PUBLIC_HOWJAE["pending"]
    data["howjae"] = dict(PUBLIC_HOWJAE, codes=list(codes), pending=list(pending))
    data["partners"] = []


# ------------------------------------------------------------------ main
def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--only-new", action="store_true", help="기존 공고 상세 갱신을 건너뛴다")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()

    now = datetime.now(KST)
    stamp = now.strftime("%Y-%m-%d %H:%M KST")

    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    enforce_public_privacy(data)
    old_bids = data.get("bids") or []
    imap = build_industry_map(data.get("codeNames") or {})
    by_no = {b["no"]: b for b in old_bids}
    log(f"[bid-lab] {stamp} — 기존 {len(old_bids)}건")

    changed = 0
    detail_cache: dict[str, dict] = {}

    # 1) 기존 공고 일정·금액 최신화 -------------------------------------
    if not args.only_new:
        for b in old_bids:
            nid = b["no"]
            try:
                detail = fetch_detail(nid)
            except Exception as e:                       # noqa: BLE001
                log(f"  ! 상세 조회 실패 {nid}: {e}")
                detail = None
            time.sleep(SLEEP)
            if not detail:
                continue
            detail_cache[nid] = detail
            src = detail
            before = json.dumps({k: b.get(k) for k in ("deadline", "sched", "base", "rate", "regClose")}, ensure_ascii=False, sort_keys=True)

            gates = sched_from_detail(src)
            b["sched"] = merge_sched(b.get("sched"), gates)

            if src.get("deadline"):
                b["deadline"] = iso(parse_dt(src["deadline"])) or src["deadline"]

            # 기초금액·낙찰하한율: 자동 수집분은 소스 값으로, 사람이 검증한 기존 공고는 건드리지 않는다.
            # (감리자 모집처럼 기초금액 정의가 공고별로 달라 소스 값이 어긋나는 경우가 있다)
            src_base, src_rate = src.get("budget") or 0, src.get("lowestBidRate")
            if b.get("source") == "auto":
                if src_base:
                    b["base"] = src_base
                if src.get("estimatedPrice"):
                    b["est"] = src["estimatedPrice"]
                if src_rate is not None:
                    b["rate"] = src_rate
            elif src_base and b.get("base") and abs(src_base - b["base"]) / b["base"] > 0.01:
                b["srcNote"] = (f"소스(공공일감) 기초금액 {src_base:,}원 — 앱 값 {b['base']:,}원과 다릅니다. "
                                f"추천가는 앱 값(공고문 확인값) 기준입니다. 원문에서 확인하세요.")
            elif src_base and b.get("base"):
                b.pop("srcNote", None)
            ba = src.get("baseAmount") or {}
            if isinstance(ba, dict) and ba.get("amount") and ba.get("rangeLo") is not None:
                b["ev"] = f"예비가격 {int(ba['rangeLo']):+d}% ~ {int(ba['rangeHi']):+d}%"
            if src.get("url"):
                b["g2b"] = src["url"]
            if src.get("noticeOrd") is not None:
                b["seq"] = str(src["noticeOrd"]).zfill(3)
            if src.get("title"):
                b["title"] = src["title"].strip()

            reg_dt = next((parse_dt(g["at"]) for g in b["sched"] if g["k"] == "reg" and g.get("at")), None) \
                or next((parse_dt(g["at"]) for g in b["sched"] if g["k"] == "participate" and g.get("at")), None)
            if reg_dt:
                b["regClose"] = md_hm(reg_dt, reg_dt < now)

            new_rec = rec_of(b.get("base"), b.get("rate"))
            if b.get("rec") != new_rec:
                b["rec"] = new_rec

            after = json.dumps({k: b.get(k) for k in ("deadline", "sched", "base", "rate", "regClose")}, ensure_ascii=False, sort_keys=True)
            if before != after:
                changed += 1
                log(f"  ~ 갱신 {nid} ({b['title'][:28]})")

    # 2) 신규 공고 수집 -------------------------------------------------
    pool: list[dict] = []
    for code in SCAN_CODES:
        try:
            pool.extend(list_notices(code, imap))
        except Exception as e:                            # noqa: BLE001
            log(f"  ! 목록 조회 실패 {code}: {e}")
    uniq = {}
    for it in pool:
        uniq[it["id"]] = it
    log(f"[bid-lab] 목록 {len(pool)}건(중복 제거 {len(uniq)}건)")

    candidates = []
    for nid, n in uniq.items():
        if nid in by_no:
            continue
        if n.get("stage") != "공고" or not n.get("open"):
            continue
        if any(x in (n.get("noticeStatus") or "") for x in ("취소", "정정")) and "취소" in (n.get("noticeStatus") or ""):
            continue
        deadline = n.get("deadline") or n.get("openAt")
        dt = parse_dt(deadline)
        if not dt or dt < now:
            continue
        budget = n.get("budget") or n.get("estimatedPrice") or 0
        if not (MIN_BUDGET <= budget <= MAX_BUDGET):
            continue
        region = (n.get("regionLimit") or "").strip()
        if region and not any(k in region for k in CAPITAL_KEYWORDS):
            continue
        title = n.get("title") or ""
        if "제출 안내" in title or "1인 수의" in title or "지정업체" in title:
            continue
        if "타당성조사" in title or "기본구상" in title:
            continue
        codes = map_industries(n.get("industryLimit"), imap)
        if codes is None or (codes and not (OWN_CODES & set(codes))):
            continue
        candidates.append(n)

    def tier(n) -> int:
        """0 서울 지역제한 · 1 지역무제한+서울 발주처 · 2 지역무제한+경기·인천 · 3 그 밖(지방·국가기관)."""
        region = (n.get("regionLimit") or "").strip()
        agency = n.get("agency") or ""
        if "서울" in region:
            return 0
        if not region and ("서울특별시" in agency or agency.startswith("서울")):
            return 1
        if not region and any(k in agency for k in ("경기도", "경기지역", "인천광역시")):
            return 2
        if not region:
            return 3
        return 9

    candidates.sort(key=lambda n: (tier(n), parse_dt(n.get("deadline") or n.get("openAt"))))
    log(f"[bid-lab] 신규 후보 {len(candidates)}건 (상세 {min(len(candidates), MAX_DETAIL_FETCH)}건 조회)")

    new_bids = []
    capital_added = 0
    remote_added = 0
    for n in candidates[:MAX_DETAIL_FETCH]:
        t = tier(n)
        if t == 2 and capital_added >= MAX_CAPITAL_NEW:
            continue
        if t >= 3 and remote_added >= MAX_REMOTE_NEW:
            continue
        nid = n["id"]
        detail = detail_cache.get(nid)
        if detail is None:
            try:
                detail = fetch_detail(nid)
            except Exception as e:                        # noqa: BLE001
                log(f"  ! 상세 실패 {nid}: {e}")
                detail = None
            time.sleep(SLEEP)
        bid = make_bid(n, detail, imap, now)
        if not bid:
            continue
        if len(new_bids) >= MAX_NEW_PER_RUN:
            break
        new_bids.append(bid)
        if t == 2:
            capital_added += 1
        elif t >= 3:
            remote_added += 1
        log(f"  + 신규 {nid} {bid['title'][:34]} · {bid['deadline']}")

    # 안전장치: 소스가 비었거나 결과가 지나치게 줄면 이번 실행은 쓰지 않는다
    if not new_bids and not detail_cache:
        log("[bid-lab] 소스 응답 없음 — 이번 실행은 건너뜁니다(파일 유지)")
        return 1

    # 3) 끝난 공고 정리(아카이브) ---------------------------------------
    keep, pruned = [], []
    for b in old_bids + new_bids:
        end = bid_end_at(b)
        if end and end < now:
            b = dict(b)
            b["prunedAt"] = stamp
            b["pruneReason"] = "투찰·개찰 일정 모두 지남"
            pruned.append(b)
        else:
            keep.append(b)

    if len(keep) < 5:
        log(f"[bid-lab] 결과가 {len(keep)}건뿐입니다 — 이상 징후로 보고 이번 실행은 쓰지 않습니다")
        return 1

    if len(keep) > MAX_TOTAL_BIDS:
        keep.sort(key=lambda b: parse_dt(b.get("deadline")) or now)
        # 수동 분석 공고를 우선 유지하고, 넘치는 자동 수집분부터 정리
        manual = [b for b in keep if b.get("source") != "auto"]
        auto = [b for b in keep if b.get("source") == "auto"]
        keep = (manual + auto)[:MAX_TOTAL_BIDS]

    keep.sort(key=lambda b: (b.get("source") == "auto", parse_dt(b.get("deadline")) or now))

    data["bids"] = keep
    meta = data.setdefault("meta", {})
    meta.update({
        "asOf": now.strftime("%Y-%m-%d"),
        "collectedAt": stamp,
        "updatedAt": stamp,
        "count": len(keep),
        "source": ("나라장터 공개 공고·입찰진행정보 — 공공일감(work.00data.kr) 공개 목록/상세에서 자동 수집(유료 API·인증키 미사용) "
                   "· 진행 일정(PQ심사·공동수급협정서·자격등록·설명회·입찰서·개찰) 포함 "
                   "· 협정사 정보: 비공개 분리 보관"),
        "updater": "bid-lab/update_bids.py (GitHub Actions, 매일 07:00 KST)",
        "auto": {
            "newThisRun": len(new_bids),
            "updatedThisRun": changed,
            "prunedThisRun": len(pruned),
            "autoBids": sum(1 for b in keep if b.get("source") == "auto"),
            "scanned": len(uniq),
            "scanCodes": SCAN_CODES,
        },
    })

    # 변경 감지(시각·자동통계 같은 휘발성 값 제외)
    old_cmp = json.dumps({k: v for k, v in data.items() if k != "meta"}, ensure_ascii=False, sort_keys=True) + json.dumps(
        {k: v for k, v in (data.get("meta") or {}).items() if k not in ("asOf", "collectedAt", "updatedAt", "auto")},
        ensure_ascii=False, sort_keys=True)
    prev = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    prev_cmp = json.dumps({k: v for k, v in prev.items() if k != "meta"}, ensure_ascii=False, sort_keys=True) + json.dumps(
        {k: v for k, v in (prev.get("meta") or {}).items() if k not in ("asOf", "collectedAt", "updatedAt", "auto")},
        ensure_ascii=False, sort_keys=True)

    if old_cmp == prev_cmp and not pruned:
        log(f"[bid-lab] 변경 없음 — data.json 유지 ({len(keep)}건)")
        return 0

    if pruned:
        arch = []
        if ARCHIVE_PATH.exists():
            try:
                arch = json.loads(ARCHIVE_PATH.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                arch = []
        arch.extend(pruned)
        if not args.dry_run:
            ARCHIVE_PATH.write_text(json.dumps(arch, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        log(f"[bid-lab] 아카이브 {len(pruned)}건 → {ARCHIVE_PATH.name}")

    if args.dry_run:
        log(f"[bid-lab] dry-run — 갱신 {changed}건 · 신규 {len(new_bids)}건 · 정리 {len(pruned)}건 (파일 미기록)")
        return 0

    DATA_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    log(f"[bid-lab] data.json 기록 — {len(keep)}건 (갱신 {changed} · 신규 {len(new_bids)} · 정리 {len(pruned)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
