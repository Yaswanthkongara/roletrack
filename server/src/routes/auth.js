import express from 'express';
import { hashPassword, verifyPassword } from '../auth/passwords.js';
import { limitCredentialAttempts } from '../auth/request-protection.js';
import { User } from '../models/user.js';

const emailFormat = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

function publicUser(user) {
  return user ? { id: user.id, name: user.name, email: user.email } : null;
}

function readCredentials(body, signup = false) {
  const { name, email, password } = body ?? {};
  const errors = {};
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (signup && (!normalizedName || normalizedName.length > 80)) {
    errors.name = 'Enter a name of up to 80 characters.';
  }
  if (normalizedEmail.length > 254 || !emailFormat.test(normalizedEmail)) {
    errors.email = 'Enter a valid email address.';
  }
  if (typeof password !== 'string' || password.length < (signup ? 15 : 1) || password.length > 128) {
    errors.password = signup ? 'Use 15 to 128 characters.' : 'Enter a password of up to 128 characters.';
  }

  return { credentials: { name: normalizedName, email: normalizedEmail, password }, errors };
}

function requireJson(request, response, next) {
  if (!request.is('application/json')) {
    return response.status(415).json({ message: 'Send credentials as application/json.' });
  }
  return next();
}

export function createAuthRouter(sessions) {
  const router = express.Router();
  const limitAttempts = limitCredentialAttempts();

  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/session', async (request, response) => {
    return response.json({ user: publicUser(await sessions.userFor(request)) });
  });

  router.post('/signup', requireJson, limitAttempts, async (request, response) => {
    const { credentials, errors } = readCredentials(request.body, true);
    if (Object.keys(errors).length) {
      return response.status(400).json({ message: 'Check your account details and try again.', errors });
    }

    await User.init();
    const { name, email, password } = credentials;
    const passwordHash = await hashPassword(password);
    let user;
    try {
      user = await User.create({ name, email, passwordHash });
    } catch (error) {
      if (error.code !== 11000) throw error;

      return response.status(409).json({
        message: 'An account already uses this email.',
        errors: { email: 'Sign in with this email, or use another email address.' },
      });
    }

    await sessions.start(request, response, user);
    return response.status(201).json({ user: publicUser(user) });
  });

  router.post('/signin', requireJson, limitAttempts, async (request, response) => {
    const { credentials, errors } = readCredentials(request.body);
    if (Object.keys(errors).length) {
      return response.status(400).json({ message: 'Check your sign-in details and try again.', errors });
    }

    const { email, password } = credentials;
    const user = await User.findOne({ email }).select('+passwordHash');
    const matches = await verifyPassword(password, user?.passwordHash);
    if (!user || !matches) {
      return response.status(401).json({ message: 'Email or password is incorrect.' });
    }

    await sessions.start(request, response, user);
    return response.json({ user: publicUser(user) });
  });

  router.post('/signout', async (request, response) => {
    await sessions.end(request, response);
    return response.status(204).end();
  });

  return router;
}
