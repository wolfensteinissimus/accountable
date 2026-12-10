import datetime as dt

import pytest

from accountable import config


def test_db_path_comes_from_environment(monkeypatch, tmp_path):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "x.db"))
    assert config.db_path() == (tmp_path / "x.db").resolve()


def test_db_path_default(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_DB", raising=False)
    assert config.db_path().name == "accountable.db"
    assert config.db_path().parent.name == "data"


def test_today_can_be_frozen():
    config.freeze(dt.date(2026, 3, 1))
    assert config.today() == dt.date(2026, 3, 1)
    config.freeze(None)
    assert config.today() == dt.date.today()


def test_accountable_today_fixes_the_day(monkeypatch):
    config.freeze(None)
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2026-03-15")
    assert config.today() == dt.date(2026, 3, 15)
    assert config.now() == dt.datetime(2026, 3, 15, 12, 0)


def test_without_accountable_today_the_day_is_real(monkeypatch):
    config.freeze(None)
    monkeypatch.delenv("ACCOUNTABLE_TODAY", raising=False)
    assert config.today() == dt.date.today()


def test_freeze_wins_over_accountable_today(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2026-03-15")
    config.freeze(dt.date(2026, 1, 2))
    assert config.today() == dt.date(2026, 1, 2)


def test_a_malformed_accountable_today_is_refused(monkeypatch):
    config.freeze(None)
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "15/03/2026")
    with pytest.raises(ValueError, match="YYYY-MM-DD"):
        config.today()
