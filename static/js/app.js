// GLA University Lost & Found — Client Application
// Full state machine, campus-locked Leaflet map, matching integration & OTP handover

const AppState = {
  user: null,
  activeTab: 'map',
  zones: [],
  campusCenter: { lat: 27.6042, lng: 77.5968 },
  campusBounds: null,
  map: null,
  markersLayer: null,
  zonesLayer: null,
  pickerMap: null,
  pickerMarker: null,
  pickerCallback: null,
  notifications: [],
  unreadCount: 0,
  activeClaim: null,
  chatTimer: null,
  notifTimer: null,
  myLostReports: [],
  myFoundReports: [],
  completedTransactions: []
};

// ─── Utilities ─────────────────────────────────────────────────────────────

function toast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const t = document.createElement('div');
  const bg = type === 'error' ? 'bg-red-900/90 text-white border-red-500' :
             type === 'success' ? 'bg-[#283618] text-[#F7F4EE] border-[#86efac]' :
             'bg-[#3D4D29] text-[#F7F4EE] border-[#CCD5AE]';
  t.className = `px-4 py-2.5 rounded-xl border shadow-xl text-xs font-medium flex items-center gap-2 transform transition-all duration-300 translate-y-2 opacity-0 ${bg}`;
  t.innerHTML = `<span>${type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ'}</span> <span>${msg}</span>`;
  container.appendChild(t);
  setTimeout(() => {
    t.classList.remove('translate-y-2', 'opacity-0');
  }, 10);
  setTimeout(() => {
    t.classList.add('translate-y-2', 'opacity-0');
    setTimeout(() => t.remove(), 350);
  }, 3500);
}

async function api(path, options = {}) {
  options.headers = options.headers || {};
  if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }
  options.credentials = 'same-origin';
  const res = await fetch(path, options);
  if (!res.ok) {
    let err = 'An error occurred';
    try {
      const j = await res.json();
      err = j.detail || j.message || err;
    } catch (_) {}
    throw new Error(err);
  }
  return res.json();
}

// ─── Auth ──────────────────────────────────────────────────────────────────

