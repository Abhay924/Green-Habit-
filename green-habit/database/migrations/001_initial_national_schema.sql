-- Green Habit National Sustainability Ecosystem
-- PostgreSQL 16 + PostGIS 3.4 Schema

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- ============================================================================
-- A. IDENTITY, RBAC & MULTI-TENANT ORGANIZATIONS
-- ============================================================================

CREATE TABLE tenants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slug VARCHAR(100) UNIQUE NOT NULL,
    subscription_status VARCHAR(32) NOT NULL DEFAULT 'active',
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN (
        'Government', 'Municipal Corporation', 'NGO', 'School',
        'College', 'University', 'Corporate', 'Environmental Partner'
    )),
    status VARCHAR(32) NOT NULL DEFAULT 'pending_verification',
    jurisdiction_code VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20),
    password_hash TEXT NOT NULL,
    city VARCHAR(100) DEFAULT 'Kanpur',
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    reset_token_hash TEXT,
    reset_token_expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    avatar_url TEXT,
    language VARCHAR(16) NOT NULL DEFAULT 'en',
    preferences JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash TEXT NOT NULL UNIQUE,
    user_agent TEXT,
    ip_address INET,
    revoked_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(64) UNIQUE NOT NULL,
    description TEXT
);

CREATE TABLE permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(100) UNIQUE NOT NULL,
    description TEXT
);

CREATE TABLE role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE organization_members (
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL DEFAULT 'member',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (organization_id, user_id)
);

-- ============================================================================
-- B. INDIA GEOGRAPHIC HIERARCHY (PostGIS)
-- ============================================================================

CREATE TABLE countries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    iso_code VARCHAR(3) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL
);

CREATE TABLE states (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    country_id UUID NOT NULL REFERENCES countries(id),
    code VARCHAR(10) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL
);

CREATE TABLE districts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    state_id UUID NOT NULL REFERENCES states(id),
    code VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL
);

CREATE TABLE cities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    district_id UUID NOT NULL REFERENCES districts(id),
    code VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL
);

CREATE TABLE wards (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    city_id UUID NOT NULL REFERENCES cities(id),
    ward_number VARCHAR(20) NOT NULL,
    name VARCHAR(150) NOT NULL,
    boundary GEOMETRY(Polygon, 4326),
    UNIQUE (city_id, ward_number)
);
CREATE INDEX idx_wards_boundary ON wards USING GIST (boundary);

CREATE TABLE locations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ward_id UUID REFERENCES wards(id),
    geom GEOMETRY(Point, 4326) NOT NULL,
    address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_locations_geom ON locations USING GIST (geom);

-- ============================================================================
-- C. HABITS, EVIDENCE, VERIFICATION & VERSIONED IMPACT ENGINE
-- ============================================================================

CREATE TABLE habit_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE habit_definitions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    category_id UUID NOT NULL REFERENCES habit_categories(id),
    code VARCHAR(64) UNIQUE NOT NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    base_eco_coins INT NOT NULL DEFAULT 10,
    requires_photo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE impact_factors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    activity_type VARCHAR(64) NOT NULL,
    metric VARCHAR(50) NOT NULL,
    factor NUMERIC(12, 4) NOT NULL,
    unit VARCHAR(32) NOT NULL,
    formula TEXT NOT NULL,
    geographic_scope VARCHAR(50) NOT NULL DEFAULT 'IN',
    source_reference TEXT NOT NULL,
    version VARCHAR(20) NOT NULL,
    effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (activity_type, metric, version)
);

