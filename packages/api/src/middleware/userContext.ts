import { Request, Response, NextFunction } from 'express';
import { UserContext } from '../types/express';
import logger from '../utils/logger';

// Extend Express Request to include user
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: UserContext;
    }
  }
}

/**
 * Middleware to extract user context from OAuth2 proxy headers.
 *
 * oauth2-proxy passes the following headers when configured with:
 * --pass-user-headers=true and --set-xauthrequest=true
 *
 * Headers:
 * - X-Forwarded-User: username
 * - X-Forwarded-Email: user email
 * - X-Forwarded-Groups: comma-separated groups
 * - X-Forwarded-Preferred-Username: display name
 * - X-Forwarded-Access-Token: OAuth access token (optional)
 */
export function userContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const username = req.headers['x-forwarded-user'] as string | undefined;
  const email = req.headers['x-forwarded-email'] as string | undefined;
  const groups = req.headers['x-forwarded-groups'] as string | undefined;
  const displayName = req.headers['x-forwarded-preferred-username'] as string | undefined;
  const accessToken = req.headers['x-forwarded-access-token'] as string | undefined;

  if (username || email) {
    req.user = {
      username: username || email?.split('@')[0] || 'anonymous',
      email: email || '',
      groups: groups ? groups.split(',').map(g => g.trim()) : [],
      displayName: displayName || username,
      accessToken,
    };

    logger.debug('User context extracted from headers', {
      username: req.user.username,
      email: req.user.email,
      groups: req.user.groups,
    });
  }

  next();
}

/**
 * Development middleware that creates a mock user context.
 * Use this for local development without oauth2-proxy.
 *
 * Enable by setting AUTH_DEV_USER=true in environment.
 */
export function devUserMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (process.env.AUTH_DEV_USER === 'true' && !req.user) {
    req.user = {
      username: process.env.AUTH_DEV_USERNAME || 'dev-user',
      email: process.env.AUTH_DEV_EMAIL || 'dev@localhost',
      groups: (process.env.AUTH_DEV_GROUPS || 'developers').split(','),
      displayName: process.env.AUTH_DEV_DISPLAY_NAME || 'Development User',
    };

    logger.debug('Using development user context', {
      username: req.user.username,
    });
  }

  next();
}

/**
 * Middleware to require authentication.
 * Returns 401 if no user context is present.
 *
 * Use this on routes that require authentication:
 * router.post('/comments', requireAuth, handler);
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({
      error: 'Authentication required',
      message: 'You must be logged in to access this resource',
    });
    return;
  }

  next();
}

/**
 * Middleware to require specific group membership.
 *
 * Usage:
 * router.delete('/sessions/:id', requireGroups(['admin', 'security-lead']), handler);
 */
export function requireGroups(allowedGroups: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'Authentication required',
        message: 'You must be logged in to access this resource',
      });
      return;
    }

    const hasGroup = req.user.groups.some(group => allowedGroups.includes(group));

    if (!hasGroup) {
      res.status(403).json({
        error: 'Forbidden',
        message: `Access requires membership in one of: ${allowedGroups.join(', ')}`,
      });
      return;
    }

    next();
  };
}

/**
 * Helper to get current user's display name for author fields.
 * Falls back to username if display name is not available.
 */
export function getAuthorName(req: Request, fallback?: string): string {
  if (req.user) {
    return req.user.displayName || req.user.username;
  }
  return fallback || 'anonymous';
}

/**
 * Helper to get current user's email.
 */
export function getUserEmail(req: Request): string | undefined {
  return req.user?.email;
}
