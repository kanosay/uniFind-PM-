import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { Router } from 'express';
import { writeAudit } from '@unifind/shared/audit';
import { authenticate, signToken, ROLES } from '@unifind/shared/auth';
import { badRequest, conflict, forbidden, notFound, notImplemented, unauthorized } from '@unifind/shared/errors';
import { requireString } from '@unifind/shared/validate';
import * as users from './dao/userDao.js';
import { googleMode } from './google.js';

export const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const GOOGLE_MODE = googleMode({ clientId: process.env.GOOGLE_CLIENT_ID, allowMock: process.env.ALLOW_MOCK_GOOGLE });
const googleClient = GOOGLE_MODE === 'verify' ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID) : null;
if (GOOGLE_MODE === 'mock') console.warn('[auth] ALLOW_MOCK_GOOGLE=true: Google tokens are NOT verified. Never enable this outside local testing.');

// POST /auth/register – public self-registration creates a *student* (registered user).
router.post('/register', async (req, res) => {
  const email = requireString(req.body, 'email', { max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw badRequest('email is not valid');
  const password = requireString(req.body, 'password', { min: 8, max: 128 });
  const displayName = requireString(req.body, 'displayName', { min: 1, max: 80 });

  let user;
  try {
    user = await users.create({ email, passwordHash: await bcrypt.hash(password, 10), displayName, role: ROLES.STUDENT });
  } catch (err) {
    if (err.code === '23505') throw conflict('An account with this email already exists');
    throw err;
  }
  await writeAudit({ actor: user, action: 'user.register', entityType: 'user', entityId: user.id });
  res.status(201).json({ user, token: signToken(user) });
});

// POST /auth/login
router.post('/login', async (req, res) => {
  const email = requireString(req.body, 'email', { max: 254 }).toLowerCase();
  const password = requireString(req.body, 'password', { max: 128 });
  const row = await users.findByEmailWithHash(email);
  if (row && !row.passwordHash) throw unauthorized('This account uses Google sign-in. Use "Continue with Google".');
  const ok = row && (await bcrypt.compare(password, row.passwordHash));
  if (!ok) throw unauthorized('Invalid email or password');
  const { passwordHash, ...user } = row;
  await writeAudit({ actor: user, action: 'user.login', entityType: 'user', entityId: user.id });
  res.json({ user, token: signToken(user) });
});

// POST /auth/google – Google OAuth login
// Without GOOGLE_CLIENT_ID, a mock token is accepted only when ALLOW_MOCK_GOOGLE=true (see google.js)
router.post('/google', async (req, res) => {
  const { credential } = req.body; // Google ID token from frontend

  if (!credential) {
    throw badRequest('Google credential is required');
  }

  let ticket;
  let googleUser;

  if (GOOGLE_MODE === 'verify') {
    // Verify the ID token with Google
    try {
      ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      googleUser = ticket.getPayload();
    } catch (err) {
      throw unauthorized('Invalid Google token');
    }
  } else if (GOOGLE_MODE === 'mock') {
    // Opt-in local testing: decode without verification
    try {
      const parts = credential.split('.');
      if (parts.length !== 3) throw new Error('Invalid token format');
      googleUser = JSON.parse(Buffer.from(parts[1], 'base64').toString());
      console.warn('[auth] Dev mode: Google token NOT verified!');
    } catch (err) {
      throw unauthorized('Invalid Google token format');
    }
  } else {
    throw notImplemented('Google login not configured');
  }

  if (!googleUser?.email) {
    throw unauthorized('Google account must have an email');
  }

  const email = googleUser.email.toLowerCase();
  const displayName = googleUser.name || googleUser.given_name || 'Google User';
  const googleId = googleUser.sub;

  // Find or create user. Only the public projection (findById / create) is ever returned to the client.
  const existing = await users.findByEmailWithHash(email);
  let user;
  if (!existing) {
    user = await users.create({ email, passwordHash: null, displayName, role: ROLES.STUDENT, googleId });
    await writeAudit({ actor: user, action: 'user.register', entityType: 'user', entityId: user.id, details: { provider: 'google' } });
  } else {
    if (existing.googleId && existing.googleId !== googleId) throw conflict('This email is linked to a different Google account');
    if (!existing.googleId) {
      // Linking hands the Google identity this account; only do it when Google vouches for the email.
      if (googleUser.email_verified !== true) throw forbidden('Google has not verified this email address');
      await users.linkGoogleId(existing.id, googleId);
    }
    user = await users.findById(existing.id);
  }

  await writeAudit({ actor: user, action: 'user.login', entityType: 'user', entityId: user.id, details: { provider: 'google' } });
  res.json({ user, token: signToken(user) });
});

// GET /auth/me
router.get('/me', authenticate, async (req, res) => {
  const user = await users.findById(req.user.id);
  if (!user) throw notFound('User no longer exists');
  res.json({ user });
});
