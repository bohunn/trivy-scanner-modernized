# OAuth2 Proxy Integration Plan

## Overview

Integrate [oauth2-proxy](https://github.com/oauth2-proxy/oauth2-proxy) with Trivy Scanner to provide authentication and user session management.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Kubernetes / Docker                             │
│                                                                              │
│  ┌─────────────┐     ┌─────────────────┐     ┌─────────────────────────┐   │
│  │   Browser   │────▶│  oauth2-proxy   │────▶│      Dashboard          │   │
│  │             │     │                 │     │      (nginx + React)    │   │
│  │             │     │  - OAuth2 flow  │     │                         │   │
│  │             │     │  - Session mgmt │     │  Reads cookie/headers   │   │
│  │             │     │  - Cookie auth  │     │  for user display       │   │
│  └─────────────┘     └────────┬────────┘     └─────────────────────────┘   │
│                               │                                             │
│                               │ X-Forwarded-User                            │
│                               │ X-Forwarded-Email                           │
│                               │ X-Forwarded-Groups                          │
│                               ▼                                             │
│                      ┌─────────────────┐                                    │
│                      │      API        │                                    │
│                      │                 │                                    │
│                      │  - Middleware   │                                    │
│                      │  - User context │                                    │
│                      │  - Auto-author  │                                    │
│                      └─────────────────┘                                    │
└─────────────────────────────────────────────────────────────────────────────┘
```

## oauth2-proxy Configuration

### Supported Providers

oauth2-proxy supports many providers out of the box:
- GitHub
- GitLab
- Google
- Azure AD
- Keycloak
- Generic OIDC
- And many more...

### Example Configuration (GitHub)

```yaml
# oauth2-proxy config
provider: github
client_id: <GITHUB_CLIENT_ID>
client_secret: <GITHUB_CLIENT_SECRET>
cookie_secret: <RANDOM_32_BYTE_SECRET>

# Upstream (where to proxy authenticated requests)
upstreams:
  - http://trivy-dashboard:8080
  - http://trivy-api:3001/api

# Headers to pass to upstream
set_xauthrequest: true
pass_user_headers: true
pass_authorization_header: true

# Cookie settings
cookie_secure: true
cookie_httponly: true
cookie_samesite: lax

# Email domain restriction (optional)
email_domains:
  - "*"  # or specific domain like "company.com"

# GitHub org/team restriction (optional)
github_org: my-org
github_team: security-team
```

### Headers Passed to Upstream

| Header | Description | Example |
|--------|-------------|---------|
| `X-Forwarded-User` | Username | `johndoe` |
| `X-Forwarded-Email` | Email address | `john@example.com` |
| `X-Forwarded-Groups` | Groups/teams | `security-team,developers` |
| `X-Forwarded-Preferred-Username` | Display name | `John Doe` |
| `X-Forwarded-Access-Token` | OAuth access token | `gho_xxxx` |

## Implementation Tasks

### Phase 1: API Middleware

**File:** `packages/api/src/middleware/userContext.ts`

```typescript
import { Request, Response, NextFunction } from 'express';

export interface UserContext {
  username: string;
  email: string;
  groups: string[];
  displayName?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: UserContext;
    }
  }
}

export function userContextMiddleware(req: Request, res: Response, next: NextFunction) {
  const username = req.headers['x-forwarded-user'] as string;
  const email = req.headers['x-forwarded-email'] as string;
  const groups = req.headers['x-forwarded-groups'] as string;
  const displayName = req.headers['x-forwarded-preferred-username'] as string;

  if (username || email) {
    req.user = {
      username: username || email?.split('@')[0] || 'anonymous',
      email: email || '',
      groups: groups ? groups.split(',') : [],
      displayName: displayName || username,
    };
  }

  next();
}
```

### Phase 2: Auto-populate Author Fields

Update repositories/routes to use `req.user` when available:

```typescript
// Example: Adding comment
router.post('/:id/comments', async (req, res) => {
  const { comment, comment_type } = req.body;

  // Auto-populate author from user context
  const author = req.user?.displayName || req.user?.username || req.body.author;

  await commentRepository.addComment({
    vulnerability_id: req.params.id,
    comment,
    comment_type,
    author,
  });
});
```

### Phase 3: Dashboard User Display

**File:** `packages/dashboard/src/hooks/useUser.ts`

```typescript
import { useState, useEffect } from 'react';

interface User {
  username: string;
  email: string;
  displayName?: string;
}

export function useUser(): User | null {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    // Option 1: Fetch from API endpoint
    fetch('/api/v1/auth/me')
      .then(res => res.json())
      .then(setUser)
      .catch(() => setUser(null));

    // Option 2: Read from cookie (if oauth2-proxy exposes user info)
  }, []);

  return user;
}
```

**Add user display to header:**

```tsx
// In Layout.tsx or Header component
const user = useUser();