CREATE TABLE habit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id),
    category_id UUID NOT NULL REFERENCES habit_categories(id),
    definition_id UUID REFERENCES habit_definitions(id),
    organization_id UUID REFERENCES organizations(id),
    location_id UUID REFERENCES locations(id),
    quantity NUMERIC(10, 2) NOT NULL DEFAULT 1,
    notes TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'pending_verification' CHECK (
        status IN ('pending_verification', 'verified', 'manual_review', 'rejected')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_habit_logs_user_created ON habit_logs (user_id, created_at DESC);

CREATE TABLE habit_evidence (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    habit_log_id UUID NOT NULL REFERENCES habit_logs(id) ON DELETE CASCADE,
    storage_key TEXT NOT NULL,
    sha256_checksum VARCHAR(64) NOT NULL,
    mime_type VARCHAR(64),
    captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (sha256_checksum)
);

CREATE TABLE verification_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    habit_log_id UUID NOT NULL REFERENCES habit_logs(id) ON DELETE CASCADE,
    method VARCHAR(32) NOT NULL CHECK (method IN ('ai_vision', 'human_review', 'iot_sensor', 'qr_checkin')),
    confidence NUMERIC(5, 4),
    decision VARCHAR(32) NOT NULL CHECK (decision IN ('approved', 'manual_review', 'rejected')),
    reviewer_id UUID REFERENCES users(id),
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE impact_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    habit_log_id UUID NOT NULL REFERENCES habit_logs(id) ON DELETE CASCADE,
    impact_factor_id UUID NOT NULL REFERENCES impact_factors(id),
    metric VARCHAR(50) NOT NULL,
    value NUMERIC(14, 4) NOT NULL,
    unit VARCHAR(32) NOT NULL,
    verification_tier VARCHAR(32) NOT NULL CHECK (verification_tier IN ('estimated', 'measured', 'independently_verified')),
    confidence NUMERIC(5, 4),
    calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (habit_log_id, metric)
);

-- ============================================================================
-- D. IMMUTABLE ECOCOINS WALLET & REWARDS LEDGER
-- ============================================================================

CREATE TABLE wallets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    balance INT NOT NULL DEFAULT 0 CHECK (balance >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE wallet_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    wallet_id UUID NOT NULL REFERENCES wallets(id),
    type VARCHAR(32) NOT NULL CHECK (type IN ('credit_habit', 'credit_challenge', 'debit_redemption', 'adjustment')),
    amount INT NOT NULL,
    reference_id UUID,
    idempotency_key VARCHAR(128) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_wallet_tx_wallet_created ON wallet_transactions (wallet_id, created_at DESC);

CREATE TABLE reward_catalog (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    coin_price INT NOT NULL CHECK (coin_price > 0),
    stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE reward_redemptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id),
    reward_id UUID NOT NULL REFERENCES reward_catalog(id),
    coins_spent INT NOT NULL,
    voucher_code VARCHAR(64) UNIQUE NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'issued',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- E. CHALLENGES, CIVIC ISSUES, IOT, CERTIFICATES & ESG
-- ============================================================================

CREATE TABLE challenges (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(200) NOT NULL,
    description TEXT,
    creator_id UUID NOT NULL REFERENCES users(id),
    organization_id UUID REFERENCES organizations(id),
    goal_target INT NOT NULL,
    metric VARCHAR(50) NOT NULL DEFAULT 'co2_kg',
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE challenge_members (
    challenge_id UUID NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    progress NUMERIC(12, 2) NOT NULL DEFAULT 0,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (challenge_id, user_id)
);

CREATE TABLE civic_issues (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reporter_id UUID NOT NULL REFERENCES users(id),
    ward_id UUID REFERENCES wards(id),
    category VARCHAR(64) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    geom GEOMETRY(Point, 4326) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'assigned', 'in_progress', 'resolved', 'rejected')),
    assigned_to UUID REFERENCES users(id),
    upvotes INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_civic_issues_geom ON civic_issues USING GIST (geom);

CREATE TABLE environmental_devices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    device_code VARCHAR(64) UNIQUE NOT NULL,
    ward_id UUID REFERENCES wards(id),
    type VARCHAR(50) NOT NULL,
    public_key_hash TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    last_heartbeat_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sensor_readings (
    id UUID DEFAULT uuid_generate_v4(),
    device_id UUID NOT NULL REFERENCES environmental_devices(id),
    metric VARCHAR(50) NOT NULL,
    value NUMERIC(12, 4) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    observed_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (id, observed_at)
) PARTITION BY RANGE (observed_at);

CREATE TABLE sensor_readings_2026 PARTITION OF sensor_readings
    FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');

CREATE TABLE certificates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id),
    certificate_number VARCHAR(64) UNIQUE NOT NULL,
    title VARCHAR(200) NOT NULL,
    total_co2_kg NUMERIC(12, 2) NOT NULL DEFAULT 0,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE esg_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    reporting_period VARCHAR(32) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'generated',
    metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_id UUID REFERENCES users(id),
    tenant_id UUID REFERENCES tenants(id),
    action VARCHAR(100) NOT NULL,
    resource VARCHAR(100) NOT NULL,
    resource_id UUID,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row Level Security for Tenant Isolation on ESG Reports
ALTER TABLE esg_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY esg_tenant_isolation ON esg_reports
    USING (tenant_id::text = current_setting('app.current_tenant_id', true));
