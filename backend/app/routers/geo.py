"""Router geocoding: autocomplete città e reverse geocoding."""

from __future__ import annotations

from fastapi import APIRouter, Query
import httpx

from app.services.geocoding_service import _wait_for_rate_limit

router = APIRouter()

NOMINATIM_BASE = "https://nominatim.openstreetmap.org"
USER_AGENT = "brok-app/1.0 (geocoding for professional profile)"


@router.get("/autocomplete")
async def autocomplete_city(
    q: str = Query(..., min_length=1),
    limit: int = Query(default=5, ge=1, le=10),
):
    """Suggerisce città italiane usando Nominatim."""
    await _wait_for_rate_limit()

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(
                f"{NOMINATIM_BASE}/search",
                params={
                    "q": q.strip(),
                    "format": "json",
                    "countrycodes": "it",
                    "limit": limit,
                    "addressdetails": 1,
                    "featuretype": "city,town,village",
                },
                headers={"User-Agent": USER_AGENT},
            )
        if resp.status_code != 200:
            return []

        results = resp.json()
        out = []
        for r in results:
            addr = r.get("address") or {}
            display_name = (
                addr.get("city")
                or addr.get("town")
                or addr.get("village")
                or (r.get("display_name", "").split(",")[0] if r.get("display_name") else "N/D")
            )
            lat_raw = r.get("lat")
            lon_raw = r.get("lon")
            if lat_raw is None or lon_raw is None:
                continue
            out.append(
                {
                    "display_name": display_name,
                    "full_label": r.get("display_name", display_name),
                    "lat": float(lat_raw),
                    "lon": float(lon_raw),
                }
            )
        return out
    except (httpx.HTTPError, ValueError, TypeError, KeyError):
        return []


@router.get("/reverse")
async def reverse_geocode(
    lat: float = Query(...),
    lon: float = Query(...),
):
    """Ottiene il nome della città da coordinate (per GPS)."""
    await _wait_for_rate_limit()

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.get(
                f"{NOMINATIM_BASE}/reverse",
                params={"lat": lat, "lon": lon, "format": "json"},
                headers={"User-Agent": USER_AGENT},
            )
        if resp.status_code != 200:
            return {"city": "Posizione rilevata", "lat": lat, "lon": lon}

        data = resp.json()
        addr = data.get("address") or {}
        city = (
            addr.get("city")
            or addr.get("town")
            or addr.get("village")
            or addr.get("municipality")
            or "Posizione rilevata"
        )
        return {"city": city, "lat": lat, "lon": lon}
    except (httpx.HTTPError, ValueError, TypeError, KeyError):
        return {"city": "Posizione rilevata", "lat": lat, "lon": lon}
