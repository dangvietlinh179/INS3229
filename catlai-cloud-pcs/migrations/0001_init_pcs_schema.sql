-- Multi-Tenant Cloud PCS & TAS Schema for Tan Cang - Cat Lai (Group 12, INS3229)
-- Shared Database, Shared Schema with strict tenant_id isolation & RBAC delegation (Lectures 8-9)

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SHIPPING_LINE', 'FORWARDER', 'TRUCKER', 'TERMINAL', 'CUSTOMS')),
  code TEXT NOT NULL,
  channel_type TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS containers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  container_no TEXT NOT NULL,
  iso_check_valid INTEGER NOT NULL DEFAULT 1,
  bl_no TEXT NOT NULL,
  vessel_name TEXT NOT NULL,
  voyage_no TEXT NOT NULL,
  shipping_line TEXT NOT NULL,
  forwarder_tenant TEXT NOT NULL,
  trucker_tenant TEXT,
  truck_plate TEXT,
  size_type TEXT NOT NULL DEFAULT '40HC',
  yard_block TEXT NOT NULL DEFAULT 'B4-RTG02',
  edo_number TEXT NOT NULL,
  edo_valid INTEGER NOT NULL DEFAULT 1,
  edo_expiry TEXT NOT NULL,
  customs_status TEXT NOT NULL DEFAULT 'HOLD' CHECK (customs_status IN ('CLEAR', 'HOLD', 'INSPECTION')),
  declaration_no TEXT,
  payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('PAID', 'UNPAID')),
  payment_method TEXT,
  tas_status TEXT NOT NULL DEFAULT 'UNBOOKED' CHECK (tas_status IN ('UNBOOKED', 'SOFT_HOLD', 'CONFIRMED', 'EXPIRED', 'GATE_OUT_CLOSED')),
  booked_date TEXT,
  booked_slot INTEGER,
  booked_slot_label TEXT,
  dual_export_container_no TEXT,
  qr_token TEXT,
  pre_marshalled INTEGER NOT NULL DEFAULT 0,
  eir_no TEXT,
  edifact_source TEXT,
  rekey_count_saved INTEGER NOT NULL DEFAULT 3,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_containers_tenant ON containers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_containers_forwarder ON containers(forwarder_tenant);
CREATE INDEX IF NOT EXISTS idx_containers_trucker ON containers(trucker_tenant);
CREATE INDEX IF NOT EXISTS idx_containers_no ON containers(container_no);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  source_actor TEXT NOT NULL,
  target_actors TEXT NOT NULL,
  container_no TEXT,
  tenant_id TEXT NOT NULL,
  delivery_mode TEXT NOT NULL DEFAULT 'QUEUE_PUSH',
  latency_ms INTEGER NOT NULL DEFAULT 42,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_webhooks_created ON webhook_events(created_at DESC);

CREATE TABLE IF NOT EXISTS eir_records (
  eir_no TEXT PRIMARY KEY,
  container_id TEXT NOT NULL,
  container_no TEXT NOT NULL,
  bl_no TEXT NOT NULL,
  truck_plate TEXT NOT NULL,
  slot_label TEXT NOT NULL,
  yard_block TEXT NOT NULL,
  dual_export_container_no TEXT,
  gate_lane TEXT NOT NULL DEFAULT 'Gate C - OCR Lane 02',
  processing_sec REAL NOT NULL DEFAULT 72.0,
  r2_object_key TEXT,
  signature_hash TEXT NOT NULL,
  closed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
