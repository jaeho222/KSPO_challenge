"""문장 → 조건 해석의 정확도. 기준선보다 나빠지면 실패한다.

실행: python -m evals.interpret [--errors] [--update]
문장과 정답은 직접 만들었다(실제 사용자 문장이 아니다).
dev, test: 조건을 또박또박 적은 문장. hard: 돌려 말하기, 오타, 여러 사람이 섞인 문장. hard에서 틀린 것은 규칙으로 메우지 않는다.
"""

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

from sqlalchemy import select

from app.conditions import Conditions
from app.db import SessionLocal
from app.interpret import RegionIndex, interpret
from app.models import Region

HERE = Path(__file__).parent
BASELINE = HERE / "baseline.json"
FIELDS = list(Conditions.model_fields)


def region_index() -> RegionIndex:
    with SessionLocal() as s:
        rows = s.execute(select(Region.name, Region.sido, Region.sigungu, Region.aliases)).all()
    if not rows:
        sys.exit("지역 표가 비어 있어요. 먼저 python -m etl.run을 실행하세요.")
    return RegionIndex.build([tuple(r) for r in rows])


def items(values: dict) -> set[tuple[str, str]]:
    """조건을 (칸, 값) 조각으로 펼친다. 목록은 원소마다 한 조각이다."""
    out = set()
    for key, value in values.items():
        for v in value if isinstance(value, list) else [value]:
            if v not in (None, False, ""):
                out.add((key, str(v)))
    return out


def score(cases: list[dict], predict) -> tuple[dict, list[str]]:
    n = Counter()
    fields = {f: Counter() for f in [*FIELDS, "region_candidates"]}
    errors = []
    for case in cases:
        got = predict(case["text"])
        actual = got.conditions.model_dump() | {"region_candidates": bool(got.region_candidates)}
        want, have = items(case["expect"]), items(actual)
        n["exact"] += want == have
        for kind, group in (("tp", want & have), ("fp", have - want), ("fn", want - have)):
            n[kind] += len(group)
            for key, _ in group:
                fields[key][kind] += 1
        if want != have:
            errors.append(f"{case['text']}\n    놓침 {sorted(want - have)}  잘못 읽음 {sorted(have - want)}")
    precision = n["tp"] / max(1, n["tp"] + n["fp"])
    recall = n["tp"] / max(1, n["tp"] + n["fn"])
    result = {
        "sentences": len(cases),
        "exact_match": round(n["exact"] / len(cases), 4),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
    }
    detail = {f: dict(c) for f, c in fields.items() if c["fp"] or c["fn"]}
    return result | {"weak_fields": detail}, errors


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--errors", action="store_true", help="틀린 문장을 보여준다")
    parser.add_argument("--update", action="store_true")
    args = parser.parse_args()
    regions = region_index()
    cases = [json.loads(line) for line in (HERE / "sentences.jsonl").read_text(encoding="utf-8").splitlines()]
    baseline = json.loads(BASELINE.read_text(encoding="utf-8")) if BASELINE.exists() else {}
    current, bad = {}, []
    for split in ("dev", "test", "hard"):
        result, errors = score([c for c in cases if c["split"] == split], lambda t: interpret(t, regions))
        weak = result.pop("weak_fields")
        current[split] = result
        print(split, result)
        if args.errors:
            print(*errors, sep="\n")
            print(weak)
        for key in ("exact_match", "precision", "recall"):
            if key in baseline.get(split, {}) and result[key] < baseline[split][key]:
                bad.append(f"{split}.{key} {baseline[split][key]} → {result[key]}")
    if args.update:
        BASELINE.write_text(json.dumps(current, indent=2) + "\n", encoding="utf-8")
    elif bad:
        sys.exit("해석 정확도 하락: " + ", ".join(bad))


if __name__ == "__main__":
    main()
