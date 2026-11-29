"""Named limits and settings of the Label_Server (create-label design, "Server design").

The limits are module constants. Settings that come from the environment are read by
`load_settings()`, so importing this module never reads the environment or logs.
"""

from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

log = logging.getLogger("tilemark.config")

# Upload limits (Delivery_Group 5; MAX_BODY_BYTES also caps every Label_Request body now).
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_SIDE = 6000
MIN_IMAGE_SIDE = 64
MAX_BODY_BYTES = MAX_UPLOAD_BYTES + 64 * 1024
UPLOAD_DECODE_SLOTS = 1  # Delivery_Group 5; approved 2026-11-29
UPLOAD_SUPPORT = False  # True once Delivery_Group 5 ships

# Sample_ID syntax, checked before any lookup (approved 2026-11-29: six Samples, underscore allowed).
SAMPLE_ID_RE = r"^[a-z0-9_-]{1,64}$"

BUNDLE_ID = "20261129-0c5d0ac"

SERVER_DIR = Path(__file__).resolve().parent.parent
DEFAULT_BUNDLE_DIR = SERVER_DIR / "models" / BUNDLE_ID
DEFAULT_SAMPLES_DIR = SERVER_DIR / "samples"

ENV_ALLOWED_ORIGINS = "ALLOWED_ORIGINS"
ENV_BUNDLE_DIR = "TILEMARK_BUNDLE_DIR"
ENV_SAMPLES_DIR = "SAMPLES_DIR"


class ConfigError(ValueError):
    """A setting from the environment is malformed."""


@dataclass(frozen=True)
class Settings:
    allowed_origins: tuple[str, ...]
    bundle_dir: Path
    samples_dir: Path


def parse_allowed_origins(raw: str | None) -> list[str]:
    """Split ALLOWED_ORIGINS on commas, trim entries and drop empty ones.

    Each entry must be an origin: `http` or `https`, a host, an optional port, and no
    path, query, fragment or trailing slash, e.g. `https://tiennguyentony.github.io`.
    Unset or empty gives an empty list (no browser origin allowed) and a log warning.
    """
    origins = [entry.strip() for entry in (raw or "").split(",")]
    origins = [entry for entry in origins if entry]
    for origin in origins:
        _check_origin(origin)
    if not origins:
        log.warning(
            "%s is not set: no browser origin may call the Label_Server", ENV_ALLOWED_ORIGINS
        )
    return origins


def _check_origin(origin: str) -> None:
    parts = urlsplit(origin)
    problem = None
    if parts.scheme not in ("http", "https"):
        problem = "the scheme must be http or https"
    elif not parts.hostname:
        problem = "it has no host"
    elif parts.path:
        problem = "it has a path or a trailing slash"
    elif parts.query or parts.fragment or "?" in origin or "#" in origin:
        problem = "it has a query or fragment"
    elif parts.username is not None or parts.password is not None:
        problem = "it has user information"
    else:
        try:
            parts.port  # raises ValueError on a malformed port
        except ValueError:
            problem = "its port is not a number"
    if problem:
        raise ConfigError(f"{ENV_ALLOWED_ORIGINS} entry {origin!r} is not an origin: {problem}")


def load_settings(env: dict[str, str] | None = None) -> Settings:
    """Read the settings from `env` (default: the process environment)."""
    env = os.environ if env is None else env
    bundle_dir = env.get(ENV_BUNDLE_DIR, "").strip()
    samples_dir = env.get(ENV_SAMPLES_DIR, "").strip()
    return Settings(
        allowed_origins=tuple(parse_allowed_origins(env.get(ENV_ALLOWED_ORIGINS))),
        bundle_dir=Path(bundle_dir) if bundle_dir else DEFAULT_BUNDLE_DIR,
        samples_dir=Path(samples_dir) if samples_dir else DEFAULT_SAMPLES_DIR,
    )
