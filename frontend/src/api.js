// API Client for gotIT* Lost and Found Web App

const API_BASE = (window.location.port === '5173') 
  ? '' 
  : (window.location.port !== '8000') 
    ? 'http://127.0.0.1:8000' 
    : '';

async function fetchJSON(url, options = {}) {
  const fullUrl = url.startsWith('http') ? url : `${API_BASE}${url}`;
  const defaultHeaders = {
    'Accept': 'application/json',
  };
  if (options.body && typeof options.body === 'string') {
    defaultHeaders['Content-Type'] = 'application/json';
  }

  const res = await fetch(fullUrl, {
    credentials: 'include',
    ...options,
    headers: {
      ...defaultHeaders,
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    // Return null for auth check without throwing
    if (url.includes('/auth/me')) {
      return null;
    }
  }

  if (!res.ok) {
    let errorDetail = res.statusText;
    try {
      const errData = await res.json();
      errorDetail = errData.detail || JSON.stringify(errData);
    } catch (e) {
      // ignore
    }
    const error = new Error(errorDetail);
    error.status = res.status;
    throw error;
  }

  return res.json();
}

export const api = {
  // Auth
  getMe: () => fetchJSON('/auth/me'),
  login: (username, pin) => fetchJSON('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, pin })
  }),
  register: (username, name, pin) => fetchJSON('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, name, pin })
  }),
  logout: () => fetchJSON('/auth/logout', { method: 'POST' }),

  // Map & Telemetry
  getZones: () => fetchJSON('/api/zones'),
  getPoints: (type = '', category = '') => {
    const params = new URLSearchParams();
    if (type) params.append('type', type);
    if (category) params.append('category', category);
    return fetchJSON(`/api/map/reports?${params.toString()}`);
  },
  getHotspots: () => fetchJSON('/api/stats/hotspots'),

  // Reports
  getAllReports: async (type = '', status = '') => {
    // Fetches all reports by combining lost and found if no type specified
    if (type === 'lost') {
      const p = new URLSearchParams({ type: 'lost', limit: '300' });
      if (status) p.append('status', status);
      return fetchJSON(`/api/reports/all?${p.toString()}`);
    } else if (type === 'found') {
      const p = new URLSearchParams({ type: 'found', limit: '300' });
      if (status) p.append('status', status);
      return fetchJSON(`/api/reports/all?${p.toString()}`);
    } else {
      const [lost, found] = await Promise.all([
        fetchJSON(`/api/reports/all?type=lost&limit=300`).catch(() => []),
        fetchJSON(`/api/reports/all?type=found&limit=300`).catch(() => []),
      ]);
      return [...lost, ...found];
    }
  },
  getMine: (type = '', tab = 'pending') => {
    const p = new URLSearchParams();
    if (type) p.append('type', type);
    if (tab) p.append('tab', tab);
    return fetchJSON(`/api/reports/mine?${p.toString()}`);
  },
  getCompleted: () => fetchJSON('/api/completed'),
  getMatches: (reportId) => fetchJSON(`/api/reports/${reportId}/matches`),

  createReport: (data) => {
    if (data.type === 'found') {
      return fetchJSON('/api/found', {
        method: 'POST',
        body: JSON.stringify({
          person_name: data.person_name,
          category_raw: data.category_raw,
          description_raw: data.description_raw,
          location_text: data.location_text,
          event_time: data.event_time,
          verification_question: data.verification_question || 'Describe identifying marks',
          lat: data.lat,
          lng: data.lng,
        })
      });
    } else {
      return fetchJSON('/api/lost', {
        method: 'POST',
        body: JSON.stringify({
          person_name: data.person_name,
          category_raw: data.category_raw,
          description_raw: data.description_raw,
          location_text: data.location_text,
          event_time: data.event_time,
          lat: data.lat,
          lng: data.lng,
        })
      });
    }
  },

  // Claims
  createClaim: (lostId, foundId) => {
    const lId = Number(lostId);
    const fId = Number(foundId);
    if (!lId || !fId) {
      throw new Error(`Both Lost report ID and Found report ID are required to open a claim (got lost_id=${lostId}, found_id=${foundId})`);
    }
    return fetchJSON('/api/claims', {
      method: 'POST',
      body: JSON.stringify({ lost_id: lId, found_id: fId })
    });
  },
  getClaim: (claimId) => fetchJSON(`/api/claims/${claimId}`),
  submitAnswer: (claimId, answerText) => fetchJSON(`/api/claims/${claimId}/answer`, {
    method: 'POST',
    body: JSON.stringify({ answer_text: answerText, answer: answerText })
  }),
  reviewAnswer: (claimId, approved) => fetchJSON(`/api/claims/${claimId}/decision`, {
    method: 'POST',
    body: JSON.stringify({ approved, decision: approved ? 'approve' : 'reject' })
  }),
  getMessages: (claimId) => fetchJSON(`/api/claims/${claimId}/messages`),
  sendMessage: (claimId, text) => fetchJSON(`/api/claims/${claimId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ text, message: text })
  }),
  setMeeting: (claimId, zoneId, lat, lng) => fetchJSON(`/api/claims/${claimId}/meeting`, {
    method: 'POST',
    body: JSON.stringify({ zone_id: zoneId, lat, lng })
  }),
  issueOtp: (claimId) => fetchJSON(`/api/claims/${claimId}/otp`, { method: 'POST' }),
  verifyOtp: (claimId, otp) => fetchJSON(`/api/claims/${claimId}/otp/verify`, {
    method: 'POST',
    body: JSON.stringify({ otp })
  }),
  cancelClaim: (claimId) => fetchJSON(`/api/claims/${claimId}/cancel`, { method: 'POST' }),

  // Pings
  pingOwner: (foundId, lostId) => fetchJSON(`/api/found/${foundId}/ping/${lostId}`, { method: 'POST' }),

  // Notifications
  getNotifications: () => fetchJSON('/api/notifications'),
  markNotificationRead: (id) => fetchJSON('/api/notifications/read', {
    method: 'POST',
    body: JSON.stringify({ notification_id: id })
  }),
  markAllNotificationsRead: () => fetchJSON('/api/notifications/read-all', { method: 'POST' }).catch(() => {}),
};
