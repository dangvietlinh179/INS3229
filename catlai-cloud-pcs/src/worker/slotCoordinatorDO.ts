import { DurableObject } from 'cloudflare:workers';
import { SLOT_LABELS } from '../shared/baselineData';
import { validateContainerNumber } from '../shared/iso6346';
import type { SlotHealthStatus, TasSlot } from '../shared/types';
import { SEED_CONTAINER_NOS } from './seedData';

function makeIsoHoldNo(prefix4: string, serial6: string): string {
  const check =
    validateContainerNumber(`${prefix4}${serial6}`).expectedCheckDigit ?? 0;
  return `${prefix4}${serial6}${check}`;
}

/**
 * Final Report Table 11 & Table 18:
 * - Gate capacity with QR pass: mu = 60 * 6 / 2.0 = 180 trucks/h
 * - Hourly slot quota: q_t = floor(0.85 * 180) = 153 trucks/h (rho* = 0.85)
 */
const DEFAULT_HOURLY_QUOTA = 153;
const SMART_GATE_MU = 180;

/**
 * Realistic initial booking counts at Gate C cluster on demo day (quota = 153/h):
 * - Slot 4 (10:00–11:00) is FULL (153/153) -> triggers Eq. (6) nearest-slot rule (HTTP 409 Advisory Slots)!
 * - Slot 3 (09:00–10:00), Slot 8 (14:00–15:00) & Slot 9 (15:00–16:00) are AMBER (~87–90% fill) with SOFT_HOLDs!
 * - Shoulder & off-peak slots are GREEN (<85% fill) with sub-minute gate wait!
 */
const INITIAL_SLOT_COUNTS: Array<{ booked: number; softHolds: number }> = [
  { booked: 74, softHolds: 0 }, // 06:00–07:00 (GREEN 48%)
  { booked: 96, softHolds: 1 }, // 07:00–08:00 (GREEN 63% — includes MAEU confirmed)
  { booked: 118, softHolds: 2 }, // 08:00–09:00 (GREEN 78%)
  { booked: 134, softHolds: 4 }, // 09:00–10:00 (AMBER 90% — includes CMAU soft-hold)
  { booked: 151, softHolds: 2 }, // 10:00–11:00 (FULL 100%: 153/153 — triggers 409 Nearest Free Slots!)
  { booked: 106, softHolds: 1 }, // 11:00–12:00 (GREEN 70% — nearest later free slot per Eq. 6!)
  { booked: 64, softHolds: 0 }, // 12:00–13:00 (GREEN 42%)
  { booked: 98, softHolds: 1 }, // 13:00–14:00 (GREEN 65%)
  { booked: 131, softHolds: 3 }, // 14:00–15:00 (AMBER 88%)
  { booked: 133, softHolds: 3 }, // 15:00–16:00 (AMBER 89%)
  { booked: 114, softHolds: 1 }, // 16:00–17:00 (GREEN 75%)
  { booked: 92, softHolds: 0 }, // 17:00–18:00 (GREEN 60%)
  { booked: 66, softHolds: 0 }, // 18:00–19:00 (GREEN 43%)
  { booked: 50, softHolds: 0 }, // 19:00–20:00 (GREEN 33%)
  { booked: 38, softHolds: 0 }, // 20:00–21:00 (GREEN 25%)
  { booked: 32, softHolds: 0 }, // 21:00–22:00 (GREEN 21%)
];

type SlotRow = {
  slot_index: number;
  quota: number;
  booked: number;
  soft_holds: number;
};

type BookingRow = {
  id: number;
  container_id: string;
  container_no: string;
  slot_index: number;
  truck_plate: string;
  dual_export_no: string | null;
  status: string;
  expires_at: number | null;
};

export interface DoBookInput {
  date: string;
  containerId: string;
  containerNo: string;
  slotIndex: number;
  truckPlate: string;
  dualExportContainerNo?: string | null;
  preValidated: boolean;
}

export interface DoBookResult {
  ok: boolean;
  code?: 'SLOT_FULL' | 'INVALID_SLOT';
  bookingStatus?: 'CONFIRMED' | 'SOFT_HOLD';
  expiresAtIso?: string | null;
  slot?: TasSlot;
  advisorySlots: TasSlot[];
  slots: TasSlot[];
}

