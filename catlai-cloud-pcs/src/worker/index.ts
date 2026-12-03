import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { validateContainerNumber } from '../shared/iso6346';
import { SLOT_LABELS } from '../shared/baselineData';
import type {
  ContainerRecord,
  CustomsStatus,
  EirRecord,
  PaymentStatus,
  TasBookingStatus,
  Tenant,
  WebhookEventRecord,
} from '../shared/types';
import {
  parseEdifactMessage,
  SAMPLE_EDIFACT_MESSAGES,
} from './edifactParser';
import {
  buildSeedContainers,
  CLOUD_ARCHITECTURE_LAYERS,
  SEED_CONTAINER_NOS,
  SEED_TENANTS,
} from './seedData';
import { SlotCoordinatorDO } from './slotCoordinatorDO';

export { SlotCoordinatorDO };

interface QueueWebhookMessage {
  id: string;
  eventType: string;
  sourceActor: string;
  targetActors: string[];
  containerNo: string | null;
  tenantId: string;
  latencyMs: number;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface QrTokenPayload {
  cid: string;
  cno: string;
  plt: string;
  slt: number;
  lbl: string;
  dt: string;
  dual: string | null;
  iat: number;
  exp: number;
}

interface DbContainerRow {
  id: string;
  tenant_id: string;
  container_no: string;
  iso_check_valid: number;
  bl_no: string;
  vessel_name: string;
  voyage_no: string;
  shipping_line: string;
  forwarder_tenant: string;
  trucker_tenant: string | null;
  truck_plate: string | null;
  size_type: string;
  yard_block: string;
  edo_number: string;
  edo_valid: number;
  edo_expiry: string;
  customs_status: CustomsStatus;
  declaration_no: string | null;
  payment_status: PaymentStatus;
  payment_method: string | null;
  tas_status: TasBookingStatus;
  booked_date: string | null;
  booked_slot: number | null;
  booked_slot_label: string | null;
  dual_export_container_no: string | null;
  qr_token: string | null;
  pre_marshalled: number;
  eir_no: string | null;
  edifact_source: string | null;
  rekey_count_saved: number;
  updated_at: string;
  created_at: string;
}

const DEFAULT_DEMO_DATE = '2026-12-02';

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(str: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded =
      str.replace(/-/g, '+').replace(/_/g, '/') +
      '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const buf = new ArrayBuffer(binary.length);
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function getHmacCryptoKey(env: Env): Promise<CryptoKey> {
  // Derive deterministic Web Crypto HMAC key from deployment metadata (no hardcoded prod secret)
  const keyMaterial = new TextEncoder().encode(
    `catlai-pcs-hmac::${env.TERMINAL_CODE ?? 'VNSGN-CATLAI'}::${
      env.PCS_VERSION ?? '4.0'
    }`
  );
  return crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signQrGateToken(
  env: Env,
  payload: QrTokenPayload
): Promise<string> {
  const key = await getHmacCryptoKey(env);
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  const payloadB64 = base64UrlEncode(jsonBytes);
  const sigBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(payloadB64)
  );
  const sigB64 = base64UrlEncode(new Uint8Array(sigBuffer));
  return `CLPCS.${payloadB64}.${sigB64}`;
}

async function verifyQrGateToken(
  env: Env,
  token: string
): Promise<{ valid: boolean; payload: QrTokenPayload | null; reason?: string }> {
  const trimmed = (token ?? '').trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'CLPCS') {
    return {
      valid: false,
      payload: null,
      reason: 'Malformed QR Gate Pass token header.',
    };
  }

  const [, payloadB64, sigB64] = parts;
  const sigBytes = base64UrlDecode(sigB64);
  const payloadBytes = base64UrlDecode(payloadB64);
  if (!sigBytes || !payloadBytes) {
    return {
      valid: false,
      payload: null,
      reason: 'Invalid Base64URL encoding in QR token.',
    };
  }

  const key = await getHmacCryptoKey(env);
  const verified = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes,
    new TextEncoder().encode(payloadB64)
  );

  if (!verified) {
    return {
      valid: false,
      payload: null,
      reason: 'Cryptographic HMAC-SHA256 signature verification failed.',
    };
  }

  try {
    const parsed = JSON.parse(
      new TextDecoder().decode(payloadBytes)
    ) as QrTokenPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp && parsed.exp < nowSec) {
      return {
        valid: false,
        payload: parsed,
        reason: 'QR Gate Pass token has expired.',
      };
    }
    return { valid: true, payload: parsed };
  } catch {
    return {
      valid: false,
      payload: null,
      reason: 'Corrupted QR token JSON claims.',
    };
  }
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function normalizePlate(plate: string | null | undefined): string {
  return (plate ?? '').toUpperCase().replace(/[\s\-._]/g, '');
}

