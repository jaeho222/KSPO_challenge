"""공공데이터포털에서 원본을 새로 받아 data/raw에 저장한다. 외부 패키지가 필요 없다.

  python collector/fetch_kspo_apis.py            주소를 아는 데이터를 모두 받기
  python collector/fetch_kspo_apis.py courses    하나만 받기

인증키는 환경변수나 저장소 맨 위 .env의 KSPO_SERVICE_KEY에서 읽는다. 키와 키가 든 주소는 출력하지 않는다.
주소는 collector/apis.json에 있다. 비어 있는 것은 포털 상세 페이지의 End Point와 상세기능 주소를 이어 적는다.
"""

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
ROWS = 1000
# 서비스에 쓰지 않는 개인 이름은 받자마자 버린다: 대표자, 강사
PERSONAL = {"pres_nm", "lectr_nm"}


class FetchError(RuntimeError):
    pass


def service_key() -> str:
    key = os.environ.get("KSPO_SERVICE_KEY", "")
    env = ROOT / ".env"
    if not key and env.exists():
        m = re.search(r"^KSPO_SERVICE_KEY=(.*)$", env.read_text(encoding="utf-8-sig"), re.MULTILINE)
        key = m[1].strip().strip("\"'") if m else ""
    # 포털은 키를 인코딩한 것과 하지 않은 것 두 가지로 준다. 어느 쪽을 넣어도 되게 맞춘다.
    return urllib.parse.unquote(key)


def get_page(endpoint: str, key: str, page: int, rows: int = ROWS) -> dict:
    query = urllib.parse.urlencode({"serviceKey": key, "pageNo": page, "numOfRows": rows, "resultType": "json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(f"{endpoint}?{query}", timeout=30) as res:
                body = json.loads(res.read())
            break
        except urllib.error.HTTPError as error:
            if error.code in (401, 403):
                raise FetchError("인증키가 거절됐어요. 포털에서 이 데이터의 활용신청이 승인됐는지 확인하세요.") from None
            reason = f"HTTP {error.code}"
        except (urllib.error.URLError, TimeoutError):
            reason = "연결 실패"
        except ValueError:
            raise FetchError("JSON이 아닌 답이 왔어요. 인증키와 활용신청 상태를 확인하세요.") from None
        if attempt == 2:
            # 원래 오류에는 키가 든 주소가 실릴 수 있어 이유만 남긴다.
            raise FetchError(f"세 번 시도했지만 받지 못했어요: {reason}")
        time.sleep(2**attempt)
    head = body.get("response", {}).get("header", {})
    if head.get("resultCode") != "00":
        raise FetchError(f"API 오류 {head.get('resultCode')}: {head.get('resultMsg')}")
    return body["response"]["body"]


def items_of(body: dict) -> list[dict]:
    items = body.get("items")
    item = items.get("item") if isinstance(items, dict) else None
    return [item] if isinstance(item, dict) else item or []


def fetch(endpoint: str, key: str) -> list[dict]:
    first = get_page(endpoint, key, 1)
    total = int(first.get("totalCount") or 0)
    rows = items_of(first)
    for page in range(2, -(-total // ROWS) + 1):
        rows += items_of(get_page(endpoint, key, page))
        print(f"  {len(rows):,}/{total:,}", end="\r", flush=True)
        time.sleep(0.2)
    if not total or len(rows) != total:
        raise FetchError(f"전체 {total:,}줄 가운데 {len(rows):,}줄만 받았어요. 기존 파일을 그대로 둡니다.")
    return [{k: v for k, v in row.items() if k not in PERSONAL} for row in rows]


def save(name: str, rows: list[dict], raw: Path = RAW) -> None:
    """끝까지 받은 뒤에만 파일을 바꾼다. 기준일도 함께 고친다."""
    path = raw / "manifest.json"
    manifest = json.loads(path.read_text(encoding="utf-8"))
    target = raw / manifest[name]["file"]
    part = target.with_suffix(".part")
    part.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
    part.replace(target)
    manifest[name]["collected_on"] = date.today().isoformat()
    lines = (f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in manifest.items())
    path.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")


def main() -> None:
    apis = json.loads(Path(__file__).with_name("apis.json").read_text(encoding="utf-8"))
    parser = argparse.ArgumentParser()
    parser.add_argument("names", nargs="*", help=", ".join(apis))
    names = parser.parse_args().names or list(apis)
    if unknown := set(names) - set(apis):
        sys.exit(f"없는 이름이에요: {', '.join(unknown)}")
    key = service_key()
    if not key:
        sys.exit("KSPO_SERVICE_KEY가 없어요. .env에 넣어 주세요. 키가 없어도 저장소의 데이터로 서비스는 돌아가요.")
    failed = False
    for name in names:
        if not apis[name]:
            print(f"건너뜀  {name}: collector/apis.json에 주소가 없어요")
            continue
        try:
            rows = fetch(apis[name], key)
            save(name, rows)
            print(f"받음    {name}: {len(rows):,}줄")
        except FetchError as error:
            failed = True
            print(f"실패    {name}: {error}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
