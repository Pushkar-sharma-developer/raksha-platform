import express from 'express';
import bcrypt from 'bcryptjs';
import { env, redactError } from '../config/env.js';
import { store } from '../db/store.js';
import { authLimiter, clearRoleSession, issueRoleSession, loginLimiter, requireAuth } from '../middleware/auth.js';
import { cleanString, generateNumericCode } from '../middleware/sanitize.js';
import { isValidEmail } from '../middleware/validators.js';
import { sendOtpEmail } from '../services/email.js';

const router = express.Router();

router.post('/signup', authLimiter, async (req, res) => {
  try {
    const name = cleanString(req.body?.name, 100);
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password || '');
    const preferredLanguage = ['en', 'hi', 'hinglish'].includes(req.body?.preferredLanguage)
      ? req.body.preferredLanguage
      : 'en';

    if (!name) return res.status(400).json({ error: 'Please enter your name.' });
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be 8–128 characters.' });
    }

    const existing = await store.findUserByEmail(email);
    if (existing && existing.verified) {
      return res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const otp = generateNumericCode(4);
    const otpHash = await bcrypt.hash(otp, 8);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await store.upsertUser({
      name,
      email,
      passwordHash,
      verified: false,
      otpHash,
      otpExpiresAt,
      otpPurpose: 'signup',
      preferredLanguage
    });

    const mailRes = await sendOtpEmail({ toEmail: email, toName: name, otp, purpose: 'signup' });

    const payload = { ok: true, message: 'Verification OTP sent to your email.' };
    if (!env.IS_PROD && !mailRes.delivered) {
      payload.devOtp = otp;
    }
    return res.json(payload);
  } catch (err) {
    console.error('[Signup Error]', redactError(err));
    return res.status(500).json({ error: 'Could not start signup. Please try again.' });
  }
});

router.post('/signup/verify', authLimiter, async (req, res) => {
  try {
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const otp = cleanString(req.body?.otp, 10);

    const user = await store.findUserByEmail(email);
    if (!user || user.otpPurpose !== 'signup' || !user.otpHash) {
      return res.status(400).json({ error: 'No pending signup verification found.' });
    }
    if (new Date(user.otpExpiresAt) < new Date()) {
      return res.status(400).json({ error: 'OTP expired. Please request a new one.' });
    }

    const match = await bcrypt.compare(otp, user.otpHash);
    if (!match) return res.status(400).json({ error: 'Incorrect OTP code.' });

    const updated = await store.updateUserById(user._id, {
      verified: true,
      otpHash: null,
      otpExpiresAt: null,
      otpPurpose: null
    });

    const { csrfToken } = issueRoleSession(res, {
      role: 'user',
      sub: updated._id,
      email: updated.email,
      name: updated.name
    });

    return res.json({
      authenticated: true,
      csrfToken,
      name: updated.name,
      email: updated.email,
      preferredLanguage: updated.preferredLanguage || 'en'
    });
  } catch (err) {
    console.error('[Signup Verify Error]', redactError(err));
    return res.status(500).json({ error: 'Verification failed.' });
  }
});

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password || '');

    const user = await store.findUserByEmail(email);
    if (!user || !user.verified) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const pwOk = await bcrypt.compare(password, user.passwordHash);
    if (!pwOk) return res.status(401).json({ error: 'Invalid email or password.' });

    const otp = generateNumericCode(4);
    const otpHash = await bcrypt.hash(otp, 8);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await store.updateUserById(user._id, { otpHash, otpExpiresAt, otpPurpose: 'login' });
    const mailRes = await sendOtpEmail({ toEmail: email, toName: user.name, otp, purpose: 'login' });

    const payload = { ok: true, message: 'Login verification OTP sent.' };
    if (!env.IS_PROD && !mailRes.delivered) {
      payload.devOtp = otp;
    }
    return res.json(payload);
  } catch (err) {
    console.error('[Login Error]', redactError(err));
    return res.status(500).json({ error: 'Login failed.' });
  }
});