function mapContainerRow(row: DbContainerRow): ContainerRecord {
  const edoValid = Boolean(row.edo_valid);
  const preValidationPassed =
    edoValid &&
    row.customs_status === 'CLEAR' &&
    row.payment_status === 'PAID';

  return {
    id: row.id,
    tenantId: row.tenant_id,
    containerNo: row.container_no,
    isoCheckValid: Boolean(row.iso_check_valid),
    blNo: row.bl_no,
    vesselName: row.vessel_name,
    voyageNo: row.voyage_no,
    shippingLine: row.shipping_line,
    forwarderTenant: row.forwarder_tenant,
    truckerTenant: row.trucker_tenant,
    truckPlate: row.truck_plate,
    sizeType: row.size_type,
    yardBlock: row.yard_block,
    edoNumber: row.edo_number,
    edoValid,
    edoExpiry: row.edo_expiry,
    customsStatus: row.customs_status,
    declarationNo: row.declaration_no,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    tasStatus: row.tas_status,
    bookedDate: row.booked_date,
    bookedSlot: row.booked_slot,
    bookedSlotLabel: row.booked_slot_label,
    dualExportContainerNo: row.dual_export_container_no,
    qrToken: row.qr_token,
    preMarshalled: Boolean(row.pre_marshalled),
    eirNo: row.eir_no,
    edifactSource: row.edifact_source,
    rekeyCountSaved: row.rekey_count_saved ?? 3,
    preValidationPassed,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

async function ensureSchemaAndSeed(env: Env, demoDate: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS tenants (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        code TEXT NOT NULL,
        channel_type TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    env.DB.prepare(`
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
        customs_status TEXT NOT NULL DEFAULT 'HOLD',
        declaration_no TEXT,
        payment_status TEXT NOT NULL DEFAULT 'UNPAID',
        payment_method TEXT,
        tas_status TEXT NOT NULL DEFAULT 'UNBOOKED',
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
      )
    `),
    env.DB.prepare(`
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
      )
    `),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS eir_records (
        eir_no TEXT PRIMARY KEY,
        container_id TEXT NOT NULL,
        container_no TEXT NOT NULL,
        bl_no TEXT NOT NULL,
        truck_plate TEXT NOT NULL,
        slot_label TEXT NOT NULL,
        yard_block TEXT NOT NULL,
        dual_export_container_no TEXT,
        gate_lane TEXT NOT NULL DEFAULT 'Gate C - OCR Lane 02 (Edge Cache)',
        processing_sec REAL NOT NULL DEFAULT 120.0,
        r2_object_key TEXT,
        signature_hash TEXT NOT NULL,
        closed_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
  ]);

  const countRow = await env.DB.prepare(
    'SELECT COUNT(*) as cnt FROM tenants'
  ).first<{ cnt: number }>();

  if (countRow && countRow.cnt > 0) {
    return;
  }

  await seedFreshCatLaiDataset(env, demoDate);
}

async function seedFreshCatLaiDataset(
  env: Env,
  demoDate: string
): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM eir_records'),
    env.DB.prepare('DELETE FROM webhook_events'),
    env.DB.prepare('DELETE FROM containers'),
    env.DB.prepare('DELETE FROM tenants'),
  ]);

  const stmts: D1PreparedStatement[] = [];

  for (const t of SEED_TENANTS) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO tenants (id, name, role, code, channel_type, active)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).bind(t.id, t.name, t.role, t.code, t.channelType, t.active ? 1 : 0)
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const seedContainers = buildSeedContainers(demoDate);

  for (const c of seedContainers) {
    let qrToken: string | null = null;
    if (c.tas_status === 'CONFIRMED' && c.booked_slot !== null) {
      qrToken = await signQrGateToken(env, {
        cid: c.id,
        cno: c.container_no,
        plt: c.truck_plate ?? '51C-889.24',
        slt: c.booked_slot,
        lbl: c.booked_slot_label ?? '07:00–08:00',
        dt: demoDate,
        dual: c.dual_export_container_no,
        iat: nowSec,
        exp: nowSec + 7 * 86400,
      });
    }

    stmts.push(
      env.DB.prepare(
        `INSERT INTO containers (
          id, tenant_id, container_no, iso_check_valid, bl_no, vessel_name, voyage_no,
          shipping_line, forwarder_tenant, trucker_tenant, truck_plate, size_type, yard_block,
          edo_number, edo_valid, edo_expiry, customs_status, declaration_no, payment_status,
          payment_method, tas_status, booked_date, booked_slot, booked_slot_label,
          dual_export_container_no, qr_token, pre_marshalled, eir_no, edifact_source, rekey_count_saved
        ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 3)`
      ).bind(
        c.id,
        c.tenant_id,
        c.container_no,
        c.bl_no,
        c.vessel_name,
        c.voyage_no,
        c.shipping_line,
        c.forwarder_tenant,
        c.trucker_tenant,
        c.truck_plate,
        c.size_type,
        c.yard_block,
        c.edo_number,
        c.edo_valid,
        c.edo_expiry,
        c.customs_status,
        c.declaration_no,
        c.payment_status,
        c.payment_method,
        c.tas_status,
        c.booked_date,
        c.booked_slot,
        c.booked_slot_label,
        c.dual_export_container_no,
        qrToken,
        c.pre_marshalled,
        c.eir_no,
        c.edifact_source
      )
    );
  }

  // Seed closed e-EIR record for TCNU container (D1 + R2 archive)
  const sampleEirHash = await sha256Hex(
    `EIR-CL-261202-001::${SEED_CONTAINER_NOS.TCNU_CLOSED_EIR}::51C-512.08`
  );
  const sampleEirR2Key = `e-eir/${demoDate}/EIR-CL-261202-001.json`;
  stmts.push(
    env.DB.prepare(
      `INSERT INTO eir_records (
        eir_no, container_id, container_no, bl_no, truck_plate, slot_label,
        yard_block, dual_export_container_no, gate_lane, processing_sec, r2_object_key, signature_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'Gate C - OCR Lane 01', 68.4, ?, ?)`
    ).bind(
      'EIR-CL-261202-001',
      'cnt-tcnu-06',
      SEED_CONTAINER_NOS.TCNU_CLOSED_EIR,
      'CMDUVNSGN9102',
      '51C-512.08',
      '06:00–07:00',
      'B01-RTG01',
      sampleEirR2Key,
      sampleEirHash
    )
  );
  if (env.E_DOCS_BUCKET && typeof env.E_DOCS_BUCKET.put === 'function') {
    try {
      await env.E_DOCS_BUCKET.put(
        sampleEirR2Key,
        JSON.stringify(
          {
            documentType: 'ELECTRONIC_EQUIPMENT_INTERCHANGE_RECEIPT',
            terminal: 'Tan Cang - Cat Lai (VNSGN)',
            eirNo: 'EIR-CL-261202-001',
            containerId: 'cnt-tcnu-06',
            containerNo: SEED_CONTAINER_NOS.TCNU_CLOSED_EIR,
            blNo: 'CMDUVNSGN9102',
            truckPlate: '51C-512.08',
            slotLabel: '06:00–07:00',
            yardBlock: 'B01-RTG01',
            dualExportContainerNo: null,
            gateLane: 'Gate C - OCR Lane 01',
            processingSec: 68.4,
            r2ObjectKey: sampleEirR2Key,
            signatureHash: sampleEirHash,
            closedAt: `${demoDate}T06:24:00.000Z`,
          },
          null,
          2
        ),
        { httpMetadata: { contentType: 'application/json' } }
      );
    } catch {
      // Non-fatal in restricted sandboxes
    }
  }

  // Seed realistic 5-step event-driven webhook timeline
  const nowIso = new Date().toISOString();
  const initialWebhooks: QueueWebhookMessage[] = [
    {
      id: 'wh-seed-01',
      eventType: 'MANIFEST_EDO_INGESTED',
      sourceActor: 'Maersk Line (COPRAR)',
      targetActors: ['Vietfracht Forwarder', 'SNP Terminal TOS (TOPOVN)'],
      containerNo: SEED_CONTAINER_NOS.MAERSK_CONFIRMED,
      tenantId: 'tenant-maersk',
      latencyMs: 38,
      payload: {
        step: 'Step 1 (T-48h)',
        iso6346Valid: true,
        singleEntryInherited: true,
        blNo: 'MAEU26904182',
      },
      createdAt: nowIso,
    },
    {
      id: 'wh-seed-02',
      eventType: 'VASSCM_CUSTOMS_CLEAR',
      sourceActor: 'Cat Lai Customs (VNACCS/VASSCM)',
      targetActors: ['Vietfracht Forwarder', 'Tan Cang Trucking', 'SNP Terminal'],
      containerNo: SEED_CONTAINER_NOS.MAERSK_CONFIRMED,
      tenantId: 'tenant-customs',
      latencyMs: 44,
      payload: {
        step: 'Step 2 (T-24h)',
        declarationNo: '106284910220',
        channel: 'GREEN_CHANNEL_CLEAR',
      },
      createdAt: nowIso,
    },
    {
      id: 'wh-seed-03',
      eventType: 'TOS_PREMARSHALL_ETA_PUSH',
      sourceActor: 'Cloud PCS SlotCoordinatorDO',
      targetActors: ['SNP TOPX/TOPOVN Yard Planner'],
      containerNo: SEED_CONTAINER_NOS.MAERSK_CONFIRMED,
      tenantId: 'tenant-snp',
      latencyMs: 29,
      payload: {
        step: 'Step 4 (T-4h)',
        slotLabel: '07:00–08:00',
        yardBlock: 'B04-RTG02',
        zeroReshuffleReady: true,
      },
      createdAt: nowIso,
    },
    {
      id: 'wh-seed-04',
      eventType: 'EIR_CLOSED',
      sourceActor: 'SNP Gate C Smart OCR Kiosk',
      targetActors: ['SITC Line', 'Vietfracht Forwarder', 'Tan Cang Trucking'],
      containerNo: SEED_CONTAINER_NOS.TCNU_CLOSED_EIR,
      tenantId: 'tenant-snp',
      latencyMs: 51,
      payload: {
        step: 'Step 5 (T=0)',
        eirNo: 'EIR-CL-261202-001',
        gateServiceTimeSec: 68.4,
      },
      createdAt: nowIso,
    },
  ];

  for (const wh of initialWebhooks) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO webhook_events (
          id, event_type, source_actor, target_actors, container_no,
          tenant_id, delivery_mode, latency_ms, payload_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'QUEUE_PUSH', ?, ?, ?)`
      ).bind(
        wh.id,
        wh.eventType,
        wh.sourceActor,
        JSON.stringify(wh.targetActors),
        wh.containerNo,
        wh.tenantId,
        wh.latencyMs,
        JSON.stringify(wh.payload),
        wh.createdAt
      )
    );
  }

  await env.DB.batch(stmts);
}

interface WaitUntilContext {
  waitUntil(promise: Promise<unknown>): void;
}

async function emitWebhookEvent(
  env: Env,
  ctx: WaitUntilContext,
  event: Omit<QueueWebhookMessage, 'id' | 'createdAt' | 'latencyMs'>
): Promise<WebhookEventRecord> {
  const id = `wh-${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();
  const startMs = Date.now();

  let deliveryMode: 'QUEUE_PUSH' | 'SYNC_FALLBACK' = 'QUEUE_PUSH';
  const fullMsg: QueueWebhookMessage = {
    ...event,
    id,
    latencyMs: 36,
    createdAt,
  };

  // Dispatch asynchronously via Cloudflare Queues with graceful synchronous fallback
  if (env.PCS_EVENTS_QUEUE && typeof env.PCS_EVENTS_QUEUE.send === 'function') {
    try {
      ctx.waitUntil(env.PCS_EVENTS_QUEUE.send(fullMsg));
    } catch {
      deliveryMode = 'SYNC_FALLBACK';
    }
  } else {
    deliveryMode = 'SYNC_FALLBACK';
  }

  const latencyMs = Math.max(18, Date.now() - startMs + 28);
  await env.DB.prepare(
    `INSERT OR REPLACE INTO webhook_events (
      id, event_type, source_actor, target_actors, container_no,
      tenant_id, delivery_mode, latency_ms, payload_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      event.eventType,
      event.sourceActor,
      JSON.stringify(event.targetActors),
      event.containerNo,
      event.tenantId,
      deliveryMode,
      latencyMs,
      JSON.stringify(event.payload),
      createdAt
    )
    .run();

  return {
    id,
    eventType: event.eventType,
    sourceActor: event.sourceActor,
    targetActors: event.targetActors,
    containerNo: event.containerNo,
    tenantId: event.tenantId,
    deliveryMode,
    latencyMs,
    payload: event.payload,
    createdAt,
  };
}

async function findContainerByIdOrNo(
  env: Env,
  idOrNo: string
): Promise<DbContainerRow | null> {
  const normalized = (idOrNo ?? '').trim();
  const row = await env.DB.prepare(
    'SELECT * FROM containers WHERE id = ? OR UPPER(container_no) = UPPER(?) LIMIT 1'
  )
    .bind(normalized, normalized)
    .first<DbContainerRow>();
  return row ?? null;
}

async function autoPromoteSoftHoldIfReady(
  env: Env,
  ctx: WaitUntilContext,
  row: DbContainerRow
): Promise<DbContainerRow> {
  const ready =
    Boolean(row.edo_valid) &&
    row.customs_status === 'CLEAR' &&
    row.payment_status === 'PAID';

  if (!ready || row.tas_status !== 'SOFT_HOLD' || row.booked_slot === null) {
    return row;
  }

  const date = row.booked_date || DEFAULT_DEMO_DATE;
  const nowSec = Math.floor(Date.now() / 1000);
  const qrToken = await signQrGateToken(env, {
    cid: row.id,
    cno: row.container_no,
    plt: row.truck_plate ?? '51C-889.24',
    slt: row.booked_slot,
    lbl: row.booked_slot_label ?? SLOT_LABELS[row.booked_slot] ?? '09:00–10:00',
    dt: date,
    dual: row.dual_export_container_no,
    iat: nowSec,
    exp: nowSec + 7 * 86400,
  });

  const stub = env.SLOT_COORDINATOR.getByName(`catlai-${date}`);
  await stub.promoteSoftHold(date, row.id);

  await env.DB.prepare(
    `UPDATE containers
     SET tas_status = 'CONFIRMED', qr_token = ?, pre_marshalled = 1, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(qrToken, row.id)
    .run();

  await emitWebhookEvent(env, ctx, {
    eventType: 'TOS_PREMARSHALL_ETA_PUSH',
    sourceActor: 'Cloud PCS Pre-Validation Lock',
    targetActors: ['SNP TOPX/TOPOVN Yard Crane', 'Tan Cang Trucking'],
    containerNo: row.container_no,
    tenantId: row.tenant_id,
    payload: {
      promotedFromSoftHold: true,
      slotLabel: row.booked_slot_label,
      yardBlock: row.yard_block,
      action: 'RTG_PRE_MARSHAL_SCHEDULED',
    },
  });

  const refreshed = await findContainerByIdOrNo(env, row.id);
  return refreshed ?? row;
}

const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', cors());

// Structured Observability Middleware (Workers Logs)
app.use('/api/*', async (c, next) => {
  const start = Date.now();
  await next();
  console.log(
    JSON.stringify({
      service: 'catlai-cloud-pcs',
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Date.now() - start,
    })
  );
});

// 1. GET /api/state — Unified Multi-Tenant Control Tower State
app.get('/api/state', async (c) => {
  const date = c.req.query('date') || DEFAULT_DEMO_DATE;
  await ensureSchemaAndSeed(c.env, date);

  const stub = c.env.SLOT_COORDINATOR.getByName(`catlai-${date}`);
  const [slots, containerRes, webhookRes, eirRes, tenantRes] =
    await Promise.all([
      stub.getSlots(date),
      c.env.DB.prepare(
        'SELECT * FROM containers ORDER BY created_at DESC, id ASC'
      ).all<DbContainerRow>(),
      c.env.DB.prepare(
        'SELECT * FROM webhook_events ORDER BY rowid DESC LIMIT 30'
      ).all<{
        id: string;
        event_type: string;
        source_actor: string;
        target_actors: string;
        container_no: string | null;
        tenant_id: string;
        delivery_mode: 'QUEUE_PUSH' | 'SYNC_FALLBACK';
        latency_ms: number;
        payload_json: string;
        created_at: string;
      }>(),
      c.env.DB.prepare(
        'SELECT * FROM eir_records ORDER BY closed_at DESC LIMIT 20'
      ).all<{
        eir_no: string;
        container_id: string;
        container_no: string;
        bl_no: string;
        truck_plate: string;
        slot_label: string;
        yard_block: string;
        dual_export_container_no: string | null;
        gate_lane: string;
        processing_sec: number;
        r2_object_key: string | null;
        signature_hash: string;
        closed_at: string;
      }>(),
      c.env.DB.prepare('SELECT * FROM tenants ORDER BY id ASC').all<{
        id: string;
        name: string;
        role: Tenant['role'];
        code: string;
        channel_type: string;
        active: number;
      }>(),
    ]);

  const containers = (containerRes.results ?? []).map(mapContainerRow);
  const webhooks: WebhookEventRecord[] = (webhookRes.results ?? []).map((w) => {
    let targetActors: string[] = [];
    let payload: Record<string, unknown> = {};
    try {
      targetActors = JSON.parse(w.target_actors) as string[];
    } catch {
      targetActors = [w.target_actors];
    }
    try {
      payload = JSON.parse(w.payload_json) as Record<string, unknown>;
    } catch {
      payload = {};
    }
    return {
      id: w.id,
      eventType: w.event_type,
      sourceActor: w.source_actor,
      targetActors,
      containerNo: w.container_no,
      tenantId: w.tenant_id,
      deliveryMode: w.delivery_mode,
      latencyMs: w.latency_ms,
      payload,
      createdAt: w.created_at,
    };
  });

  const eirRecords: EirRecord[] = (eirRes.results ?? []).map((e) => ({
    eirNo: e.eir_no,
    containerId: e.container_id,
    containerNo: e.container_no,
    blNo: e.bl_no,
    truckPlate: e.truck_plate,
    slotLabel: e.slot_label,
    yardBlock: e.yard_block,
    dualExportContainerNo: e.dual_export_container_no,
    gateLane: e.gate_lane,
    processingSec: e.processing_sec,
    r2ObjectKey: e.r2_object_key,
    signatureHash: e.signature_hash,
    closedAt: e.closed_at,
  }));

  const tenants: Tenant[] = (tenantRes.results ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    role: t.role,
    code: t.code,
    channelType: t.channel_type,
    active: Boolean(t.active),
  }));

  return c.json({
    ok: true,
    date,
    containers,
    slots,
    webhooks,
    eirRecords,
    tenants,
    sampleEdifact: SAMPLE_EDIFACT_MESSAGES,
    cloudArchitecture: CLOUD_ARCHITECTURE_LAYERS,
  });
});

