export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') || 'http://localhost:4000';

async function apiRequest(path, options) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  if (response.status === 204) {
    return undefined;
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }

  return payload.data !== undefined ? payload.data : payload;
}

export const api = {
  health: async () => {
    const res = await fetch(`${API_BASE_URL}/api/health`, { cache: 'no-store' });
    const body = await res.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      throw new Error(`Unexpected health check response (${res.status})`);
    }
    return body;
  },

  pods: {
    list: () => apiRequest('/api/pods'),
    create: (input) =>
      apiRequest('/api/pods', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id, input) =>
      apiRequest(`/api/pods/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    remove: (id) =>
      apiRequest(`/api/pods/${id}`, { method: 'DELETE' }),
  },

  employees: {
    list: (params) => {
      const qs = new URLSearchParams();
      if (params?.search) qs.set('search', params.search);
      if (params?.podId) qs.set('podId', params.podId);
      if (params?.role) qs.set('role', params.role);
      const query = qs.toString();
      return apiRequest(`/api/employees${query ? `?${query}` : ''}`);
    },
    create: (input) =>
      apiRequest('/api/employees', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id, input) =>
      apiRequest(`/api/employees/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    remove: (id) =>
      apiRequest(`/api/employees/${id}`, { method: 'DELETE' }),
  },

  shifts: {
    list: () => apiRequest('/api/shifts'),
    create: (input) =>
      apiRequest('/api/shifts', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id, input) =>
      apiRequest(`/api/shifts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    remove: (id) =>
      apiRequest(`/api/shifts/${id}`, { method: 'DELETE' }),
  },

  processes: {
    list: () => apiRequest('/api/processes'),
    create: (input) =>
      apiRequest('/api/processes', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id, input) =>
      apiRequest(`/api/processes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    remove: (id) =>
      apiRequest(`/api/processes/${id}`, { method: 'DELETE' }),
  },

  brands: {
    list: (params) => {
      const qs = new URLSearchParams();
      if (params?.search) qs.set('search', params.search);
      const query = qs.toString();
      return apiRequest(`/api/brands${query ? `?${query}` : ''}`);
    },
    create: (input) =>
      apiRequest('/api/brands', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id, input) =>
      apiRequest(`/api/brands/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    remove: (id) =>
      apiRequest(`/api/brands/${id}`, { method: 'DELETE' }),
    addProcess: (brandId, input) =>
      apiRequest(`/api/brands/${brandId}/processes`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    updateProcess: (brandId, brandProcessId, input) =>
      apiRequest(`/api/brands/${brandId}/processes/${brandProcessId}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    removeProcess: (brandId, brandProcessId) =>
      apiRequest(`/api/brands/${brandId}/processes/${brandProcessId}`, {
        method: 'DELETE',
      }),
    addOverride: (brandId, brandProcessId, input) =>
      apiRequest(
        `/api/brands/${brandId}/processes/${brandProcessId}/overrides`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
      ),
    removeOverride: (brandId, brandProcessId, overrideId) =>
      apiRequest(
        `/api/brands/${brandId}/processes/${brandProcessId}/overrides/${overrideId}`,
        { method: 'DELETE' },
      ),
    previewCalendarDay: (brandId, brandProcessId, date) =>
      apiRequest(
        `/api/brands/${brandId}/processes/${brandProcessId}/calendar-preview?date=${encodeURIComponent(date)}`,
      ),
  },

  holidays: {
    list: (params) => {
      const qs = new URLSearchParams();
      if (params?.brandId) qs.set('brandId', params.brandId);
      if (params?.year) qs.set('year', String(params.year));
      const query = qs.toString();
      return apiRequest(`/api/holidays${query ? `?${query}` : ''}`);
    },
    create: (input) =>
      apiRequest('/api/holidays', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id, input) =>
      apiRequest(`/api/holidays/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    remove: (id) =>
      apiRequest(`/api/holidays/${id}`, { method: 'DELETE' }),
  },

  leaves: {
    list: (params) => {
      const qs = new URLSearchParams();
      if (params?.employeeId) qs.set('employeeId', params.employeeId);
      if (params?.type) qs.set('type', params.type);
      if (params?.status) qs.set('status', params.status);
      const query = qs.toString();
      return apiRequest(`/api/leaves${query ? `?${query}` : ''}`);
    },
    create: (input) =>
      apiRequest('/api/leaves', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id, input) =>
      apiRequest(`/api/leaves/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    remove: (id) =>
      apiRequest(`/api/leaves/${id}`, { method: 'DELETE' }),
  },

  assignments: {
    list: (params) => {
      const qs = new URLSearchParams();
      if (params?.employeeId) qs.set('employeeId', params.employeeId);
      if (params?.brandId) qs.set('brandId', params.brandId);
      const query = qs.toString();
      return apiRequest(`/api/assignments${query ? `?${query}` : ''}`);
    },
    create: (input) =>
      apiRequest('/api/assignments', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    bulkAssignBrand: (input) =>
      apiRequest('/api/assignments/bulk-brand', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    update: (id, input) =>
      apiRequest(`/api/assignments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    remove: (id) =>
      apiRequest(`/api/assignments/${id}`, { method: 'DELETE' }),
  },

  rosters: {
    list: () => apiRequest('/api/rosters'),
    generate: (input) =>
      apiRequest('/api/rosters/generate', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    getById: (id) => apiRequest(`/api/rosters/${id}`),
    getViews: (id, level) =>
      apiRequest(
        level
          ? `/api/rosters/${id}/views?level=${encodeURIComponent(level)}`
          : `/api/rosters/${id}/views`,
      ),
    validate: (id) =>
      apiRequest(`/api/rosters/${id}/validate`, { method: 'POST' }),
    previewEdit: (id, input) =>
      apiRequest(`/api/rosters/${id}/preview-edit`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    updateEntry: (id, input) =>
      apiRequest(`/api/rosters/${id}/entries`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    previewChangeImpact: (id, input) =>
      apiRequest(`/api/rosters/${id}/change-impact`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    applyChange: (id, input) =>
      apiRequest(`/api/rosters/${id}/apply-change`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    getCoverOptions: (id, brandProcessId, date) =>
      apiRequest(
        `/api/rosters/${id}/cover-options?brandProcessId=${encodeURIComponent(brandProcessId)}&date=${encodeURIComponent(date)}`,
      ),
    publish: (id) =>
      apiRequest(`/api/rosters/${id}/publish`, { method: 'POST' }),
    remove: (id) =>
      apiRequest(`/api/rosters/${id}`, { method: 'DELETE' }),
  },
};
