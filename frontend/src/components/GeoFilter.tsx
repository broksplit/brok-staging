import { useCallback, useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Circle, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

import { geoAutocomplete, geocodeCity } from '../services/api';

function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center);
  }, [map, center]);
  return null;
}

interface GeoFilterProps {
  latitude: number | null;
  longitude: number | null;
  onCoordinatesChange: (lat: number, lon: number) => void;
  maxDistanceKm: number | null;
  onMaxDistanceChange: (km: number | null) => void;
  onCityLabel?: (city: string) => void;
  compact?: boolean;
  mapOnly?: boolean;
}

export default function GeoFilter({
  latitude,
  longitude,
  onCoordinatesChange,
  maxDistanceKm,
  onMaxDistanceChange,
  onCityLabel,
  compact = false,
  mapOnly = false,
}: GeoFilterProps) {
  const [cityInput, setCityInput] = useState('');
  const [geocodeError, setGeocodeError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [suggestions, setSuggestions] = useState<
    { display_name: string; full_label: string; lat: number; lon: number }[]
  >([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const useMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeocodeError('Geolocalizzazione non supportata dal browser');
      return;
    }
    setLocating(true);
    setGeocodeError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onCoordinatesChange(pos.coords.latitude, pos.coords.longitude);
        setLocating(false);
        setCityInput('');
      },
      () => {
        setGeocodeError('Impossibile ottenere la posizione');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [onCoordinatesChange]);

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
    debounceRef.current = setTimeout(() => fetchSuggestions(cityInput), 400);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [cityInput, fetchSuggestions]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selectSuggestion = useCallback(
    (s: { display_name: string; lat: number; lon: number }) => {
      setCityInput(s.display_name);
      onCoordinatesChange(s.lat, s.lon);
      onCityLabel?.(s.display_name);
      setSuggestions([]);
      setShowSuggestions(false);
      setGeocodeError(null);
    },
    [onCoordinatesChange, onCityLabel]
  );

  const geocodeFromCity = useCallback(async () => {
    const city = cityInput.trim();
    if (!city) return;
    setGeocoding(true);
    setGeocodeError(null);
    try {
      const res = await geoAutocomplete(city, 1);
      if (res.length > 0) {
        selectSuggestion(res[0]);
      } else {
        const { latitude: lat, longitude: lon } = await geocodeCity(city);
        onCoordinatesChange(lat, lon);
        onCityLabel?.(city);
      }
    } catch (e) {
      setGeocodeError(e instanceof Error ? e.message : 'Città non trovata');
    } finally {
      setGeocoding(false);
    }
  }, [cityInput, onCoordinatesChange, onCityLabel, selectSuggestion]);

  if (mapOnly && latitude != null && longitude != null) {
    return (
      <MapContainer
        center={[latitude, longitude]}
        zoom={11}
        scrollWheelZoom={false}
        style={{ height: 180, width: '100%' }}
      >
        <MapUpdater center={[latitude, longitude]} />
        <TileLayer
          attribution='&copy; OpenStreetMap'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Circle
          center={[latitude, longitude]}
          radius={(maxDistanceKm ?? 50) * 1000}
          pathOptions={{ color: '#1B5E37', fillOpacity: 0.1, weight: 2 }}
        />
      </MapContainer>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div ref={containerRef} className="flex-1 relative">
          <input
            type="text"
            value={cityInput}
            onChange={(e) => {
              setCityInput(e.target.value);
              setGeocodeError(null);
            }}
            placeholder="Città (es. Milano)"
            className="glass-field w-full py-2 px-3 rounded-lg"
          />
          {showSuggestions && suggestions.length > 0 && (
            <ul
              className="absolute top-full left-0 right-0 mt-1 z-[9999] brok-popover overflow-hidden max-h-48 overflow-y-auto text-brok-inverse"
              role="listbox"
            >
              {suggestions.map((s, i) => (
                <li
                  key={`${s.display_name}-${i}`}
                  role="option"
                  tabIndex={0}
                  onClick={() => selectSuggestion(s)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') selectSuggestion(s);
                  }}
                  className="px-3 py-2 cursor-pointer hover:bg-brok/20 border-b border-white/5 last:border-0"
                >
                  {s.full_label || s.display_name}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={geocodeFromCity}
            disabled={geocoding || !cityInput.trim()}
            className="glass-btn px-4 py-2 text-brok-inverse rounded-lg font-medium hover:bg-brok hover:text-white hover:border-brok/40 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {geocoding ? '...' : 'Cerca'}
          </button>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="px-4 py-2 bg-brok text-white rounded-lg font-semibold hover:bg-brok-hover disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {locating ? '...' : 'GPS'}
          </button>
        </div>
      </div>
      {geocodeError && (
        <p className="text-sm text-red-400">{geocodeError}</p>
      )}

      {!compact && latitude != null && longitude != null && (
        <div className="rounded-xl overflow-hidden border border-white/10">
          <MapContainer
            center={[latitude, longitude]}
            zoom={11}
            scrollWheelZoom={false}
            style={{ height: 220, width: '100%' }}
          >
            <MapUpdater center={[latitude, longitude]} />
            <TileLayer
              attribution='&copy; OpenStreetMap'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <Circle
              center={[latitude, longitude]}
              radius={(maxDistanceKm ?? 50) * 1000}
              pathOptions={{ color: '#1B5E37', fillOpacity: 0.1, weight: 2 }}
            />
          </MapContainer>
        </div>
      )}

      {!compact && latitude != null && longitude != null && (
        <div>
          <label className="block text-sm font-medium text-brok-inverse mb-2">
            Distanza max: {maxDistanceKm ?? 'illimitata'} km
          </label>
          <input
            type="range"
            min={5}
            max={200}
            step={5}
            value={maxDistanceKm ?? 50}
            onChange={(e) => onMaxDistanceChange(parseInt(e.target.value, 10))}
            className="w-full accent-brok"
          />
          <button
            type="button"
            onClick={() => onMaxDistanceChange(null)}
            className="mt-1 text-xs font-medium text-brok hover:underline"
          >
            Nessun limite
          </button>
        </div>
      )}

      {!compact && latitude == null && longitude == null && (
        <p className="text-sm text-amber-400">
          Inserisci una città o usa GPS.
        </p>
      )}
    </div>
  );
}