// 2. POST /api/containers/ingest — Step 1 (T-48h): Manifest & e-D/O Single-Entry Ingestion
app.post('/api/containers/ingest', async (c) => {
  await ensureSchemaAndSeed(c.env, DEFAULT_DEMO_DATE);
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));

  const rawContainerNo = String(
    body.containerNo ?? body.container_no ?? ''
  ).trim();
  const isoValidation = validateContainerNumber(rawContainerNo);

  if (!isoValidation.valid) {
    return c.json(
      {
        ok: false,
        code: 'ISO_6346_INVALID',
        error: isoValidation.errorEn,
        errorEn: isoValidation.errorEn,
        errorVi: isoValidation.errorVi,
        isoValidation,
      },
      400
    );
  }

  // Prevent duplicate container ingestion in D1
  const existingContainer = await findContainerByIdOrNo(
    c.env,
    isoValidation.normalized
  );
  if (existingContainer) {
    return c.json(
      {
        ok: false,
        code: 'DUPLICATE_CONTAINER',
        error: `Container ${isoValidation.normalized} already exists in Cloud PCS (B/L ${existingContainer.bl_no}).`,
        errorEn: `Container ${isoValidation.normalized} already exists in Cloud PCS (B/L ${existingContainer.bl_no}).`,
        errorVi: `Container ${isoValidation.normalized} đã tồn tại trên Cloud PCS (Vận đơn ${existingContainer.bl_no}).`,
        container: mapContainerRow(existingContainer),
      },
      409
    );
  }

  const blNo =
    String(body.blNo ?? body.bl_no ?? '').trim() ||
    `BL-${isoValidation.ownerCode}-${isoValidation.serialNumber}`;
  const vesselName =
    String(body.vesselName ?? body.vessel_name ?? '').trim() ||
    'CAT LAI EXPRESS';
  const voyageNo =
    String(body.voyageNo ?? body.voyage_no ?? '').trim() || '502S';
  const shippingLine =
    String(body.shippingLine ?? body.shipping_line ?? '').trim() ||
    `${isoValidation.ownerCode} Shipping Line`;
  const forwarderTenant =
    String(body.forwarderTenant ?? body.forwarder_tenant ?? '').trim() ||
    'tenant-vietfracht';
  const tenantId =
    String(body.tenantId ?? body.tenant_id ?? '').trim() || 'tenant-maersk';
  const sizeType =
    String(body.sizeType ?? body.size_type ?? '').trim() || '40HC';
  const yardBlock =
    String(body.yardBlock ?? body.yard_block ?? '').trim() || 'B03-RTG02';
  const edifactRaw = body.edifactRaw ? 'UN/EDIFACT COPRAR' : 'REST JSON API';

  const id = `cnt-${crypto.randomUUID().slice(0, 8)}`;
  const edoNumber = `EDO-${isoValidation.ownerCode}-${isoValidation.serialNumber}`;
  const edoExpiry = `${DEFAULT_DEMO_DATE}T23:59:00Z`;

  await c.env.DB.prepare(
    `INSERT INTO containers (
      id, tenant_id, container_no, iso_check_valid, bl_no, vessel_name, voyage_no,
      shipping_line, forwarder_tenant, size_type, yard_block, edo_number, edo_valid,
      edo_expiry, customs_status, payment_status, tas_status, edifact_source, rekey_count_saved
    ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'HOLD', 'UNPAID', 'UNBOOKED', ?, 3)`
  )
    .bind(
      id,
      tenantId,
      isoValidation.normalized,
      blNo,
      vesselName,
      voyageNo,
      shippingLine,
      forwarderTenant,
      sizeType,
      yardBlock,
      edoNumber,
      edoExpiry,
      edifactRaw
    )
    .run();

  const createdRow = await findContainerByIdOrNo(c.env, id);
  const webhook = await emitWebhookEvent(c.env, c.executionCtx, {
    eventType: 'MANIFEST_EDO_INGESTED',
    sourceActor: `${shippingLine} (${edifactRaw})`,
    targetActors: ['Vietfracht Forwarder', 'SNP Terminal TOS (TOPOVN)'],
    containerNo: isoValidation.normalized,
    tenantId,
    payload: {
      step: 'Step 1 (T-48h)',
      blNo,
      edoNumber,
      isoCheckDigit: isoValidation.expectedCheckDigit,
      reEntriesEliminated: 3,
    },
  });

  return c.json(
    {
      ok: true,
      container: createdRow ? mapContainerRow(createdRow) : null,
      isoValidation,
      webhook,
    },
    201
  );
});

