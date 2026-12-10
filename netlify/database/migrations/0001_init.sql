-- Every subject that has been through a performance review.
CREATE TABLE reviews (
  slug          TEXT PRIMARY KEY,
  display_name  TEXT NOT NULL,
  subject_type  TEXT NOT NULL,
  rating        SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  decision      TEXT NOT NULL,
  vibes_mode    BOOLEAN NOT NULL DEFAULT false,
  payload       JSONB NOT NULL,
  sources       JSONB NOT NULL DEFAULT '[]'::jsonb,
  models        JSONB NOT NULL DEFAULT '{}'::jsonb,
  credits       NUMERIC(8, 3) NOT NULL DEFAULT 0,
  duration_ms   INTEGER NOT NULL DEFAULT 0,
  requested_via TEXT NOT NULL DEFAULT 'web' CHECK (requested_via IN ('web', 'agent', 'seed')),
  requests      INTEGER NOT NULL DEFAULT 1,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX reviews_rank_idx ON reviews (rating DESC, requests DESC, created_at ASC);
CREATE INDEX reviews_created_idx ON reviews (created_at DESC);

-- Different spellings that resolve to the same personnel file ("netlify.com" -> "netlify").
CREATE TABLE aliases (
  alias TEXT PRIMARY KEY,
  slug  TEXT NOT NULL REFERENCES reviews (slug) ON DELETE CASCADE
);

-- Inputs HR declined to review (people, unsafe topics). Cached so we never pay twice.
CREATE TABLE refusals (
  slug       TEXT PRIMARY KEY,
  reason     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One-line peer reviews left by visitors (and agents).
CREATE TABLE feedback (
  id         BIGSERIAL PRIMARY KEY,
  slug       TEXT NOT NULL REFERENCES reviews (slug) ON DELETE CASCADE,
  body       VARCHAR(140) NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  via        TEXT NOT NULL DEFAULT 'web' CHECK (via IN ('web', 'agent')),
  ip_hash    TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX feedback_slug_idx ON feedback (slug, created_at DESC) WHERE status = 'approved';
CREATE INDEX feedback_ip_idx ON feedback (ip_hash, created_at DESC);

-- Daily AI budget guard: estimated credits spent per UTC day.
CREATE TABLE usage_daily (
  day     DATE PRIMARY KEY,
  credits NUMERIC(10, 3) NOT NULL DEFAULT 0,
  reviews INTEGER NOT NULL DEFAULT 0
);
