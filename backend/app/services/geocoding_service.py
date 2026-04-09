"""Geocoding via Nominatim (OpenStreetMap) con rate limit.

Obiettivo: convertire citta' -> lat/lng per filtri geografici (Haversine).
"""

from __future__ import annotations

import asyncio
import time
from typing import Tuple

import httpx


_rate_limit_lock = asyncio.Lock()
_last_request_ts: float = 0.0
_min_interval_s = 1.0  # Nominatim: 1 req/sec (max)


async def _wait_for_rate_limit() -> None:
    global _last_request_ts
    async with _rate_limit_lock:
        now = time.monotonic()
        elapsed = now - _last_request_ts
        if elapsed < _min_interval_s:
            await asyncio.sleep(_min_interval_s - elapsed)
        _last_request_ts = time.monotonic()


async def geocode_city(city: str, country: str = "IT") -> Tuple[float, float] | None:
    """Geocodifica una citta' tramite Nominatim.

    Ritorna (lat, lon) oppure None se non trova risultati o in caso di errore.
    """

    city_clean = (city or "").strip()
    country_clean = (country or "IT").strip()
    if not city_clean:
        return None

    await _wait_for_rate_limit()

    url = "https://nominatim.openstreetmap.org/search"
    params = {
        "q": f"{city_clean}, {country_clean}",
        "format": "json",
        "limit": 1,
        "countrycodes": country_clean.lower(),
    }
    headers = {
        # User-Agent richiesto da Nominatim per identificare il chiamante.
        "User-Agent": "brok-app/1.0 (geocoding for professional search)",
        "Accept-Language": "it",
    }

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code != 200:
                return None
            data = resp.json()
            if not data:
                return None

            lat_raw = data[0].get("lat")
            lon_raw = data[0].get("lon")
            if lat_raw is None or lon_raw is None:
                return None

            return float(lat_raw), float(lon_raw)
    except (httpx.HTTPError, ValueError, TypeError):
        return None

