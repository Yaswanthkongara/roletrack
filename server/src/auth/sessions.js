import { createHash, randomBytes } from 'node:crypto';
import { Session } from '../models/session.js';

const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
const tokenFormat = /^[a-f0-9]{64}$/;

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function createSessionHandlers(secureCookies) {
  const cookieName = secureCookies ? '__Host-roletrack_session' : 'roletrack_session';
  const cookieOptions = { httpOnly: true, secure: secureCookies, sameSite: 'strict', path: '/' };

  function readHash(request) {
    const cookies = request.get('cookie')?.split(';') ?? [];
    const cookie = cookies.map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
    const token = cookie?.slice(cookieName.length + 1);
    return tokenFormat.test(token ?? '') ? hashToken(token) : null;
  }

  async function revoke(request) {
    const tokenHash = readHash(request);
    if (tokenHash) await Session.deleteOne({ tokenHash });
  }

  async function userFor(request) {
    const tokenHash = readHash(request);
    if (!tokenHash) return null;

    const session = await Session.findOne({ tokenHash, expiresAt: { $gt: new Date() } })
      .populate('userId', 'name email');
    return session?.userId ?? null;
  }

  return {
    userFor,
    async start(request, response, user) {
      await revoke(request);
      const token = randomBytes(32).toString('hex');
      await Session.create({
        userId: user._id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + sessionLifetime),
      });
      response.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionLifetime });
    },
    async end(request, response) {
      await revoke(request);
      response.clearCookie(cookieName, cookieOptions);
    },
    async requireUser(request, response, next) {
      response.set('Cache-Control', 'no-store');
      const user = await userFor(request);
      if (!user) return response.status(401).json({ message: 'Sign in to access your applications.' });

      request.user = user;
      return next();
    },
  };
}
