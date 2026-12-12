#!/usr/bin/env python3
"""data/places.json 검사.

검사 항목
  1. 모든 장소에 region·name·desc 항목이 비어 있지 않은 글자로 있는지
     - region 은 맨 위 regions 목록에 있는 지역이어야 함 (없으면 어느 탭에도 안 나옴)
  2. indoor 항목이 true 또는 false 인지 (빠져 있어도 실패)
  3. image 항목이 있으면 실제로 이미지로 열리는지
     - http(s) 주소: 내려받아 응답 코드 200 이고 Content-Type 이 image/* 인지
     - 저장소 안 경로(예: images/placeholder.svg): 파일이 있고 이미지 확장자인지

사용법
  python3 scripts/check_places.py            # 검사만
  python3 scripts/check_places.py --fix      # 열리지 않는 image 를 SVG 임시 그림으로 바꾼 뒤 다시 검사
  python3 scripts/check_places.py --offline  # 인터넷 주소 검사는 건너뜀

GitHub Actions 에서 실행되면 문제마다 PR 화면에 표시되는 주석(::error)도 남긴다.
"""

import json
import os
import re
import sys
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_PATH = "data/places.json"
PLACEHOLDER = "images/placeholder.svg"
REQUIRED_TEXT = ("region", "name", "desc")
IMAGE_EXTS = (".svg", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif")
USER_AGENT = "weekend-places-data-check/1.0 (+GitHub Actions)"
IN_ACTIONS = os.environ.get("GITHUB_ACTIONS") == "true"


def line_of(raw, name):
    """장소 이름이 나오는 줄 번호 (PR 주석 위치용)."""
    needle = '"name": ' + json.dumps(name, ensure_ascii=False)
    idx = raw.find(needle)
    return raw.count("\n", 0, idx) + 1 if idx >= 0 else 1


def check_remote_image(url):
    """문제가 없으면 None, 있으면 이유 문자열."""
    last = None
    for _ in range(2):  # 일시적인 네트워크 오류를 대비해 한 번 더 시도
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Range": "bytes=0-2047"})
        try:
            with urllib.request.urlopen(req, timeout=20) as res:
                ctype = (res.headers.get("Content-Type") or "").split(";")[0].strip().lower()
                if res.status not in (200, 206):
                    return "응답 코드 %d" % res.status
                if not ctype.startswith("image/"):
                    return "이미지가 아님 (Content-Type: %s)" % (ctype or "없음")
                return None
        except urllib.error.HTTPError as e:
            return "응답 코드 %d" % e.code
        except Exception as e:  # 연결 실패·시간 초과 등
            last = "열 수 없음 (%s)" % e.__class__.__name__
    return last


def check_local_image(path):
    if os.path.isabs(path) or ".." in path.split("/"):
        return "저장소 밖 경로는 쓸 수 없음"
    if not path.lower().endswith(IMAGE_EXTS):
        return "이미지 확장자가 아님"
    if not os.path.isfile(os.path.join(ROOT, path)):
        return "파일이 없음"
    return None


def check_image(value, offline):
    if not isinstance(value, str) or not value.strip():
        return "image 항목은 비어 있지 않은 글자여야 함"
    if re.match(r"^https?://", value):
        return None if offline else check_remote_image(value)
    if re.match(r"^[a-z]+:", value, re.I):
        return "http(s) 주소나 저장소 안 경로만 쓸 수 있음"
    return check_local_image(value)


def validate(data, offline):
    """(문제 목록, 열리지 않는 image 목록) 을 돌려준다."""
    problems = []      # (장소 이름 또는 None, 메시지)
    broken = []        # 열리지 않는 image 주소
    places = data.get("places") if isinstance(data, dict) else None
    if not isinstance(places, list):
        return [(None, "places 목록이 없음")], broken

    regions = data.get("regions")
    if not isinstance(regions, list) or not regions or not all(isinstance(r, str) and r.strip() for r in regions):
        problems.append((None, "regions 목록이 없거나, 비어 있지 않은 글자만 담고 있지 않음"))
        regions = None

    checked = {}
    for i, p in enumerate(places, 1):
        label = "%d번째 장소" % i
        if not isinstance(p, dict):
            problems.append((None, "%s: 객체가 아님" % label))
            continue
        name = p.get("name") if isinstance(p.get("name"), str) and p.get("name").strip() else None
        if name:
            label = "%d번째 장소 '%s'" % (i, name)

        for key in REQUIRED_TEXT:
            v = p.get(key)
            if key not in p:
                problems.append((name, "%s: %s 항목이 없음" % (label, key)))
            elif not isinstance(v, str) or not v.strip():
                problems.append((name, "%s: %s 항목이 비어 있거나 글자가 아님" % (label, key)))

        # region 이 맨 위 regions 목록에 없으면 어느 지역 탭에도 나오지 않는다 (예: "제주도" 오타)
        region = p.get("region")
        if regions and isinstance(region, str) and region.strip() and region not in regions:
            problems.append((name, "%s: region '%s'은(는) regions 목록에 없는 지역 (목록: %s)"
                             % (label, region, ", ".join(regions))))

        if "indoor" not in p:
            problems.append((name, "%s: indoor 항목이 없음 (true 또는 false 필요)" % label))
        elif not isinstance(p["indoor"], bool):
            problems.append((name, "%s: indoor 항목은 true 또는 false 여야 함 (지금 값: %s)"
                             % (label, json.dumps(p["indoor"], ensure_ascii=False))))

        if "image" in p:
            img = p["image"]
            key = img if isinstance(img, str) else repr(img)
            if key not in checked:
                checked[key] = check_image(img, offline)
            reason = checked[key]
            if reason:
                problems.append((name, "%s: image 항목이 열리지 않음 — %s (%s)" % (label, reason, img)))
                if isinstance(img, str):
                    broken.append(img)
    return problems, broken


def apply_placeholder(raw, broken):
    """열리지 않는 image 값만 임시 그림 경로로 바꾼다 (파일의 나머지 모양은 그대로)."""
    for url in set(broken):
        old = '"image": ' + json.dumps(url, ensure_ascii=False)
        raw = raw.replace(old, '"image": ' + json.dumps(PLACEHOLDER))
    return raw


def main(argv):
    fix = "--fix" in argv
    offline = "--offline" in argv
    path = os.path.join(ROOT, DATA_PATH)
    raw = open(path, encoding="utf-8").read()
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        msg = "JSON 문법 오류: %s" % e
        print("✗ " + msg)
        if IN_ACTIONS:
            print("::error file=%s,line=%d::%s" % (DATA_PATH, e.lineno, msg))
        return 1

    problems, broken = validate(data, offline)

    if fix and broken:
        raw = apply_placeholder(raw, broken)
        with open(path, "w", encoding="utf-8") as f:
            f.write(raw)
        print("열리지 않는 image %d개를 %s(으)로 바꿨어요." % (len(set(broken)), PLACEHOLDER))
        problems, broken = validate(json.loads(raw), offline)

    count = len(data.get("places", [])) if isinstance(data, dict) else 0
    if not problems:
        print("✓ 장소 %d곳 모두 통과%s" % (count, " (인터넷 주소 검사는 건너뜀)" if offline else ""))
        return 0

    print("✗ 문제 %d개 (장소 %d곳 검사)" % (len(problems), count))
    for name, msg in problems:
        print("  - " + msg)
        if IN_ACTIONS:
            line = line_of(raw, name) if name else 1
            print("::error file=%s,line=%d::%s" % (DATA_PATH, line, msg))
    if broken and not fix:
        print("\n열리지 않는 이미지는 'python3 scripts/check_places.py --fix'를 실행하면 임시 그림으로 바뀌어요.")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
