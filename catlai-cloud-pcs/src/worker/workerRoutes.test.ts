import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('cloudflare:workers', () => {
  class DurableObjectBase<E = unknown> {
    protected ctx: DurableObjectState;
    protected env: E;
    constructor(ctx: DurableObjectState, env: E) {
      this.ctx = ctx;
      this.env = env;
    }
  }
  return { DurableObject: DurableObjectBase };
});

import worker, { SlotCoordinatorDO } from './index';
import { generateValidContainerNumber } from '../shared/iso6346';
import type { AppStateResponse, TasSlot } from '../shared/types';

type SqlPrimitive = string | number | null;

interface NodeSqliteStatement {
  run(...params: SqlPrimitive[]): unknown;
  get(...params: SqlPrimitive[]): Record<string, unknown> | undefined;
  all(...params: SqlPrimitive[]): Array<Record<string, unknown>>;
}

interface NodeSqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeSqliteStatement;
}

function normalizeSqlValue(v: unknown): SqlPrimitive {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return v;
  return String(v);
}

async function createSqliteDb(): Promise<NodeSqliteDatabase> {
  const modName = 'node:sqlite';
  const sqlite = (await import(/* @vite-ignore */ modName)) as {
    DatabaseSync: new (location: string) => NodeSqliteDatabase;
  };
  return new sqlite.DatabaseSync(':memory:');
}

function createMockD1(db: NodeSqliteDatabase): D1Database {
  const makeStmt = (sql: string, bound: SqlPrimitive[] = []): D1PreparedStatement => {
    const stmtObj = {
      bind(...values: unknown[]) {
        return makeStmt(sql, values.map(normalizeSqlValue));
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        const row = db.prepare(sql).get(...bound);
        if (!row) return null;
        if (colName) return (row[colName] as T) ?? null;
        return row as T;
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const rows = db.prepare(sql).all(...bound) as T[];
        return {
          results: rows,
          success: true,
          meta: {} as D1Result<T>['meta'],
        };
      },
      async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        if (bound.length === 0) {
          db.exec(sql);
        } else {
          db.prepare(sql).run(...bound);
        }
        return {
          results: [],
          success: true,
          meta: {} as D1Result<T>['meta'],
        };
      },
      async raw<T = unknown[]>(): Promise<T[]> {
        return [] as T[];
      },
    };
    return stmtObj as unknown as D1PreparedStatement;
  };

  return {
    prepare(query: string) {
      return makeStmt(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const out: D1Result<T>[] = [];
      for (const st of statements) {
        out.push(await st.run<T>());
      }
      return out;
    },
    async exec(query: string): Promise<D1ExecResult> {
      db.exec(query);
      return { count: 1, duration: 1 };
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
    withSession() {
      return this as unknown as D1DatabaseSession;
    },
  } as unknown as D1Database;
}

async function createTestHarness() {
  const d1Sqlite = await createSqliteDb();
  const doInstances = new Map<string, SlotCoordinatorDO>();
  const doDatabases = new Map<string, NodeSqliteDatabase>();
  const queuedMessages: unknown[] = [];
  const r2Objects = new Map<string, string>();

  const baseSqlitePool: NodeSqliteDatabase[] = [
    await createSqliteDb(),
    await createSqliteDb(),
  ];

  let envRef!: Env;

  const getOrCreateDo = (name: string): SlotCoordinatorDO => {
    const existing = doInstances.get(name);
    if (existing) return existing;

    let doDb = doDatabases.get(name);
    if (!doDb) {
      doDb = baseSqlitePool.pop() ?? d1Sqlite;
      doDatabases.set(name, doDb);
    }

    let alarmTime: number | null = null;
    const mockState = {
      blockConcurrencyWhile: async <T>(cb: () => Promise<T>): Promise<T> => cb(),
      storage: {
        sql: {
          exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]) {
            const normalized = bindings.map(normalizeSqlValue);
            const trimmedUpper = query.trim().toUpperCase();
            if (normalized.length === 0 && !trimmedUpper.startsWith('SELECT')) {
              doDb.exec(query);
              return {
                one: () => undefined as unknown as T,
                toArray: () => [] as T[],
              };
            }
            if (trimmedUpper.startsWith('SELECT')) {
              const rows = doDb.prepare(query).all(...normalized) as T[];
              return {
                one: () => rows[0],
                toArray: () => rows,
              };
            }
            doDb.prepare(query).run(...normalized);
            return {
              one: () => undefined as unknown as T,
              toArray: () => [] as T[],
            };
          },
        },
        setAlarm: async (scheduledTime: number | Date) => {
          alarmTime =
            typeof scheduledTime === 'number'
              ? scheduledTime
              : scheduledTime.getTime();
        },
        getAlarm: async () => alarmTime,
        deleteAlarm: async () => {
          alarmTime = null;
        },
      },
    } as unknown as DurableObjectState;

    const instance = new SlotCoordinatorDO(mockState, envRef);
    doInstances.set(name, instance);
    return instance;
  };

  envRef = {
    DB: createMockD1(d1Sqlite),
    SLOT_COORDINATOR: {
      getByName: (name: string) => getOrCreateDo(name),
    },
    PCS_EVENTS_QUEUE: {
      send: async (msg: unknown) => {
        queuedMessages.push(msg);
      },
    },
    E_DOCS_BUCKET: {
      put: async (key: string, value: unknown) => {
        r2Objects.set(key, String(value));
      },
      get: async (key: string) => {
        const val = r2Objects.get(key);
        if (val === undefined) return null;
        return { text: async () => val };
      },
    },
    ASSETS: {
      fetch: async () => new Response('SPA index.html', { status: 200 }),
    },
    TERMINAL_CODE: 'VNSGN-CATLAI',
    PCS_VERSION: '4.0-cloud-saas',
  } as unknown as Env;

  const pendingPromises: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      pendingPromises.push(promise);
    },
    passThroughOnException() {},
  } as unknown as ExecutionContext;

  const callApi = async (path: string, init?: RequestInit): Promise<Response> => {
    const req = new Request(`http://localhost${path}`, init);
    const res = await worker.fetch(req, envRef, ctx);
    await Promise.all(pendingPromises.splice(0));
    return res;
  };

  return { env: envRef, callApi, queuedMessages, r2Objects };
}

