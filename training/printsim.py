"""What print and a phone's own processing do to the picture, for simulate.py.

Design: docs/superpowers/specs/2026-11-30-print-step-design.md. Two steps, both
off unless ``simulation.effects.print`` / ``simulation.effects.phone`` are set:

* the print step (``print_surface``), on the surface before the camera: a tone
  and colour map (``tone_draws``, ``apply_tone``), then grain that belongs to
  the paper (``print_grain``);
* the phone step (``phone_draws``, ``phone_process``), on a camera frame
  between sensor noise and JPEG: sharpening of brightness, smoothing of colour.

Every range in the config is its value at strength 1 and scales with
``strength``; at strength 0 each step returns its input unchanged. Everything
is differentiable with respect to the picture.
"""

from __future__ import annotations

import math
from typing import NamedTuple

import torch

_LUMA = (0.299, 0.587, 0.114)


# -- print: tone and colour ---------------------------------------------------


class ToneDraws(NamedTuple):
    mix: torch.Tensor    # (B,3,3): output channel = row . input channels; every row sums to 1, so greys stay grey
    slope: torch.Tensor  # (B,1,1,1): slope of the tone curve at the light end, in (0, 1]
    white: torch.Tensor  # (B,1,1,1): paper white
    black: torch.Tensor  # (B,1,1,1): darkest print


def tone_draws(batch: int, p: dict, strength: float, device, dtype) -> ToneDraws:
    """The random part of the tone map. ``p`` is ``simulation.print``. Draw order: desaturation, mixing, slope, white, black."""
    t = p["tone"]

    def uniform(*shape: int) -> torch.Tensor:
        return torch.rand(batch, *shape, device=device, dtype=dtype)

    desaturation = uniform(1, 1) * t["desaturation"] * strength
    extra = (uniform(3, 3) * 2 - 1) * t["mix"] * strength
    extra = extra - extra.mean(dim=2, keepdim=True)
    eye = torch.eye(3, device=device, dtype=dtype)
    to_grey = torch.tensor(_LUMA, device=device, dtype=dtype).expand(3, 3)
    mix = (1.0 - desaturation) * eye + desaturation * to_grey + extra
    slope = 1.0 - uniform(1, 1, 1) * (1.0 - t["highlight_slope"]) * strength
    white = 1.0 - uniform(1, 1, 1) * (1.0 - t["paper_white"]) * strength
    black = uniform(1, 1, 1) * t["black"] * strength
    return ToneDraws(mix, slope, white, black)


def apply_tone(x: torch.Tensor, draws: ToneDraws) -> torch.Tensor:
    """Mix the channels, bend the light end, and fit the result between the print's black and its paper white.

    The curve is 1 - (slope * u + (1 - slope) * u^2) with u = 1 - m, written so
    that slope 1 gives m back exactly: m + (1 - slope) * (1 - m) * m. It is
    monotone, and its slope at white is ``slope``.
    """
    mixed = torch.einsum("bij,bjhw->bihw", draws.mix, x).clamp(0.0, 1.0)
    curve = mixed + (1.0 - draws.slope) * (1.0 - mixed) * mixed
    return draws.black + (draws.white - draws.black) * curve


# -- print: grain ---------------------------------------------------------------


def print_grain(x: torch.Tensor, g: dict, strength: float) -> torch.Tensor:
    """Add the paper's grain to a surface (B,3,H,W). ``g`` is ``simulation.print.grain``. No clamp.

    The grain is drawn here, once for the whole surface, so it does not repeat
    from tile to tile and every frame of a scan sees the same grain. It is
    white noise (one brightness plane plus a smaller coloured part) passed
    through a band: a Gaussian of width ``fine`` minus a Gaussian ``ratio``
    times wider, which leaves blobs a few pixels across. More ink, more grain:
    ink is 1 minus the lowest of the three channels.

    Draw order: the brightness noise, the coloured noise, fine, ratio, amount.
    """
    if not strength > 0:
        return x
    b, _, h, w = x.shape
    device, dtype = x.device, x.dtype
    noise = torch.randn(b, 1, h, w, device=device, dtype=dtype) + g["chroma"] * torch.randn(b, 3, h, w, device=device, dtype=dtype)
    low, high = g["fine_px"]
    fine = low * (high / low) ** torch.rand(b, device=device, dtype=dtype)
    low, high = g["coarse_ratio"]
    coarse = fine * (low + (high - low) * torch.rand(b, device=device, dtype=dtype))
    amount = torch.rand(b, device=device, dtype=dtype) * g["sigma"] * strength

    fy = torch.fft.fftfreq(h, device=device, dtype=dtype).view(1, 1, h, 1)
    fx = torch.fft.rfftfreq(w, device=device, dtype=dtype).view(1, 1, 1, w // 2 + 1)
    reach = -2.0 * math.pi**2 * (fx**2 + fy**2)   # a Gaussian of width s has the transfer exp(reach * s^2)
    band = torch.exp(reach * fine.view(b, 1, 1, 1) ** 2) - torch.exp(reach * coarse.view(b, 1, 1, 1) ** 2)
    noise = torch.fft.irfft2(torch.fft.rfft2(noise) * band, s=(h, w))
    noise = noise / noise.std(dim=(1, 2, 3), keepdim=True).clamp_min(1e-12)
    ink = 1.0 - x.amin(dim=1, keepdim=True)
    return x + amount.view(b, 1, 1, 1) * (1.0 + g["ink"] * ink) / (1.0 + g["ink"]) * noise


def print_surface(x: torch.Tensor, p: dict, strength: float) -> torch.Tensor:
    """The print step: tone and colour, then grain, kept within 0 to 1. ``p`` is ``simulation.print``."""
    if not strength > 0:
        return x
    toned = apply_tone(x, tone_draws(x.shape[0], p, strength, x.device, x.dtype))
    return print_grain(toned, p["grain"], strength).clamp(0.0, 1.0)