// 3. POST /api/containers/:id/customs — Step 2 (T-24h): VASSCM Customs Clearance Match
app.post('/api/containers/:id/customs', async (c) => {
  await ensureSchemaAndSeed(c.env, DEFAULT_DEMO_DATE);
  const id = c.req.param('id');
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));

  const row = await findContainerByIdOrNo(c.env, id);
  if (!row) {
    return c.json(
      {
        ok: false,
        error: `Container '${id}' not found.`,
        errorEn: `Container '${id}' not found.`,
        errorVi: `Không tìm thấy container '${id}'.`,
      },
      404
    );
  }

  const rawStatus = String(body.status ?? 'CLEAR').toUpperCase();
  const status: CustomsStatus =
    rawStatus === 'HOLD' || rawStatus === 'INSPECTION' ? rawStatus : 'CLEAR';
  const declarationNo =
    String(body.declarationNo ?? body.declaration_no ?? '').trim() ||
    row.declaration_no ||
    `106285${String(Date.now()).slice(-6)}`;

  await c.env.DB.prepare(
    `UPDATE containers
     SET customs_status = ?, declaration_no = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(status, declarationNo, row.id)
    .run();

  let updatedRow = (await findContainerByIdOrNo(c.env, row.id)) ?? row;
  if (status !== 'CLEAR' && updatedRow.tas_status === 'CONFIRMED') {
    // Revoke QR Gate Pass & demote CONFIRMED slot back to SOFT_HOLD when Customs holds cargo
    const holdDate = updatedRow.booked_date || DEFAULT_DEMO_DATE;
    const stub = c.env.SLOT_COORDINATOR.getByName(`catlai-${holdDate}`);
    await stub.demoteToSoftHold(holdDate, updatedRow.id);
    await c.env.DB.prepare(
      `UPDATE containers
       SET tas_status = 'SOFT_HOLD', qr_token = NULL, pre_marshalled = 0, updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(updatedRow.id)
      .run();
    updatedRow = (await findContainerByIdOrNo(c.env, updatedRow.id)) ?? updatedRow;
  } else {
    updatedRow = await autoPromoteSoftHoldIfReady(
      c.env,
      c.executionCtx,
      updatedRow
    );
  }

  const webhook = await emitWebhookEvent(c.env, c.executionCtx, {
    eventType: `VASSCM_CUSTOMS_${status}`,
    sourceActor: 'Cat Lai Customs (VNACCS/VASSCM)',
    targetActors: [
      'Vietfracht Forwarder',
      'Tan Cang Trucking',
      'SNP Terminal Gate',
    ],
    containerNo: updatedRow.container_no,
    tenantId: 'tenant-customs',
    payload: {
      step: 'Step 2 (T-24h)',
      status,
      declarationNo,
      preValidationPassed:
        Boolean(updatedRow.edo_valid) &&
        updatedRow.customs_status === 'CLEAR' &&
        updatedRow.payment_status === 'PAID',
    },
  });

  return c.json({
    ok: true,
    container: mapContainerRow(updatedRow),
    webhook,
  });
});

