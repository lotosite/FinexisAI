/**
 * remoteAuth.js
 *
 * Optional account backend so the same email/password works on every device.
 *
 * The app is offline-first, so this is opt-in: set
 *     EXPO_PUBLIC_FINEXIS_API_URL=https://your-host
 * and accounts are created and verified on that server. When the variable is
 * absent (or the server is unreachable) auth.js falls back to the local
 * AsyncStorage accounts, so the app keeps working with no network.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = (process.env.EXPO_PUBLIC_FINEXIS_API_URL || '').replace(/\/+$/, '');
const TOKEN_KEY = '@finexis/auth/token';

export function isRemoteAuthEnabled() {
  return BASE_URL.length > 0;
}

export function apiBaseUrl() {
  return BASE_URL;
}

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = { Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const error = new Error(payload?.error || `HTTP_${response.status}`);
    error.code = payload?.error || `HTTP_${response.status}`;
    error.status = response.status;
    throw error;
  }

  return payload;
}

export async function getToken() {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

async function setToken(token) {
  if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
  else await AsyncStorage.removeItem(TOKEN_KEY);
}

export async function remoteSignUp({ name, email, password }) {
  const payload = await request('/auth/signup', {
    method: 'POST',
    body: { name, email, password },
  });
  await setToken(payload.token);
  return payload.user;
}

export async function remoteSignIn({ email, password }) {
  const payload = await request('/auth/signin', {
    method: 'POST',
    body: { email, password },
  });
  await setToken(payload.token);
  return payload.user;
}

export async function remoteSession() {
  const token = await getToken();
  if (!token) return null;
  try {
    const payload = await request('/auth/me', { token });
    return payload.user;
  } catch (error) {
    // A rejected token is dead; a network error means "try again later".
    if (error.status === 401) await setToken(null);
    return null;
  }
}

export async function remoteUpdateUser(patch) {
  const token = await getToken();
  if (!token) return null;
  const payload = await request('/auth/me', { method: 'PATCH', body: patch, token });
  return payload.user;
}

export async function remoteSignOut() {
  const token = await getToken();
  if (token) {
    try {
      await request('/auth/signout', { method: 'POST', token });
    } catch {
      // Signing out locally is enough if the server is unreachable.
    }
  }
  await setToken(null);
}
