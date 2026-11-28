const BASE_URL = `${import.meta.env.VITE_API_URL || 'https://voloflow-api.onrender.com'}/api`
async function request(endpoint, options = {}) {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  const data = await response.json()

  if (!response.ok) {
    throw new Error(data.message || 'API request failed')
  }

  return data
}

export const api = {
  dashboard: () => request('/dashboard'),
  quotes: () => request('/quotes'),
  clients: () => request('/clients'),

  createClient: (client) =>
    request('/clients', {
      method: 'POST',
      body: JSON.stringify(client),
    }),

  createQuote: (quote) =>
    request('/quotes', {
      method: 'POST',
      body: JSON.stringify(quote),
    }),

  updateQuoteStatus: (id, status) =>
    request(`/quotes/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteQuote: (id) =>
    request(`/quotes/${id}`, {
      method: 'DELETE',
    }),
}

export async function shareQuote(id) {
  const res = await fetch(`${import.meta.env.VITE_API_URL || 'https://voloflow-api.onrender.com'}/api/quotes/${id}/share`, {
    method: "POST",
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message || "Failed to generate share link");
  }

  return data;
}
