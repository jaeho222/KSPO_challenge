import importlib.util
import io
import json
import urllib.error
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "collector" / "fetch_kspo_apis.py"
spec = importlib.util.spec_from_file_location("collector", SCRIPT)
collector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)


def answer(rows, total, code="00"):
    body = {"totalCount": total, "items": {"item": rows}}
    return io.BytesIO(json.dumps({"response": {"header": {"resultCode": code}, "body": body}}).encode())


def test_personal_names_are_dropped_and_date_is_updated(raw_dir, monkeypatch):
    row = {"brno": "1", "pres_nm": "대표자", "lectr_nm": "강사"}
    monkeypatch.setattr(collector.urllib.request, "urlopen", lambda *a, **k: answer([row], 1))
    collector.save("courses", collector.fetch("https://x", "k"), raw_dir)
    assert json.loads((raw_dir / "courses.json").read_text()) == [{"brno": "1"}]
    manifest = json.loads((raw_dir / "manifest.json").read_text())
    assert manifest["courses"]["collected_on"] != "2026-09-22"
    assert manifest["facilities"]["collected_on"] == "2026-09-22"


def test_partial_download_is_refused(monkeypatch):
    monkeypatch.setattr(collector.urllib.request, "urlopen", lambda *a, **k: answer([{"a": 1}], 5))
    with pytest.raises(collector.FetchError, match="1줄만"):
        collector.fetch("https://x", "k")


def test_errors_never_show_the_key(monkeypatch):
    def refuse(url, **_):
        raise urllib.error.HTTPError(url, 500, url, {}, None)

    monkeypatch.setattr(collector.urllib.request, "urlopen", refuse)
    monkeypatch.setattr(collector.time, "sleep", lambda _: None)
    with pytest.raises(collector.FetchError) as error:
        collector.fetch("https://x", "SECRET")
    assert "SECRET" not in str(error.value)


def test_both_key_forms_work(monkeypatch):
    monkeypatch.setenv("KSPO_SERVICE_KEY", "ab%2Bc%3D%3D")
    assert collector.service_key() == "ab+c=="