async function checkAuth() {
  try {
    const user = await api('/auth/me');
    AppState.user = user;
    onUserLoggedIn();
  } catch (_) {
    AppState.user = null;
    showAuthModal();
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('loginUsername').value.trim();
  const pin = document.getElementById('loginPin').value.trim();
  try {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { username, pin }
    });
    AppState.user = res.user;
    hideAuthModal();
    onUserLoggedIn();
    toast(`Welcome back, ${res.user.name}!`, 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const name = document.getElementById('regName').value.trim();
  const username = document.getElementById('regUsername').value.trim();
  const pin = document.getElementById('regPin').value.trim();
  try {
    const res = await api('/auth/register', {
      method: 'POST',
      body: { name, username, pin }
    });
    AppState.user = res.user;
    hideAuthModal();
    onUserLoggedIn();
    toast(`Account created! Welcome, ${res.user.name}.`, 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function handleLogout() {
  try {
    await api('/auth/logout', { method: 'POST' });
  } catch (_) {}
  AppState.user = null;
  if (AppState.chatTimer) clearInterval(AppState.chatTimer);
  if (AppState.notifTimer) clearInterval(AppState.notifTimer);
  showAuthModal();
  toast('Logged out successfully.');
}

function showAuthModal() {
  document.getElementById('authModal').classList.remove('hidden');
  document.getElementById('appShell').classList.add('hidden');
}

function hideAuthModal() {
  document.getElementById('authModal').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
}

function toggleAuthMode(mode) {
  if (mode === 'register') {
    document.getElementById('loginFormContainer').classList.add('hidden');
    document.getElementById('registerFormContainer').classList.remove('hidden');
  } else {
    document.getElementById('loginFormContainer').classList.remove('hidden');
    document.getElementById('registerFormContainer').classList.add('hidden');
  }
}

function onUserLoggedIn() {
  document.getElementById('userDisplayName').textContent = AppState.user.name;
  document.getElementById('userDisplayHandle').textContent = `@${AppState.user.username}`;
  
  // Fill forms with prefilled user name
  const lostName = document.getElementById('lostPersonName');
  const foundName = document.getElementById('foundPersonName');
  if (lostName) lostName.value = AppState.user.name;
  if (foundName) foundName.value = AppState.user.name;

  startNotificationsPolling();
  loadZones().then(() => {
    initMap();
    loadMapReports();
    loadHotspotStats();
    handleHashRoute();
  });
}

// ─── Zones & Campus Data ───────────────────────────────────────────────────

async function loadZones() {
  try {
    const data = await api('/api/zones');
    AppState.zones = data.zones || [];
    AppState.campusCenter = data.campus_center || { lat: 27.6042, lng: 77.5968 };
    AppState.campusBounds = data.campus_bounds;
    populateZoneDatalists();
  } catch (err) {
    console.error('Failed to load zones:', err);
  }
}

function populateZoneDatalists() {
  const datalist = document.getElementById('campusZonesDatalist');
  const meetingSelect = document.getElementById('meetingZoneSelect');
  if (datalist) {
    datalist.innerHTML = AppState.zones.map(z => `<option value="${z.name}">`).join('');
  }
  if (meetingSelect) {
    meetingSelect.innerHTML = `<option value="">-- Choose Campus Handover Zone --</option>` +
      AppState.zones.map(z => `<option value="${z.id}">${z.name}</option>`).join('');
  }
}

// ─── Leaflet Campus Map ────────────────────────────────────────────────────

function initMap() {
  if (AppState.map) {
    AppState.map.invalidateSize();
    return;
  }

  const container = document.getElementById('campusMap');
  if (!container) return;

  const center = [AppState.campusCenter.lat, AppState.campusCenter.lng];
  const map = L.map('campusMap', {
    center: center,
    zoom: 17,
    minZoom: 16,
    maxZoom: 19,
    maxBoundsViscosity: 1.0,
    zoomControl: false
  });

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  // Esri World Imagery Satellite Tiles
  const esriSatellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
      attribution: 'Imagery © Esri',
      maxZoom: 19
    }
  );

  // OpenStreetMap Alternative
  const osmStandard = L.tileLayer(
    'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19
    }
  );

  esriSatellite.addTo(map);

  L.control.layers(
    { 'Esri Satellite': esriSatellite, 'OpenStreetMap': osmStandard },
    null,
    { position: 'topright' }
  ).addTo(map);

  // Restrict to Campus Bounds
  if (AppState.campusBounds && AppState.campusBounds.top_left && AppState.campusBounds.bottom_right) {
    const tl = AppState.campusBounds.top_left;
    const br = AppState.campusBounds.bottom_right;
    const bounds = L.latLngBounds([br.lat, tl.lng], [tl.lat, br.lng]);
    map.setMaxBounds(bounds);
    map.fitBounds(bounds, { padding: [20, 20] });

    // Draw campus outline polygon
    L.rectangle(bounds, {
      color: '#3D4D29',
      weight: 2,
      dashArray: '6, 6',
      fillOpacity: 0.04
    }).addTo(map);
  }

  // Layers for markers and zone names
  AppState.markersLayer = L.layerGroup().addTo(map);
  AppState.zonesLayer = L.layerGroup().addTo(map);

  // Render permanent zone name labels
  AppState.zones.forEach(zone => {
    if (zone.lat && zone.lng) {
      const zoneIcon = L.divIcon({
        className: 'custom-zone-marker',
        html: `<div class="zone-label-pill">${zone.name}</div>`,
        iconSize: null
      });
      const marker = L.marker([zone.lat, zone.lng], { icon: zoneIcon, interactive: true });
      marker.on('click', () => {
        map.flyTo([zone.lat, zone.lng], 18, { animate: true, duration: 1.2 });
      });
      AppState.zonesLayer.addLayer(marker);
    }
  });

  AppState.map = map;
}

async function loadMapReports() {
  if (!AppState.markersLayer) return;
  AppState.markersLayer.clearLayers();

  const typeFilter = document.getElementById('mapTypeFilter')?.value || '';
  const categoryFilter = document.getElementById('mapCategoryFilter')?.value || '';

  let url = '/api/map/reports?';
  if (typeFilter) url += `type=${encodeURIComponent(typeFilter)}&`;
  if (categoryFilter) url += `category=${encodeURIComponent(categoryFilter)}&`;

  try {
    const reports = await api(url);
    const zoneCounts = {};

    reports.forEach(r => {
      if (r.lat && r.lng) {
        // Apply slight offset if multiple reports share exact zone coords
        const key = `${r.lat.toFixed(5)}_${r.lng.toFixed(5)}`;
        const count = zoneCounts[key] || 0;
        zoneCounts[key] = count + 1;

        let displayLat = r.lat;
        let displayLng = r.lng;
        if (count > 0) {
          const angle = count * 1.2;
          const radius = 0.00012 * Math.sqrt(count);
          displayLat += radius * Math.cos(angle);
          displayLng += radius * Math.sin(angle);
        }

        const isLost = r.type === 'lost';
        const pinClass = isLost ? 'map-pin-lost' : 'map-pin-found';
        const icon = L.divIcon({
          className: 'custom-report-pin',
          html: `<div class="${pinClass}"></div>`,
          iconSize: [16, 16]
        });

        const marker = L.marker([displayLat, displayLng], { icon });

        // Sticky hover tooltip
        const catClean = (r.category_norm || 'Item').replace('_', ' ').toUpperCase();
        const tooltipHtml = `
          <div class="text-[11px] leading-tight font-sans">
            <span class="font-bold ${isLost ? 'text-red-700' : 'text-emerald-700'}">[${r.type.toUpperCase()}] ${catClean}</span><br>
            <span class="text-slate-600 font-medium">By ${r.person_name} · ${r.location_text || 'Campus'}</span>
          </div>
        `;
        marker.bindTooltip(tooltipHtml, { sticky: true, offset: [10, -5] });

        // Click popup with walking directions to Google Maps
        const googleMapsWalkingUrl = `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}&travelmode=walking`;
        const popupHtml = `
          <div class="p-2.5 max-w-xs font-sans">
            <div class="flex items-center justify-between gap-2 mb-1.5 border-b pb-1">
              <span class="text-xs font-bold ${isLost ? 'text-red-700' : 'text-emerald-700'} uppercase">
                ${r.type.toUpperCase()}: ${catClean}
              </span>
              <span class="text-[10px] text-slate-500">${r.event_time ? r.event_time.split(' ')[0] : ''}</span>
            </div>
            <p class="text-xs text-slate-700 mb-2 leading-snug">${r.description_raw}</p>
            <div class="text-[11px] text-slate-600 mb-2.5">
              <strong>Reported by:</strong> ${r.person_name}<br>
              <strong>Location:</strong> ${r.location_text || 'GLA Campus'}
            </div>
            <a href="${googleMapsWalkingUrl}" target="_blank" rel="noopener noreferrer" 
               class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#283618] text-[#F7F4EE] text-xs font-semibold hover:bg-[#3D4D29] transition-colors w-full justify-center">
              <span>Directions in Google Maps ↗</span>
            </a>
          </div>
        `;
        marker.bindPopup(popupHtml);
        AppState.markersLayer.addLayer(marker);
      }
    });
  } catch (err) {
    console.error('Failed to load map reports:', err);
  }
}

async function loadHotspotStats() {
  try {
    const stats = await api('/api/stats/hotspots');
    const catList = document.getElementById('hotspotCategoriesList');
    const zoneList = document.getElementById('hotspotZonesList');

    if (catList && stats.top_categories) {
      catList.innerHTML = stats.top_categories.map(c => `
        <div class="flex items-center justify-between text-xs py-1 border-b border-[#3D4D29]/10">
          <span class="capitalize text-[#283618] font-medium">${c.category}</span>
          <span class="font-mono font-bold text-[#556B2F]">${c.count} lost</span>
        </div>
      `).join('');
    }

    if (zoneList && stats.top_zones) {
      zoneList.innerHTML = stats.top_zones.map(z => `
        <div onclick="flyToLocation(${z.lat}, ${z.lng})" 
             class="flex items-center justify-between text-xs py-1.5 px-2 rounded-lg hover:bg-white/80 cursor-pointer transition-colors group">
          <span class="text-[#283618] font-medium group-hover:underline">📍 ${z.name}</span>
          <span class="font-mono font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded-full text-[10px]">${z.count} items</span>
        </div>
      `).join('');
    }
  } catch (err) {
    console.error('Failed to load hotspots:', err);
  }
}

function flyToLocation(lat, lng) {
  if (AppState.map && lat && lng) {
    AppState.map.flyTo([lat, lng], 18, { animate: true, duration: 1.2 });
    toast('Flew map to hotspot location');
  }
}

function locateUser() {
  if (!navigator.geolocation) {
    toast('Geolocation not supported by your browser', 'error');
    return;
  }
  toast('Locating your campus position...');
  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude, longitude } = pos.coords;
      if (AppState.map) {
        AppState.map.flyTo([latitude, longitude], 18);
        L.circleMarker([latitude, longitude], {
          radius: 8,
          fillColor: '#3b82f6',
          color: '#ffffff',
          weight: 2,
          fillOpacity: 0.9
        }).addTo(AppState.map).bindPopup('You are here').openPopup();
      }
    },
    err => {
      toast('Could not fetch GPS location: ' + err.message, 'error');
    },
    { enableHighAccuracy: true, timeout: 6000 }
  );
}

// ─── Modal Location Picker ─────────────────────────────────────────────────

function openMapPicker(callback) {
  AppState.pickerCallback = callback;
  const modal = document.getElementById('mapPickerModal');
  modal.classList.remove('hidden');

  setTimeout(() => {
    if (!AppState.pickerMap) {
      const center = [AppState.campusCenter.lat, AppState.campusCenter.lng];
      const pMap = L.map('pickerMapContainer', {
        center: center,
        zoom: 17,
        minZoom: 16,
        maxZoom: 19
      });
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Imagery © Esri', maxZoom: 19 }
      ).addTo(pMap);

      pMap.on('click', e => {
        const { lat, lng } = e.latlng;
        setPickerMarker(lat, lng, pMap);
      });

      AppState.pickerMap = pMap;
    } else {
      AppState.pickerMap.invalidateSize();
    }
  }, 100);
}

function setPickerMarker(lat, lng, mapInstance) {
  if (AppState.pickerMarker) {
    AppState.pickerMarker.setLatLng([lat, lng]);
  } else {
    AppState.pickerMarker = L.marker([lat, lng], { draggable: true }).addTo(mapInstance);
    AppState.pickerMarker.on('dragend', ev => {
      const pos = ev.target.getLatLng();
      resolvePickerCoords(pos.lat, pos.lng);
    });
  }
  resolvePickerCoords(lat, lng);
}