describe('Cat Lai Cloud PCS & TAS Worker REST API + Durable Object (Phase 2 Final Report)', () => {
  let harness: Awaited<ReturnType<typeof createTestHarness>>;

  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    harness = await createTestHarness();
  });

  it('bootstraps 5-layer Cloud PCS architecture & 153/h TAS slot quotas on GET /api/state', async () => {
    const res = await harness.callApi('/api/state?date=2026-12-02');
    expect(res.status).toBe(200);
    const body = (await res.json()) as AppStateResponse & { ok: boolean };
    expect(body.ok).toBe(true);
    expect(body.tenants.length).toBeGreaterThanOrEqual(7);
    expect(body.containers).toHaveLength(6);
    expect(body.slots).toHaveLength(16);
    expect(body.cloudArchitecture).toHaveLength(5);

    // Every slot uses Final Report Table 10 & Table 17 quota qt = floor(0.85 * 180) = 153
    expect(body.slots.every((s) => s.quota === 153)).toBe(true);
    // Peak slot 4 (10:00–11:00) is seeded at 153/153 FULL
    expect(body.slots[4].totalReserved).toBe(153);
    expect(body.slots[4].status).toBe('FULL');
    expect(body.slots[4].available).toBe(0);
  });

  it('enforces ISO 6346, Eq. (6) nearest-slot tie-breaking to later slot, 3-condition QR lock, and Gate C e-EIR', async () => {
    const badRes = await harness.callApi('/api/containers/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ containerNo: 'MSCU1234565', blNo: 'MEDU999' }),
    });
    expect(badRes.status).toBe(400);

    const validCno = generateValidContainerNumber('ONEU');
    const ingestRes = await harness.callApi('/api/containers/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        containerNo: validCno,
        blNo: 'ONEYSGN778899',
        vesselName: 'ONE CAT LAI',
        voyageNo: '108E',
        shippingLine: 'ONE Vietnam',
      }),
    });
    expect(ingestRes.status).toBe(201);
    const ingestJson = (await ingestRes.json()) as {
      container: { id: string; containerNo: string };
    };
    const cid = ingestJson.container.id;

    // Booking FULL peak slot 4 (10:00–11:00) returns HTTP 409 + nearest free slot with tie going to later slot 5 (11:00–12:00)
    const fullSlotRes = await harness.callApi('/api/tas/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        containerId: cid,
        slotIndex: 4,
        truckPlate: '51C-777.88',
      }),
    });
    expect(fullSlotRes.status).toBe(409);
    const fullSlotJson = (await fullSlotRes.json()) as {
      code: string;
      errorEn: string;
      errorVi: string;
      advisorySlots: TasSlot[];
    };
    expect(fullSlotJson.code).toBe('SLOT_FULL');
    expect(fullSlotJson.errorEn).toContain('153/153');
    expect(fullSlotJson.errorVi).toContain('153/153');
    expect(fullSlotJson.advisorySlots[0].slotIndex).toBe(5);

    // Book shoulder slot 5 -> SOFT_HOLD until Customs + Payment complete
    const holdRes = await harness.callApi('/api/tas/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        containerId: cid,
        slotIndex: 5,
        truckPlate: '51C-777.88',
      }),
    });
    expect(holdRes.status).toBe(200);
    const holdJson = (await holdRes.json()) as {
      bookingStatus: string;
      qrToken: string | null;
    };
    expect(holdJson.bookingStatus).toBe('SOFT_HOLD');
    expect(holdJson.qrToken).toBeNull();

    await harness.callApi(`/api/containers/${cid}/delegate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        truckerTenant: 'tenant-tancang-truck',
        truckPlate: '51C-777.88',
      }),
    });
    await harness.callApi(`/api/containers/${cid}/customs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'CLEAR', declarationNo: '106285999111' }),
    });
    const payRes = await harness.callApi(`/api/containers/${cid}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'Bank Payment API Callback' }),
    });
    const payJson = (await payRes.json()) as {
      container: { tasStatus: string; qrToken: string | null; preMarshalled: boolean };
    };
    expect(payJson.container.tasStatus).toBe('CONFIRMED');
    expect(payJson.container.qrToken).toMatch(/^CLPCS\./);

    const qrToken = payJson.container.qrToken ?? '';

    const wrongPlateRes = await harness.callApi('/api/gate/scan-qr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qrToken, scannedPlate: '60C-000.00' }),
    });
    expect(wrongPlateRes.status).toBe(403);

    const validScanRes = await harness.callApi('/api/gate/scan-qr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qrToken, scannedPlate: '51C-777.88' }),
    });
    expect(validScanRes.status).toBe(200);
    const scanJson = (await validScanRes.json()) as {
      verified: boolean;
      processingTimeSec: number;
      eir: { eirNo: string; r2ObjectKey: string };
      container: { tasStatus: string };
    };
    expect(scanJson.verified).toBe(true);
    expect(scanJson.processingTimeSec).toBe(120.0);
    expect(scanJson.container.tasStatus).toBe('GATE_OUT_CLOSED');
    expect(harness.r2Objects.has(scanJson.eir.r2ObjectKey)).toBe(true);

    // Re-scanning an already gated-out container returns HTTP 409 ALREADY_GATED_OUT
    const rescanRes = await harness.callApi('/api/gate/scan-qr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qrToken, scannedPlate: '51C-777.88' }),
    });
    expect(rescanRes.status).toBe(409);
    const rescanJson = (await rescanRes.json()) as { code: string };
    expect(rescanJson.code).toBe('ALREADY_GATED_OUT');

    // Downloading e-EIR reads directly from R2
    const eirDownloadRes = await harness.callApi(`/api/eir/${scanJson.eir.eirNo}?download=1`);
    expect(eirDownloadRes.status).toBe(200);
    expect(eirDownloadRes.headers.get('X-EIR-Source')).toBe('cloudflare-r2');
    const eirDoc = (await eirDownloadRes.json()) as { eirNo: string; containerNo: string };
    expect(eirDoc.eirNo).toBe(scanJson.eir.eirNo);
    expect(eirDoc.containerNo).toBe(validCno);
  });

  it('prevents duplicate container ingest, revokes QR on customs HOLD, and frees slot on POST /api/tas/cancel', async () => {
    const stateRes = await harness.callApi('/api/state?date=2026-12-02');
    const stateBody = (await stateRes.json()) as AppStateResponse;
    const confirmed = stateBody.containers.find((c) => c.tasStatus === 'CONFIRMED');
    expect(confirmed).toBeDefined();

    // Duplicate container ingest rejected with 409
    const dupRes = await harness.callApi('/api/containers/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ containerNo: confirmed!.containerNo }),
    });
    expect(dupRes.status).toBe(409);
    const dupJson = (await dupRes.json()) as { code: string };
    expect(dupJson.code).toBe('DUPLICATE_CONTAINER');

    // Customs HOLD on CONFIRMED container revokes QR and demotes to SOFT_HOLD
    const holdRes = await harness.callApi(`/api/containers/${confirmed!.id}/customs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'HOLD' }),
    });
    expect(holdRes.status).toBe(200);
    const holdJson = (await holdRes.json()) as {
      container: { tasStatus: string; qrToken: string | null };
    };
    expect(holdJson.container.tasStatus).toBe('SOFT_HOLD');
    expect(holdJson.container.qrToken).toBeNull();

    // Free cancellation releases slot capacity back to pool
    const beforeAvail = stateBody.slots[confirmed!.bookedSlot!].available;
    const cancelRes = await harness.callApi('/api/tas/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ containerId: confirmed!.id }),
    });
    expect(cancelRes.status).toBe(200);
    const cancelJson = (await cancelRes.json()) as {
      ok: boolean;
      cancelled: boolean;
      slots: TasSlot[];
      container: { tasStatus: string; bookedSlot: number | null };
    };
    expect(cancelJson.ok).toBe(true);
    expect(cancelJson.cancelled).toBe(true);
    expect(cancelJson.container.tasStatus).toBe('UNBOOKED');
    expect(cancelJson.container.bookedSlot).toBeNull();
    expect(cancelJson.slots[confirmed!.bookedSlot!].available).toBe(beforeAvail + 1);
  });

  it('expires T-4h SOFT_HOLD reservations, parses EDIFACT via API, and resets 153/h demo state', async () => {
    const expireRes = await harness.callApi('/api/tas/expire-holds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2026-12-02' }),
    });
    expect(expireRes.status).toBe(200);
    const expireJson = (await expireRes.json()) as {
      expiredCount: number;
      slots: TasSlot[];
    };
    expect(expireJson.expiredCount).toBeGreaterThanOrEqual(5);
    expect(expireJson.slots.every((s) => s.softHolds === 0)).toBe(true);
    // Releasing soft-holds frees 2 spots on peak slot 4 (151/153 -> available = 2)
    expect(expireJson.slots[4].available).toBe(2);

    const edifactRes = await harness.callApi('/api/edifact/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rawEdifact:
          "UNB+UNOA:2+MAEU:ZZZ+VNSGNCL:ZZZ+261202:0615+ICR90481'\nUNH+1+COPRAR:D:95B:UN:ITG13'\nEQD+CN+MSCU1234566+45G1:102:5++2+5'\nRFF+BM:MEDU77412095'",
      }),
    });
    expect(edifactRes.status).toBe(200);

    const resetRes = await harness.callApi('/api/reset-demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2026-12-02' }),
    });
    expect(resetRes.status).toBe(200);
    const resetJson = (await resetRes.json()) as { ok: boolean; slots: TasSlot[] };
    expect(resetJson.ok).toBe(true);
    expect(resetJson.slots[4].quota).toBe(153);
    expect(resetJson.slots[4].status).toBe('FULL');
  });
});