// 4. POST /api/containers/:id/pay — Step 2 (T-24h): Online Port & D/O Fee e-Payment
app.post('/api/containers/:id/pay', async (c) => {
  await ensureSchemaAndSeed(c.env, DEFAULT_DEMO_DATE);
  const id = c.req.param('id');
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));

  const row = await findContainerByIdOrNo(c.env, id);
  if (!row) {
    return c.json(
      {
        ok: false,
        error: `Container '${id}' not found.`,
        errorEn: `Container '${id}' not found.`,
        errorVi: `Không tìm thấy container '${id}'.`,
      },
      404
    );
  }

  const method =
    String(body.method ?? '').trim() || 'NAPAS 24/7 Corporate e-Payment';

  await c.env.DB.prepare(
    `UPDATE containers
     SET payment_status = 'PAID', payment_method = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(method, row.id)
    .run();

  let updatedRow = (await findContainerByIdOrNo(c.env, row.id)) ?? row;
  updatedRow = await autoPromoteSoftHoldIfReady(
    c.env,
    c.executionCtx,
    updatedRow
  );

  const webhook = await emitWebhookEvent(c.env, c.executionCtx, {
    eventType: 'EPAYMENT_CONFIRMED',
    sourceActor: 'Vietfracht Forwarder (e-Payment)',
    targetActors: [updatedRow.shipping_line, 'SNP Terminal Billing (D1)'],
    containerNo: updatedRow.container_no,
    tenantId: updatedRow.forwarder_tenant,
    payload: {
      step: 'Step 2 (T-24h)',
      paymentStatus: 'PAID',
      method,
      saasFeeVnd: 2937,
    },
  });

  return c.json({
    ok: true,
    container: mapContainerRow(updatedRow),
    webhook,
  });
});

// 5. POST /api/containers/:id/delegate — Step 3 (T-12h): RBAC Per-Container Trucker Delegation
app.post('/api/containers/:id/delegate', async (c) => {
  await ensureSchemaAndSeed(c.env, DEFAULT_DEMO_DATE);
  const id = c.req.param('id');
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));

  const row = await findContainerByIdOrNo(c.env, id);
  if (!row) {
    return c.json(
      {
        ok: false,
        error: `Container '${id}' not found.`,
        errorEn: `Container '${id}' not found.`,
        errorVi: `Không tìm thấy container '${id}'.`,
      },
      404
    );
  }

  const truckerTenant =
    String(body.truckerTenant ?? body.trucker_tenant ?? '').trim() ||
    'tenant-tancang-truck';
  const truckPlate =
    String(body.truckPlate ?? body.truck_plate ?? '').trim() || '51C-889.24';

  await c.env.DB.prepare(
    `UPDATE containers
     SET trucker_tenant = ?, truck_plate = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(truckerTenant, truckPlate, row.id)
    .run();

  const updatedRow = (await findContainerByIdOrNo(c.env, row.id)) ?? row;

  const webhook = await emitWebhookEvent(c.env, c.executionCtx, {
    eventType: 'RBAC_TRUCKER_DELEGATED',
    sourceActor: 'Vietfracht Forwarder (IAM Layer 2)',
    targetActors: ['Tan Cang Trucking Dispatcher'],
    containerNo: updatedRow.container_no,
    tenantId: truckerTenant,
    payload: {
      step: 'Step 3 (T-12h)',
      truckerTenant,
      truckPlate,
      scope: 'CONTAINER_READ_AND_BOOK_SLOT',
    },
  });

  return c.json({
    ok: true,
    container: mapContainerRow(updatedRow),
    webhook,
  });
});

// 6. GET /api/tas/slots — 16-Hour Capacity-Constrained TAS Board via Durable Object
app.get('/api/tas/slots', async (c) => {
  const date = c.req.query('date') || DEFAULT_DEMO_DATE;
  await ensureSchemaAndSeed(c.env, date);
  const stub = c.env.SLOT_COORDINATOR.getByName(`catlai-${date}`);
  const slots = await stub.getSlots(date);
  return c.json({ ok: true, date, slots });
});