function resolvePickerCoords(lat, lng) {
  document.getElementById('pickerCoordsDisplay').textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  // Find nearest zone
  let closest = null;
  let minD = 999999;
  AppState.zones.forEach(z => {
    if (z.lat && z.lng) {
      const d = Math.hypot(z.lat - lat, z.lng - lng);
      if (d < minD) {
        minD = d;
        closest = z;
      }
    }
  });
  if (closest) {
    document.getElementById('pickerNearestZone').textContent = closest.name;
  }
}

function confirmMapPick() {
  if (!AppState.pickerMarker) {
    toast('Please click on the campus map to place a pin', 'error');
    return;
  }
  const pos = AppState.pickerMarker.getLatLng();
  const zoneName = document.getElementById('pickerNearestZone').textContent;
  if (AppState.pickerCallback) {
    AppState.pickerCallback(pos.lat, pos.lng, zoneName);
  }
  closeMapPicker();
}

function closeMapPicker() {
  document.getElementById('mapPickerModal').classList.add('hidden');
}

// ─── Lost Reports ──────────────────────────────────────────────────────────

let currentLostTab = 'all';
let lostSearchTimer = null;

function setLostTab(tab) {
  currentLostTab = tab;
  ['all', 'mine', 'completed'].forEach(t => {
    const btn = document.getElementById(`lostTab_${t}`);
    if (btn) {
      if (t === tab) {
        btn.className = 'px-4 py-1.5 rounded-full bg-[#283618] text-[#F7F4EE] text-xs font-bold shadow-xs whitespace-nowrap';
      } else {
        btn.className = 'px-4 py-1.5 rounded-full text-[#3D4D29] hover:bg-white text-xs font-semibold whitespace-nowrap';
      }
    }
  });
  const q = document.getElementById('lostSearchInput')?.value.trim() || '';
  loadLostReports(tab, q);
}

function handleLostSearch() {
  clearTimeout(lostSearchTimer);
  lostSearchTimer = setTimeout(() => {
    const q = document.getElementById('lostSearchInput')?.value.trim() || '';
    loadLostReports(currentLostTab, q);
  }, 300);
}

