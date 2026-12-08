export const API_URL =
  import.meta.env.VITE_API_URL || 'https://groupe-atelier-devoir-bilan.onrender.com';

export function deconnecter() {
  localStorage.removeItem('token');
  localStorage.removeItem('utilisateur');
  window.location.href = '/compte';
}

// fetch vers l'API : ajoute le token s'il existe et déconnecte si la session a expiré
export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem('token');
  const headers = { ...(options.headers || {}) };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const reponse = await fetch(`${API_URL}${path}`, { ...options, headers });

  // 401 avec un token = session expirée ou invalide
  if (reponse.status === 401 && token) {
    deconnecter();
  }
  return reponse;
}
