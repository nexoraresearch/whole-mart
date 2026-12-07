-- Counts requests per visitor per minute, to limit spam orders and password guessing.
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  minute INTEGER NOT NULL,
  count INTEGER NOT NULL
);
