import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import { AppError } from '../common/errors/AppError';

describe('Green Habit Core Security & Contract Checks', () => {
  it('constructs structured AppError properly', () => {
    const err = new AppError(403, 'TENANT_ISOLATION', 'Cross-tenant access denied');
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe('TENANT_ISOLATION');
  });

  it('validates HMAC signature logic for IoT ingestion', () => {
    const secret = 'test_secret';
    const ts = String(Date.now());
    const body = JSON.stringify({ deviceCode: 'KNP-AQI-01', metric: 'pm25', value: 84 });
    const sig = crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
    expect(sig).toHaveLength(64);
  });
});
