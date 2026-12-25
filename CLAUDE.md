# 김코치

공공 체육 데이터로 사는 곳과 몸 상태에 맞는 강좌를 찾는 서비스. ETL + FastAPI + PostgreSQL + Next.js.

- 전체 실행: `docker compose up --build` → http://localhost:3000 (키 없이 됨)
- 적재: `backend/`에서 `python -m etl.run`. DB 없이 검사만: `--check`
- 백엔드 검사(`backend/`): `ruff check . && ruff format --check . && pytest -q && python -m evals.interpret && python -m evals.recommend`. 테스트에는 `kspo_test` DB, 평가에는 적재한 DB가 필요하다.
- 프론트 검사(`frontend/`): `npm run lint && npm run typecheck && npm test && npm run build`. 화면 테스트는 앱을 띄운 뒤 `npm run e2e`. 여러 번 돌리면 `WRITES_PER_HOUR`를 올린다.

## 규칙
- API 스키마를 바꾸면 `PYTHONPATH=. python scripts/export_openapi.py > ../frontend/openapi.json` 뒤에 `npm run gen:api`.
- 모델을 바꾸면 `alembic revision --autogenerate`로 마이그레이션을 만든다.
- 데이터를 고칠 때는 `data/raw`가 아니라 `etl/normalize.py`를 고친다. 대표자·강사 이름, 휴대전화는 DB에 넣지 않는다.
- LLM 호출은 `app/llm.py`의 `ask`만 쓴다. 강좌를 고르고 순서를 정하는 데는 쓰지 않는다.
- 추천은 조건을 몰래 풀지 않는다. 이유 문장은 데이터에 있는 값으로만 만든다. 진단이나 처방처럼 읽히는 말을 쓰지 않는다.
- `evals/sentences.jsonl`의 `hard`를 맞히려고 규칙을 더하지 않는다. 기준선은 좋아졌을 때만 갱신한다.
- 전화번호, 몸 상태, 사용자가 쓴 문장을 응답, 로그, 주소(URL)에 넣지 않는다.
- 날짜는 `app/clock.py`로만 센다.
- 화면을 고치기 전에 docs/brand.md를 읽는다. 색은 `globals.css`의 변수와 `lib/floors.ts`의 종목 바닥색만, 크기는 `rem`만 쓴다.
- 사진은 AI 이미지다. 시설 상세와 시설 이름 옆에 쓰지 않고, 사진이 없는 종목에 비슷한 종목 사진을 붙이지 않는다. 글자는 사진 위에 바로 올리지 않는다.