// 7. POST /api/tas/book — Strongly-Consistent TAS Booking + 3-Condition Pre-Validation Lock
app.post('/api/tas/book', async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const date = String(body.date ?? '').trim() || DEFAULT_DEMO_DATE;
  await ensureSchemaAndSeed(c.env, date);

  const containerId = String(
    body.containerId ?? body.container_id ?? body.containerNo ?? ''
  ).trim();
  const slotIndex = Number(body.slotIndex ?? body.slot_index ?? -1);

  const row = await findContainerByIdOrNo(c.env, containerId);
  if (!row) {
    return c.json(
      {
        ok: false,
        code: 'CONTAINER_NOT_FOUND',
        error: `Container '${containerId}' not found.`,
        errorEn: `Container '${containerId}' not found.`,
        errorVi: `Không tìm thấy container '${containerId}'.`,
      },
      404
    );
  }

  const truckPlate =
    String(body.truckPlate ?? body.truck_plate ?? '').trim() ||
    row.truck_plate ||
    '51C-889.24';

  const rawDualExport = String(
    body.dualExportContainerNo ?? body.dual_export_container_no ?? ''
  ).trim();
  let dualExportContainerNo: string | null = null;
  if (rawDualExport) {
    const dualCheck = validateContainerNumber(rawDualExport);
    if (!dualCheck.valid) {
      return c.json(
        {
          ok: false,
          code: 'DUAL_EXPORT_ISO_INVALID',
          error: `Dual-transaction export container invalid: ${dualCheck.errorEn}`,
          errorEn: `Dual-transaction export container invalid: ${dualCheck.errorEn}`,
          errorVi: `Số container hàng xuất ghép chuyến đôi không hợp lệ: ${dualCheck.errorVi}`,
          isoValidation: dualCheck,
        },
        400
      );
    }
    dualExportContainerNo = dualCheck.normalized;
  }

  // Three-Condition Pre-Validation Lock (Midterm Section 2.2 Mechanism 3)
  const edoValid = Boolean(row.edo_valid);
  const customsClear = row.customs_status === 'CLEAR';
  const feesPaid = row.payment_status === 'PAID';
  const preValidated = edoValid && customsClear && feesPaid;

  const missingConditions: string[] = [];
  if (!edoValid) missingConditions.push('e-D/O Valid');
  if (!customsClear)
    missingConditions.push(`Customs CLEAR (currently ${row.customs_status})`);
  if (!feesPaid) missingConditions.push('Port & D/O Fees PAID');

  const stub = c.env.SLOT_COORDINATOR.getByName(`catlai-${date}`);
  const doResult = await stub.bookSlot({
    date,
    containerId: row.id,
    containerNo: row.container_no,
    slotIndex,
    truckPlate,
    dualExportContainerNo,
    preValidated,
  });

  if (!doResult.ok) {
    const requestedLabel = SLOT_LABELS[slotIndex] ?? `Slot ${slotIndex}`;
    const slotQuota = doResult.slots[slotIndex]?.quota ?? 153;
    return c.json(
      {
        ok: false,
        code: doResult.code ?? 'SLOT_FULL',
        error: `Slot ${requestedLabel} has reached its ${slotQuota} trucks/h capacity quota. Advisory nearby green slots suggested per Nadi et al. (2022).`,
        errorEn: `Slot ${requestedLabel} is full (${slotQuota}/${slotQuota} trucks). Please select one of the suggested nearby green slots (Nadi et al., 2022).`,
        errorVi: `Khung giờ ${requestedLabel} đã đầy hạn ngạch (${slotQuota}/${slotQuota} xe). Hệ thống gợi ý các khung giờ xanh lân cận theo mô hình Nadi et al. (2022).`,
        advisorySlots: doResult.advisorySlots,
        slots: doResult.slots,
      },
      doResult.code === 'SLOT_FULL' ? 409 : 400
    );
  }

  const slotLabel =
    doResult.slot?.label ?? SLOT_LABELS[slotIndex] ?? '07:00–08:00';
  let qrToken: string | null = null;

  if (doResult.bookingStatus === 'CONFIRMED') {
    const nowSec = Math.floor(Date.now() / 1000);
    qrToken = await signQrGateToken(c.env, {
      cid: row.id,
      cno: row.container_no,
      plt: truckPlate,
      slt: slotIndex,
      lbl: slotLabel,
      dt: date,
      dual: dualExportContainerNo,
      iat: nowSec,
      exp: nowSec + 7 * 86400,
    });
  }

  await c.env.DB.prepare(
    `UPDATE containers
     SET trucker_tenant = COALESCE(trucker_tenant, 'tenant-tancang-truck'),
         truck_plate = ?,
         tas_status = ?,
         booked_date = ?,
         booked_slot = ?,
         booked_slot_label = ?,
         dual_export_container_no = ?,
         qr_token = ?,
         pre_marshalled = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      truckPlate,
      doResult.bookingStatus,
      date,
      slotIndex,
      slotLabel,
      dualExportContainerNo,
      qrToken,
      doResult.bookingStatus === 'CONFIRMED' ? 1 : 0,
      row.id
    )
    .run();

  const updatedRow = (await findContainerByIdOrNo(c.env, row.id)) ?? row;

  if (doResult.bookingStatus === 'CONFIRMED') {
    await emitWebhookEvent(c.env, c.executionCtx, {
      eventType: 'TOS_PREMARSHALL_ETA_PUSH',
      sourceActor: 'TAS SlotCoordinatorDO',
      targetActors: ['SNP TOPX/TOPOVN Yard Crane', 'Tan Cang Trucking'],
      containerNo: updatedRow.container_no,
      tenantId: 'tenant-snp',
      payload: {
        step: 'Step 4 (T-4h)',
        slotLabel,
        truckPlate,
        yardBlock: updatedRow.yard_block,
        dualTransactionExport: dualExportContainerNo,
        qrGatePassIssued: true,
      },
    });
  } else {
    await emitWebhookEvent(c.env, c.executionCtx, {
      eventType: 'TAS_SOFT_HOLD_CREATED',
      sourceActor: 'TAS 3-Condition Pre-Validation Lock',
      targetActors: ['Vietfracht Forwarder', 'Tan Cang Trucking'],
      containerNo: updatedRow.container_no,
      tenantId: updatedRow.forwarder_tenant,
      payload: {
        step: 'Step 3 (Soft Hold)',
        slotLabel,
        missingConditions,
        autoReleaseRule: 'T - 4h Durable Object Alarm',
        expiresAt: doResult.expiresAtIso,
      },
    });
  }

  return c.json({
    ok: true,
    bookingStatus: doResult.bookingStatus,
    tasStatus: doResult.bookingStatus,
    status: doResult.bookingStatus,
    qrToken,
    expiresAt: doResult.expiresAtIso,
    preValidation: {
      edoValid,
      customsClear,
      feesPaid,
      allPassed: preValidated,
      missingConditions,
    },
    slot: doResult.slot,
    slots: doResult.slots,
    container: mapContainerRow(updatedRow),
  });
});

// 8. POST /api/tas/cancel — Free Cancellation up to T-4h Cutoff (Table 18)
app.post('/api/tas/cancel', async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const date = String(body.date ?? '').trim() || DEFAULT_DEMO_DATE;
  await ensureSchemaAndSeed(c.env, date);

  const containerId = String(
    body.containerId ?? body.container_id ?? body.containerNo ?? ''
  ).trim();
  const row = await findContainerByIdOrNo(c.env, containerId);
  if (!row) {
    return c.json(
      {
        ok: false,
        code: 'CONTAINER_NOT_FOUND',
        error: `Container '${containerId}' not found.`,
        errorEn: `Container '${containerId}' not found.`,
        errorVi: `Không tìm thấy container '${containerId}'.`,
      },
      404
    );
  }

  if (row.tas_status === 'GATE_OUT_CLOSED') {
    return c.json(
      {
        ok: false,
        code: 'ALREADY_GATED_OUT',
        error: `Container ${row.container_no} has already exited Gate C (${row.eir_no ?? 'e-EIR'}).`,
        errorEn: `Container ${row.container_no} already completed gate-out (${row.eir_no ?? 'e-EIR'}).`,
        errorVi: `Container ${row.container_no} đã hoàn tất qua Cổng C (${row.eir_no ?? 'e-EIR'}), không thể hủy lịch.`,
      },
      409
    );
  }

  const bookingDate = row.booked_date || date;
  const stub = c.env.SLOT_COORDINATOR.getByName(`catlai-${bookingDate}`);
  const cancelRes = await stub.cancelBooking(bookingDate, row.id);

  await c.env.DB.prepare(
    `UPDATE containers
     SET tas_status = 'UNBOOKED', booked_date = NULL, booked_slot = NULL,
         booked_slot_label = NULL, dual_export_container_no = NULL,
         qr_token = NULL, pre_marshalled = 0, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(row.id)
    .run();

  const updatedRow = (await findContainerByIdOrNo(c.env, row.id)) ?? row;
  const webhook = await emitWebhookEvent(c.env, c.executionCtx, {
    eventType: 'TAS_BOOKING_CANCELLED',
    sourceActor: 'Tan Cang Trucking / TAS SlotCoordinatorDO',
    targetActors: ['Community Slot Pool', 'SNP TOPX Yard Planner'],
    containerNo: updatedRow.container_no,
    tenantId: updatedRow.trucker_tenant || updatedRow.forwarder_tenant,
    payload: {
      releasedSlotIndex: cancelRes.slotIndex,
      previousSlotLabel: row.booked_slot_label,
      cancellationFeeVnd: 0,
    },
  });

  return c.json({
    ok: true,
    cancelled: cancelRes.cancelled,
    releasedSlotIndex: cancelRes.slotIndex,
    slots: cancelRes.slots,
    container: mapContainerRow(updatedRow),
    webhook,
  });
});

