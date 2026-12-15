import datetime as dt
import types

import pytest

from accountable import config

SETTINGS = (
    "DATABASE_URL",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "ACCOUNTABLE_DB",
    "ACCOUNTABLE_TIMEZONE",
    "RENDER_EXTERNAL_HOSTNAME",
)
SESSION_POOLER = "postgresql://postgres.abc:secret-pw@aws-0-eu-west-2.pooler.supabase.com:5432/postgres"


@pytest.fixture(autouse=True)
def _no_settings(monkeypatch):
    """Each test starts with none of the settings, whatever the shell has."""
    for name in SETTINGS:
        monkeypatch.delenv(name, raising=False)


# Paths


def test_sqlite_path_comes_from_environment(monkeypatch, tmp_path):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "x.db"))
    assert config.sqlite_path() == (tmp_path / "x.db").resolve()


def test_sqlite_path_default():
    assert config.sqlite_path().name == "accountable.db"
    assert config.sqlite_path().parent.name == "data"


# Required settings


@pytest.mark.parametrize("name", ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"])
def test_require_names_the_missing_setting(monkeypatch, name):
    for other in ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"):
        if other != name:
            monkeypatch.setenv(other, "x")
    with pytest.raises(config.SettingError, match=f"Missing setting: {name}\\."):
        config.require("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")


def test_require_names_every_missing_setting_and_treats_blank_as_missing(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "  ")
    with pytest.raises(config.SettingError, match="SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY"):
        config.require("SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")


def test_require_passes_when_all_are_set(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://abc.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x")
    config.require("SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")


# DATABASE_URL


def test_without_database_url_sqlite_is_used():
    assert config.database_url() is None


def test_supabase_string_gets_the_psycopg_driver(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", SESSION_POOLER)
    assert config.database_url() == SESSION_POOLER.replace("postgresql://", "postgresql+psycopg://", 1)


def test_postgres_scheme_and_explicit_driver_are_accepted(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgres://u:p@db.example.com/postgres")
    assert config.database_url() == "postgresql+psycopg://u:p@db.example.com/postgres"
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://u:p@db.example.com/postgres")
    assert config.database_url() == "postgresql+psycopg://u:p@db.example.com/postgres"


def test_transaction_pooler_is_refused_without_showing_the_password(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", SESSION_POOLER.replace(":5432", ":6543"))
    with pytest.raises(config.SettingError, match="session pooler") as refused:
        config.database_url()
    assert "secret-pw" not in str(refused.value)


@pytest.mark.parametrize(
    "url", ["mysql://u:secret-pw@h/db", "sqlite:///x.db", "postgresql://u:secret-pw@h:port/db"], ids=str
)
def test_a_database_url_that_cant_be_used_is_refused(monkeypatch, url):
    monkeypatch.setenv("DATABASE_URL", url)
    with pytest.raises(config.SettingError, match="DATABASE_URL") as refused:
        config.database_url()
    assert "secret-pw" not in str(refused.value)


def test_accountable_db_wins_over_database_url(monkeypatch, tmp_path):
    monkeypatch.setenv("DATABASE_URL", SESSION_POOLER)
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "x.db"))
    assert config.database_url() is None


# SUPABASE_URL


def test_supabase_url_is_required():
    with pytest.raises(config.SettingError, match="Missing setting: SUPABASE_URL"):
        config.supabase_url()


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("https://abc.supabase.co", "https://abc.supabase.co"),
        ("https://abc.supabase.co/", "https://abc.supabase.co"),
        ("http://127.0.0.1:54321", "http://127.0.0.1:54321"),
    ],
)
def test_supabase_url_accepted(monkeypatch, value, expected):
    monkeypatch.setenv("SUPABASE_URL", value)
    assert config.supabase_url() == expected


@pytest.mark.parametrize(
    "value", ["http://abc.supabase.co", "http://localhost:54321", "http://127.0.0.1.evil.com", "ftp://x", "abc"]
)
def test_supabase_url_over_http_is_refused_except_on_127_0_0_1(monkeypatch, value):
    monkeypatch.setenv("SUPABASE_URL", value)
    with pytest.raises(config.SettingError, match="SUPABASE_URL"):
        config.supabase_url()


# Time zone and "today"


def _clock_at(monkeypatch, instant: dt.datetime) -> None:
    """Make config's clock read a fixed instant (aware, in UTC), in whatever zone it asks for."""

    class Clock(dt.datetime):
        @classmethod
        def now(cls, tz=None):
            return instant.astimezone(tz) if tz else instant.astimezone().replace(tzinfo=None)

    fake = types.SimpleNamespace(datetime=Clock, date=dt.date, time=dt.time, tzinfo=dt.tzinfo, UTC=dt.UTC)
    monkeypatch.setattr(config, "dt", fake)


def test_the_team_time_zone_decides_today(monkeypatch):
    config.freeze(None)
    monkeypatch.delenv("ACCOUNTABLE_TODAY", raising=False)
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", "Pacific/Auckland")
    _clock_at(monkeypatch, dt.datetime(2026, 3, 14, 20, 30, tzinfo=dt.UTC))
    # 20:30 on 14 March in UTC is 09:30 on 15 March in Auckland (NZDT, UTC+13).
    assert config.now() == dt.datetime(2026, 3, 15, 9, 30)
    assert config.today() == dt.date(2026, 3, 15)


def test_now_has_no_offset_or_fractions(monkeypatch):
    config.freeze(None)
    monkeypatch.delenv("ACCOUNTABLE_TODAY", raising=False)
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", "Europe/London")
    moment = config.now()
    assert moment.tzinfo is None
    assert moment.microsecond == 0


def test_without_a_time_zone_the_computer_s_own_is_used(monkeypatch):
    config.freeze(None)
    monkeypatch.delenv("ACCOUNTABLE_TODAY", raising=False)
    assert abs(config.now() - dt.datetime.now()) < dt.timedelta(seconds=5)


def test_an_unknown_time_zone_stops_the_app(monkeypatch):
    config.freeze(None)
    monkeypatch.delenv("ACCOUNTABLE_TODAY", raising=False)
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", "Mars/Olympus_Mons")
    with pytest.raises(config.SettingError, match="ACCOUNTABLE_TIMEZONE"):
        config.timezone()
    with pytest.raises(config.SettingError, match="ACCOUNTABLE_TIMEZONE"):
        config.now()


def test_today_can_be_frozen():
    config.freeze(dt.date(2026, 3, 1))
    assert config.today() == dt.date(2026, 3, 1)
    config.freeze(None)
    assert config.today() == dt.date.today()


def test_accountable_today_fixes_the_day(monkeypatch):
    config.freeze(None)
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2026-03-15")
    monkeypatch.setenv("ACCOUNTABLE_TIMEZONE", "Pacific/Auckland")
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


def test_render_hostname(monkeypatch):
    assert config.render_hostname() is None
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", "accountable.onrender.com")
    assert config.render_hostname() == "accountable.onrender.com"


def test_listen_address_is_local_except_on_render(monkeypatch):
    monkeypatch.delenv("RENDER", raising=False)
    monkeypatch.delenv("PORT", raising=False)
    assert config.listen_address() == ("127.0.0.1", 8000)
    monkeypatch.setenv("PORT", "8123")
    assert config.listen_address() == ("127.0.0.1", 8123)
    monkeypatch.setenv("RENDER", "true")
    monkeypatch.setenv("PORT", "10000")
    assert config.listen_address() == ("0.0.0.0", 10000)
    monkeypatch.setenv("PORT", "eighty")
    with pytest.raises(config.SettingError, match="PORT"):
        config.listen_address()
