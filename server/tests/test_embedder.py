"""Embedder wrapper: Contract names, run counter, one label marked at a time (Requirements 6.8, 9.5).

These tests use a small stand-in session with the ONNX Runtime ``get_inputs``/``get_outputs``/``run``
interface, so they need no model file. The real model against the Tile_Fixtures is task 14.
"""
import asyncio
import threading
import time
from types import SimpleNamespace

import numpy as np
import pytest

from app.config import DEFAULT_BUNDLE_DIR
from app.contract import load_contract
from app.embedder import INTER_OP_THREADS, INTRA_OP_THREADS, Embedder, EmbedderError

CONTRACT = load_contract(DEFAULT_BUNDLE_DIR)


class StandInSession:
    """Returns the tile input unchanged; records how many runs overlap in time."""

    def __init__(self, inputs=None, outputs=None, delay=0.0):
        self._inputs = inputs or [CONTRACT.embedder_tile_input, CONTRACT.embedder_bits_input]
        self._outputs = outputs or [CONTRACT.embedder_output]
        self.delay = delay
        self.active = 0
        self.max_active = 0
        self.calls = []
        self.tiles = []
        self._lock = threading.Lock()

    def get_inputs(self):
        return [SimpleNamespace(name=n) for n in self._inputs]

    def get_outputs(self):
        return [SimpleNamespace(name=n) for n in self._outputs]

    def run(self, output_names, feeds):
        with self._lock:
            self.active += 1
            self.max_active = max(self.max_active, self.active)
        self.calls.append((list(output_names), sorted(feeds)))
        self.tiles.append(feeds[CONTRACT.embedder_tile_input])
        time.sleep(self.delay)
        with self._lock:
            self.active -= 1
        return [feeds[CONTRACT.embedder_tile_input].copy()]


def bits():
    return np.zeros((1, CONTRACT.message_bits), dtype=np.float32)


def art(w=538, h=806, seed=0):
    return np.random.default_rng(seed).integers(0, 256, (h, w, 3), dtype=np.uint8)


def test_thread_settings():
    assert (INTRA_OP_THREADS, INTER_OP_THREADS) == (2, 1)


def test_names_come_from_the_contract():
    session = StandInSession()
    emb = Embedder(session, CONTRACT)
    out = emb.mark_sync(art(), bits())
    assert out.shape == (806, 538, 3)
    assert session.calls[0] == (
        [CONTRACT.embedder_output],
        sorted([CONTRACT.embedder_tile_input, CONTRACT.embedder_bits_input]),
    )


@pytest.mark.parametrize(
    "inputs, outputs, missing",
    [
        (["tile", "other"], None, "bits_input"),
        (["other", "bits"], None, "tile_input"),
        (None, ["other"], "output"),
    ],
)
def test_name_mismatch_raises(inputs, outputs, missing):
    with pytest.raises(EmbedderError, match=repr(getattr(CONTRACT, f"embedder_{missing}"))):
        Embedder(StandInSession(inputs=inputs, outputs=outputs), CONTRACT)


def test_run_counter_counts_one_run_per_square():
    emb = Embedder(StandInSession(), CONTRACT)
    assert emb.runs == 0
    emb.mark_sync(art(), bits())
    assert emb.runs == 6
    emb.mark_sync(art(384, 384), bits())
    assert emb.runs == 7


def test_wrong_input_shape_raises():
    emb = Embedder(StandInSession(), CONTRACT)
    with pytest.raises(EmbedderError, match="bits input"):
        emb.run(np.zeros((1, 3, 384, 384), np.float32), np.zeros((1, 63), np.float32))
    assert emb.runs == 0


def test_labels_are_marked_one_at_a_time_in_arrival_order():
    session = StandInSession(delay=0.005)
    emb = Embedder(session, CONTRACT)
    arts = [np.full((806, 538, 3), 10 * (i + 1), dtype=np.uint8) for i in range(3)]
    finished = []

    async def one(i):
        out = await emb.mark(arts[i], bits())
        finished.append(i)
        return out

    async def main():
        loop_ticks = 0

        async def ticker():
            nonlocal loop_ticks
            while len(finished) < 3:
                loop_ticks += 1
                await asyncio.sleep(0.001)

        tick = asyncio.create_task(ticker())
        outs = await asyncio.gather(*(one(i) for i in range(3)))
        await tick
        return outs, loop_ticks

    outs, loop_ticks = asyncio.run(main())
    assert session.max_active == 1
    assert finished == [0, 1, 2]
    # the 6 runs of one label are not interleaved with another label's runs
    labels = [round(float(t[0, 0, 0, 0]) * 255 / 10) - 1 for t in session.tiles]
    assert labels == [0] * 6 + [1] * 6 + [2] * 6
    assert emb.runs == 18
    assert loop_ticks > 0  # the event loop kept running while the runs were in the worker thread
    for a, o in zip(arts, outs):
        assert np.array_equal(a, o)