// 8b. POST /api/tas/expire-holds — Demonstrate T-4h Durable Object Alarm Releasing Unvalidated Holds
app.post('/api/tas/expire-holds', async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const date = String(body.date ?? '').trim() || DEFAULT_DEMO_DATE;
  await ensureSchemaAndSeed(c.env, date);

  const stub = c.env.SLOT_COORDINATOR.getByName(`catlai-${date}`);
  const expireResult = await stub.expireSoftHolds(date);

  await c.env.DB.prepare(
    `UPDATE containers
     SET tas_status = 'EXPIRED', qr_token = NULL, pre_marshalled = 0, updated_at = datetime('now')
     WHERE tas_status = 'SOFT_HOLD'`
  ).run();

  const webhook = await emitWebhookEvent(c.env, c.executionCtx, {
    eventType: 'TAS_SOFT_HOLD_EXPIRED',
    sourceActor: 'SlotCoordinatorDO (T-4h Alarm)',
    targetActors: ['Community Slot Pool', 'Tan Cang Trucking', 'Vietfracht Forwarder'],
    containerNo: expireResult.expiredBookings[0]?.containerNo ?? null,
    tenantId: 'tenant-snp',
    payload: {
      expiredCount: expireResult.expiredCount,
      releasedContainers: expireResult.expiredBookings,
      reason: 'Incomplete 3-condition pre-validation at T - 4h cutoff',
    },
  });

  return c.json({
    ok: true,
    date,
    expiredCount: expireResult.expiredCount,
    expiredBookings: expireResult.expiredBookings,
    slots: expireResult.slots,
    webhook,
  });
});

// 9. POST /api/gate/scan-qr — Step 5 (T=0): Gate C Smart QR + OCR Execution & Closed e-EIR
app.post('/api/gate/scan-qr', async (c) => {
  await ensureSchemaAndSeed(c.env, DEFAULT_DEMO_DATE);
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));

  const qrToken = String(body.qrToken ?? body.qr_token ?? '').trim();
  const scannedPlate = String(
    body.scannedPlate ?? body.scanned_plate ?? body.truckPlate ?? ''
  ).trim();
  const simulateException = String(body.simulateException ?? '').toUpperCase();

  if (simulateException === 'EXPIRED_EDO') {
    return c.json(
      {
        ok: false,
        verified: false,
        code: 'EDO_EXPIRED',
        error: 'Shipping line e-D/O validity window expired prior to gate arrival.',
        errorEn: 'Blocked before booth: Shipping line e-D/O validity expired.',
        errorVi: 'Chặn từ xa: Lệnh giao hàng điện tử (e-D/O) đã quá hạn hiệu lực.',
      },
      403
    );
  }
  if (simulateException === 'CUSTOMS_RED_HOLD') {
    return c.json(
      {
        ok: false,
        verified: false,
        code: 'CUSTOMS_HOLD',
        error: 'VASSCM webhook revoked clearance (switched to physical inspection).',
        errorEn: 'Blocked: VASSCM status switched to RED/INSPECTION hold.',
        errorVi: 'Chặn tại cổng: Hải quan VASSCM chuyển luồng Kiểm hóa / Tạm dừng.',
      },
      403
    );
  }

  const verification = await verifyQrGateToken(c.env, qrToken);
  if (!verification.valid || !verification.payload) {
    return c.json(
      {
        ok: false,
        verified: false,
        code: 'INVALID_QR_TOKEN',
        error: verification.reason ?? 'Invalid QR Gate Pass signature.',
        errorEn:
          verification.reason ??
          'Invalid or forged HMAC-SHA256 QR Gate Pass signature.',
        errorVi:
          'Mã QR Gate Pass không hợp lệ hoặc chữ ký số HMAC-SHA256 bị giả mạo.',
      },
      401
    );
  }

  const claims = verification.payload;
  const row = await findContainerByIdOrNo(c.env, claims.cid);
  if (!row) {
    return c.json(
      {
        ok: false,
        verified: false,
        code: 'CONTAINER_NOT_FOUND',
        error: 'Container referenced by QR token no longer exists.',
        errorEn: 'Container referenced by QR token no longer exists.',
        errorVi: 'Không tìm thấy hồ sơ container gắn với mã QR này.',
      },
      404
    );
  }

  if (row.tas_status === 'GATE_OUT_CLOSED') {
    return c.json(
      {
        ok: false,
        verified: false,
        code: 'ALREADY_GATED_OUT',
        eirNo: row.eir_no,
        error: `Container ${row.container_no} has already cleared Gate C (${row.eir_no ?? 'e-EIR closed'}).`,
        errorEn: `Already Gated Out: ${row.container_no} already exited with ${row.eir_no ?? 'closed e-EIR'}.`,
        errorVi: `Đã qua cổng trước đó: ${row.container_no} đã đóng phiếu ${row.eir_no ?? 'e-EIR'}, không thể quét lặp QR.`,
        container: mapContainerRow(row),
      },
      409
    );
  }

  if (
    !row.edo_valid ||
    row.customs_status !== 'CLEAR' ||
    row.payment_status !== 'PAID' ||
    row.tas_status === 'EXPIRED'
  ) {
    return c.json(
      {
        ok: false,
        verified: false,
        code: 'PREVALIDATION_FAILED',
        error: `3-Condition pre-validation incomplete at Gate C (Customs=${row.customs_status}, Payment=${row.payment_status}, TAS=${row.tas_status}).`,
        errorEn: `Gate C Lock Denied: Pre-validation incomplete (Customs: ${row.customs_status}, Payment: ${row.payment_status}, TAS: ${row.tas_status}).`,
        errorVi: `Khóa Cổng C từ chối: Chưa đủ 3 điều kiện (Hải quan: ${row.customs_status}, Thanh toán: ${row.payment_status}, Slot: ${row.tas_status}).`,
        container: mapContainerRow(row),
      },
      403
    );
  }

  const expectedPlate = row.truck_plate || claims.plt;
  if (
    !scannedPlate ||
    normalizePlate(scannedPlate) !== normalizePlate(expectedPlate)
  ) {
    return c.json(
      {
        ok: false,
        verified: false,
        code: 'OCR_PLATE_MISMATCH',
        expectedPlate,
        scannedPlate,
        error: `Gate C OCR camera read '${scannedPlate || 'NONE'}', which does not match RBAC-delegated tractor '${expectedPlate}'.`,
        errorEn: `Gate C OCR Mismatch: Camera read '${scannedPlate || 'EMPTY'}', expected delegated plate '${expectedPlate}'.`,
        errorVi: `Sai khớp biển số OCR Cổng C: Camera đọc '${scannedPlate || 'TRỐNG'}', biển số được ủy quyền là '${expectedPlate}'.`,
      },
      403
    );
  }

  const closedAt = new Date().toISOString();
  const eirNo =
    row.eir_no || `EIR-CL-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const signatureHash = await sha256Hex(
    `${eirNo}::${row.container_no}::${expectedPlate}::${closedAt}`
  );
  const r2ObjectKey = `e-eir/${claims.dt}/${eirNo}.json`;
  const processingSec = 120.0; // 2.0 minutes QR + OCR Gate service time s (Table 11; 4h local Gate Edge Cache)

  const eirRecord: EirRecord = {
    eirNo,
    containerId: row.id,
    containerNo: row.container_no,
    blNo: row.bl_no,
    truckPlate: expectedPlate,
    slotLabel: row.booked_slot_label ?? claims.lbl,
    yardBlock: row.yard_block,
    dualExportContainerNo: row.dual_export_container_no,
    gateLane: 'Gate C - Smart OCR Lane 02',
    processingSec,
    r2ObjectKey,
    signatureHash,
    closedAt,
  };

  // Persist immutable signed JSON e-EIR snapshot in Cloudflare R2 if bound
  if (c.env.E_DOCS_BUCKET && typeof c.env.E_DOCS_BUCKET.put === 'function') {
    try {
      await c.env.E_DOCS_BUCKET.put(
        r2ObjectKey,
        JSON.stringify(
          {
            documentType: 'ELECTRONIC_EQUIPMENT_INTERCHANGE_RECEIPT',
            terminal: 'Tan Cang - Cat Lai (VNSGN)',
            ...eirRecord,
          },
          null,
          2
        ),
        { httpMetadata: { contentType: 'application/json' } }
      );
    } catch {
      // Non-fatal in restricted sandboxes
    }
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT OR REPLACE INTO eir_records (
        eir_no, container_id, container_no, bl_no, truck_plate, slot_label,
        yard_block, dual_export_container_no, gate_lane, processing_sec, r2_object_key, signature_hash, closed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      eirRecord.eirNo,
      eirRecord.containerId,
      eirRecord.containerNo,
      eirRecord.blNo,
      eirRecord.truckPlate,
      eirRecord.slotLabel,
      eirRecord.yardBlock,
      eirRecord.dualExportContainerNo,
      eirRecord.gateLane,
      eirRecord.processingSec,
      eirRecord.r2ObjectKey,
      eirRecord.signatureHash,
      eirRecord.closedAt
    ),
    c.env.DB.prepare(
      `UPDATE containers
       SET tas_status = 'GATE_OUT_CLOSED', eir_no = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).bind(eirNo, row.id),
  ]);

  const updatedRow = (await findContainerByIdOrNo(c.env, row.id)) ?? row;

  const webhook = await emitWebhookEvent(c.env, c.executionCtx, {
    eventType: 'EIR_CLOSED',
    sourceActor: 'SNP Gate C OCR + QR Autogate',
    targetActors: [
      updatedRow.shipping_line,
      'Vietfracht Forwarder',
      'Tan Cang Trucking',
      'Cat Lai Customs (VASSCM)',
    ],
    containerNo: updatedRow.container_no,
    tenantId: 'tenant-snp',
    payload: {
      step: 'Step 5 (T=0)',
      eirNo,
      truckPlate: expectedPlate,
      gateServiceTimeMin: 2.0,
      r2ObjectKey,
      signatureHash: signatureHash.slice(0, 16),
    },
  });

  return c.json({
    ok: true,
    valid: true,
    verified: true,
    processingTimeSec: processingSec,
    eir: eirRecord,
    eirRecord,
    container: mapContainerRow(updatedRow),
    webhook,
  });
});

