-- Multi-tenancy. A tenant is one customer organisation; its users and sites are invisible to every other tenant.
CREATE TABLE tenants (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug       TEXT        NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name       TEXT        NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Users that existed before multi-tenancy (single-tenant version) move into a default tenant.
INSERT INTO tenants (slug, name) VALUES ('demo', 'Demo Energy Co');

ALTER TABLE users ADD COLUMN tenant_id BIGINT REFERENCES tenants (id);
UPDATE users SET tenant_id = (SELECT id FROM tenants WHERE slug = 'demo');
ALTER TABLE users ALTER COLUMN tenant_id SET NOT NULL;
CREATE INDEX users_tenant_idx ON users (tenant_id);

CREATE TABLE sites (
  id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id             BIGINT           NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  name                  TEXT             NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  city                  TEXT             NOT NULL CHECK (length(city) BETWEEN 1 AND 80),
  latitude              DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude             DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  kwp                   DOUBLE PRECISION NOT NULL CHECK (kwp > 0 AND kwp <= 100000),
  base_load_kwh         DOUBLE PRECISION NOT NULL CHECK (base_load_kwh > 0),
  cooling_kwh_per_deg_c DOUBLE PRECISION NOT NULL CHECK (cooling_kwh_per_deg_c >= 0),
  alert_threshold_kwh   DOUBLE PRECISION NOT NULL CHECK (alert_threshold_kwh > 0),
  created_at            TIMESTAMPTZ      NOT NULL DEFAULT now()
);
CREATE INDEX sites_tenant_idx ON sites (tenant_id);