return (
  <header>
    {/* ... */}
    {user && (
      <div className="user-info">
        <span>{user.displayName || user.username}</span>
        <button onClick={logout}>Logout</button>
      </div>
    )}
  </header>
);
```

### Phase 4: API Endpoint for User Info

```typescript
// packages/api/src/routes/auth.ts
router.get('/me', (req, res) => {
  if (req.user) {
    res.json({
      username: req.user.username,
      email: req.user.email,
      displayName: req.user.displayName,
      groups: req.user.groups,
    });
  } else {
    res.status(401).json({ error: 'Not authenticated' });
  }
});
```

## Deployment Configurations

### Kubernetes (Sidecar Pattern)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: trivy-dashboard
spec:
  template:
    spec:
      containers:
      # oauth2-proxy sidecar
      - name: oauth2-proxy
        image: quay.io/oauth2-proxy/oauth2-proxy:latest
        args:
          - --provider=github
          - --upstream=http://localhost:8080
          - --http-address=0.0.0.0:4180
          - --email-domain=*
          - --pass-user-headers=true
          - --set-xauthrequest=true
        env:
          - name: OAUTH2_PROXY_CLIENT_ID
            valueFrom:
              secretKeyRef:
                name: oauth2-proxy-secret
                key: client-id
          - name: OAUTH2_PROXY_CLIENT_SECRET
            valueFrom:
              secretKeyRef:
                name: oauth2-proxy-secret
                key: client-secret
          - name: OAUTH2_PROXY_COOKIE_SECRET
            valueFrom:
              secretKeyRef:
                name: oauth2-proxy-secret
                key: cookie-secret
        ports:
          - containerPort: 4180

      # Dashboard container
      - name: dashboard
        image: trivy-scanner-dashboard:latest
        ports:
          - containerPort: 8080
```

### Docker Compose

```yaml
services:
  oauth2-proxy:
    image: quay.io/oauth2-proxy/oauth2-proxy:latest
    command:
      - --provider=github
      - --upstream=http://trivy-dashboard:8080
      - --upstream=http://trivy-api:3001
      - --http-address=0.0.0.0:4180
      - --email-domain=*
      - --pass-user-headers=true
      - --set-xauthrequest=true
      - --cookie-secure=false  # For local dev
    environment:
      OAUTH2_PROXY_CLIENT_ID: ${GITHUB_CLIENT_ID}
      OAUTH2_PROXY_CLIENT_SECRET: ${GITHUB_CLIENT_SECRET}
      OAUTH2_PROXY_COOKIE_SECRET: ${COOKIE_SECRET}
    ports:
      - "4180:4180"
    depends_on:
      - trivy-dashboard
      - trivy-api
```

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `OAUTH2_PROXY_CLIENT_ID` | OAuth app client ID | Yes |
| `OAUTH2_PROXY_CLIENT_SECRET` | OAuth app client secret | Yes |
| `OAUTH2_PROXY_COOKIE_SECRET` | Random secret for cookies | Yes |
| `OAUTH2_PROXY_PROVIDER` | Provider name (github, gitlab, etc.) | Yes |
| `AUTH_ENABLED` | Enable/disable auth in API | No (default: false) |

## Security Considerations

1. **Cookie Secret**: Generate with `openssl rand -base64 32`
2. **HTTPS**: Always use HTTPS in production
3. **Domain Restriction**: Limit to specific email domains/orgs
4. **Token Storage**: Don't log or expose access tokens
5. **Session Timeout**: Configure appropriate session duration

## Testing

### Without OAuth (Development)

For local development without OAuth2:

```typescript
// Mock user middleware for development
if (process.env.NODE_ENV === 'development' && !process.env.AUTH_ENABLED) {
  app.use((req, res, next) => {
    req.user = {
      username: 'dev-user',
      email: 'dev@localhost',
      groups: ['developers'],
      displayName: 'Development User',
    };
    next();
  });
}
```

### With OAuth (Integration Testing)

1. Create OAuth app on GitHub/GitLab
2. Set callback URL to `http://localhost:4180/oauth2/callback`
3. Configure environment variables
4. Run docker-compose with oauth2-proxy

## Migration Path

1. **Phase 1**: Add middleware (backward compatible, optional auth)
2. **Phase 2**: Update forms to auto-fill author (still editable)
3. **Phase 3**: Add user display in dashboard
4. **Phase 4**: Add Kubernetes/Docker configs
5. **Phase 5**: Documentation and examples

## References

- [oauth2-proxy Documentation](https://oauth2-proxy.github.io/oauth2-proxy/)
- [oauth2-proxy GitHub](https://github.com/oauth2-proxy/oauth2-proxy)
- [AKHQ Authentication](https://akhq.io/docs/configuration/authentifications/github.html)
