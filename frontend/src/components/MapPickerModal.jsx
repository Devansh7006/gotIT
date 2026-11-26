import React, { useEffect, useRef } from 'react';
import * as L from 'leaflet';
import { X, Check, MapPin } from 'lucide-react';

export default function MapPickerModal({ isOpen, onClose, onSelectLocation, zonesData }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const selectedMarkerRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !mapContainerRef.current || !zonesData?.campus_bounds) return;

    const { top_left, bottom_right } = zonesData.campus_bounds;
    const southWest = L.latLng(bottom_right.lat, top_left.lng);
    const northEast = L.latLng(top_left.lat, bottom_right.lng);
    const bounds = L.latLngBounds(southWest, northEast);

    const map = L.map(mapContainerRef.current, {
      center: [zonesData.campus_center.lat, zonesData.campus_center.lng],
      zoom: 17,
      minZoom: 16,
      maxZoom: 19,
      maxBounds: bounds,
      maxBoundsViscosity: 1.0,
    });

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Imagery © Esri',
        maxZoom: 19,
      }
    ).addTo(map);

    // Click handler to drop a pin
    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      if (selectedMarkerRef.current) {
        map.removeLayer(selectedMarkerRef.current);
      }

      // Find nearest zone name
      let nearestZone = 'GLA Campus';
      let minDist = Infinity;
      if (zonesData.zones) {
        zonesData.zones.forEach((z) => {
          if (!z || !z.lat || !z.lng) return;
          const d = Math.hypot(z.lat - lat, z.lng - lng);
          if (d < minDist) {
            minDist = d;
            nearestZone = z.name;
          }
        });
      }

      const pinIcon = L.divIcon({
        className: 'picker-pin',
        html: `<div style="
          width: 22px;
          height: 22px;
          border-radius: 50%;
          background: #283618;
          border: 3px solid #ffffff;
          box-shadow: 0 0 12px rgba(40,54,24,0.8);
        "></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });

      selectedMarkerRef.current = L.marker([lat, lng], { icon: pinIcon }).addTo(map);

      // Return selection after brief delay or on confirm
      onSelectLocation({ lat, lng, zoneName: nearestZone });
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [isOpen, zonesData]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-[#F7F4EE] rounded-3xl border border-[#3D4D29]/20 w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col">
        <div className="p-4 px-6 flex items-center justify-between border-b border-[#3D4D29]/15">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#283618]" />
            <h3 className="font-serif-heading text-lg font-bold text-[#283618]">
              Pick Precise Location on Campus
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full hover:bg-black/10 text-[#3D4D29] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative h-96 w-full">
          <div ref={mapContainerRef} className="w-full h-full" />
          <div className="absolute top-3 left-3 z-[400] glass-pill px-3 py-1.5 rounded-full text-xs font-mono font-bold text-[#283618] shadow-md">
            Tap anywhere on the satellite view to select a spot
          </div>
        </div>

        <div className="p-4 px-6 flex justify-end gap-2 border-t border-[#3D4D29]/15">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-[#283618] text-[#F7F4EE] text-xs font-bold uppercase tracking-wider font-mono hover:bg-[#3D4D29] transition-all"
          >
            Done Selecting
          </button>
        </div>
      </div>
    </div>
  );
}
