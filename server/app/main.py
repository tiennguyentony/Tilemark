"""The Label_Server app: lifespan, routes, CORS, JSON errors and the request log line.

create-label design, "Server design" and "Error Handling":

- The lifespan runs, in order, ``check_embedder`` (bytes and SHA-256 of ``embedder.onnx`` against
  ``contract.json``), ``load_contract``, ``load_layout`` and ``load_surround`` (the
  Whole_Label_Fixture's ``label.json`` and ``label.png``), ``load_samples`` and ``load_embedder``,
  then creates the process's one ``UploadDecoder``.
  Any failure is logged and re-raised; Starlette reports ``lifespan.startup.failed`` and uvicorn
  exits without opening the port, so nothing is served (1.5, 10.2).
- ``GET /health`` gives ``{"status": "ok", "bundle_id", "samples", "uploads": true}`` (10.1, 10.3).
- An ``artwork`` part (Delivery_Group 5, 2.10) is decoded and fitted by ``app.uploads`` in memory;
  the upload bytes are dropped before marking, and nothing is written to disk (9.1, 9.2).
- ``POST /label`` gives 200 ``image/png`` with ``X-Tilemark-Bundle-Id`` and
  ``Cache-Control: no-store`` (2.2), a JSON ``{"error", "field"}`` for each ``ApiError``, and
  ``{"error": "internal error"}`` with 500 for anything else (2.8).
- ``CORSMiddleware`` is the outermost middleware, and the catch-all sits inside it, so every
  response of the app, the 500 included, carries the CORS headers for an allowed Origin (11.2, 11.3).
- One JSON log line per Label_Request with ``status``, ``ms``, ``source`` and ``upload_bytes``
  only (9.3). The 500 path logs the exception class name, never its message or the request.
"""

from __future__ import annotations

import json
import logging
import sys
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import Any

import anyio.to_thread
import numpy as np
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import UPLOAD_DECODE_SLOTS, UPLOAD_SUPPORT, Settings, load_settings
from app.contract import Contract, load_contract
from app.embedder import Embedder, load_embedder
from app.layout import LabelLayout, compose_label, load_layout, load_surround
from app.model_check import check_embedder, read_contract
from app.png import encode_label_png
from app.request import FIELD_ARTWORK, ApiError, read_label_request
from app.samples import load_samples
from app.uploads import UploadDecoder

BUNDLE_ID_HEADER = "X-Tilemark-Bundle-Id"
INTERNAL_ERROR = {"error": "internal error"}
WHOLE_LABEL_DIR = ("embedder_fixtures", "whole_label")

log = logging.getLogger("tilemark.app")
request_log = logging.getLogger("tilemark.request")


@dataclass(frozen=True)
class ServerState:
    """Everything the routes need, built once by the lifespan."""

    contract: Contract
    layout: LabelLayout
    surround: np.ndarray
    samples: dict[str, np.ndarray]
    embedder: Embedder
    uploads: UploadDecoder  # one per process, so its semaphore caps decodes per process (3.8)


def configure_logging() -> None:
    """Send ``tilemark.*`` log records to stdout as bare messages (once per process).

    uvicorn configures only its own loggers; without a handler here, INFO lines such as the
    request log line would be dropped. Records still propagate to the root logger.
    """
    root = logging.getLogger("tilemark")
    if not any(getattr(h, "_tilemark", False) for h in root.handlers):
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(logging.Formatter("%(message)s"))
        handler._tilemark = True  # type: ignore[attr-defined]
        root.addHandler(handler)
    root.setLevel(logging.INFO)


def load_state(settings: Settings) -> ServerState:
    """Run the start-up checks and loads in the order of the design; raises on any failure."""
    bundle_dir = settings.bundle_dir
    check_embedder(bundle_dir, read_contract(bundle_dir))
    contract = load_contract(bundle_dir)
    whole = bundle_dir.joinpath(*WHOLE_LABEL_DIR)
    layout = load_layout(whole / "label.json", contract.px_per_mm)
    surround = load_surround(whole / "label.png", layout)
    samples = load_samples(settings.samples_dir)
    embedder = load_embedder(bundle_dir, contract)
    uploads = UploadDecoder(slots=UPLOAD_DECODE_SLOTS)
    return ServerState(contract, layout, surround, samples, embedder, uploads)