export interface DoExpireResult {
  expiredCount: number;
  expiredBookings: Array<{
    containerId: string;
    containerNo: string;
    slotIndex: number;
    slotLabel: string;
  }>;
  slots: TasSlot[];
}

export class SlotCoordinatorDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS slot_quotas (
          slot_index INTEGER PRIMARY KEY,
          quota INTEGER NOT NULL DEFAULT 153,
          booked INTEGER NOT NULL DEFAULT 0,
          soft_holds INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS slot_bookings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          container_id TEXT NOT NULL,
          container_no TEXT NOT NULL,
          slot_index INTEGER NOT NULL,
          truck_plate TEXT NOT NULL,
          dual_export_no TEXT,
          status TEXT NOT NULL,
          expires_at INTEGER,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS meta (
          k TEXT PRIMARY KEY,
          v TEXT NOT NULL
        );
      `);
    });
  }

  private ensureSeeded(date: string): void {
    const existing = this.ctx.storage.sql
      .exec<{ cnt: number; max_q: number }>(
        'SELECT COUNT(*) as cnt, COALESCE(MAX(quota), 0) as max_q FROM slot_quotas'
      )
      .one();
    if (existing && existing.cnt === 16 && existing.max_q === DEFAULT_HOURLY_QUOTA) {
      return;
    }

    this.seedBaselineState(date);
  }

  private seedBaselineState(date: string): void {
    this.ctx.storage.sql.exec('DELETE FROM slot_quotas');
    this.ctx.storage.sql.exec('DELETE FROM slot_bookings');
    this.ctx.storage.sql.exec('DELETE FROM meta');

    for (let i = 0; i < 16; i++) {
      const init = INITIAL_SLOT_COUNTS[i] ?? { booked: 60, softHolds: 0 };
      this.ctx.storage.sql.exec(
        'INSERT INTO slot_quotas (slot_index, quota, booked, soft_holds) VALUES (?, ?, ?, ?)',
        i,
        DEFAULT_HOURLY_QUOTA,
        init.booked,
        init.softHolds
      );
    }

    const now = Date.now();
    const tMinus4hExpiry = now + 4 * 3600 * 1000;

    // Seed confirmed booking for MAEU container in slot 1 (07:00–08:00)
    this.ctx.storage.sql.exec(
      `INSERT INTO slot_bookings (container_id, container_no, slot_index, truck_plate, dual_export_no, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, 'CONFIRMED', NULL, ?)`,
      'cnt-maeu-01',
      SEED_CONTAINER_NOS.MAERSK_CONFIRMED,
      1,
      '51C-889.24',
      null,
      now
    );

    // Seed active SOFT_HOLD booking for CMAU container in slot 3 (09:00–10:00)
    this.ctx.storage.sql.exec(
      `INSERT INTO slot_bookings (container_id, container_no, slot_index, truck_plate, dual_export_no, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, 'SOFT_HOLD', ?, ?)`,
      'cnt-cmau-03',
      SEED_CONTAINER_NOS.CMACGM_SOFT_HOLD,
      3,
      '50H-239.15',
      null,
      tMinus4hExpiry,
      now
    );

    // Seed synthetic background soft-holds (authentic ISO 6346 numbers) so T-4h release frees peak capacity
    const bgHolds: Array<[string, string, number, string]> = [
      ['cnt-bg-hold-1', makeIsoHoldNo('OOLU', '408219'), 3, '51D-771.02'],
      ['cnt-bg-hold-2', makeIsoHoldNo('SITU', '712094'), 4, '51C-992.40'],
      ['cnt-bg-hold-3', makeIsoHoldNo('YMLU', '502918'), 4, '60C-418.22'],
      ['cnt-bg-hold-4', makeIsoHoldNo('EMCU', '812093'), 9, '50H-812.33'],
    ];
    for (const [cid, cno, sIdx, plate] of bgHolds) {
      this.ctx.storage.sql.exec(
        `INSERT INTO slot_bookings (container_id, container_no, slot_index, truck_plate, dual_export_no, status, expires_at, created_at)
         VALUES (?, ?, ?, ?, NULL, 'SOFT_HOLD', ?, ?)`,
        cid,
        cno,
        sIdx,
        plate,
        tMinus4hExpiry,
        now
      );
    }

    this.ctx.storage.sql.exec(
      'INSERT INTO meta (k, v) VALUES (?, ?)',
      'seeded_date',
      date
    );
  }

  private mapSlotRow(row: SlotRow): TasSlot {
    const totalReserved = row.booked + row.soft_holds;
    const available = Math.max(0, row.quota - totalReserved);
    const fillRate = Number((totalReserved / row.quota).toFixed(3));
    const utilizationRho = Number((totalReserved / SMART_GATE_MU).toFixed(3));

    let status: SlotHealthStatus = 'GREEN';
    if (available <= 0 || fillRate >= 1) {
      status = 'FULL';
    } else if (fillRate >= 0.85) {
      status = 'AMBER';
    }

    // M/G/6 sub-capacity expected wait (at quota 153 / mu 180 => rho <= 0.85 -> ~0.3 min mean wait!)
    const expectedWaitMin =
      fillRate >= 0.98
        ? 0.9
        : fillRate >= 0.85
        ? Number((0.4 + (fillRate - 0.85) * 3.2).toFixed(2))
        : Number((0.1 + fillRate * 0.3).toFixed(2));

    return {
      slotIndex: row.slot_index,
      label: SLOT_LABELS[row.slot_index] ?? `${row.slot_index + 6}:00`,
      startHour: 6 + row.slot_index,
      quota: row.quota,
      booked: row.booked,
      softHolds: row.soft_holds,
      totalReserved,
      available,
      fillRate,
      utilizationRho,
      expectedWaitMin,
      status,
    };
  }

  private readAllSlots(): TasSlot[] {
    const rows = this.ctx.storage.sql
      .exec<SlotRow>(
        'SELECT slot_index, quota, booked, soft_holds FROM slot_quotas ORDER BY slot_index ASC'
      )
      .toArray();
    return rows.map((r) => this.mapSlotRow(r));
  }

  /**
   * Final Report Equation (6) & Nadi et al. (2022) Advisory Rule:
   * b_i = arg min_{t: n_t < q_t} |t - p_i|, ties going to the later slot!
   */
  private computeAdvisorySlots(slots: TasSlot[], requestedIdx: number): TasSlot[] {
    return [...slots]
      .filter((s) => s.slotIndex !== requestedIdx && s.available > 0)
      .sort((a, b) => {
        const distA = Math.abs(a.slotIndex - requestedIdx);
        const distB = Math.abs(b.slotIndex - requestedIdx);
        if (distA !== distB) return distA - distB;
        // Equation (6): ties go to the later slot
        return b.slotIndex - a.slotIndex;
      })
      .slice(0, 3);
  }

  async getSlots(date: string): Promise<TasSlot[]> {
    this.ensureSeeded(date);
    return this.readAllSlots();
  }

  async bookSlot(input: DoBookInput): Promise<DoBookResult> {
    this.ensureSeeded(input.date);

    if (
      !Number.isInteger(input.slotIndex) ||
      input.slotIndex < 0 ||
      input.slotIndex > 15
    ) {
      const slots = this.readAllSlots();
      return {
        ok: false,
        code: 'INVALID_SLOT',
        advisorySlots: [],
        slots,
      };
    }

    // Release any previous active reservation for this container (free swap/cancellation up to soft-hold cutoff, Table 18)
    const prevBookings = this.ctx.storage.sql
      .exec<BookingRow>(
        `SELECT id, container_id, container_no, slot_index, truck_plate, dual_export_no, status, expires_at
         FROM slot_bookings
         WHERE container_id = ? AND status IN ('CONFIRMED', 'SOFT_HOLD')`,
        input.containerId
      )
      .toArray();

    for (const prev of prevBookings) {
      if (prev.status === 'CONFIRMED') {
        this.ctx.storage.sql.exec(
          'UPDATE slot_quotas SET booked = MAX(0, booked - 1) WHERE slot_index = ?',
          prev.slot_index
        );
      } else if (prev.status === 'SOFT_HOLD') {
        this.ctx.storage.sql.exec(
          'UPDATE slot_quotas SET soft_holds = MAX(0, soft_holds - 1) WHERE slot_index = ?',
          prev.slot_index
        );
      }
      this.ctx.storage.sql.exec(
        "UPDATE slot_bookings SET status = 'SUPERSEDED' WHERE id = ?",
        prev.id
      );
    }

    const targetRow = this.ctx.storage.sql
      .exec<SlotRow>(
        'SELECT slot_index, quota, booked, soft_holds FROM slot_quotas WHERE slot_index = ?',
        input.slotIndex
      )
      .one();

    if (targetRow.booked + targetRow.soft_holds >= targetRow.quota) {
      const slots = this.readAllSlots();
      const advisorySlots = this.computeAdvisorySlots(slots, input.slotIndex);
      return {
        ok: false,
        code: 'SLOT_FULL',
        advisorySlots,
        slots,
      };
    }

    const now = Date.now();
    const bookingStatus: 'CONFIRMED' | 'SOFT_HOLD' = input.preValidated
      ? 'CONFIRMED'
      : 'SOFT_HOLD';
    const expiresAtMs = input.preValidated ? null : now + 4 * 3600 * 1000;

    if (bookingStatus === 'CONFIRMED') {
      this.ctx.storage.sql.exec(
        'UPDATE slot_quotas SET booked = booked + 1 WHERE slot_index = ?',
        input.slotIndex
      );
    } else {
      this.ctx.storage.sql.exec(
        'UPDATE slot_quotas SET soft_holds = soft_holds + 1 WHERE slot_index = ?',
        input.slotIndex
      );
    }

    this.ctx.storage.sql.exec(
      `INSERT INTO slot_bookings (container_id, container_no, slot_index, truck_plate, dual_export_no, status, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      input.containerId,
      input.containerNo,
      input.slotIndex,
      input.truckPlate,
      input.dualExportContainerNo ?? null,
      bookingStatus,
      expiresAtMs,
      now
    );

    if (expiresAtMs !== null) {
      await this.ctx.storage.setAlarm(expiresAtMs);
    }

    const slots = this.readAllSlots();
    const updatedSlot = slots[input.slotIndex];

    return {
      ok: true,
      bookingStatus,
      expiresAtIso:
        expiresAtMs !== null ? new Date(expiresAtMs).toISOString() : null,
      slot: updatedSlot,
      advisorySlots: [],
      slots,
    };
  }

  async promoteSoftHold(
    date: string,
    containerId: string
  ): Promise<{ promoted: boolean; slotIndex: number | null; slots: TasSlot[] }> {
    this.ensureSeeded(date);
    const activeHolds = this.ctx.storage.sql
      .exec<BookingRow>(
        `SELECT id, container_id, container_no, slot_index, truck_plate, dual_export_no, status, expires_at
         FROM slot_bookings
         WHERE container_id = ? AND status = 'SOFT_HOLD'`,
        containerId
      )
      .toArray();

    if (activeHolds.length === 0) {
      return { promoted: false, slotIndex: null, slots: this.readAllSlots() };
    }

    const hold = activeHolds[0];
    this.ctx.storage.sql.exec(
      "UPDATE slot_bookings SET status = 'CONFIRMED', expires_at = NULL WHERE id = ?",
      hold.id
    );
    this.ctx.storage.sql.exec(
      'UPDATE slot_quotas SET soft_holds = MAX(0, soft_holds - 1), booked = booked + 1 WHERE slot_index = ?',
      hold.slot_index
    );

    return {
      promoted: true,
      slotIndex: hold.slot_index,
      slots: this.readAllSlots(),
    };
  }

  async demoteToSoftHold(
    date: string,
    containerId: string
  ): Promise<{ demoted: boolean; slotIndex: number | null; slots: TasSlot[] }> {
    this.ensureSeeded(date);
    const activeConfirmed = this.ctx.storage.sql
      .exec<BookingRow>(
        `SELECT id, container_id, container_no, slot_index, truck_plate, dual_export_no, status, expires_at
         FROM slot_bookings
         WHERE container_id = ? AND status = 'CONFIRMED'`,
        containerId
      )
      .toArray();

    if (activeConfirmed.length === 0) {
      return { demoted: false, slotIndex: null, slots: this.readAllSlots() };
    }

    const booking = activeConfirmed[0];
    const expiresAtMs = Date.now() + 4 * 3600 * 1000;
    this.ctx.storage.sql.exec(
      "UPDATE slot_bookings SET status = 'SOFT_HOLD', expires_at = ? WHERE id = ?",
      expiresAtMs,
      booking.id
    );
    this.ctx.storage.sql.exec(
      'UPDATE slot_quotas SET booked = MAX(0, booked - 1), soft_holds = soft_holds + 1 WHERE slot_index = ?',
      booking.slot_index
    );
    await this.ctx.storage.setAlarm(expiresAtMs);

    return {
      demoted: true,
      slotIndex: booking.slot_index,
      slots: this.readAllSlots(),
    };
  }

  async cancelBooking(
    date: string,
    containerId: string
  ): Promise<{ cancelled: boolean; slotIndex: number | null; slots: TasSlot[] }> {
    this.ensureSeeded(date);
    const activeBookings = this.ctx.storage.sql
      .exec<BookingRow>(
        `SELECT id, container_id, container_no, slot_index, truck_plate, dual_export_no, status, expires_at
         FROM slot_bookings
         WHERE container_id = ? AND status IN ('CONFIRMED', 'SOFT_HOLD')`,
        containerId
      )
      .toArray();

    if (activeBookings.length === 0) {
      return { cancelled: false, slotIndex: null, slots: this.readAllSlots() };
    }

    let releasedSlot: number | null = null;
    for (const prev of activeBookings) {
      releasedSlot = prev.slot_index;
      if (prev.status === 'CONFIRMED') {
        this.ctx.storage.sql.exec(
          'UPDATE slot_quotas SET booked = MAX(0, booked - 1) WHERE slot_index = ?',
          prev.slot_index
        );
      } else if (prev.status === 'SOFT_HOLD') {
        this.ctx.storage.sql.exec(
          'UPDATE slot_quotas SET soft_holds = MAX(0, soft_holds - 1) WHERE slot_index = ?',
          prev.slot_index
        );
      }
      this.ctx.storage.sql.exec(
        "UPDATE slot_bookings SET status = 'CANCELLED', expires_at = NULL WHERE id = ?",
        prev.id
      );
    }

    return {
      cancelled: true,
      slotIndex: releasedSlot,
      slots: this.readAllSlots(),
    };
  }

  async expireSoftHolds(date: string): Promise<DoExpireResult> {
    this.ensureSeeded(date);
    const activeHolds = this.ctx.storage.sql
      .exec<BookingRow>(
        `SELECT id, container_id, container_no, slot_index, truck_plate, dual_export_no, status, expires_at
         FROM slot_bookings
         WHERE status = 'SOFT_HOLD'`
      )
      .toArray();

    const expiredBookings: DoExpireResult['expiredBookings'] = [];

    for (const hold of activeHolds) {
      this.ctx.storage.sql.exec(
        "UPDATE slot_bookings SET status = 'EXPIRED' WHERE id = ?",
        hold.id
      );
      this.ctx.storage.sql.exec(
        'UPDATE slot_quotas SET soft_holds = MAX(0, soft_holds - 1) WHERE slot_index = ?',
        hold.slot_index
      );
      expiredBookings.push({
        containerId: hold.container_id,
        containerNo: hold.container_no,
        slotIndex: hold.slot_index,
        slotLabel:
          SLOT_LABELS[hold.slot_index] ?? `${hold.slot_index + 6}:00`,
      });
    }

    this.ctx.storage.sql.exec('UPDATE slot_quotas SET soft_holds = 0');
    await this.ctx.storage.deleteAlarm();

    return {
      expiredCount: expiredBookings.length,
      expiredBookings,
      slots: this.readAllSlots(),
    };
  }

  async resetDemo(date: string): Promise<TasSlot[]> {
    this.seedBaselineState(date);
    await this.ctx.storage.setAlarm(Date.now() + 4 * 3600 * 1000);
    return this.readAllSlots();
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    const dueHolds = this.ctx.storage.sql
      .exec<BookingRow>(
        `SELECT id, container_id, container_no, slot_index, truck_plate, dual_export_no, status, expires_at
         FROM slot_bookings
         WHERE status = 'SOFT_HOLD' AND expires_at IS NOT NULL AND expires_at <= ?`,
        now
      )
      .toArray();

    for (const hold of dueHolds) {
      this.ctx.storage.sql.exec(
        "UPDATE slot_bookings SET status = 'EXPIRED' WHERE id = ?",
        hold.id
      );
      this.ctx.storage.sql.exec(
        'UPDATE slot_quotas SET soft_holds = MAX(0, soft_holds - 1) WHERE slot_index = ?',
        hold.slot_index
      );
    }

    console.log(
      JSON.stringify({
        event: 'do_soft_hold_alarm_executed',
        expiredCount: dueHolds.length,
        timestamp: new Date(now).toISOString(),
      })
    );
  }
}
