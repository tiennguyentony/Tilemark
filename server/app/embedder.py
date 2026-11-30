"""The Embedder session: marks the squares of one artwork with embedder.onnx on the CPU.

design.md, "One Embedder run at a time (9.5)": one ``asyncio.Lock`` per process guards the whole
marking of one label (all of its runs), so two labels never interleave. The runs execute in a
worker thread (``anyio.to_thread.run_sync``), so the event loop keeps answering ``/health`` while a
label is marked. ``asyncio.Lock`` wakes waiters in arrival order (first come, first served).
The ONNX Runtime session uses 2 intra-op threads (Cloud Run ``--cpu 2``) and 1 inter-op thread.
Input and output names come from the Contract. No PyTorch, no OpenCV (Requirement 6.8).

The app creates one ``Embedder`` per process at start-up (uvicorn runs 1 worker), so the lock in
the instance is the one lock of the process.
"""

from __future__ import annotations

import asyncio
import threading
from pathlib import Path
from typing import Any

import anyio.to_thread
import numpy as np

from app.contract import Contract
from app.pipeline import mark_artwork

INTRA_OP_THREADS = 2
INTER_OP_THREADS = 1


class EmbedderError(RuntimeError):
    """The model's inputs or outputs do not match the Contract, or a run gave a wrong shape."""


def make_session(model_path: Path) -> Any:
    """ONNX Runtime CPU session with the thread settings of design.md."""
    import onnxruntime as ort

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = INTRA_OP_THREADS
    opts.inter_op_num_threads = INTER_OP_THREADS
    return ort.InferenceSession(str(model_path), sess_options=opts, providers=["CPUExecutionProvider"])


class Embedder:
    """One Embedder session, its run counter and the per-process marking lock."""

    def __init__(self, session: Any, contract: Contract) -> None:
        self._session = session
        self._tile_input = contract.embedder_tile_input
        self._bits_input = contract.embedder_bits_input
        self._output = contract.embedder_output
        self._tile_px = contract.tile_px
        self._message_bits = contract.message_bits

        inputs = [i.name for i in session.get_inputs()]
        outputs = [o.name for o in session.get_outputs()]
        for name in (self._tile_input, self._bits_input):
            if name not in inputs:
                raise EmbedderError(f"Embedder has no input {name!r} (Contract); model inputs are {inputs}")
        if self._output not in outputs:
            raise EmbedderError(f"Embedder has no output {self._output!r} (Contract); model outputs are {outputs}")

        self._runs = 0
        self._count_lock = threading.Lock()
        self._mark_lock = asyncio.Lock()

    @property
    def runs(self) -> int:
        """Number of Embedder runs since start-up."""
        with self._count_lock:
            return self._runs

    def run(self, tile: np.ndarray, bits: np.ndarray) -> np.ndarray:
        """One Embedder run: float32[1, 3, T, T] and float32[1, 64] -> float32[1, 3, T, T]."""
        t = self._tile_px
        if tile.shape != (1, 3, t, t) or tile.dtype != np.float32:
            raise EmbedderError(f"tile input must be float32[1, 3, {t}, {t}], got {tile.dtype}{list(tile.shape)}")
        if bits.shape != (1, self._message_bits) or bits.dtype != np.float32:
            raise EmbedderError(
                f"bits input must be float32[1, {self._message_bits}], got {bits.dtype}{list(bits.shape)}"
            )
        (out,) = self._session.run([self._output], {self._tile_input: tile, self._bits_input: bits})
        with self._count_lock:
            self._runs += 1
        return out

    def mark_sync(self, art: np.ndarray, bits: np.ndarray) -> np.ndarray:
        """Mark a whole artwork in the calling thread (one run per square)."""
        return mark_artwork(art, bits, self.run, self._tile_px)

    async def mark(self, art: np.ndarray, bits: np.ndarray) -> np.ndarray:
        """Mark one artwork under the process lock, with the runs in a worker thread."""
        async with self._mark_lock:
            return await anyio.to_thread.run_sync(self.mark_sync, art, bits)


def load_embedder(bundle_dir: Path, contract: Contract) -> Embedder:
    """Load ``<bundle_dir>/<models.embedder.file>``; run the model check before calling this."""
    return Embedder(make_session(Path(bundle_dir) / contract.embedder_file), contract)
