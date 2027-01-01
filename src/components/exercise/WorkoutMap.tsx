import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair } from 'lucide-react';
import { Language, RoutePoint } from '../../types/app';

interface WorkoutMapProps {
  points: RoutePoint[];
  currentPosition?: { lat: number; lng: number; accuracy?: number } | null;
  mode: 'live' | 'view';
  lang: Language;
  className?: string;
}

const DEFAULT_CENTER: [number, number] = [23.8103, 90.4125]; // Dhaka fallback until GPS fix arrives

export function WorkoutMap({
  points,
  currentPosition = null,
  mode,
  lang,
  className = 'h-[300px] sm:h-[340px] w-full',
}: WorkoutMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const startMarkerRef = useRef<L.CircleMarker | null>(null);
  const endMarkerRef = useRef<L.CircleMarker | null>(null);
  const liveMarkerRef = useRef<L.CircleMarker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const [followUser, setFollowUser] = useState(true);
  const followUserRef = useRef(true);
  const didFitViewRef = useRef(false);

  useEffect(() => {
    followUserRef.current = followUser;
  }, [followUser]);

  // Initialize Leaflet map with free OpenStreetMap tiles
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const initialCenter: [number, number] = currentPosition
      ? [currentPosition.lat, currentPosition.lng]
      : points.length > 0
        ? [points[0].lat, points[0].lng]
        : DEFAULT_CENTER;

    const map = L.map(el, {
      center: initialCenter,
      zoom: points.length > 0 || currentPosition ? 16 : 13,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);

    map.on('dragstart', () => {
      if (mode === 'live') setFollowUser(false);
    });

    polylineRef.current = L.polyline([], {
      color: '#18A66A',
      weight: 5,
      opacity: 0.92,
      lineJoin: 'round',
      lineCap: 'round',
    }).addTo(map);

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(el);
    window.setTimeout(() => map.invalidateSize(), 180);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      polylineRef.current = null;
      startMarkerRef.current = null;
      endMarkerRef.current = null;
      liveMarkerRef.current = null;
      accuracyCircleRef.current = null;
      didFitViewRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Update route polyline and markers whenever points or currentPosition update
  useEffect(() => {
    const map = mapRef.current;
    const polyline = polylineRef.current;
    if (!map || !polyline) return;

    const latLngs: [number, number][] = points.map((p) => [p.lat, p.lng]);
    polyline.setLatLngs(latLngs);

    // Start marker
    if (latLngs.length > 0) {
      if (!startMarkerRef.current) {
        startMarkerRef.current = L.circleMarker(latLngs[0], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2.5,
          fillColor: '#18A66A',
          fillOpacity: 1,
        }).addTo(map);
      } else {
        startMarkerRef.current.setLatLng(latLngs[0]);
      }
    }

    if (mode === 'view') {
      // Static finish marker in history view
      if (latLngs.length > 1) {
        const last = latLngs[latLngs.length - 1];
        if (!endMarkerRef.current) {
          endMarkerRef.current = L.circleMarker(last, {
            radius: 7,
            color: '#FFFFFF',
            weight: 2.5,
            fillColor: '#123B70',
            fillOpacity: 1,
          }).addTo(map);
        } else {
          endMarkerRef.current.setLatLng(last);
        }
      }

      if (latLngs.length > 0 && !didFitViewRef.current) {
        didFitViewRef.current = true;
        if (latLngs.length === 1) {
          map.setView(latLngs[0], 16);
        } else {
          map.fitBounds(L.latLngBounds(latLngs), { padding: [28, 28], maxZoom: 17 });
        }
      }
      return;
    }

    // Live mode marker + accuracy circle
    const livePos = currentPosition
      ? { lat: currentPosition.lat, lng: currentPosition.lng, accuracy: currentPosition.accuracy }
      : points.length > 0
        ? points[points.length - 1]
        : null;

    if (livePos) {
      const target: [number, number] = [livePos.lat, livePos.lng];

      if (!liveMarkerRef.current) {
        liveMarkerRef.current = L.circleMarker(target, {
          radius: 8,
          color: '#FFFFFF',
          weight: 3,
          fillColor: '#2468C9',
          fillOpacity: 1,
        }).addTo(map);
      } else {
        liveMarkerRef.current.setLatLng(target);
      }

      if (typeof livePos.accuracy === 'number' && livePos.accuracy > 0) {
        if (!accuracyCircleRef.current) {
          accuracyCircleRef.current = L.circle(target, {
            radius: livePos.accuracy,
            color: '#2468C9',
            weight: 1,
            fillColor: '#2468C9',
            fillOpacity: 0.12,
          }).addTo(map);
        } else {
          accuracyCircleRef.current.setLatLng(target);
          accuracyCircleRef.current.setRadius(livePos.accuracy);
        }
      }

      if (followUserRef.current) {
        const nextZoom = Math.max(map.getZoom(), 16);
        map.setView(target, nextZoom, { animate: true });
      }
    }
  }, [points, currentPosition, mode]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    setFollowUser(true);
    const livePos = currentPosition ?? (points.length > 0 ? points[points.length - 1] : null);
    if (livePos) {
      map.setView([livePos.lat, livePos.lng], Math.max(map.getZoom(), 16), { animate: true });
    }
  };

  return (
    <div className={`relative rounded-2xl overflow-hidden border border-[#E6EDF5] bg-[#EAF1FA] ${className}`}>
      <div ref={containerRef} className="w-full h-full z-0" />

      {mode === 'live' && !followUser && (
        <button
          type="button"
          onClick={handleRecenter}
          className="absolute top-3 right-3 z-[400] min-h-[38px] px-3 rounded-xl bg-white/95 hover:bg-white shadow-md border border-[#E6EDF5] text-[#123B70] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Crosshair className="w-4 h-4 text-[#2468C9]" strokeWidth={2.2} />
          <span>{lang === 'bn' ? 'আমাকে দেখান' : 'Re-center'}</span>
        </button>
      )}
    </div>
  );
}
