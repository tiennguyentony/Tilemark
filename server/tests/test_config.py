import logging
import re

import pytest

from app import config


def test_allowed_origins_trims_and_drops_empty_entries():
    raw = " https://tiennguyentony.github.io , ,https://tilemark.vercel.app,"
    assert config.parse_allowed_origins(raw) == [
        "https://tiennguyentony.github.io",
        "https://tilemark.vercel.app",
    ]


def test_allowed_origins_accepts_localhost_with_port():
    assert config.parse_allowed_origins("http://localhost:5173") == ["http://localhost:5173"]


@pytest.mark.parametrize("raw", [None, "", " , "])
def test_unset_allowed_origins_gives_empty_list_and_warning(raw, caplog):
    with caplog.at_level(logging.WARNING, logger="tilemark.config"):
        assert config.parse_allowed_origins(raw) == []
    assert "ALLOWED_ORIGINS is not set" in caplog.text


@pytest.mark.parametrize(
    "entry",
    [
        "https://tiennguyentony.github.io/",
        "https://tiennguyentony.github.io/ShadowCode",
        "tiennguyentony.github.io",
        "ftp://example.com",
        "https://example.com?x=1",
        "https://example.com#x",
        "https://user@example.com",
        "https://example.com:port",
    ],
)
def test_entry_that_is_not_an_origin_raises_naming_it(entry):
    with pytest.raises(config.ConfigError, match=re.escape(repr(entry))):
        config.parse_allowed_origins(f"https://ok.example,{entry}")


def test_load_settings_defaults_and_overrides(tmp_path):
    defaults = config.load_settings({"ALLOWED_ORIGINS": "https://a.example"})
    assert defaults.allowed_origins == ("https://a.example",)
    assert defaults.bundle_dir == config.SERVER_DIR / "models" / "20261129-0c5d0ac"
    assert defaults.samples_dir == config.SERVER_DIR / "samples"

    custom = config.load_settings(
        {"TILEMARK_BUNDLE_DIR": str(tmp_path / "b"), "SAMPLES_DIR": str(tmp_path / "s")}
    )
    assert custom.bundle_dir == tmp_path / "b"
    assert custom.samples_dir == tmp_path / "s"


def test_named_limits():
    assert config.MAX_BODY_BYTES == config.MAX_UPLOAD_BYTES + 64 * 1024
    assert config.UPLOAD_DECODE_SLOTS == 1
    assert config.UPLOAD_SUPPORT is False
    sample_id = re.compile(config.SAMPLE_ID_RE)
    assert sample_id.match("sample_01") and sample_id.match("sample-1")
    assert not sample_id.match("../x") and not sample_id.match("A") and not sample_id.match("")
    assert not sample_id.match("a" * 65)