// 9b. GET /api/eir/:eirNo — Retrieve Immutable Signed JSON e-EIR from Cloudflare R2 (D1 fallback)
app.get('/api/eir/:eirNo', async (c) => {
  await ensureSchemaAndSeed(c.env, DEFAULT_DEMO_DATE);
  const eirNo = (c.req.param('eirNo') ?? '').trim();
  const row = await c.env.DB.prepare(
    'SELECT * FROM eir_records WHERE eir_no = ? LIMIT 1'
  )
    .bind(eirNo)
    .first<{
      eir_no: string;
      container_id: string;
      container_no: string;
      bl_no: string;
      truck_plate: string;
      slot_label: string;
      yard_block: string;
      dual_export_container_no: string | null;
      gate_lane: string;
      processing_sec: number;
      r2_object_key: string | null;
      signature_hash: string;
      closed_at: string;
    }>();

  if (!row) {
    return c.json(
      {
        ok: false,
        code: 'EIR_NOT_FOUND',
        error: `e-EIR '${eirNo}' not found.`,
      },
      404
    );
  }

  const downloadMode = c.req.query('download') === '1';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
  };
  if (downloadMode) {
    headers['Content-Disposition'] = `attachment; filename="${row.eir_no}.json"`;
  }

  if (
    row.r2_object_key &&
    c.env.E_DOCS_BUCKET &&
    typeof c.env.E_DOCS_BUCKET.get === 'function'
  ) {
    try {
      const obj = await c.env.E_DOCS_BUCKET.get(row.r2_object_key);
      if (obj) {
        const text = await obj.text();
        headers['X-EIR-Source'] = 'cloudflare-r2';
        return new Response(text, { status: 200, headers });
      }
    } catch {
      // Fall back to D1 record
    }
  }

  headers['X-EIR-Source'] = 'cloudflare-d1-fallback';
  return new Response(
    JSON.stringify(
      {
        documentType: 'ELECTRONIC_EQUIPMENT_INTERCHANGE_RECEIPT',
        terminal: 'Tan Cang - Cat Lai (VNSGN)',
        eirNo: row.eir_no,
        containerId: row.container_id,
        containerNo: row.container_no,
        blNo: row.bl_no,
        truckPlate: row.truck_plate,
        slotLabel: row.slot_label,
        yardBlock: row.yard_block,
        dualExportContainerNo: row.dual_export_container_no,
        gateLane: row.gate_lane,
        processingSec: row.processing_sec,
        r2ObjectKey: row.r2_object_key,
        signatureHash: row.signature_hash,
        closedAt: row.closed_at,
      },
      null,
      2
    ),
    { status: 200, headers }
  );
});

// 10. POST /api/edifact/parse — Layer 3 UN/EDIFACT (COPRAR/BAPLIE/CODECO) -> Canonical JSON
app.post('/api/edifact/parse', async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const rawEdifact = String(
    body.rawEdifact ?? body.edifact ?? body.raw ?? ''
  );
  const parsed = parseEdifactMessage(rawEdifact);
  return c.json({
    ok: true,
    ...parsed,
  });
});

// 11. POST /api/reset-demo — Reset D1 & Durable Object to Initial Cat Lai Demo Dataset
app.post('/api/reset-demo', async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch((): Record<string, unknown> => ({}));
  const date = String(body.date ?? '').trim() || DEFAULT_DEMO_DATE;

  await ensureSchemaAndSeed(c.env, date);
  await seedFreshCatLaiDataset(c.env, date);

  const stub = c.env.SLOT_COORDINATOR.getByName(`catlai-${date}`);
  const slots = await stub.resetDemo(date);

  return c.json({
    ok: true,
    date,
    message: 'Cat Lai Cloud PCS & TAS demo dataset reset complete.',
    slots,
  });
});

app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ ok: false, error: `API route not found: ${c.req.path}` }, 404);
  }
  return c.env.ASSETS.fetch(c.req.raw);
});

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> | Response {
    return app.fetch(request, env, ctx);
  },

  async queue(
    batch: MessageBatch<QueueWebhookMessage>,
    env: Env
  ): Promise<void> {
    for (const msg of batch.messages) {
      const ev = msg.body;
      try {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO webhook_events (
            id, event_type, source_actor, target_actors, container_no,
            tenant_id, delivery_mode, latency_ms, payload_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'QUEUE_PUSH', ?, ?, ?)`
        )
          .bind(
            ev.id,
            ev.eventType,
            ev.sourceActor,
            JSON.stringify(ev.targetActors),
            ev.containerNo,
            ev.tenantId,
            ev.latencyMs,
            JSON.stringify(ev.payload),
            ev.createdAt
          )
          .run();

        console.log(
          JSON.stringify({
            event: 'pcs_queue_webhook_delivered',
            webhookId: ev.id,
            eventType: ev.eventType,
            containerNo: ev.containerNo,
          })
        );
        msg.ack();
      } catch (err) {
        console.error(
          JSON.stringify({
            event: 'pcs_queue_webhook_failed',
            webhookId: ev.id,
            error: err instanceof Error ? err.message : String(err),
          })
        );
        msg.retry();
      }
    }
  },
} satisfies ExportedHandler<Env, QueueWebhookMessage>;
