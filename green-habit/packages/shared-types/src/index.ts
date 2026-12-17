export type UserRole =
  | 'citizen'
  | 'verifier'
  | 'org_admin'
  | 'municipal_officer'
  | 'national_admin';

export interface ApiMeta {
  requestId: string;
  timestamp: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
  };
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  meta: ApiMeta;
  error: ApiErrorPayload | null;
}

export interface ImpactCalculation {
  metric: string;
  value: number;
  unit: string;
  formula: string;
  factorVersion: string;
  sourceReference: string;
  verificationTier: 'estimated' | 'measured' | 'independently_verified';
  confidence: number;
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  city: string;
  role: UserRole;
  ecoCoins: number;
  organizationId?: string | null;
}