def log_label_request(status: int, started: float, source: str | None, upload_bytes: int) -> None:
    """The one log line of a Label_Request (9.3): status, ms, source kind, upload byte count."""
    ms = round((time.perf_counter() - started) * 1000)
    request_log.info(
        json.dumps({"status": status, "ms": ms, "source": source, "upload_bytes": upload_bytes})
    )


def api_error_response(err: ApiError) -> JSONResponse:
    body: dict[str, Any] = {"error": err.message}
    if err.field is not None:
        body["field"] = err.field
    return JSONResponse(body, status_code=err.status)


class CatchAllMiddleware:
    """Turn an exception that escapes a route into JSON 500 ``{"error": "internal error"}``.

    It sits inside ``CORSMiddleware``, so the 500 carries the CORS headers too (2.8). Starlette's
    own ``ServerErrorMiddleware`` sits outside all user middleware and would answer without them.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        started = False

        async def send_wrapper(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        except Exception as exc:
            log.error("internal error in %s: %s", scope.get("path", "?"), type(exc).__name__)
            if started:
                raise  # the response has begun; nothing more can be sent
            await JSONResponse(INTERNAL_ERROR, status_code=500)(scope, receive, send)


def _state(request: Request) -> ServerState:
    return request.app.state.tilemark


async def health(request: Request) -> JSONResponse:
    state = _state(request)
    return JSONResponse(
        {
            "status": "ok",
            "bundle_id": state.contract.bundle_id,
            "samples": list(state.samples),
            "uploads": UPLOAD_SUPPORT,
        }
    )


def _render_png(state: ServerState, marked_art: np.ndarray) -> bytes:
    label = compose_label(state.surround, marked_art, state.layout)
    return encode_label_png(label, state.contract.bundle_id, state.contract.print_dpi)


async def make_label(request: Request) -> Response:
    started = time.perf_counter()
    source: str | None = None
    upload_bytes = 0
    try:
        state = _state(request)
        req = await read_label_request(
            request,
            UPLOAD_SUPPORT,
            samples=state.samples,
            message_bits=state.contract.message_bits,
        )
        bits = req.bits
        if req.artwork is not None:
            source, upload_bytes = "upload", len(req.artwork)
            upload, req = req.artwork, None
            art = await state.uploads.prepare(upload)  # 400, 413 or 415 as ApiError
            del upload  # only the fitted Artwork is kept while marking (9.1)
        else:
            source = "sample"
            art = state.samples[req.sample_id]
        marked = await state.embedder.mark(art, bits)
        png = await anyio.to_thread.run_sync(_render_png, state, marked)
    except ApiError as err:
        if source is None and err.field == FIELD_ARTWORK:
            source = "upload"  # rejected while reading (413 over the limit); size not known
        log_label_request(err.status, started, source, upload_bytes)
        return api_error_response(err)
    except Exception as exc:
        log.error("internal error in POST /label: %s", type(exc).__name__)
        log_label_request(500, started, source, upload_bytes)
        return JSONResponse(INTERNAL_ERROR, status_code=500)
    log_label_request(200, started, source, upload_bytes)
    return Response(
        png,
        media_type="image/png",
        headers={BUNDLE_ID_HEADER: state.contract.bundle_id, "Cache-Control": "no-store"},
    )


def create_app(settings: Settings | None = None) -> Starlette:
    """The Label_Server app; ``settings`` default to ``load_settings()`` (the environment)."""
    configure_logging()
    settings = load_settings() if settings is None else settings

    @asynccontextmanager
    async def lifespan(app: Starlette) -> AsyncIterator[None]:
        try:
            app.state.tilemark = load_state(settings)
        except Exception as exc:
            log.error("start-up failed, serving nothing: %s: %s", type(exc).__name__, exc)
            raise
        state: ServerState = app.state.tilemark
        log.info(
            "ready: bundle %s, %d Samples, allowed origins: %s",
            state.contract.bundle_id,
            len(state.samples),
            ", ".join(settings.allowed_origins) or "(none)",
        )
        yield

    return Starlette(
        routes=[
            Route("/health", health, methods=["GET"]),
            Route("/label", make_label, methods=["POST"]),
        ],
        middleware=[
            Middleware(
                CORSMiddleware,
                allow_origins=list(settings.allowed_origins),
                allow_methods=["GET", "POST"],
                allow_headers=[],
                expose_headers=[BUNDLE_ID_HEADER],
                allow_credentials=False,
            ),
            Middleware(CatchAllMiddleware),
        ],
        lifespan=lifespan,
    )


app = create_app()
