import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlarmClockOff,
  AlertTriangle,
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Clock,
  FileCheck2,
  Lock,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Truck,
  Unlock,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  generateValidContainerNumber,
  validateContainerNumber,
} from '../../shared/iso6346';
import type {
  AppStateResponse,
  ContainerRecord,
  EirRecord,
  TasSlot,
} from '../../shared/types';
import type { PageId } from '../components/Layout';

interface TasGatePageProps {
  onNavigate?: (tab: PageId, containerId?: string) => void;
  initialContainerId?: string | null;
}

export const TasGatePage: React.FC<TasGatePageProps> = ({
  onNavigate,
  initialContainerId,
}) => {
  const { t } = useLanguage();

  const [stateData, setStateData] = useState<AppStateResponse | null>(null);
  const [slots, setSlots] = useState<TasSlot[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [selectedContainerId, setSelectedContainerId] = useState<string>('');
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number>(2); // default 08:00-09:00
  const [truckPlateInput, setTruckPlateInput] = useState<string>('51C-889.24');
  const [enableDualTx, setEnableDualTx] = useState<boolean>(false);
  const [dualExportContainer, setDualExportContainer] = useState<string>(() =>
    generateValidContainerNumber('TCNU')
  );

  // Nadi et al. [15] Advisory Green Slots when peak slot is full
  const [advisorySlots, setAdvisorySlots] = useState<TasSlot[]>([]);

  // Feedback banner
  const [banner, setBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    textEn: string;
    textVi: string;
  } | null>(null);

  // Gate Edge Cache simulation mode (Table 14 & Table 18: 4h local valid-pass cache)
  const [offlineEdgeCacheMode, setOfflineEdgeCacheMode] = useState<boolean>(false);
  const [scanTokenInput, setScanTokenInput] = useState<string>('');
  const [scanPlateInput, setScanPlateInput] = useState<string>('51C-889.24');
  const [scanningGate, setScanningGate] = useState<boolean>(false);
  const [gateScanResult, setGateScanResult] = useState<{
    ok: boolean;
    latencyMs: number;
    eir?: EirRecord;
    errorEn?: string;
    errorVi?: string;
  } | null>(null);

  const fetchTasAndState = useCallback(async () => {
    try {
      const [stateRes, slotsRes] = await Promise.all([
        fetch('/api/state'),
        fetch('/api/tas/slots'),
      ]);
      if (stateRes.ok) {
        const st = (await stateRes.json()) as AppStateResponse;
        setStateData(st);

        if (st.containers?.length) {
          setSelectedContainerId((prev) => {
            if (initialContainerId && st.containers.some((c) => c.id === initialContainerId)) {
              return initialContainerId;
            }
            if (prev && st.containers.some((c) => c.id === prev)) {
              return prev;
            }
            return st.containers[0].id;
          });
        }

        // Pre-populate scanner with any confirmed QR container if empty
        const confirmedWithQr = st.containers?.find(
          (c) => c.qrToken && c.tasStatus === 'CONFIRMED'
        );
        if (confirmedWithQr?.qrToken) {
          setScanTokenInput((prev) => prev || confirmedWithQr.qrToken || '');
          setScanPlateInput((prev) =>
            prev === '51C-889.24' && confirmedWithQr.truckPlate
              ? confirmedWithQr.truckPlate
              : prev
          );
        }

        if (slotsRes.ok) {
          const slJson = (await slotsRes.json()) as
            | TasSlot[]
            | { slots?: TasSlot[] };
          const parsedSlots: TasSlot[] = Array.isArray(slJson)
            ? slJson
            : slJson.slots ?? st.slots ?? [];
          setSlots(parsedSlots);
        } else {
          setSlots(st.slots ?? []);
        }
      }
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Failed to sync TAS Durable Object (${err instanceof Error ? err.message : 'network'})`,
        textVi: `Không thể đồng bộ TAS Durable Object (${err instanceof Error ? err.message : 'lỗi mạng'})`,
      });
    } finally {
      setLoading(false);
    }
  }, [initialContainerId]);

  useEffect(() => {
    fetchTasAndState();
  }, [fetchTasAndState]);

  const containers = stateData?.containers ?? [];

  const selectedContainer: ContainerRecord | null = useMemo(() => {
    if (!containers.length) return null;
    return (
      containers.find((c) => c.id === selectedContainerId) ?? containers[0]
    );
  }, [containers, selectedContainerId]);

  // Keep truckPlateInput synced when user picks a different container
  useEffect(() => {
    if (selectedContainer?.truckPlate) {
      setTruckPlateInput(selectedContainer.truckPlate);
    }
    if (selectedContainer?.bookedSlot !== null && selectedContainer?.bookedSlot !== undefined) {
      setSelectedSlotIndex(selectedContainer.bookedSlot);
    }
  }, [selectedContainer?.id]);

  const selectedSlot: TasSlot | undefined = useMemo(
    () => slots.find((s) => s.slotIndex === selectedSlotIndex) ?? slots[0],
    [slots, selectedSlotIndex]
  );

  // Compute proactive Nadi et al. [15] nearby green slots whenever selectedSlot is FULL or AMBER
  const proactiveGreenNeighbors = useMemo(() => {
    if (!selectedSlot || selectedSlot.status === 'GREEN') return [];
    return slots
      .filter((s) => s.status === 'GREEN' && s.available > 0)
      .sort(
        (a, b) =>
          Math.abs(a.slotIndex - selectedSlot.slotIndex) -
          Math.abs(b.slotIndex - selectedSlot.slotIndex)
      )
      .slice(0, 3);
  }, [slots, selectedSlot]);

  const dualIsoCheck = useMemo(
    () => validateContainerNumber(dualExportContainer),
    [dualExportContainer]
  );

  const condEdo = Boolean(selectedContainer?.edoValid);
  const condCustoms = selectedContainer?.customsStatus === 'CLEAR';
  const condPaid = selectedContainer?.paymentStatus === 'PAID';
  const allThreeValid = condEdo && condCustoms && condPaid;

  // Book 60-min TAS Slot via Durable Object (/api/tas/book)
  const handleBookSlot = async (targetSlotIdx = selectedSlotIndex) => {
    if (!selectedContainer) return;
    if (enableDualTx && !dualIsoCheck.valid) {
      setBanner({
        type: 'error',
        textEn: 'Dual-transaction export container number failed ISO 6346 check!',
        textVi: 'Mã container hàng xuất ghép chuyến đôi không đạt chuẩn ISO 6346!',
      });
      return;
    }

    setSubmitting(true);
    setBanner(null);
    setAdvisorySlots([]);
    try {
      const res = await fetch('/api/tas/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          containerId: selectedContainer.id,
          slotIndex: targetSlotIdx,
          truckPlate: truckPlateInput.trim() || '51C-889.24',
          dualExportContainerNo: enableDualTx
            ? dualIsoCheck.normalized
            : undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        errorEn?: string;
        errorVi?: string;
        advisorySlots?: TasSlot[];
        qrToken?: string | null;
        bookingStatus?: string;
        tasStatus?: string;
        status?: string;
        container?: ContainerRecord | null;
      };

      if (res.status === 409 || (!res.ok && data?.advisorySlots)) {
        setAdvisorySlots(data.advisorySlots ?? proactiveGreenNeighbors);
        setBanner({
          type: 'warning',
          textEn:
            data?.errorEn ||
            data?.error ||
            'Peak slot quota reached! Nadi et al. [15] Advisory TAS suggests nearby green shoulder slots below.',
          textVi:
            data?.errorVi ||
            data?.error ||
            'Khung giờ cao điểm đã chạm trần hạn ngạch! Hệ thống gợi ý các khung giờ xanh liền kề (Nadi et al. [15]).',
        });
        await fetchTasAndState();
        return;
      }

      if (!res.ok) {
        throw new Error(data?.errorEn || data?.error || `HTTP ${res.status}`);
      }

      const issuedToken: string | null =
        data?.qrToken ?? data?.container?.qrToken ?? null;
      const resultingStatus: string =
        data?.bookingStatus ??
        data?.tasStatus ??
        data?.status ??
        data?.container?.tasStatus ??
        '';

      if (issuedToken) {
        setScanTokenInput(issuedToken);
        setScanPlateInput(truckPlateInput.trim() || '51C-889.24');
      }
      setSelectedSlotIndex(targetSlotIdx);
      await fetchTasAndState();

      if (resultingStatus === 'CONFIRMED' || issuedToken) {
        setBanner({
          type: 'success',
          textEn: `CONFIRMED! All 3 pre-validation conditions passed. HMAC-signed QR Gate Pass issued & T−4h ETA streamed to SNP TOPX for pre-marshalling!`,
          textVi: `ĐÃ XÁC NHẬN (CONFIRMED)! Đủ cả 3 điều kiện tiền kiểm. Đã cấp mã QR ký số HMAC & đẩy ETA trước T−4h sang TOPX để đảo bãi cẩu RTG!`,
        });
      } else {
        setBanner({
          type: 'warning',
          textEn: `SOFT_HOLD placed! Missing 3-condition pre-validation (Customs CLEAR or Fees PAID). Durable Object setAlarm() will reclaim this slot at T − 4h if unresolved!`,
          textVi: `GIỮ CHỖ TẠM (SOFT_HOLD)! Chưa đủ khóa 3 điều kiện (Hải quan CLEAR hoặc Phí PAID). Durable Object hẹn giờ tự thu hồi slot ở mốc T − 4h nếu chưa hoàn tất!`,
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Slot booking error: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi đặt lịch TAS: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Trigger T - 4h Soft-Hold Expiry Alarm (/api/tas/expire-holds)
  const handleExpireSoftHolds = async () => {
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await fetch('/api/tas/expire-holds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = (await res.json()) as {
        error?: string;
        expiredCount?: number;
        releasedCount?: number;
        expiredBookings?: unknown[];
        expiredContainers?: unknown[];
      };
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const released =
        data?.expiredCount ??
        data?.releasedCount ??
        data?.expiredBookings?.length ??
        data?.expiredContainers?.length ??
        0;
      await fetchTasAndState();
      setBanner({
        type: 'warning',
        textEn: `T − 4h Alarm Executed! Reclaimed ${released} unvalidated SOFT_HOLD slot(s) back to the community pool so gate capacity is never wasted.`,
        textVi: `Đã kích hoạt Alarm mốc T − 4h! Thu hồi ${released} chỗ giữ tạm (SOFT_HOLD) chưa đủ chứng từ trả về quỹ slot chung của cảng.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Soft-hold expiry error: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi thu hồi giữ chỗ tạm: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Scan QR + OCR Plate at Gate C Autogate Kiosk (/api/gate/scan-qr)
  const handleGateScan = async (
    overrideToken?: string,
    overridePlate?: string,
    simulateException?: string
  ) => {
    const tokenToScan = (overrideToken ?? scanTokenInput).trim();
    const plateToScan = (overridePlate ?? scanPlateInput).trim();
    if (!tokenToScan && !simulateException) {
      setGateScanResult({
        ok: false,
        latencyMs: 12,
        errorEn: 'No QR Gate Pass token provided at Gate C Kiosk.',
        errorVi: 'Chưa có mã QR Gate Pass để quét tại Ki-ốt Cổng C.',
      });
      return;
    }

    setScanningGate(true);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/gate/scan-qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken: tokenToScan,
          scannedPlate: plateToScan,
          simulateException,
        }),
      });
      const elapsed = Math.max(18, Math.round(performance.now() - t0));
      const data = (await res.json()) as {
        ok?: boolean;
        valid?: boolean;
        verified?: boolean;
        error?: string;
        errorEn?: string;
        errorVi?: string;
        eir?: EirRecord;
        eirRecord?: EirRecord;
      };

      if (!res.ok || data?.valid === false || data?.ok === false || data?.verified === false) {
        setGateScanResult({
          ok: false,
          latencyMs: elapsed,
          errorEn:
            data?.errorEn ||
            data?.error ||
            'Gate C Autogate DENIED entry: Invalid signature, OCR plate mismatch, or customs hold!',
          errorVi:
            data?.errorVi ||
            data?.error ||
            'Cổng tự động C TỪ CHỐI mở barie: Chữ ký QR sai, biển số OCR lệch hoặc vướng giữ hải quan!',
        });
        return;
      }

      const closedEir: EirRecord | undefined = data?.eir ?? data?.eirRecord;
      setGateScanResult({
        ok: true,
        latencyMs: elapsed,
        eir: closedEir,
      });
      await fetchTasAndState();
    } catch (err) {
      setGateScanResult({
        ok: false,
        latencyMs: 25,
        errorEn: `Gate scanner error: ${err instanceof Error ? err.message : 'Unknown'}`,
        errorVi: `Lỗi quét tại cổng: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setScanningGate(false);
    }
  };

  const softHoldCountTotal = useMemo(
    () => containers.filter((c) => c.tasStatus === 'SOFT_HOLD').length,
    [containers]
  );

  const confirmedContainersWithQr = useMemo(
    () => containers.filter((c) => Boolean(c.qrToken)),
    [containers]
  );

  const eirRecords = stateData?.eirRecords ?? [];

  return (
    <div className="space-y-6">
      {/* Section Header: 3 Core TAS Mechanisms */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
              <QrCode className="w-3.5 h-3.5" />
              {t(
                'Layer 4 Supporting Module · Section 2.2 & 3.3 (Tables 10, 16, 17)',
                'Mô-đun Hỗ trợ Tầng 4 · Mục 2.2 & 3.3 (Bảng 10, 16, 17 Báo cáo Cuối kỳ)'
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">
              {t(
                'Pre-Validated Truck Appointment System (qt = 153/h) & Gate C Smart Scanner',
                'Phân hệ Đặt lịch Xe đầu kéo có Tiền kiểm (qt = 153 xe/giờ) & Cổng Thông minh Gate C'
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'Authorship: Tống Thị Thanh Tuyền (23070002) — Quota qt = ⌊0.85μ⌋ = 153 trucks/slot at μ = 180/h (s = 2.0 min), c = 85% compliance, φ = 90% pass share, 0 VND trucker booking fee [36], and 4h Gate Edge Cache.',
                'Phụ trách: Tống Thị Thanh Tuyền (23070002) — Hạn ngạch qt = ⌊0,85μ⌋ = 153 xe/slot tại μ = 180 xe/giờ (s = 2,0 phút), tuân thủ c = 85%, tỷ lệ thẻ φ = 90%, miễn phí đặt lịch 0đ cho nhà xe [36] & Bộ đệm Edge Cache 4h.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExpireSoftHolds}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              title={t(
                'Trigger Durable Object T-4h alarm to release unvalidated SOFT_HOLD bookings',
                'Kích hoạt hẹn giờ T-4h trên Durable Object để thu hồi các slot SOFT_HOLD thiếu điều kiện'
              )}
            >
              <AlarmClockOff className="w-4 h-4" />
              <span>
                {t(
                  `Simulate T − 4h Soft-Hold Expiry (${softHoldCountTotal})`,
                  `Mô phỏng Thu hồi Giữ chỗ T − 4h (${softHoldCountTotal})`
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={fetchTasAndState}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t('Refresh Slots', 'Làm mới Slot')}</span>
            </button>
          </div>
        </div>

        {/* Table 10 & Table 17 Official Slot Booking Rules Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-sky-600" />
              {t('1. Slot & Quota Rule (Eq. 6)', '1. Hạn ngạch qt = ⌊0,85μ⌋ (PT 6)')}
            </div>
            <p className="text-slate-600 mt-1">
              {t(
                '16 slots (06:00–22:00); qt = ⌊0.85 × 180⌋ = 153 trucks/h (reviewed monthly). Moves only 4% of trucks (~1.0h) vs. 27% (~3.6h) in TAS-only!',
                '16 khung 1 giờ (06–22h); qt = ⌊0,85 × 180⌋ = 153 xe/giờ. Chỉ phải dời 4% số xe (~1 giờ) so với 27% (~3,6 giờ) nếu dùng TAS đơn lẻ!'
              )}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <ArrowLeftRight className="w-4 h-4 text-emerald-600" />
              {t('2. Nearest-Slot & Fairness [27, 36]', '2. Gợi ý Slot Gần nhất & Công bằng')}
            </div>
            <p className="text-slate-600 mt-1">
              {t(
                'Opens 48h ahead; offers nearest free slot when full (ties → later slot). Zero booking fee (0 VND) for truckers so SMEs are included [36].',
                'Mở trước 48h; tự gợi ý slot trống gần nhất khi đầy (hòa → chọn giờ sau). Miễn phí đặt lịch 0đ cho nhà xe để không loại bỏ nhà xe nhỏ [36].'
              )}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-amber-600" />
              {t('3. Pre-Validation & T−4h Hold [12]', '3. Khóa 3 Điều kiện & Nhả T−4h')}
            </div>
            <p className="text-slate-600 mt-1">
              {t(
                'QR pass issued ONLY if D/O valid + VASSCM CLEAR + Fees PAID (φ = 90%); unvalidated soft hold returns to pool 4h before slot.',
                'Chỉ cấp QR khi đủ e-D/O + Hải quan CLEAR + Đã nộp phí (φ = 90%); chỗ giữ tạm tự động trả về quỹ chung trước giờ hẹn 4 tiếng.'
              )}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              {t('4. Virginia Enforcement [42]', '4. Làn Ưu tiên sau Thí điểm [42]')}
            </div>
            <p className="text-slate-600 mt-1">
              {t(
                'Mandatory after Phase 1 pilot with dedicated reservation lanes (c = 85%); free swap up to T−4h; repeated no-shows cap future slots.',
                'Bắt buộc sau thí điểm GĐ 1 kèm làn ưu tiên riêng (tuân thủ c = 85%); đổi/hủy miễn phí trước T−4h; tái phạm bỏ slot sẽ giới hạn lượt đặt.'
              )}
            </p>
          </div>
        </div>

        {banner && (
          <div
            className={`rounded-xl px-4 py-3 text-xs font-medium flex items-start gap-2 border ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : banner.type === 'warning'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-rose-50 border-rose-300 text-rose-950'
            }`}
          >
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : banner.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span>{t(banner.textEn, banner.textVi)}</span>
          </div>
        )}
      </section>

      {/* Main TAS Grid: 16-Slot Board (7 cols) + Pre-Validation Lock & QR Pass (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: 16-Slot Capacity-Constrained Booking Board */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {t(
                  '16-Slot Gate C Appointment Board (06:00–22:00)',
                  'Bảng Điều phối Hạn ngạch 16 Khung giờ Cổng C (06:00–22:00)'
                )}
              </h3>
              <p className="text-xs text-slate-500">
                {t(
                  'Select any 60-minute window. Peak slots (09:00–11:00, 14:00–16:00) demonstrate quota protection & green-slot advice.',
                  'Chọn khung giờ 60 phút. Các khung cao điểm (09–11h, 14–16h) minh họa cơ chế chặn vượt tải và gợi ý khung giờ xanh.'
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                GREEN
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                AMBER
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                FULL
              </span>
            </div>
          </div>

          {/* 4x4 Grid of 16 Hourly Slots */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {slots.map((slot) => {
              const isSelected = slot.slotIndex === selectedSlotIndex;
              const pct = Math.min(100, Math.round(slot.fillRate * 100));
              const cardColors =
                slot.status === 'FULL'
                  ? 'bg-rose-50/70 border-rose-300 text-rose-950'
                  : slot.status === 'AMBER'
                  ? 'bg-amber-50/70 border-amber-300 text-amber-950'
                  : 'bg-emerald-50/50 border-emerald-200 text-slate-900';

              return (
                <button
                  key={slot.slotIndex}
                  type="button"
                  onClick={() => {
                    setSelectedSlotIndex(slot.slotIndex);
                    setAdvisorySlots([]);
                  }}
                  className={`text-left rounded-xl p-3 border transition cursor-pointer ${cardColors} ${
                    isSelected ? 'ring-2 ring-slate-900 shadow-sm' : 'hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-bold">{slot.label}</span>
                    <span
                      className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                        slot.status === 'FULL'
                          ? 'bg-rose-600 text-white'
                          : slot.status === 'AMBER'
                          ? 'bg-amber-500 text-white'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {slot.status}
                    </span>
                  </div>

                  <div className="mt-2 flex items-baseline justify-between text-[11px]">
                    <span className="font-mono font-bold">
                      {slot.totalReserved}/{slot.quota}
                    </span>
                    <span className="text-slate-500 font-mono">
                      ρ={slot.utilizationRho.toFixed(2)}
                    </span>
                  </div>

                  {/* Quota Fill Bar */}
                  <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1.5">
                    <div
                      className={`h-full ${
                        slot.status === 'FULL'
                          ? 'bg-rose-600'
                          : slot.status === 'AMBER'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-600">
                    <span>
                      {t('Hold:', 'Tạm:')} <strong>{slot.softHolds}</strong>
                    </span>
                    <span>
                      w≈<strong>{slot.expectedWaitMin.toFixed(1)}m</strong>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Nadi et al. [15] Advisory Green Slots Panel */}
          {(advisorySlots.length > 0 ||
            (selectedSlot && selectedSlot.status === 'FULL' && proactiveGreenNeighbors.length > 0)) && (
            <div className="rounded-xl bg-emerald-950 text-emerald-50 p-4 space-y-2.5 border border-emerald-500/40">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    `Nadi et al. [15] Advisory TAS — Slot ${selectedSlot?.label} is at Quota Cap! Recommended Nearby Green Slots:`,
                    `Hệ thống Khuyến nghị TAS (Nadi et al. [15]) — Khung ${selectedSlot?.label} đã đầy hạn ngạch! Gợi ý khung giờ xanh lân cận:`
                  )}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {(advisorySlots.length > 0 ? advisorySlots : proactiveGreenNeighbors).map(
                  (adv) => (
                    <button
                      key={adv.slotIndex}
                      type="button"
                      onClick={() => {
                        setSelectedSlotIndex(adv.slotIndex);
                        handleBookSlot(adv.slotIndex);
                      }}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition cursor-pointer"
                    >
                      <span>{adv.label}</span>
                      <span className="font-mono text-[10px] bg-emerald-950/20 px-1.5 py-0.5 rounded">
                        {adv.available} {t('open', 'trống')} · w≈{adv.expectedWaitMin.toFixed(1)}m
                      </span>
                    </button>
                  )
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right 5 Cols: 3-Condition Lock Inspector, Dual-Tx Matcher & Scannable QR Gate Pass */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              {allThreeValid ? (
                <Unlock className="w-4 h-4 text-emerald-600" />
              ) : (
                <Lock className="w-4 h-4 text-amber-600" />
              )}
              {t(
                '3-Condition Pre-Validation Lock & Slot Booking',
                'Khóa Tiền kiểm 3 Điều kiện & Đặt Lịch Hẹn'
              )}
            </h3>

            {/* Container Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('Select Import Container to Book', 'Chọn Container Hàng nhập Cần Đặt lịch')}
              </label>
              <select
                value={selectedContainer?.id ?? ''}
                onChange={(e) => setSelectedContainerId(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs font-mono font-bold border border-slate-300 bg-white focus:outline-none focus:border-sky-500"
              >
                {containers.map((c) => {
                  const ready =
                    c.edoValid && c.customsStatus === 'CLEAR' && c.paymentStatus === 'PAID';
                  return (
                    <option key={c.id} value={c.id}>
                      {c.containerNo} · [{c.tasStatus}] ·{' '}
                      {ready ? '3-LOCK READY ✓' : `MISSING: ${c.customsStatus}/${c.paymentStatus}`}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Visual 3-Condition Checklist */}
            {selectedContainer && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span>{t('Mandatory Pre-Gate Readiness Checklist:', 'Danh mục Kiểm tra Bắt buộc Trước Cổng:')}</span>
                  {!allThreeValid && (
                    <button
                      type="button"
                      onClick={() => onNavigate?.('pcs', selectedContainer.id)}
                      className="text-sky-600 hover:underline font-bold cursor-pointer"
                    >
                      {t('Complete in PCS →', 'Hoàn tất bên PCS →')}
                    </button>
                  )}
                </div>

                {[
                  {
                    ok: condEdo,
                    titleEn: `1. Electronic D/O Valid (${selectedContainer.edoNumber})`,
                    titleVi: `1. Lệnh e-D/O Hợp lệ (${selectedContainer.edoNumber})`,
                  },
                  {
                    ok: condCustoms,
                    titleEn: `2. Customs VASSCM Released (${selectedContainer.customsStatus})`,
                    titleVi: `2. Hải quan VASSCM Thông quan (${selectedContainer.customsStatus})`,
                  },
                  {
                    ok: condPaid,
                    titleEn: `3. Terminal & Line Fees Settled (${selectedContainer.paymentStatus})`,
                    titleVi: `3. Đã Thanh toán Phí Cảng & Hãng tàu (${selectedContainer.paymentStatus})`,
                  },
                ].map((item) => (
                  <div
                    key={item.titleEn}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium ${
                      item.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <span>{t(item.titleEn, item.titleVi)}</span>
                    {item.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Tractor Plate + Dual-Transaction Matcher (Phan & Kim [17]) */}
            <div className="space-y-3 pt-1 border-t border-slate-200">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {t('Tractor Plate (OCR Match)', 'Biển số Xe đầu kéo')}
                  </label>
                  <input
                    type="text"
                    value={truckPlateInput}
                    onChange={(e) => setTruckPlateInput(e.target.value.toUpperCase())}
                    className="w-full rounded-lg px-3 py-1.5 text-xs font-mono font-bold border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {t('Target 60-Min Slot', 'Khung giờ Đang chọn')}
                  </label>
                  <div className="rounded-lg px-3 py-1.5 text-xs font-mono font-bold bg-slate-100 border border-slate-200 text-slate-900">
                    {selectedSlot?.label ?? '08:00–09:00'} ({selectedSlot?.status})
                  </div>
                </div>
              </div>

              {/* Dual Transaction Toggle */}
              <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-3 space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-bold text-sky-950 flex items-center gap-1.5">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-sky-600" />
                    {t(
                      'Dual-Transaction Match (Phan & Kim [17])',
                      'Ghép Chuyến Đôi Hạ Xuất + Lấy Nhập [17]'
                    )}
                  </span>
                  <input
                    type="checkbox"
                    checked={enableDualTx}
                    onChange={(e) => setEnableDualTx(e.target.checked)}
                    className="accent-sky-600 w-4 h-4"
                  />
                </label>
                {enableDualTx && (
                  <div className="space-y-1.5">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={dualExportContainer}
                        onChange={(e) => setDualExportContainer(e.target.value.toUpperCase())}
                        className="flex-1 rounded-lg px-2.5 py-1 text-xs font-mono border border-sky-300 bg-white"
                        placeholder="TCNU7418290"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDualExportContainer(generateValidContainerNumber('TCNU'))
                        }
                        className="px-2 py-1 rounded-lg bg-sky-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {t('Gen ID', 'Sinh mã')}
                      </button>
                    </div>
                    <p className="text-[11px] text-sky-800">
                      {t(
                        'Pairs outbound container drop-off with inbound pick-up in the same slot — eliminating 1 empty truck trip.',
                        'Kết hợp hạ 1 container hàng xuất/rỗng và nhận 1 container hàng nhập trong cùng chuyến — giảm 50% lượt chạy rỗng.'
                      )}
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleBookSlot(selectedSlotIndex)}
                disabled={submitting || !selectedContainer}
                className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white shadow-sm transition cursor-pointer flex items-center justify-center gap-2 ${
                  allThreeValid
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                <QrCode className="w-4 h-4" />
                <span>
                  {allThreeValid
                    ? t(
                        `Confirm Slot ${selectedSlot?.label ?? ''} & Issue Signed QR Pass`,
                        `Xác nhận Slot ${selectedSlot?.label ?? ''} & Cấp Mã QR Ký số`
                      )
                    : t(
                        `Place T−4h SOFT_HOLD on ${selectedSlot?.label ?? ''} (Incomplete Docs)`,
                        `Đặt Giữ chỗ Tạm SOFT_HOLD khung ${selectedSlot?.label ?? ''} (Thiếu chứng từ)`
                      )}
                </span>
              </button>
            </div>
          </div>

          {/* Scannable QR Gate Pass Display Card */}
          {selectedContainer && (
            <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-md p-5">
              {selectedContainer.qrToken &&
              (selectedContainer.tasStatus === 'CONFIRMED' ||
                selectedContainer.tasStatus === 'GATE_OUT_CLOSED') ? (
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="bg-white p-3 rounded-xl shrink-0 shadow-inner">
                    <QRCodeSVG
                      value={selectedContainer.qrToken}
                      size={128}
                      level="M"
                    />
                  </div>
                  <div className="space-y-1.5 text-xs min-w-0 flex-1">
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-bold text-[10px]">
                      <CheckCircle2 className="w-3 h-3" />
                      HMAC-SHA256 SIGNED QR GATE PASS
                    </div>
                    <div className="font-mono text-base font-bold text-white">
                      {selectedContainer.containerNo}
                    </div>
                    <div className="text-slate-300 text-[11px] space-y-0.5">
                      <div>
                        {t('Slot:', 'Khung giờ:')}{' '}
                        <strong className="text-sky-300 font-mono">
                          {selectedContainer.bookedSlotLabel}
                        </strong>
                      </div>
                      <div>
                        {t('Truck Plate:', 'Biển số xe:')}{' '}
                        <strong className="font-mono text-white">
                          {selectedContainer.truckPlate}
                        </strong>{' '}
                        · {selectedContainer.yardBlock}
                      </div>
                      {selectedContainer.dualExportContainerNo && (
                        <div className="text-cyan-300">
                          {t('Dual Drop-off:', 'Ghép hạ xuất:')}{' '}
                          <strong className="font-mono">
                            {selectedContainer.dualExportContainerNo}
                          </strong>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setScanTokenInput(selectedContainer.qrToken || '');
                        setScanPlateInput(selectedContainer.truckPlate || '51C-889.24');
                        handleGateScan(
                          selectedContainer.qrToken || '',
                          selectedContainer.truckPlate || '51C-889.24'
                        );
                      }}
                      className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold transition cursor-pointer"
                    >
                      <ScanLine className="w-3.5 h-3.5" />
                      <span>{t('Scan Now at Gate C Kiosk ↓', 'Quét ngay tại Cổng C ↓')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-4 space-y-2">
                  <ShieldAlert className="w-8 h-8 text-amber-400 mx-auto" />
                  <div className="text-sm font-bold text-white">
                    {selectedContainer.tasStatus === 'SOFT_HOLD'
                      ? t(
                          `SOFT_HOLD Active (${selectedContainer.bookedSlotLabel}) — QR Locked!`,
                          `Đang Giữ chỗ Tạm (${selectedContainer.bookedSlotLabel}) — Đang Khóa Mã QR!`
                        )
                      : selectedContainer.tasStatus === 'EXPIRED'
                      ? t(
                          'SOFT_HOLD Expired at T − 4h — Slot Returned to Pool',
                          'Giữ chỗ Tạm đã Hết hạn ở mốc T − 4h — Đã Trả Slot về Quỹ chung'
                        )
                      : t('No Active QR Gate Pass Yet', 'Chưa Cấp Mã QR Qua Cổng')}
                  </div>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    {t(
                      'QR Gate Pass is cryptographically withheld until e-D/O, VASSCM Customs CLEAR, and e-Payment are all verified.',
                      'Hệ thống khóa cứng việc sinh mã QR cho tới khi xác thực đủ e-D/O, Hải quan CLEAR và Phí PAID.'
                    )}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Section: Gate C OCR + QR Autogate Kiosk Simulator & Closed e-EIR Ledger */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-sky-600" />
              <h3 className="text-lg font-bold text-slate-900">
                {t(
                  'Msg 11–15 (T = 0): Gate C QR + OCR Autogate Kiosk, 4h Offline Edge Cache & Closed e-EIR',
                  'Bản tin 11–15 (T = 0): Ki-ốt Quét QR + OCR Cổng C, Bộ đệm Offline 4 Giờ & Phiếu e-EIR Đóng'
                )}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'Shortens gate transaction by 1/3 from s = 3.0 min (CV 0.5) to s = 2.0 min (CV 0.3), raising L=6 capacity μ from 120 to 180 trucks/h [42]. Autogate face images stay strictly at the edge (PDP Law 91/2025/QH15 [29]).',
                'Rút ngắn 1/3 thời gian qua cổng từ s = 3,0 phút (CV 0,5) xuống s = 2,0 phút (CV 0,3), nâng năng lực 6 làn từ 120 lên 180 xe/giờ [42]. Ảnh nhận diện khuôn mặt giữ tuyệt đối tại biên (Luật BVDLCN 91/2025/QH15 [29]).'
              )}
            </p>
          </div>

          {/* 1-Click Exception & Happy-Path Test Presets */}
          <div className="flex flex-wrap gap-1.5">
            {confirmedContainersWithQr[0] && (
              <button
                type="button"
                onClick={() => {
                  const c = confirmedContainersWithQr[0];
                  setScanTokenInput(c.qrToken || '');
                  setScanPlateInput(c.truckPlate || '51C-889.24');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold cursor-pointer"
              >
                {t('✓ Load Valid QR + Plate', '✓ Nạp QR + Biển số Hợp lệ')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (confirmedContainersWithQr[0]?.qrToken) {
                  setScanTokenInput(confirmedContainersWithQr[0].qrToken);
                }
                setScanPlateInput('51C-999.99');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold cursor-pointer"
            >
              {t('⚡ Test Wrong OCR Plate', '⚡ Thử Sai Biển số OCR')}
            </button>
            <button
              type="button"
              onClick={() => {
                setScanTokenInput('CLPCS.FORGED_PAYLOAD.BAD_HMAC_SIG_000');
                setScanPlateInput('51C-889.24');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-300 text-xs font-semibold cursor-pointer"
            >
              {t('⚡ Test Forged QR Token', '⚡ Thử Mã QR Giả mạo')}
            </button>
            <button
              type="button"
              onClick={() => handleGateScan(scanTokenInput, scanPlateInput, 'CUSTOMS_RED_HOLD')}
              className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-300 text-xs font-semibold cursor-pointer"
            >
              {t('⚡ Test Customs Hold', '⚡ Thử Giữ Hải quan')}
            </button>
            <button
              type="button"
              onClick={() => handleGateScan(scanTokenInput, scanPlateInput, 'EXPIRED_EDO')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-semibold cursor-pointer"
            >
              {t('⚡ Test Expired Hold/e-D/O', '⚡ Thử Lệnh Quá hạn')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Kiosk Scanner Inputs */}
          <div className="lg:col-span-5 bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
            {/* 4-Hour Offline Gate Edge Cache Status & Toggle (Msg 11, Table 14 & Table 33) */}
            <div className="rounded-lg bg-slate-900 text-slate-100 p-3 text-[11px] space-y-1.5 border border-slate-700">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse-soft" />
                  {offlineEdgeCacheMode
                    ? t('OFFLINE EDGE CACHE ACTIVE (4h Window)', 'ĐANG CHẠY BỘ ĐỆM EDGE CACHE OFFLINE (4h)')
                    : t('Msg 11 Edge Cache Synced (RTO ≤ 5 min)', 'Đã đồng bộ Edge Cache Cổng C (RTO ≤ 5p)')}
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-sky-300 font-semibold">
                  <input
                    type="checkbox"
                    checked={offlineEdgeCacheMode}
                    onChange={(e) => setOfflineEdgeCacheMode(e.target.checked)}
                    className="accent-sky-400"
                  />
                  <span>{t('Simulate WAN Outage', 'Giả lập Đứt cáp Cloud')}</span>
                </label>
              </div>
              <p className="text-slate-300 leading-snug">
                {t(
                  `Local pass list (${confirmedContainersWithQr.length} valid passes cached) keeps Gate C lanes running ≥ 4h if cloud connectivity drops. Face images stay on-site (Law 91/2025/QH15).`,
                  `Danh sách ${confirmedContainersWithQr.length} thẻ hợp lệ lưu cục bộ giúp làn Cổng C vẫn chạy ≥ 4 giờ khi mất mạng. Ảnh khuôn mặt xử lý tại biên (Luật 91/2025/QH15).`
                )}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('Quick-Select Issued QR Pass', 'Chọn Nhanh Thẻ QR Đã Cấp')}
              </label>
              <select
                value={scanTokenInput}
                onChange={(e) => {
                  const tok = e.target.value;
                  setScanTokenInput(tok);
                  const found = containers.find((c) => c.qrToken === tok);
                  if (found?.truckPlate) setScanPlateInput(found.truckPlate);
                }}
                className="w-full rounded-lg px-3 py-2 text-xs font-mono border border-slate-300 bg-white"
              >
                <option value="">
                  {t('-- Select container QR or paste below --', '-- Chọn thẻ QR hoặc dán thủ công --')}
                </option>
                {confirmedContainersWithQr.map((c) => (
                  <option key={c.id} value={c.qrToken || ''}>
                    {c.containerNo} · {c.truckPlate} · {c.bookedSlotLabel} [{c.tasStatus}]
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('Scanned QR Token Payload (HMAC-SHA256)', 'Chuỗi Token QR Quét tại Ki-ốt')}
              </label>
              <textarea
                rows={2}
                value={scanTokenInput}
                onChange={(e) => setScanTokenInput(e.target.value)}
                className="w-full rounded-lg p-2.5 font-mono text-[11px] border border-slate-300 bg-white"
                placeholder="CATLAI_QR..."
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('Gate C Camera OCR License Plate', 'Biển số Đầu kéo Camera OCR Đọc được')}
              </label>
              <input
                type="text"
                value={scanPlateInput}
                onChange={(e) => setScanPlateInput(e.target.value.toUpperCase())}
                className="w-full rounded-lg px-3 py-2 font-mono text-xs font-bold border border-slate-300 bg-white"
              />
            </div>

            <button
              type="button"
              onClick={() => handleGateScan()}
              disabled={scanningGate}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center justify-center gap-2"
            >
              <ScanLine className="w-4 h-4 text-cyan-400" />
              <span>
                {t(
                  'Execute Gate C Autogate Scan (/api/gate/scan-qr)',
                  'Quét Xác thực Cổng Tự động Gate C (/api/gate/scan-qr)'
                )}
              </span>
            </button>
          </div>

          {/* Closed e-EIR Receipt & Decision Output */}
          <div className="lg:col-span-7 space-y-4">
            {gateScanResult ? (
              gateScanResult.ok && gateScanResult.eir ? (
                <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/40 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-3">
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="w-5 h-5 text-emerald-600" />
                      <div>
                        <div className="text-sm font-bold text-emerald-950">
                          {t(
                            'BARRIER OPEN — Digitally Signed Closed e-EIR Issued!',
                            'MỞ BARIE TỰ ĐỘNG — Đã Phát hành Phiếu e-EIR Điện tử Đóng!'
                          )}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-mono">
                          {offlineEdgeCacheMode
                            ? `Verified via 4h Gate Edge Cache (${gateScanResult.latencyMs} ms) · Lane Time s = 2.0 min (μ = 180/h)`
                            : `API + Edge Cache Verified: ${gateScanResult.latencyMs} ms (RTO ≤ 5m) · Lane Time s = 2.0 min (μ = 180/h)`}
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white font-mono text-xs font-bold">
                      {gateScanResult.eir.eirNo}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block">{t('Container No.', 'Số Container')}</span>
                      <span className="font-mono font-bold text-slate-900">
                        {gateScanResult.eir.containerNo}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('Bill of Lading', 'Số Vận đơn')}</span>
                      <span className="font-mono font-bold text-slate-900">
                        {gateScanResult.eir.blNo}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('OCR Verified Plate', 'Biển số OCR')}</span>
                      <span className="font-mono font-bold text-slate-900">
                        {gateScanResult.eir.truckPlate}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('Gate Lane & Yard', 'Làn Cổng & Bãi')}</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {gateScanResult.eir.gateLane} → {gateScanResult.eir.yardBlock}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('R2 Archive Key', 'Lưu trữ Bất biến R2')}</span>
                      <span className="font-mono text-[11px] text-sky-800 truncate block">
                        {gateScanResult.eir.r2ObjectKey || `edocs/${gateScanResult.eir.eirNo}.json`}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('Digital Signature', 'Chữ ký Số SHA-256')}</span>
                      <span className="font-mono text-[11px] text-slate-700 truncate block">
                        {gateScanResult.eir.signatureHash}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-5 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    <span>
                      {t('AUTOGATE ACCESS DENIED', 'CỔNG TỰ ĐỘNG TỪ CHỐI CHO QUA')} (
                      {gateScanResult.latencyMs} ms)
                    </span>
                  </div>
                  <p className="text-xs text-rose-800">
                    {t(gateScanResult.errorEn || '', gateScanResult.errorVi || '')}
                  </p>
                </div>
              )
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-6 text-center text-xs text-slate-500">
                <Truck className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                {t(
                  'Select an issued QR Gate Pass on the left (or click a test preset above) to simulate Gate C OCR + HMAC verification and generate a Closed e-EIR.',
                  'Chọn một thẻ QR bên trái (hoặc bấm nút kịch bản thử nghiệm phía trên) để mô phỏng quét QR + biển số OCR tại Cổng C và sinh phiếu e-EIR đóng.'
                )}
              </div>
            )}

            {/* Recent Closed e-EIR Records Table */}
            {eirRecords.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="p-2.5">e-EIR No.</th>
                      <th className="p-2.5">{t('Container', 'Container')}</th>
                      <th className="p-2.5">{t('OCR Plate', 'Biển số')}</th>
                      <th className="p-2.5">{t('Slot', 'Khung giờ')}</th>
                      <th className="p-2.5">{t('Closed At', 'Thời điểm Đóng')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {eirRecords.slice(0, 5).map((eir) => (
                      <tr key={eir.eirNo} className="hover:bg-slate-50">
                        <td className="p-2.5 font-mono font-bold text-emerald-700">
                          {eir.eirNo}
                        </td>
                        <td className="p-2.5 font-mono font-semibold text-slate-900">
                          {eir.containerNo}
                        </td>
                        <td className="p-2.5 font-mono text-slate-700">{eir.truckPlate}</td>
                        <td className="p-2.5 font-mono text-slate-600">{eir.slotLabel}</td>
                        <td className="p-2.5 font-mono text-[11px] text-slate-500">
                          {eir.closedAt}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default TasGatePage;
