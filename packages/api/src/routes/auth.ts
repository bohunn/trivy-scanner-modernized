import { Router, Request, Response } from 'express';

const router = Router();

/**
 * GET /api/v1/auth/me
 *
 * Returns the current user's information extracted from OAuth2 proxy headers.
 * Returns 401 if not authenticated.
 */
router.get('/me', (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      authenticated: false,
      error: 'Not authenticated',
      message: 'No user context found. Ensure you are accessing through oauth2-proxy.',
    });
  }

  res.json({
    authenticated: true,
    user: {
      username: req.user.username,
      email: req.user.email,
      displayName: req.user.displayName,
      groups: req.user.groups,
    },
  });
});

/**
 * GET /api/v1/auth/status
 *
 * Returns authentication status without requiring auth.
 * Useful for checking if user is logged in.
 */
router.get('/status', (req: Request, res: Response) => {
  res.json({
    authenticated: !!req.user,
    user: req.user ? {
      username: req.user.username,
      displayName: req.user.displayName,
    } : null,
  });
});

/**
 * GET /api/v1/auth/logout
 *
 * Provides logout URL for oauth2-proxy.
 * The actual logout is handled by oauth2-proxy at /oauth2/sign_out
 */
router.get('/logout', (req: Request, res: Response) => {
  // oauth2-proxy handles logout at /oauth2/sign_out
  // We just provide the URL for the frontend
  const logoutUrl = process.env.OAUTH2_LOGOUT_URL || '/oauth2/sign_out';

  res.json({
    logoutUrl,
    message: 'Redirect to logoutUrl to sign out',
  });
});

/**
 * GET /api/v1/auth/config
 *
 * Returns auth configuration for the frontend.
 * Helps the dashboard know if auth is enabled and how to handle it.
 *
 * For OpenShift OAuth, the logout URL includes a redirect to the OpenShift
 * logout endpoint to fully clear the session (both proxy cookie and IdP session).
 */
router.get('/config', (req: Request, res: Response) => {
  const provider = process.env.OAUTH2_PROVIDER || 'openshift';
  const baseLogoutUrl = process.env.OAUTH2_LOGOUT_URL || '/oauth2/sign_out';

  // Build the full logout URL with proper redirects for OpenShift
  let logoutUrl = baseLogoutUrl;
  const idpLogoutUrl = process.env.OAUTH2_IDP_LOGOUT_URL;

  if (idpLogoutUrl) {
    // If an IdP logout URL is configured, chain the redirects:
    // 1. Clear oauth2-proxy cookie at /oauth2/sign_out
    // 2. Redirect to IdP logout to clear the IdP session
    // The IdP should then redirect back to the app origin
    const appOrigin = process.env.APP_ORIGIN || '';
    const idpLogoutWithRedirect = appOrigin
      ? `${idpLogoutUrl}?redirect_uri=${encodeURIComponent(appOrigin)}`
      : idpLogoutUrl;
    logoutUrl = `${baseLogoutUrl}?rd=${encodeURIComponent(idpLogoutWithRedirect)}`;
  }

  res.json({
    authEnabled: process.env.AUTH_ENABLED === 'true',
    loginUrl: process.env.OAUTH2_LOGIN_URL || '/oauth2/start',
    logoutUrl,
    provider,
  });
});

export default router;
