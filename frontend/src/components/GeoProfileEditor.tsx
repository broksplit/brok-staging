import { useCallback, useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Circle, Marker, useMap } from 'react-leaflet';
import type { LatLngExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';

import { geoAutocomplete, geoReverse, updateMyProfile } from '../services/api';

export interface GeoData {
  city: string;
  latitude: number;
  longitude: number;
  search_radius_km: number;
}

interface GeoProfileEditorProps {
  initialCity?: string | null;
  initialLat?: number | null;
  initialLon?: number | null;
  initialRadius?: number | null;
  onSave?: (data: GeoData) => void;
}

const ITALY_CENTER: LatLngExpression = [41.9, 12.5];
const DEFAULT_RADIUS = 50;
const RADIUS_MIN = 5;
const RADIUS_MAX = 200;
const RADIUS_STEP = 5;
const RADIUS_SHORTCUTS = [10, 30, 50, 100];

function getZoomForRadius(km: number): number {
  if (km < 20) return 12;
  if (km <= 50) return 10;
  if (km <= 100) return 9;
  return 8;
}

function MapUpdater({
  center,
  zoom,
  radiusKm,
}: {
  center: LatLngExpression;
  zoom: number;
  radiusKm: number;
}) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom);
  }, [map, center, zoom, radiusKm]);
  return null;
}

export default function GeoProfileEditor({
  initialCity = '',
  initialLat = null,
  initialLon = null,
  initialRadius = DEFAULT_RADIUS,
  onSave,
}: GeoProfileEditorProps) {
  const [city, setCity] = useState(initialCity || '');
  const [lat, setLat] = useState<number | null>(initialLat ?? null);
  const [lon, setLon] = useState<number | null>(initialLon ?? null);
  const [radiusKm, setRadiusKm] = useState(initialRadius ?? DEFAULT_RADIUS);

  const [suggestions, setSuggestions] = useState<
    { display_name: string; full_label: string; lat: number; lon: number }[]
  >([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const center: LatLngExpression =
    lat != null && lon != null ? [lat, lon] : ITALY_CENTER;
  const zoom = lat != null && lon != null ? getZoomForRadius(radiusKm) : 5;
  const hasPosition = lat != null && lon != null;

  const fetchSuggestions = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    try {
      const res = await geoAutocomplete(trimmed, 5);
      setSuggestions(res);
      setShowSuggestions(true);
    } catch {
      setSuggestions([]);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(city), 500);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [city, fetchSuggestions]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selectSuggestion = (s: { display_name: string; lat: number; lon: number }) => {
    setCity(s.display_name);
    setLat(s.lat);
    setLon(s.lon);
    setSuggestions([]);
    setShowSuggestions(false);
  };

  const handleGeocodeFromInput = useCallback(async () => {
    const trimmed = city.trim();
    if (!trimmed) return;
    setGeocoding(true);
    setGpsError(null);
    try {
      const res = await geoAutocomplete(trimmed, 1);
      if (res.length > 0) {
        selectSuggestion(res[0]);
      }
    } finally {
      setGeocoding(false);
    }
  }, [city]);

  const handleUseGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('GPS non disponibile, inserisci la città manualmente');
      return;
    }
    setGeocoding(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = pos.coords.latitude;
        const longitude = pos.coords.longitude;
        try {
          const res = await geoReverse(latitude, longitude);
          setCity(res.city);
          setLat(res.lat);
          setLon(res.lon);
        } catch {
          setLat(latitude);
          setLon(longitude);
          setCity('Posizione rilevata');
        } finally {
          setGeocoding(false);
        }
      },
      () => {
        setGpsError('GPS non disponibile, inserisci la città manualmente');
        setGeocoding(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  const handleSave = async () => {
    if (lat == null || lon == null) {
      setSaveError('Inserisci una città o usa il GPS prima di salvare');
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(false);
    try {
      const data: GeoData = {
        city: city.trim() || 'Posizione rilevata',
        latitude: lat,
        longitude: lon,
        search_radius_km: radiusKm,
      };
      await updateMyProfile({
        city: data.city,
        latitude: data.latitude,
        longitude: data.longitude,
        search_radius_km: data.search_radius_km,
      });
      onSave?.(data);
      setSaveSuccess(true);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Errore nel salvataggio');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div ref={containerRef} className="relative">
        <label className="block text-sm font-medium text-brok-inverse mb-1">Città</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setGpsError(null);
            }}
            onKeyDown={(e) => e.key === 'Enter' && handleGeocodeFromInput()}
            placeholder="Es. Roma, Milano, Napoli..."
            className="glass-field flex-1 py-2 rounded-lg"
          />
          <button
            type="button"
            onClick={handleUseGps}
            disabled={geocoding}
            className="px-4 py-2 bg-brok text-white rounded-lg font-medium hover:bg-brok-hover disabled:opacity-50 flex items-center gap-1"
            title="Usa la mia posizione"
          >
            📍 Usa GPS
          </button>
        </div>
        {showSuggestions && suggestions.length > 0 && (
          <ul className="absolute z-[9999] mt-1 w-full brok-popover max-h-48 overflow-auto">
            {suggestions.map((s, i) => (
              <li key={`${s.lat}-${s.lon}-${i}`}>
                <button
                  type="button"
                  onClick={() => selectSuggestion(s)}
                  className="w-full text-left px-4 py-2 hover:bg-white/10 text-brok-inverse text-sm"
                >
                  {s.full_label}
                </button>
              </li>
            ))}
          </ul>
        )}
        {gpsError && (
          <p className="mt-1 text-sm text-red-400">{gpsError}</p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-brok-inverse mb-2">
          Raggio di copertura: {radiusKm} km
        </label>
        <input
          type="range"
          min={RADIUS_MIN}
          max={RADIUS_MAX}
          step={RADIUS_STEP}
          value={radiusKm}
          onChange={(e) => setRadiusKm(parseInt(e.target.value, 10))}
          className="w-full"
        />
        <div className="flex flex-wrap gap-2 mt-2">
          {RADIUS_SHORTCUTS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRadiusKm(r)}
              className={`px-2 py-1 rounded text-sm ${
                radiusKm === r
                  ? 'bg-brok text-white'
                  : 'bg-white/10 text-brok-inverse hover:bg-white/20'
              }`}
            >
              {r} km
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl overflow-hidden border border-white/10">
        <MapContainer
          center={center}
          zoom={zoom}
          scrollWheelZoom={false}
          style={{ height: 200, width: '100%' }}
        >
          <MapUpdater center={center} zoom={zoom} radiusKm={radiusKm} />
          <TileLayer
            attribution='&copy; OpenStreetMap'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {hasPosition && (
            <>
              <Marker position={center} />
              <Circle
                center={center}
                radius={radiusKm * 1000}
                pathOptions={{ color: '#1B5E37', fillOpacity: 0.15, weight: 2 }}
              />
            </>
          )}
        </MapContainer>
      </div>

      {hasPosition && city && (
        <p className="text-sm text-brok-muted">
          📌 Verrai trovato dai chief che cercano professionisti entro {radiusKm} km da {city}.
        </p>
      )}

      {saveError && (
        <p className="text-sm text-red-400">{saveError}</p>
      )}
      {saveSuccess && (
        <p className="text-sm text-brok">Posizione salvata correttamente.</p>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={saving || lat == null || lon == null}
        className="px-4 py-2 bg-brok text-white rounded-lg font-medium hover:bg-brok-hover disabled:opacity-50"
      >
        {saving ? 'Salvataggio...' : 'Salva posizione'}
      </button>
    </div>
  );
}
