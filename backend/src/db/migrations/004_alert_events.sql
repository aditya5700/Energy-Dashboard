-- Alerts as stored facts. The background worker (and the "Run check now" button) write a row when a site's daily
-- consumption goes above its threshold. One row per site per day, so running the check again never duplicates.
CREATE TABLE alert_events (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id       BIGINT           NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  site_id         BIGINT           NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
  event_date      DATE             NOT NULL,
  consumption_kwh DOUBLE PRECISION NOT NULL,
  threshold_kwh   DOUBLE PRECISION NOT NULL,   -- the threshold in force when it was raised: history stays a true record
  excess_kwh      DOUBLE PRECISION NOT NULL,
  severity        TEXT             NOT NULL CHECK (severity IN ('warning', 'critical')),
  created_at      TIMESTAMPTZ      NOT NULL DEFAULT now(),
  UNIQUE (site_id, event_date)
);
CREATE INDEX alert_events_tenant_idx ON alert_events (tenant_id, event_date DESC);

-- Per-user "seen" marker: an alert is unread for a user if it was created after they last opened the alert panel.
-- NULL means they never opened it, so everything is unread.
ALTER TABLE users ADD COLUMN alerts_seen_at TIMESTAMPTZ;