async function loadLostReports(tab = currentLostTab, query = '') {
  const container = document.getElementById('lostReportsList');
  if (!container) return;
  container.innerHTML = `<div class="p-8 text-center text-xs text-[#556B2F]">Loading campus lost records...</div>`;

  try {
    let url;
    if (tab === 'all') {
      url = `/api/reports/all?type=lost&q=${encodeURIComponent(query)}`;
    } else if (tab === 'mine') {
      url = `/api/reports/mine?type=lost&tab=pending`;
    } else {
      url = `/api/completed?type=lost`;
    }

    const list = await api(url);
    if (tab === 'all') {
      const cntDisplay = document.getElementById('allLostCountDisplay');
      if (cntDisplay && !query) cntDisplay.textContent = list.length;
    }

    if (list.length === 0) {
      container.innerHTML = `
        <div class="glass-card rounded-2xl p-8 text-center">
          <p class="text-sm text-[#556B2F] mb-3">${query ? `No items matching "${query}".` : `No items found in this tab.`}</p>
          <button onclick="openLostModal()" class="px-5 py-2.5 rounded-full bg-[#283618] text-[#F7F4EE] text-xs font-bold shadow-md hover:bg-[#3D4D29]">
            + Report a Lost Item
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = list.map(rep => renderLostCard(rep, tab)).join('');
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="p-6 text-red-700 text-xs">${err.message}</div>`;
  }
}

function renderLostCard(rep, tab) {
  const isCompleted = tab === 'completed';
  const matches = rep.matches || [];

  let matchesHtml = '';
  if (!isCompleted) {
    if (matches.length > 0) {
      matchesHtml = `
        <div class="mt-4 pt-3 border-t border-[#3D4D29]/15">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[11px] font-bold uppercase tracking-wider text-[#283618]">Matching Found Items (${matches.length})</span>
            <span class="text-[10px] text-[#556B2F]">Ranked by Algorithm</span>
          </div>
          <div class="space-y-2">
            ${matches.map(m => renderMatchSnippet(m, rep.id)).join('')}
          </div>
        </div>
      `;
    } else {
      matchesHtml = `
        <div class="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-600/20 text-[11px] text-[#283618] flex items-center gap-2">
          <span>⏳</span>
          <span>No matching found items yet. We'll automatically notify you as soon as someone finds it.</span>
        </div>
      `;
    }
  }

  return `
    <div class="kraft-luggage-tag rounded-xl p-5 relative border border-[#c79f64] shadow-md mb-5">
      <div class="tag-grommet-ring mx-auto -mt-2 mb-3">
        <div class="tag-grommet-hole"></div>
      </div>
      <div class="flex items-start justify-between mb-2 pb-2 border-b border-[#5c4033]/20">
        <div>
          <span class="stamp-badge-lost">[ LOST ]</span>
          <span class="font-serif-heading font-bold text-lg text-[#283618] ml-2 capitalize">${rep.category_norm.replace('_', ' ')}</span>
        </div>
        <span class="text-[10px] font-mono font-bold text-[#5c4033] bg-white/70 px-2 py-0.5 rounded">#L-${rep.id}</span>
      </div>

      <p class="text-xs text-[#3d2817] mb-3 italic">"${rep.description_raw}"</p>

      <div class="text-xs space-y-1 text-[#4a3418] mb-3">
        <div class="tag-ruled-row flex justify-between">
          <span class="font-bold text-[10px] uppercase">Reported By:</span>
          <span class="font-medium">${rep.person_name}</span>
        </div>
        <div class="tag-ruled-row flex justify-between">
          <span class="font-bold text-[10px] uppercase">Expected Location:</span>
          <span class="font-medium">${rep.location_text || 'Campus'}</span>
        </div>
        <div class="tag-ruled-row flex justify-between">
          <span class="font-bold text-[10px] uppercase">Time Lost:</span>
          <span class="font-medium">${rep.event_time || 'Recent'}</span>
        </div>
        <div class="tag-ruled-row flex justify-between">
          <span class="font-bold text-[10px] uppercase">Status:</span>
          <span class="font-bold uppercase ${rep.status === 'reunited' ? 'text-emerald-800' : 'text-amber-800'}">${rep.status}</span>
        </div>
      </div>

      ${matchesHtml}
    </div>
  `;
}

function renderMatchSnippet(m, lostId) {
  const badgeClass = m.label === 'Strong' ? 'badge-strong' :
                     m.label === 'Likely' ? 'badge-likely' : 'badge-possible';

  return `
    <div class="p-3 rounded-xl bg-white/85 border border-[#3D4D29]/15 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
      <div class="flex-1">
        <div class="flex items-center gap-2 mb-1">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeClass}">
            ${m.label} (${Math.round(m.score)}%)
          </span>
          <span class="text-xs font-bold text-[#283618] capitalize">${m.found_category.replace('_', ' ')}</span>
        </div>
        <p class="text-[11px] text-[#4a3418] italic leading-tight mb-1">"${m.found_description}"</p>
        <div class="text-[10px] text-[#556B2F] flex flex-wrap gap-1">
          ${(m.reasons || []).map(r => `<span class="bg-[#283618]/5 px-1.5 py-0.2 rounded font-mono">${r}</span>`).join('')}
        </div>
      </div>
      <button onclick="startClaimFromMatch(${lostId}, ${m.found_id})" 
              class="px-3.5 py-1.5 rounded-full bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] text-xs font-bold tracking-wide shadow-xs shrink-0 flex items-center gap-1">
        <span>Reunite →</span>
      </button>
    </div>
  `;
}

async function handleLostSubmit(e) {
  e.preventDefault();
  const personName = document.getElementById('lostPersonName').value.trim();
  const categoryRaw = document.getElementById('lostCategoryRaw').value.trim();
  const descRaw = document.getElementById('lostDescriptionRaw').value.trim();
  const locText = document.getElementById('lostLocationText').value.trim();
  const eventTime = document.getElementById('lostEventTime').value.trim();
  const lat = parseFloat(document.getElementById('lostLat').value) || null;
  const lng = parseFloat(document.getElementById('lostLng').value) || null;

  try {
    toast('Analyzing & matching across campus database...');
    const res = await api('/api/lost', {
      method: 'POST',
      body: {
        person_name: personName,
        category_raw: categoryRaw,
        description_raw: descRaw,
        location_text: locText,
        event_time: eventTime || null,
        lat: lat,
        lng: lng
      }
    });

    closeLostModal();
    toast('Lost report saved! Matches computed.', 'success');
    navTo('lost');
    loadLostReports(currentLostTab);
    loadMapReports();

    // Show matches immediately on screen in a celebration drawer
    showMatchResultsDialog(res);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function showMatchResultsDialog(res) {
  const modal = document.getElementById('matchResultsModal');
  const title = document.getElementById('matchModalTitle');
  const body = document.getElementById('matchModalBody');

  title.textContent = `Matches for: ${res.category_norm.replace('_', ' ')}`;
  const matches = res.matches || [];

  if (matches.length > 0) {
    body.innerHTML = `
      <div class="p-3 bg-emerald-50 rounded-xl text-emerald-900 text-xs mb-3">
        Found <strong>${matches.length} possible items</strong> matching your report!
      </div>
      <div class="space-y-2.5">
        ${matches.map(m => renderMatchSnippet(m, res.id)).join('')}
      </div>
    `;
  } else {
    body.innerHTML = `
      <div class="p-6 text-center">
        <span class="text-3xl block mb-2">📡</span>
        <h4 class="font-bold text-[#283618] text-sm mb-1">No found items yet</h4>
        <p class="text-xs text-[#556B2F]">We've pinned your report across GLA Campus and will notify you instantly when someone logs a match.</p>
      </div>
    `;
  }
  modal.classList.remove('hidden');
}

function closeMatchResultsModal() {
  document.getElementById('matchResultsModal').classList.add('hidden');
}

// ─── Found Reports ─────────────────────────────────────────────────────────

let currentFoundTab = 'all';
let foundSearchTimer = null;

function setFoundTab(tab) {
  currentFoundTab = tab;
  ['all', 'mine', 'completed'].forEach(t => {
    const btn = document.getElementById(`foundTab_${t}`);
    if (btn) {
      if (t === tab) {
        btn.className = 'px-4 py-1.5 rounded-full bg-[#283618] text-[#F7F4EE] text-xs font-bold shadow-xs whitespace-nowrap';
      } else {
        btn.className = 'px-4 py-1.5 rounded-full text-[#3D4D29] hover:bg-white text-xs font-semibold whitespace-nowrap';
      }
    }
  });
  const q = document.getElementById('foundSearchInput')?.value.trim() || '';
  loadFoundReports(tab, q);
}

function handleFoundSearch() {
  clearTimeout(foundSearchTimer);
  foundSearchTimer = setTimeout(() => {
    const q = document.getElementById('foundSearchInput')?.value.trim() || '';
    loadFoundReports(currentFoundTab, q);
  }, 300);
}

async function loadFoundReports(tab = currentFoundTab, query = '') {
  const container = document.getElementById('foundReportsList');
  if (!container) return;
  container.innerHTML = `<div class="p-8 text-center text-xs text-[#556B2F]">Loading campus found inventory...</div>`;

  try {
    let url;
    if (tab === 'all') {
      url = `/api/reports/all?type=found&q=${encodeURIComponent(query)}`;
    } else if (tab === 'mine') {
      url = `/api/reports/mine?type=found&tab=pending`;
    } else {
      url = `/api/completed?type=found`;
    }

    const list = await api(url);
    if (tab === 'all') {
      const cntDisplay = document.getElementById('allFoundCountDisplay');
      if (cntDisplay && !query) cntDisplay.textContent = list.length;
    }

    if (list.length === 0) {
      container.innerHTML = `
        <div class="glass-card rounded-2xl p-8 text-center">
          <p class="text-sm text-[#556B2F] mb-3">${query ? `No items matching "${query}".` : `No items found in this tab.`}</p>
          <button onclick="openFoundModal()" class="px-5 py-2.5 rounded-full bg-[#283618] text-[#F7F4EE] text-xs font-bold shadow-md hover:bg-[#3D4D29]">
            + Report a Found Item
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = list.map(rep => renderFoundCard(rep, tab)).join('');
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="p-6 text-red-700 text-xs">${err.message}</div>`;
  }
}

function renderFoundCard(rep, tab) {
  const matches = rep.matches || [];
  let matchesHtml = '';
  if (matches.length > 0) {
    matchesHtml = `
      <div class="mt-4 pt-3 border-t border-[#5c4033]/20">
        <div class="flex items-center justify-between mb-2">
          <span class="text-[11px] font-bold uppercase tracking-wider text-[#283618]">Matching Lost Reports (${matches.length})</span>
          <span class="text-[10px] text-[#556B2F]">Algorithmic Pairs</span>
        </div>
        <div class="space-y-2">
          ${matches.map(m => `
            <div class="p-2.5 rounded-xl bg-white/90 border border-[#3D4D29]/15 flex items-center justify-between gap-2">
              <div class="flex-1 text-xs">
                <div class="flex items-center gap-1.5 mb-0.5">
                  <span class="px-1.5 py-0.2 rounded font-bold text-[10px] ${m.label === 'Strong' ? 'badge-strong' : m.label === 'Likely' ? 'badge-likely' : 'badge-possible'}">
                    ${m.label} (${Math.round(m.score)}%)
                  </span>
                  <span class="font-bold text-[#283618] capitalize">${(m.lost_category || 'Item').replace('_', ' ')}</span>
                </div>
                <div class="text-[10px] text-slate-600 italic">"${m.lost_description}"</div>
                <div class="text-[9px] text-[#556B2F]">Reported by: ${m.lost_person} · Location: ${m.lost_location || 'Campus'}</div>
              </div>
              <button id="pingBtn_${rep.id}_${m.lost_id}" onclick="triggerPingOwner(${rep.id}, ${m.lost_id})" 
                      class="px-3 py-1 rounded-full bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] text-[11px] font-semibold shrink-0">
                Ping Owner ⚡
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  return `
    <div class="kraft-luggage-tag rounded-xl p-5 relative border border-[#c79f64] shadow-md mb-5">
      <div class="tag-grommet-ring mx-auto -mt-2 mb-3">
        <div class="tag-grommet-hole"></div>
      </div>
      <div class="flex items-start justify-between mb-2 pb-2 border-b border-[#5c4033]/20">
        <div>
          <span class="stamp-badge-found">[ FOUND ]</span>
          <span class="font-serif-heading font-bold text-lg text-[#283618] ml-2 capitalize">${rep.category_norm.replace('_', ' ')}</span>
        </div>
        <span class="text-[10px] font-mono font-bold text-[#5c4033] bg-white/70 px-2 py-0.5 rounded">#F-${rep.id}</span>
      </div>

      <p class="text-xs text-[#3d2817] mb-3 italic">"${rep.description_raw}"</p>

      <div class="text-xs space-y-1 text-[#4a3418] mb-3">
        <div class="tag-ruled-row flex justify-between">
          <span class="font-bold text-[10px] uppercase">Reported By:</span>
          <span class="font-medium">${rep.person_name}</span>
        </div>
        <div class="tag-ruled-row flex justify-between">
          <span class="font-bold text-[10px] uppercase">Location Found:</span>
          <span class="font-medium">${rep.location_text || 'Campus'}</span>
        </div>
        <div class="tag-ruled-row flex justify-between">
          <span class="font-bold text-[10px] uppercase">Time Found:</span>
          <span class="font-medium">${rep.event_time || 'Recent'}</span>
        </div>
        <div class="tag-ruled-row flex justify-between">
          <span class="font-bold text-[10px] uppercase">Security Question:</span>
          <span class="font-medium italic text-[#556B2F]">"${rep.verification_question || 'None set'}"</span>
        </div>
        <div class="tag-ruled-row flex justify-between">
          <span class="font-bold text-[10px] uppercase">Status:</span>
          <span class="font-bold uppercase ${rep.status === 'reunited' ? 'text-emerald-800' : 'text-amber-800'}">${rep.status}</span>
        </div>
      </div>

      ${matchesHtml}
    </div>
  `;
}

async function handleFoundSubmit(e) {
  e.preventDefault();
  const personName = document.getElementById('foundPersonName').value.trim();
  const categoryRaw = document.getElementById('foundCategoryRaw').value.trim();
  const descRaw = document.getElementById('foundDescriptionRaw').value.trim();
  const locText = document.getElementById('foundLocationText').value.trim();
  const eventTime = document.getElementById('foundEventTime').value.trim();
  const question = document.getElementById('foundVerificationQuestion').value.trim();
  const lat = parseFloat(document.getElementById('foundLat').value) || null;
  const lng = parseFloat(document.getElementById('foundLng').value) || null;

  if (!question) {
    toast('Verification question is required to prevent false claims', 'error');
    return;
  }

  try {
    toast('Logging found item and notifying strong matches...');
    const res = await api('/api/found', {
      method: 'POST',
      body: {
        person_name: personName,
        category_raw: categoryRaw,
        description_raw: descRaw,
        location_text: locText,
        event_time: eventTime || null,
        verification_question: question,
        lat: lat,
        lng: lng
      }
    });

    closeFoundModal();
    toast('Found item logged! Notified matching lost item owners.', 'success');
    navTo('found');
    loadFoundReports(currentFoundTab);
    loadMapReports();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function viewPotentialLostOwners(foundId) {
  try {
    // Fetch all open lost reports to match
    toast('Checking open lost reports to ping...');
    const lostList = await api('/api/map/reports?type=lost');
    const modal = document.getElementById('pingModal');
    const container = document.getElementById('pingModalList');

    if (lostList.length === 0) {
      container.innerHTML = `<div class="p-6 text-center text-xs text-[#556B2F]">No open lost reports right now.</div>`;
    } else {
      container.innerHTML = lostList.slice(0, 10).map(l => `
        <div class="p-3 rounded-xl bg-white/80 border border-[#3D4D29]/15 flex items-center justify-between gap-2">
          <div>
            <div class="font-bold text-xs text-[#283618] capitalize">${(l.category_norm || 'Item').replace('_', ' ')}</div>
            <div class="text-[11px] text-slate-600">${l.person_name} · ${l.location_text || 'Campus'}</div>
            <div class="text-[10px] text-slate-500 italic">"${l.description_raw}"</div>
          </div>
          <button id="pingBtn_${foundId}_${l.id}" onclick="triggerPingOwner(${foundId}, ${l.id})" 
                  class="px-3 py-1.5 rounded-full bg-[#283618] text-[#F7F4EE] hover:bg-[#3D4D29] text-xs font-semibold shrink-0">
            Ping Owner ⚡
          </button>
        </div>
      `).join('');
    }
    modal.classList.remove('hidden');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function triggerPingOwner(foundId, lostId) {
  const btn = document.getElementById(`pingBtn_${foundId}_${lostId}`);
  try {
    const res = await api(`/api/found/${foundId}/ping/${lostId}`, { method: 'POST' });
    toast(res.detail || 'Owner pinged with notification!', 'success');
    if (btn) {
      btn.textContent = 'Pinged ✓';
      btn.disabled = true;
      btn.className = 'px-3 py-1.5 rounded-full bg-slate-300 text-slate-600 text-xs font-semibold cursor-not-allowed';
    }
  } catch (err) {
    toast(err.message, 'error');
    if (err.message.includes('already pinged') && btn) {
      btn.textContent = 'Already Pinged';
      btn.disabled = true;
      btn.className = 'px-3 py-1.5 rounded-full bg-slate-300 text-slate-600 text-xs font-semibold cursor-not-allowed';
    }
  }
}

function closePingModal() {
  document.getElementById('pingModal').classList.add('hidden');
}

// ─── Claims, Chat & Handover Lifecycle ─────────────────────────────────────

async function startClaimFromMatch(lostId, foundId) {
  try {
    toast('Creating claim record...');
    const res = await api('/api/claims', {
      method: 'POST',
      body: { lost_id: lostId, found_id: foundId }
    });
    toast('Claim initiated! Answer security question to proceed.', 'success');
    openClaimScreen(res.claim_id);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function openClaimScreen(claimId) {
  AppState.activeClaim = null;
  const modal = document.getElementById('claimLifecycleModal');
  modal.classList.remove('hidden');

  await refreshClaimDetails(claimId);

  // Poll chat messages every 3 seconds if in chat_open or meeting_set
  if (AppState.chatTimer) clearInterval(AppState.chatTimer);
  AppState.chatTimer = setInterval(() => {
    if (AppState.activeClaim && ['chat_open', 'meeting_set'].includes(AppState.activeClaim.status)) {
      loadChatMessages(claimId);
    }
  }, 3000);
}

async function refreshClaimDetails(claimId) {
  try {
    const claim = await api(`/api/claims/${claimId}`);
    AppState.activeClaim = claim;
    renderClaimView(claim);
  } catch (err) {
    toast(err.message, 'error');
    closeClaimModal();
  }
}

function renderClaimView(c) {
  const title = document.getElementById('claimModalTitle');
  const body = document.getElementById('claimModalContent');
  title.textContent = `Claim Handover #${c.id} · GLA Campus`;

  const isClaimant = c.role === 'claimant';
  const statusBadge = `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-[#283618]/10 text-[#283618] border border-[#283618]/20">${c.status.replace('_', ' ')}</span>`;

  let contentHtml = `
    <div class="flex items-center justify-between mb-4 pb-2 border-b border-[#3D4D29]/15">
      <div>
        <span class="text-xs text-[#556B2F]">Your Role:</span>
        <strong class="text-xs text-[#283618] uppercase ml-1">${isClaimant ? 'Owner (Lost)' : 'Finder'}</strong>
      </div>
      ${statusBadge}
    </div>
  `;

  // State Machine views
  if (c.status === 'awaiting_answer') {
    if (isClaimant) {
      const q = c.found_report?.verification_question || 'No question specified';
      contentHtml += `
        <div class="space-y-4">
          <div class="p-4 rounded-xl bg-amber-500/10 border border-amber-600/25">
            <span class="text-[11px] font-bold uppercase tracking-wider text-amber-900 block mb-1">Finder's Verification Question:</span>
            <p class="text-xs font-semibold text-[#283618]">"${q}"</p>
          </div>
          <form onsubmit="handleAnswerSubmit(event, ${c.id})">
            <label class="block text-xs font-bold text-[#283618] mb-1">Your Detailed Answer (Prove Ownership):</label>
            <textarea id="claimAnswerInput" rows="3" required placeholder="Describe specific markings, stickers, engravings, or contents..." 
                      class="w-full px-3 py-2 text-xs rounded-xl border border-[#3D4D29]/25 bg-white/90 focus:outline-none focus:border-[#283618] mb-3"></textarea>
            <div class="flex justify-between items-center">
              <button type="button" onclick="cancelClaimPrompt(${c.id})" class="text-xs text-red-700 hover:underline">Cancel Claim</button>
              <button type="submit" class="px-5 py-2 rounded-full bg-[#283618] text-[#F7F4EE] text-xs font-bold shadow-md hover:bg-[#3D4D29]">
                Submit Answer →
              </button>
            </div>
          </form>
        </div>
      `;
    } else {
      contentHtml += `
        <div class="p-8 text-center">
          <div class="text-3xl mb-2">⏳</div>
          <h4 class="font-bold text-sm text-[#283618] mb-1">Awaiting Claimant's Answer</h4>
          <p class="text-xs text-[#556B2F]">The owner has been prompted with your question: "${c.found_report?.verification_question}".</p>
        </div>
      `;
    }
  } else if (c.status === 'answer_submitted') {
    if (!isClaimant) {
      contentHtml += `
        <div class="space-y-4">
          <div class="p-4 rounded-xl bg-blue-50 border border-blue-200">
            <span class="text-[11px] font-bold uppercase text-blue-900 block mb-1">Your Question:</span>
            <p class="text-xs text-blue-950 mb-2 font-medium">"${c.found_report?.verification_question}"</p>
            <span class="text-[11px] font-bold uppercase text-blue-900 block mb-1">Claimant's Answer:</span>
            <p class="text-xs font-bold text-blue-950 bg-white p-2.5 rounded-lg border border-blue-100">"${c.answer_text}"</p>
          </div>
          <div class="flex items-center justify-end gap-3 pt-2">
            <button onclick="handleDecisionSubmit(${c.id}, false)" class="px-4 py-2 rounded-full border border-red-400 text-red-700 hover:bg-red-50 text-xs font-bold">
              Reject Claim
            </button>
            <button onclick="handleDecisionSubmit(${c.id}, true)" class="px-5 py-2 rounded-full bg-[#283618] hover:bg-[#3D4D29] text-[#F7F4EE] text-xs font-bold shadow-md">
              Approve &amp; Open Chat ✓
            </button>
          </div>
        </div>
      `;
    } else {
      contentHtml += `
        <div class="p-8 text-center">
          <div class="text-3xl mb-2">📨</div>
          <h4 class="font-bold text-sm text-[#283618] mb-1">Answer Submitted</h4>
          <p class="text-xs text-[#556B2F]">Waiting for finder to review and approve your answer.</p>
        </div>
      `;
    }
  } else if (['chat_open', 'meeting_set', 'otp_issued'].includes(c.status)) {
    // Chat & Handover workflow
    const meetingText = c.meeting_zone_name || 'Not yet set';
    const mapsLink = c.meeting_lat && c.meeting_lng ?
      `https://www.google.com/maps/dir/?api=1&destination=${c.meeting_lat},${c.meeting_lng}&travelmode=walking` : null;

    contentHtml += `
      <!-- Handover / Meeting Bar -->
      <div class="p-3 rounded-xl bg-white/85 border border-[#3D4D29]/20 mb-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div>
          <span class="text-[10px] font-bold uppercase text-[#556B2F] block">Meeting Place:</span>
          <span class="text-xs font-bold text-[#283618]">${meetingText}</span>
          ${mapsLink ? `<a href="${mapsLink}" target="_blank" class="text-[10px] text-blue-700 underline block mt-0.5">Open in Google Maps Walking ↗</a>` : ''}
        </div>
        <div class="flex items-center gap-2">
          ${c.status === 'chat_open' ? `
            <button onclick="document.getElementById('meetingPickerDrawer').classList.toggle('hidden')" 
                    class="px-3 py-1.5 rounded-md bg-[#283618] text-[#F7F4EE] text-xs font-semibold hover:bg-[#3D4D29]">
              Set Meeting Spot 📍
            </button>
          ` : ''}
          ${!isClaimant && c.status === 'meeting_set' ? `
            <button onclick="handleIssueOtp(${c.id})" 
                    class="px-4 py-1.5 rounded-full bg-emerald-700 text-white text-xs font-bold shadow-md hover:bg-emerald-800 animate-pulse">
              Verify Handover (OTP) 🔒
            </button>
          ` : ''}
        </div>
      </div>

      <!-- Meeting Picker Drawer (Collapsible) -->
      <div id="meetingPickerDrawer" class="hidden p-3 rounded-xl bg-white border border-[#3D4D29]/20 mb-3 space-y-2">
        <label class="block text-[11px] font-bold text-[#283618]">Select Campus Handover Zone:</label>
        <div class="flex gap-2">
          <select id="meetingZoneSelect" class="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[#3D4D29]/20 bg-white">
            ${AppState.zones.map(z => `<option value="${z.id}">${z.name}</option>`).join('')}
          </select>
          <button onclick="submitMeetingPlace(${c.id})" class="px-3 py-1.5 rounded-lg bg-[#283618] text-[#F7F4EE] text-xs font-bold">
            Confirm
          </button>
        </div>
      </div>

      <!-- OTP Display for Lost Owner vs OTP Input for Finder -->
      ${c.status === 'otp_issued' ? `
        <div class="p-4 rounded-xl ${isClaimant ? 'bg-emerald-100 border-2 border-emerald-500' : 'bg-amber-100 border-2 border-amber-500'} mb-3">
          ${isClaimant ? `
            <div class="text-center">
              <span class="text-xs font-bold uppercase text-emerald-900 block mb-1">Your 6-Digit Handover OTP</span>
              <div class="text-3xl font-mono font-extrabold tracking-widest text-emerald-800 my-1" id="lostOtpDisplay">
                READ TO FINDER
              </div>
              <p class="text-[11px] text-emerald-700">Read this OTP aloud to the finder when you receive your item.</p>
            </div>
          ` : `
            <div>
              <span class="text-xs font-bold uppercase text-amber-900 block mb-1">Enter Owner's 6-Digit OTP</span>
              <div class="flex gap-2">
                <input type="text" id="finderOtpInput" maxlength="6" placeholder="e.g. 123456" 
                       class="w-full px-3 py-2 text-center font-mono font-bold text-lg rounded-lg border border-amber-400 bg-white" />
                <button onclick="submitVerifyOtp(${c.id})" class="px-4 py-2 rounded-lg bg-emerald-800 text-white font-bold text-xs hover:bg-emerald-900 shrink-0">
                  Confirm Handover ✓
                </button>
              </div>
              <p class="text-[10px] text-amber-800 mt-1">Ask the owner to read the 6-digit code shown on their screen.</p>
            </div>
          `}
        </div>
      ` : ''}

      <!-- Live Chat Messages Container -->
      <div id="chatMessagesBox" class="h-64 overflow-y-auto p-3 rounded-xl bg-white/70 border border-[#3D4D29]/15 mb-3 space-y-2">
        <div class="text-center text-[11px] text-[#556B2F]">Loading messages...</div>
      </div>

      <!-- Chat Input Form -->
      <form onsubmit="handleSendMessage(event, ${c.id})" class="flex gap-2">
        <input type="text" id="chatMessageInput" placeholder="Type a message to arrange handover..." 
               class="flex-1 px-3 py-2 text-xs rounded-xl border border-[#3D4D29]/20 bg-white focus:outline-none focus:border-[#283618]" />
        <button type="submit" class="px-4 py-2 rounded-xl bg-[#283618] text-[#F7F4EE] text-xs font-bold hover:bg-[#3D4D29] shadow-xs">
          Send
        </button>
      </form>
      <div class="pt-2 text-right">
        <button type="button" onclick="cancelClaimPrompt(${c.id})" class="text-[11px] text-red-700 hover:underline">Cancel Claim</button>
      </div>
    `;
    setTimeout(() => loadChatMessages(c.id), 50);
  } else if (c.status === 'completed') {
    contentHtml += `
      <div class="p-8 text-center">
        <div class="text-4xl mb-3">🎉</div>
        <h3 class="font-serif-heading text-2xl text-[#283618] font-bold mb-1">Handover Completed!</h3>
        <p class="text-xs text-[#556B2F] mb-4">The item was officially reunited on campus before lunch. Verified transaction logged in Completed Archive.</p>
        <button onclick="closeClaimModal(); navTo('completed');" class="px-5 py-2.5 rounded-full bg-[#283618] text-[#F7F4EE] text-xs font-bold">
          View Completed Archive →
        </button>
      </div>
    `;
    launchConfetti();
  } else if (c.status === 'rejected') {
    contentHtml += `
      <div class="p-8 text-center">
        <div class="text-4xl mb-3">✕</div>
        <h3 class="font-serif-heading text-xl text-red-800 font-bold mb-1">Claim Rejected</h3>
        <p class="text-xs text-[#556B2F]">The finder determined the ownership proof was insufficient. Both items remain open in the archive.</p>
      </div>
    `;
  }

  body.innerHTML = contentHtml;
}

async function handleAnswerSubmit(e, claimId) {
  e.preventDefault();
  const text = document.getElementById('claimAnswerInput').value.trim();
  try {
    await api(`/api/claims/${claimId}/answer`, {
      method: 'POST',
      body: { answer_text: text }
    });
    toast('Answer submitted! Waiting for finder review.', 'success');
    refreshClaimDetails(claimId);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function handleDecisionSubmit(claimId, approved) {
  try {
    await api(`/api/claims/${claimId}/decision`, {
      method: 'POST',
      body: { approved: approved }
    });
    toast(approved ? 'Claim approved! Chat open.' : 'Claim rejected.', 'success');
    refreshClaimDetails(claimId);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function submitMeetingPlace(claimId) {
  const zoneId = parseInt(document.getElementById('meetingZoneSelect').value);
  if (!zoneId) {
    toast('Please pick a campus zone', 'error');
    return;
  }
  try {
    await api(`/api/claims/${claimId}/meeting`, {
      method: 'POST',
      body: { zone_id: zoneId }
    });
    toast('Meeting place updated!', 'success');
    refreshClaimDetails(claimId);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function handleIssueOtp(claimId) {
  try {
    toast('Issuing 6-digit handover OTP...');
    const res = await api(`/api/claims/${claimId}/otp`, { method: 'POST' });
    toast('OTP generated and sent to claimant!', 'success');
    refreshClaimDetails(claimId);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function submitVerifyOtp(claimId) {
  const otp = document.getElementById('finderOtpInput').value.trim();
  if (!otp) {
    toast('Please enter the 6-digit OTP', 'error');
    return;
  }
  try {
    toast('Verifying OTP hash...');
    const res = await api(`/api/claims/${claimId}/otp/verify`, {
      method: 'POST',
      body: { otp: otp }
    });
    toast('Handover verified! Item reunited.', 'success');
    launchConfetti();
    refreshClaimDetails(claimId);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function cancelClaimPrompt(claimId) {
  if (!confirm('Are you sure you want to cancel this claim? Both reports will revert to open.')) return;
  try {
    await api(`/api/claims/${claimId}/cancel`, { method: 'POST' });
    toast('Claim cancelled.', 'info');
    closeClaimModal();
    loadLostReports(currentLostTab);
    loadFoundReports(currentFoundTab);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadChatMessages(claimId) {
  const box = document.getElementById('chatMessagesBox');
  if (!box) return;

  try {
    const msgs = await api(`/api/claims/${claimId}/messages`);
    if (msgs.length === 0) {
      box.innerHTML = `<div class="text-center text-[11px] text-[#556B2F] italic py-4">No messages yet. Say hello to arrange handover!</div>`;
      return;
    }
    const currentUserId = AppState.user.id;
    box.innerHTML = msgs.map(m => {
      const isMe = m.sender_id === currentUserId;
      return `
        <div class="flex flex-col ${isMe ? 'items-end' : 'items-start'}">
          <div class="text-[9px] text-[#556B2F] mb-0.5">${m.sender_name}</div>
          <div class="px-3 py-1.5 rounded-xl text-xs max-w-[80%] ${isMe ? 'bg-[#283618] text-[#F7F4EE] rounded-br-none' : 'bg-white border border-[#3D4D29]/15 text-[#283618] rounded-bl-none'}">
            ${m.text}
          </div>
          <span class="text-[8px] text-slate-400 mt-0.5">${m.created_at.split(' ')[1] || ''}</span>
        </div>
      `;
    }).join('');
    box.scrollTop = box.scrollHeight;
  } catch (err) {
    console.error('Chat error:', err);
  }
}

async function handleSendMessage(e, claimId) {
  e.preventDefault();
  const input = document.getElementById('chatMessageInput');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  try {
    await api(`/api/claims/${claimId}/messages`, {
      method: 'POST',
      body: { text }
    });
    loadChatMessages(claimId);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function closeClaimModal() {
  document.getElementById('claimLifecycleModal').classList.add('hidden');
  if (AppState.chatTimer) clearInterval(AppState.chatTimer);
}

// ─── Notifications ─────────────────────────────────────────────────────────

function startNotificationsPolling() {
  pollNotifications();
  if (AppState.notifTimer) clearInterval(AppState.notifTimer);
  AppState.notifTimer = setInterval(pollNotifications, 5000);
}

async function pollNotifications() {
  if (!AppState.user) return;
  try {
    const list = await api('/api/notifications');
    AppState.notifications = list;
    const unread = list.filter(n => !n.read).length;
    AppState.unreadCount = unread;

    const badge = document.getElementById('navNotifBadge');
    if (badge) {
      if (unread > 0) {
        badge.textContent = unread;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }

    // Check if claimant has an OTP notification
    const otpNotif = list.find(n => !n.read && n.type === 'otp' && n.text.includes(':'));
    const otpDisplay = document.getElementById('lostOtpDisplay');
    if (otpNotif && otpDisplay) {
      const code = otpNotif.text.split(':').pop().trim();
      otpDisplay.textContent = code;
    }
  } catch (err) {
    console.error('Notif poll error:', err);
  }
}

async function openNotificationsPanel() {
  const panel = document.getElementById('notificationsDropdown');
  panel.classList.toggle('hidden');
  if (!panel.classList.contains('hidden')) {
    renderNotificationsList();
    // Mark read
    try {
      await api('/api/notifications/read', { method: 'POST' });
      AppState.unreadCount = 0;
      document.getElementById('navNotifBadge')?.classList.add('hidden');
    } catch (_) {}
  }
}

function renderNotificationsList() {
  const container = document.getElementById('notificationsList');
  if (!container) return;

  if (AppState.notifications.length === 0) {
    container.innerHTML = `<div class="p-6 text-center text-xs text-[#556B2F]">No notifications yet.</div>`;
    return;
  }

  container.innerHTML = AppState.notifications.map(n => {
    const icon = n.type === 'match' ? '⚡' :
                 n.type === 'ping' ? '🔔' :
                 n.type === 'otp' ? '🔒' :
                 n.type === 'completed' ? '🎉' : '💬';
    return `
      <div onclick="handleNotificationClick('${n.link}')" 
           class="p-3 border-b border-[#3D4D29]/10 hover:bg-white/80 cursor-pointer transition-colors ${!n.read ? 'bg-amber-500/10' : ''}">
        <div class="flex items-start gap-2">
          <span class="text-base">${icon}</span>
          <div class="flex-1">
            <p class="text-xs text-[#283618] font-medium leading-snug">${n.text}</p>
            <span class="text-[9px] text-[#556B2F]">${n.created_at}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function handleNotificationClick(link) {
  document.getElementById('notificationsDropdown').classList.add('hidden');
  if (link && link.startsWith('/#claims/')) {
    const claimId = link.replace('/#claims/', '');
    openClaimScreen(claimId);
  } else if (link === '/#lost') {
    navTo('lost');
  } else if (link === '/#found') {
    navTo('found');
  } else if (link === '/#completed') {
    navTo('completed');
  }
}

// ─── Completed Database Archive ────────────────────────────────────────────

async function loadCompletedArchive() {
  const container = document.getElementById('completedTransactionsList');
  if (!container) return;
  container.innerHTML = `<div class="p-8 text-center text-xs text-[#556B2F]">Loading completed archive from completed.db...</div>`;

  try {
    const list = await api('/api/completed');
    AppState.completedTransactions = list;

    if (list.length === 0) {
      container.innerHTML = `
        <div class="glass-card rounded-2xl p-8 text-center">
          <p class="text-sm text-[#556B2F]">No completed transactions yet. Completed items will appear here once handed over via OTP verification.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = list.map(t => {
      const lost = t.lost_snapshot || {};
      const found = t.found_snapshot || {};
      return `
        <div class="kraft-luggage-tag rounded-xl p-5 border border-[#15803d] shadow-lg mb-4">
          <div class="flex items-center justify-between mb-2 pb-2 border-b border-[#5c4033]/20">
            <span class="stamp-badge-reunited">[ REUNITED ✓ ]</span>
            <span class="text-[10px] font-mono text-emerald-900 font-bold bg-emerald-100 px-2 py-0.5 rounded">Tx #${t.id}</span>
          </div>
          <h4 class="font-serif-heading font-bold text-lg text-[#283618] capitalize mb-1">
            ${(lost.category_norm || 'Item').replace('_', ' ')}
          </h4>
          <p class="text-xs text-[#4a3418] mb-3">"${lost.description_raw}"</p>
          <div class="text-[11px] grid grid-cols-2 gap-2 text-[#5c4033] mb-3">
            <div><strong>Lost Owner:</strong> ${lost.person_name}</div>
            <div><strong>Finder:</strong> ${found.person_name}</div>
            <div><strong>Handover Location:</strong> ${t.meeting_place || 'Campus'}</div>
            <div><strong>Completed At:</strong> ${t.completed_at}</div>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    container.innerHTML = `<div class="p-6 text-red-700 text-xs">${err.message}</div>`;
  }
}

// ─── Navigation & Router ───────────────────────────────────────────────────

function navTo(tab) {
  AppState.activeTab = tab;
  window.location.hash = tab;

  // Toggle visible sections
  const views = ['mapView', 'lostView', 'foundView', 'completedView'];
  views.forEach(v => {
    const el = document.getElementById(v);
    if (el) el.classList.add('hidden');
  });

  const activeEl = document.getElementById(`${tab}View`);
  if (activeEl) activeEl.classList.remove('hidden');

  // Update nav buttons
  ['map', 'lost', 'found', 'completed'].forEach(t => {
    const btn = document.getElementById(`navBtn_${t}`);
    if (btn) {
      if (t === tab) {
        btn.classList.add('bg-white', 'shadow-xs', 'font-bold');
        btn.classList.remove('font-medium');
      } else {
        btn.classList.remove('bg-white', 'shadow-xs', 'font-bold');
        btn.classList.add('font-medium');
      }
    }
  });

  if (tab === 'map') {
    if (AppState.map) AppState.map.invalidateSize();
    loadMapReports();
    loadHotspotStats();
  } else if (tab === 'lost') {
    setLostTab(currentLostTab);
  } else if (tab === 'found') {
    setFoundTab(currentFoundTab);
  } else if (tab === 'completed') {
    loadCompletedArchive();
  }
}

function handleHashRoute() {
  const hash = window.location.hash.replace('#', '') || 'map';
  if (hash.startsWith('claims/')) {
    const id = hash.replace('claims/', '');
    openClaimScreen(id);
    navTo('map');
  } else if (['map', 'lost', 'found', 'completed'].includes(hash)) {
    navTo(hash);
  } else {
    navTo('map');
  }
}

window.addEventListener('hashchange', handleHashRoute);

// ─── Modal Openers ─────────────────────────────────────────────────────────

function openLostModal() {
  document.getElementById('lostModal').classList.remove('hidden');
  if (AppState.user) {
    document.getElementById('lostPersonName').value = AppState.user.name;
  }
}

function closeLostModal() {
  document.getElementById('lostModal').classList.add('hidden');
}

function openFoundModal() {
  document.getElementById('foundModal').classList.remove('hidden');
  if (AppState.user) {
    document.getElementById('foundPersonName').value = AppState.user.name;
  }
  // Default to current time formatted
  const nowStr = new Date().toLocaleString('en-US', { hour: 'numeric', minute: 'numeric', hour12: true }) + ' today';
  document.getElementById('foundEventTime').value = nowStr;
}

function closeFoundModal() {
  document.getElementById('foundModal').classList.add('hidden');
}

function launchConfetti() {
  if (typeof confetti === 'function') {
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 }
    });
  }
}

// ─── Boot ──────────────────────────────────────────────────────────────────

window.addEventListener('DOMContentLoaded', () => {
  checkAuth();
  lucide.createIcons();
});
