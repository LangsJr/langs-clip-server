'use strict';
/**
 * auth.js — hashing kata sandi (PBKDF2, Node crypto bawaan) + sesi.
 *
 * Format hash yang disimpan: "pbkdf2$<salt-hex>$<hash-hex>"
 * (100.000 iterasi, sha256, salt 32 byte, hash 64 byte).
 * Kata sandi plain TIDAK PERNAH disimpan, dan hash/salt TIDAK
 * PERNAH dikirim ke klien — pemeriksaan kata sandi selalu terjadi
 * di server.
 *
 * Sesi: token acak 32 byte (hex), disimpan di tabel sessions dengan
 * masa berlaku 30 hari. Token dikirim lewat cookie HttpOnly
 * `lc_session` (dan diterima juga lewat header Authorization:
 * Bearer untuk klien API). Cookie Secure hanya di production (https).
 */
const crypto = require('crypto');

const SESSION_COOKIE = 'lc_session';
const SESSION_DAYS = 30;

function hashPassword(password) {
  const salt = crypto.randomBytes(32);
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha256');
  return `pbkdf2$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  try {
    const parts = String(stored || '').split('$');
    if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
    const salt = Buffer.from(parts[1], 'hex');
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha256');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch (e) {
    return false;
  }
}

function newSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function newId() {
  return crypto.randomUUID();
}

function parseCookies(req) {
  const out = {};
  const header = req.headers && req.headers.cookie;
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function sessionTokenFromRequest(req) {
  const cookies = parseCookies(req);
  if (cookies[SESSION_COOKIE]) return cookies[SESSION_COOKIE];
  const auth = req.headers && req.headers.authorization;
  if (auth && auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return null;
}

function setSessionCookie(res, token) {
  const attrs = [
    `${SESSION_COOKIE}=${token}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${SESSION_DAYS * 24 * 3600}`,
    'SameSite=Lax',
  ];
  if (process.env.NODE_ENV === 'production') attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res) {
  const attrs = [
    `${SESSION_COOKIE}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
    'SameSite=Lax',
  ];
  if (process.env.NODE_ENV === 'production') attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function sessionExpiry() {
  return new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
}

module.exports = {
  SESSION_COOKIE,
  SESSION_DAYS,
  hashPassword,
  verifyPassword,
  newSessionToken,
  newId,
  sessionTokenFromRequest,
  setSessionCookie,
  clearSessionCookie,
  sessionExpiry,
};