router.post('/login/verify', authLimiter, async (req, res) => {
  try {
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const otp = cleanString(req.body?.otp, 10);

    const user = await store.findUserByEmail(email);
    if (!user || user.otpPurpose !== 'login' || !user.otpHash) {
      return res.status(400).json({ error: 'No pending login OTP found.' });
    }
    if (new Date(user.otpExpiresAt) < new Date()) {
      return res.status(400).json({ error: 'OTP expired. Please log in again.' });
    }

    const match = await bcrypt.compare(otp, user.otpHash);
    if (!match) return res.status(400).json({ error: 'Incorrect OTP code.' });

    await store.updateUserById(user._id, { otpHash: null, otpExpiresAt: null, otpPurpose: null });

    const { csrfToken } = issueRoleSession(res, {
      role: 'user',
      sub: user._id,
      email: user.email,
      name: user.name
    });

    return res.json({
      authenticated: true,
      csrfToken,
      name: user.name,
      email: user.email,
      preferredLanguage: user.preferredLanguage || 'en'
    });
  } catch (err) {
    console.error('[Login Verify Error]', redactError(err));
    return res.status(500).json({ error: 'Verification failed.' });
  }
});

router.post('/forgot-password', authLimiter, async (req, res) => {
  try {
    const email = cleanString(req.body?.email, 160).toLowerCase();
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' });

    const user = await store.findUserByEmail(email);
    if (!user || !user.verified) {
      return res.json({ ok: true, message: 'If an account exists, a reset code has been sent.' });
    }

    const otp = generateNumericCode(4);
    const otpHash = await bcrypt.hash(otp, 8);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await store.updateUserById(user._id, { otpHash, otpExpiresAt, otpPurpose: 'reset' });
    const mailRes = await sendOtpEmail({ toEmail: email, toName: user.name, otp, purpose: 'reset' });

    const payload = { ok: true, message: 'If an account exists, a reset code has been sent.' };
    if (!env.IS_PROD && !mailRes.delivered) {
      payload.devOtp = otp;
    }
    return res.json(payload);
  } catch (err) {
    console.error('[Forgot Password Error]', redactError(err));
    return res.status(500).json({ error: 'Could not process reset request.' });
  }
});

router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const otp = cleanString(req.body?.otp, 10);
    const newPassword = String(req.body?.newPassword || '');

    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be 8–128 characters.' });
    }

    const user = await store.findUserByEmail(email);
    if (!user || user.otpPurpose !== 'reset' || !user.otpHash) {
      return res.status(400).json({ error: 'Invalid or expired reset request.' });
    }
    if (new Date(user.otpExpiresAt) < new Date()) {
      return res.status(400).json({ error: 'Reset code expired. Request a new one.' });
    }

    const match = await bcrypt.compare(otp, user.otpHash);
    if (!match) return res.status(400).json({ error: 'Incorrect reset code.' });

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await store.updateUserById(user._id, {
      passwordHash,
      otpHash: null,
      otpExpiresAt: null,
      otpPurpose: null,
      sessionInvalidBefore: Date.now()
    });

    return res.json({ ok: true, message: 'Password updated successfully.' });
  } catch (err) {
    console.error('[Reset Password Error]', redactError(err));
    return res.status(500).json({ error: 'Could not reset password.' });
  }
});

router.post('/logout', async (req, res) => {
  await clearRoleSession(req, res, 'user');
  return res.json({ ok: true });
});

router.get('/me', requireAuth('user'), async (req, res) => {
  return res.json({
    authenticated: true,
    name: req.user.name,
    email: req.user.email,
    preferredLanguage: req.user.preferredLanguage || 'en',
    createdAt: req.user.createdAt
  });
});

router.delete('/me', requireAuth('user'), async (req, res) => {
  try {
    await store.deleteUserAndData(req.user._id);
    await clearRoleSession(req, res, 'user');
    await store.createAuditLog({
      actorRole: 'user',
      actorId: req.user._id,
      actorName: 'Account Holder',
      action: 'USER_SELF_DELETED',
      targetType: 'user',
      targetId: req.user._id,
      summary: 'User permanently deleted their account and linked cases.'
    });
    return res.json({ ok: true, message: 'Your account and associated cases have been permanently deleted.' });
  } catch (err) {
    console.error('[Self Delete Error]', redactError(err));
    return res.status(500).json({ error: 'Could not delete account.' });
  }
});

export default router;
