/**
 * auth.js
 *
 * Accounts with two modes:
 *
 *  - Remote (cross-device): when EXPO_PUBLIC_FINEXIS_API_URL is set, accounts
 *    live on that server, so the same email/password works on every phone.
 *  - Local (offline): with no server configured, users live in AsyncStorage and
 *    passwords are salted SHA-256 digests from expo-crypto.
 *
 * Remote is tried first and any network failure falls back to the local store,
 * so the app never becomes unusable without a connection.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

import { t } from './i18n';
import {
  isRemoteAuthEnabled,
  remoteSession,
  remoteSignIn,
  remoteSignOut,
  remoteSignUp,
  remoteUpdateUser,
} from './remoteAuth';

const USERS_KEY = '@finexis/auth/users';
const SESSION_KEY = '@finexis/auth/session';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Map server error codes onto the Bulgarian messages the UI already shows. */
const REMOTE_ERRORS = {
  NAME_REQUIRED: 'auth.errName',
  EMAIL_INVALID: 'auth.errEmail',
  PASSWORD_TOO_SHORT: 'auth.errPassword',
  EMAIL_TAKEN: 'auth.errExists',
  NO_ACCOUNT: 'auth.errNoAccount',
  WRONG_PASSWORD: 'auth.errWrongPassword',
};

function translateRemoteError(error) {
  const key = REMOTE_ERRORS[error?.code];
  return new Error(key ? t(key) : t('auth.errGeneric'));
}

function isNetworkError(error) {
  return !error?.status;
}

function randomId() {
  if (typeof Crypto.randomUUID === 'function') return Crypto.randomUUID();
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function normaliseEmail(email) {
  return String(email || '').trim().toLowerCase();
}

async function readUsers() {
  try {
    const raw = await AsyncStorage.getItem(USERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeUsers(users) {
  await AsyncStorage.setItem(USERS_KEY, JSON.stringify(users));
}

async function hashPassword(password, salt) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${password}`);
}

/** Strip the credential fields before handing a user to the UI. */
function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    onboarded: Boolean(user.onboarded),
  };
}

export async function hasAccounts() {
  const users = await readUsers();
  return users.length > 0;
}

export async function signUp({ name, email, password }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = normaliseEmail(email);

  if (cleanName.length < 2) throw new Error(t('auth.errName'));
  if (!EMAIL_RE.test(cleanEmail)) throw new Error(t('auth.errEmail'));
  if (String(password || '').length < 6) throw new Error(t('auth.errPassword'));

  if (isRemoteAuthEnabled()) {
    try {
      return await remoteSignUp({ name: cleanName, email: cleanEmail, password });
    } catch (error) {
      if (!isNetworkError(error)) throw translateRemoteError(error);
      // Server unreachable: fall through to a local account.
    }
  }

  const users = await readUsers();
  if (users.some((user) => user.email === cleanEmail)) {
    throw new Error(t('auth.errExists'));
  }

  const salt = randomId();
  const user = {
    id: `user_${randomId()}`,
    name: cleanName,
    email: cleanEmail,
    salt,
    passwordHash: await hashPassword(password, salt),
    onboarded: false,
    createdAt: new Date().toISOString(),
  };

  await writeUsers([...users, user]);
  await AsyncStorage.setItem(SESSION_KEY, user.id);
  return publicUser(user);
}

export async function signIn({ email, password }) {
  const cleanEmail = normaliseEmail(email);
  if (!EMAIL_RE.test(cleanEmail)) throw new Error(t('auth.errEmail'));

  if (isRemoteAuthEnabled()) {
    try {
      return await remoteSignIn({ email: cleanEmail, password });
    } catch (error) {
      if (!isNetworkError(error)) throw translateRemoteError(error);
      // Server unreachable: fall through to the local account, if any.
    }
  }

  const users = await readUsers();
  const user = users.find((candidate) => candidate.email === cleanEmail);
  if (!user) throw new Error(t('auth.errNoAccount'));

  const hash = await hashPassword(password, user.salt);
  if (hash !== user.passwordHash) throw new Error(t('auth.errWrongPassword'));

  await AsyncStorage.setItem(SESSION_KEY, user.id);
  return publicUser(user);
}

export async function getSession() {
  if (isRemoteAuthEnabled()) {
    const remote = await remoteSession();
    if (remote) return remote;
  }

  try {
    const id = await AsyncStorage.getItem(SESSION_KEY);
    if (!id) return null;
    const users = await readUsers();
    return publicUser(users.find((user) => user.id === id));
  } catch {
    return null;
  }
}

export async function signOut() {
  if (isRemoteAuthEnabled()) {
    await remoteSignOut();
  }
  await AsyncStorage.removeItem(SESSION_KEY);
}

/** Patch the signed-in user's record (used to flag onboarding as done). */
export async function updateUser(patch) {
  if (isRemoteAuthEnabled()) {
    try {
      const remote = await remoteUpdateUser(patch);
      if (remote) return remote;
    } catch {
      // Fall through to the local record.
    }
  }

  const id = await AsyncStorage.getItem(SESSION_KEY);
  if (!id) return null;

  const users = await readUsers();
  const index = users.findIndex((user) => user.id === id);
  if (index === -1) return null;

  const next = { ...users[index], ...patch, id: users[index].id, email: users[index].email };
  users[index] = next;
  await writeUsers(users);
  return publicUser(next);
}
