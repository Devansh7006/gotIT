import React, { useEffect, useRef, useState } from 'react';
import * as L from 'leaflet';
import * as THREE from 'three';
import { MapPin, Navigation, Eye, Globe, Layers, Flame, Compass } from 'lucide-react';

export default function CampusMap({ zonesData, points, hotspots, onSelectReport }) {
  const mapContainerRef = useRef(null);
  const radarContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const labelsLayerRef = useRef(null);
  const baseLayersRef = useRef({});

  const [activeLayer, setActiveLayer] = useState('esri'); // 'esri' | 'osm'
  const [viewMode, setViewMode] = useState('map'); // 'map' | 'radar'
  const [categoryFilter, setCategoryFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  // 1. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || !zonesData?.campus_bounds) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
    }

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
      zoomControl: false,
    });

    // Custom Zoom Control top-right
    L.control.zoom({ position: 'topright' }).addTo(map);

    // Esri World Imagery Satellite Tiles
    const esriLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Imagery © Esri',
        maxZoom: 19,
      }
    );

    // OpenStreetMap fallback
    const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    });

    baseLayersRef.current = { esri: esriLayer, osm: osmLayer };
    esriLayer.addTo(map);

    // Campus Outline Polygon
    const campusOutline = [
      [top_left.lat, top_left.lng],
      [top_left.lat, bottom_right.lng],
      [bottom_right.lat, bottom_right.lng],
      [bottom_right.lat, top_left.lng],
    ];
    L.polygon(campusOutline, {
      color: '#606C38',
      weight: 2,
      dashArray: '5, 8',
      fillColor: '#283618',
      fillOpacity: 0.05,
    }).addTo(map);

    // Markers and Labels layers
    const markersLayer = L.layerGroup().addTo(map);
    const labelsLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;
    labelsLayerRef.current = labelsLayer;

    // Permanent Zone Labels
    if (zonesData.zones) {
      zonesData.zones.forEach((zone) => {
        if (!zone || !zone.lat || !zone.lng) return;
        const zoneIcon = L.divIcon({
          className: 'zone-label-pill',
          html: `<div style="
            background: rgba(247, 244, 238, 0.88);
            border: 1px solid rgba(40, 54, 24, 0.35);
            padding: 2px 7px;
            border-radius: 9999px;
            font-size: 10px;
            font-weight: 700;
            color: #283618;
            font-family: 'Space Mono', monospace;
            white-space: nowrap;
            box-shadow: 0 2px 6px rgba(0,0,0,0.25);
            pointer-events: none;
            transform: translate(-50%, -50%);
          ">${zone.name}</div>`,
          iconSize: [0, 0],
        });
        L.marker([zone.lat, zone.lng], { icon: zoneIcon, interactive: false }).addTo(labelsLayer);
      });
    }

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [zonesData]);

  // 2. Toggle Satellite / OSM
  const handleToggleLayer = (layerName) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (activeLayer === layerName) return;

    if (activeLayer && baseLayersRef.current[activeLayer]) {
      map.removeLayer(baseLayersRef.current[activeLayer]);
    }
    if (baseLayersRef.current[layerName]) {
      baseLayersRef.current[layerName].addTo(map);
    }
    setActiveLayer(layerName);
  };

  // 3. Render Points & Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    const filtered = points.filter((p) => {
      if (typeFilter && p.type !== typeFilter) return false;
      if (categoryFilter && p.category_norm !== categoryFilter) return false;
      return true;
    });

    filtered.forEach((item) => {
      if (!item.lat || !item.lng) return;

      const isLost = item.type === 'lost';
      const color = isLost ? '#ef4444' : '#10b981';

      const pinIcon = L.divIcon({
        className: 'custom-pin-marker',
        html: `
          <div style="
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: ${color};
            border: 2.5px solid #ffffff;
            box-shadow: 0 0 10px ${color}, 0 2px 6px rgba(0,0,0,0.4);
            cursor: pointer;
            transition: transform 0.2s ease;
          " onmouseover="this.style.transform='scale(1.4)'" onmouseout="this.style.transform='scale(1.0)'"></div>
        `,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const marker = L.marker([item.lat, item.lng], { icon: pinIcon }).addTo(markersLayer);

      // Tooltip (Hover Sticky)
      marker.bindTooltip(
        `<strong>[${item.type.toUpperCase()}] ${item.category_raw}</strong><br/>
         <span style="font-size:11px;">${item.zone_name || 'Campus Zone'} · ${item.person_name}</span>`,
        { direction: 'top', offset: [0, -8] }
      );

      // Popup (Click on Phone / Desktop)
      const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${item.lat},${item.lng}&travelmode=walking`;
      const popupContent = `
        <div style="font-family:'Plus Jakarta Sans',sans-serif; color:#283618; min-width:210px; padding:4px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; border-bottom:1px solid rgba(40,54,24,0.15); padding-bottom:4px;">
            <span style="font-size:10px; font-weight:700; font-family:'Space Mono',monospace; color:${isLost ? '#c92a2a' : '#2b8a3e'};">
              [ ${item.type.toUpperCase()} ITEM ]
            </span>
            <span style="font-size:9px; font-mono; color:#606C38;">#${item.id}</span>
          </div>
          <h4 style="font-size:14px; font-weight:700; margin:0 0 4px 0;">${item.category_raw}</h4>
          <p style="font-size:11px; color:#556B2F; margin:0 0 6px 0; line-height:1.3;">"${item.description_raw}"</p>
          <div style="font-size:10px; color:#3D4D29; margin-bottom:8px;">
            📍 <strong>${item.zone_name || 'GLA Campus'}</strong><br/>
            👤 <strong>${item.person_name}</strong> · 🕒 ${item.event_time?.slice(0, 16) || 'Recent'}
          </div>
          <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" style="
            display:inline-flex; align-items:center; gap:4px;
            background:#283618; color:#F7F4EE; padding:4px 10px;
            border-radius:9999px; font-size:10px; font-weight:700;
            text-decoration:none; text-transform:uppercase; letter-spacing:0.04em;
          ">
            Open in Google Maps ↗
          </a>
        </div>
      `;
      marker.bindPopup(popupContent);
    });
  }, [points, typeFilter, categoryFilter]);

  // 4. Fly To Zone
  const handleFlyTo = (lat, lng) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.flyTo([lat, lng], 18, { duration: 1.2 });
  };

  // 5. Three.js 3D Radar Setup
  useEffect(() => {
    if (viewMode !== 'radar' || !radarContainerRef.current) return;

    const container = radarContainerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight || 450;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b2410);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 15, 25);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Glowing Grid Rings
    const gridHelper = new THREE.PolarGridHelper(14, 16, 0x606c38, 0x3d4d29);
    scene.add(gridHelper);

    // Rotating Radar Beam
    const beamGeo = new THREE.RingGeometry(0.1, 14, 32, 1, 0, Math.PI / 3);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x879853,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.x = -Math.PI / 2;
    scene.add(beam);

    // Campus Report Dots
    const pointsGroup = new THREE.Group();
    points.slice(0, 40).forEach((p, idx) => {
      const angle = (idx / 40) * Math.PI * 2 + Math.random() * 0.2;
      const radius = 2 + Math.random() * 11;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      const sphereGeo = new THREE.SphereGeometry(0.28, 12, 12);
      const sphereMat = new THREE.MeshBasicMaterial({
        color: p.type === 'lost' ? 0xef4444 : 0x10b981,
      });
      const sphere = new THREE.Mesh(sphereGeo, sphereMat);
      sphere.position.set(x, 0.2, z);
      pointsGroup.add(sphere);
    });
    scene.add(pointsGroup);

    let reqId;
    const animate = () => {
      reqId = requestAnimationFrame(animate);
      beam.rotation.z -= 0.02;
      pointsGroup.rotation.y += 0.002;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(reqId);
      renderer.dispose();
      container.innerHTML = '';
    };
  }, [viewMode, points]);

  return (
    <section className="max-w-6xl mx-auto px-4 mb-16">
      
      {/* Map Control Bar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAE3D2] text-[#283618] text-[11px] font-mono font-bold uppercase tracking-wider mb-1">
            <Compass className="w-3.5 h-3.5 text-[#606C38]" />
            <span>Interactive Campus Telemetry</span>
          </div>
          <h2 className="font-serif-heading text-2xl sm:text-3xl font-bold text-[#283618]">
            GLA Campus Satellite Map
          </h2>
        </div>

        {/* Filters and View Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Layer Selector */}
          <div className="glass-pill p-1 rounded-full flex items-center gap-1 text-xs font-semibold">
            <button
              onClick={() => handleToggleLayer('esri')}
              className={`px-3 py-1 rounded-full transition-all ${
                activeLayer === 'esri' ? 'bg-[#283618] text-[#F7F4EE]' : 'text-[#3D4D29] hover:bg-white/60'
              }`}
            >
              Satellite (Esri)
            </button>
            <button
              onClick={() => handleToggleLayer('osm')}
              className={`px-3 py-1 rounded-full transition-all ${
                activeLayer === 'osm' ? 'bg-[#283618] text-[#F7F4EE]' : 'text-[#3D4D29] hover:bg-white/60'
              }`}
            >
              OSM Streets
            </button>
          </div>

          {/* 2D / 3D Toggle */}
          <button
            onClick={() => setViewMode(viewMode === 'map' ? 'radar' : 'map')}
            className="glass-pill px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 text-[#283618] hover:bg-white/90 transition-all"
          >
            <Globe className="w-3.5 h-3.5 text-[#606C38]" />
            <span>{viewMode === 'map' ? '3D Radar View' : '2D Satellite Map'}</span>
          </button>
        </div>
      </div>

      {/* Map Display & Hotspots Container */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        
        {/* Main Map Viewport */}
        <div className="lg:col-span-3 rounded-3xl overflow-hidden glass-card shadow-lg border border-[#3D4D29]/20 relative h-[480px]">
          {viewMode === 'map' ? (
            <div ref={mapContainerRef} className="w-full h-full" />
          ) : (
            <div ref={radarContainerRef} className="w-full h-full bg-[#1b2410] relative flex items-center justify-center" />
          )}

          {/* Map Overlay Badge */}
          <div className="absolute bottom-4 left-4 z-[400] glass-pill px-3 py-1.5 rounded-full text-[10px] font-mono font-bold flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 shadow-xs"></span>
              <span>Lost Reports</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-xs"></span>
              <span>Found Reports</span>
            </div>
          </div>

          {/* Locate Center Button */}
          <button
            onClick={() => {
              if (mapInstanceRef.current && zonesData?.campus_center) {
                mapInstanceRef.current.flyTo(
                  [zonesData.campus_center.lat, zonesData.campus_center.lng],
                  17
                );
              }
            }}
            className="absolute bottom-4 right-4 z-[400] glass-pill p-2 rounded-full hover:bg-white/95 text-[#283618] shadow-md transition-all"
            title="Reset Campus Center"
          >
            <Navigation className="w-4 h-4 text-[#283618]" />
          </button>
        </div>

        {/* Hotspots & Insights Panel */}
        <div className="glass-card p-5 rounded-3xl border border-[#3D4D29]/20 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold font-mono text-[#283618] uppercase tracking-wider mb-4 pb-2 border-b border-[#3D4D29]/15">
              <Flame className="w-4 h-4 text-amber-600" />
              <span>Campus Hotspots</span>
            </div>

            {/* Top Categories */}
            <div className="mb-5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#606C38] mb-2 font-mono">
                Most Lost Categories
              </h4>
              <div className="space-y-1.5">
                {hotspots?.top_categories?.slice(0, 3).map((cat, i) => (
                  <div key={i} className="flex items-center justify-between text-xs p-2 rounded-xl bg-white/60 border border-[#3D4D29]/10">
                    <span className="font-semibold text-[#283618] capitalize">
                      {cat.category?.replace('_', ' ')}
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#EAE3D2] text-[#3D4D29] font-bold">
                      {cat.count} items
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Hotspot Zones with Click-to-fly */}
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#606C38] mb-2 font-mono">
                Top Loss Locations
              </h4>
              <div className="space-y-1.5">
                {hotspots?.top_zones?.slice(0, 3).map((zone, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      const zoneMatch = zonesData?.zones?.find((z) => z.id === zone.zone_id);
                      if (zoneMatch && zoneMatch.lat && zoneMatch.lng) handleFlyTo(zoneMatch.lat, zoneMatch.lng);
                    }}
                    className="w-full flex items-center justify-between text-xs p-2 rounded-xl bg-white/60 hover:bg-white border border-[#3D4D29]/10 transition-colors text-left group"
                  >
                    <span className="font-semibold text-[#283618] group-hover:text-[#606C38] transition-colors truncate">
                      📍 {zone.name}
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#EAE3D2] text-[#3D4D29] font-bold flex-shrink-0">
                      {zone.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="text-[10px] text-[#556B2F] mt-4 pt-3 border-t border-[#3D4D29]/10 leading-tight">
            💡 Tap any hotspot zone above to fly the satellite camera directly to that campus sector.
          </p>
        </div>

      </div>

    </section>
  );
}
