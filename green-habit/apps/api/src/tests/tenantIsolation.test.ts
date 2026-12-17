import { describe, it, expect } from 'vitest';
import { requireRoles } from '../common/middleware/auth';
import { AppError } from '../common/errors/AppError';

describe('RBAC & Multi-Tenant Isolation Guards', () => {
  it('blocks citizen role from accessing municipal_officer endpoints', () => {
    const middleware = requireRoles('municipal_officer', 'national_admin');
    const req = { auth: { userId: 'u1', role: 'citizen' } } as any;
    let capturedErr: unknown = null;
    middleware(req, {} as any, (err?: unknown) => {
      capturedErr = err;
    });
    expect(capturedErr).toBeInstanceOf(AppError);
    expect((capturedErr as AppError).statusCode).toBe(403);
  });

  it('allows org_admin into organization-scoped endpoints', () => {
    const middleware = requireRoles('org_admin', 'national_admin');
    const req = { auth: { userId: 'u2', role: 'org_admin', tenantId: 't1' } } as any;
    let capturedErr: unknown = undefined;
    middleware(req, {} as any, (err?: unknown) => {
      capturedErr = err;
    });
    expect(capturedErr).toBeUndefined();
  });
});
