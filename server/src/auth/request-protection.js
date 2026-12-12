const attemptWindow = 15 * 60 * 1000;
const maxAttempts = 20;
const maxTrackedIps = 10_000;

export function limitCredentialAttempts() {
  const attemptsByIp = new Map();
  let nextCleanup = 0;

  return (request, response, next) => {
    const now = Date.now();
    if (now >= nextCleanup) {
      for (const [ip, attempts] of attemptsByIp) {
        if (attempts.expiresAt <= now) attemptsByIp.delete(ip);
      }
      nextCleanup = now + 60_000;
    }

    // Express uses the direct peer address unless trusted proxies are explicitly configured.
    const ip = request.ip;
    let attempts = attemptsByIp.get(ip);
    if (!attempts || attempts.expiresAt <= now) {
      if (!attempts && attemptsByIp.size >= maxTrackedIps) {
        response.set('Retry-After', '60');
        return response.status(429).json({ message: 'Too many attempts. Please try again shortly.' });
      }
      attempts = { count: 0, expiresAt: now + attemptWindow };
      attemptsByIp.set(ip, attempts);
    }

    if (attempts.count >= maxAttempts) {
      response.set('Retry-After', String(Math.ceil((attempts.expiresAt - now) / 1000)));
      return response.status(429).json({ message: 'Too many attempts. Please try again later.' });
    }

    attempts.count += 1;
    return next();
  };
}

export function protectWrites(secureCookies) {
  return (request, response, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();

    const site = request.get('Sec-Fetch-Site');
    const origin = request.get('Origin');
    // Secure-cookie deployments accept their public HTTPS origin even when TLS ends at a proxy.
    const protocol = secureCookies ? 'https' : request.protocol;
    const target = `${protocol}://${request.get('Host')}`;
    if ((site && site !== 'same-origin') || (origin && origin !== target)) {
      return response.status(403).json({ message: 'Cross-origin writes are not accepted.' });
    }

    return next();
  };
}
