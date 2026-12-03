import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlarmClockOff,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  FileCheck2,
  Lock,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Trash2,
  Truck,
  Unlock,
  WifiOff,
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
import {
  PageHeader,
  SubTabs,
  CollapsibleSection,
} from '../components/UiPrimitives';

interface TasGatePageProps {
  onNavigate?: (tab: PageId, containerId?: string) => void;
  initialContainerId?: string | null;
}

type TasViewTab = 'booking' | 'gate';

export const TasGatePage: React.FC<TasGatePageProps> = ({
  onNavigate,
  initialContainerId,
}) => {
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<TasViewTab>('booking');
  const [stateData, setStateData] = useState<AppStateResponse | null>(null);
  const [slots, setSlots] = useState<TasSlot[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [selectedContainerId, setSelectedContainerId] = useState<string>('');
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number>(2);
  const [truckPlateInput, setTruckPlateInput] = useState<string>('51C-889.24');
  const [enableDualTx, setEnableDualTx] = useState<boolean>(false);
  const [dualExportContainer, setDualExportContainer] = useState<string>(() =>
    generateValidContainerNumber('TCNU')
  );

  const [advisorySlots, setAdvisorySlots] = useState<TasSlot[]>([]);
  const [banner, setBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    textEn: string;
    textVi: string;
  } | null>(null);

  // Gate Scanner State
  const [offlineEdgeCacheMode, setOfflineEdgeCacheMode] = useState<boolean>(false);
  const [showRawToken, setShowRawToken] = useState<boolean>(false);
  const [scanTokenInput, setScanTokenInput] = useState<string>('');
  const [scanPlateInput, setScanPlateInput] = useState<string>('51C-889.24');
  const [scanningGate, setScanningGate] = useState<boolean>(false);
  const [gateScanResult, setGateScanResult] = useState<{
    ok: boolean;
    latencyMs: number;
    offlineVerified?: boolean;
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
          const slJson = (await slotsRes.json()) as TasSlot[] | { slots?: TasSlot[] };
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
        textEn: `Failed to sync slots (${err instanceof Error ? err.message : 'network'})`,
        textVi: `Không thể đồng bộ slot (${err instanceof Error ? err.message : 'lỗi mạng'})`,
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
    return containers.find((c) => c.id === selectedContainerId) ?? containers[0];
  }, [containers, selectedContainerId]);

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

  const proactiveGreenNeighbors = useMemo(() => {
    if (!selectedSlot || selectedSlot.status === 'GREEN') return [];
    return slots
      .filter((s) => s.status === 'GREEN' && s.available > 0)
      .sort((a, b) => {
        const distA = Math.abs(a.slotIndex - selectedSlot.slotIndex);
        const distB = Math.abs(b.slotIndex - selectedSlot.slotIndex);
        if (distA !== distB) return distA - distB;
        // Equation (6): ties go to the later slot
        return b.slotIndex - a.slotIndex;
      })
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

  const handleBookSlot = async (targetSlotIdx = selectedSlotIndex) => {
    if (!selectedContainer) return;
    if (enableDualTx && !dualIsoCheck.valid) {
      setBanner({
        type: 'error',
        textEn: 'Export container ID for dual transaction failed ISO 6346 check.',
        textVi: 'Mã container hàng xuất ghép chuyến đôi không đạt chuẩn ISO 6346.',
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
          dualExportContainerNo: enableDualTx ? dualIsoCheck.normalized : undefined,
        }),
      });
      const data = (await res.json()) as {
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
            'Slot quota full (153/153). Select a nearby open slot below.',
          textVi:
            data?.errorVi ||
            data?.error ||
            'Khung giờ đã đầy (153/153). Chọn khung giờ trống gợi ý bên dưới.',
        });
        await fetchTasAndState();
        return;
      }

      if (!res.ok) {
        throw new Error(data?.errorEn || data?.error || `HTTP ${res.status}`);
      }

      const issuedToken: string | null = data?.qrToken ?? data?.container?.qrToken ?? null;
      const resultingStatus: string =
        data?.bookingStatus ?? data?.tasStatus ?? data?.status ?? data?.container?.tasStatus ?? '';

      if (issuedToken) {
        setScanTokenInput(issuedToken);
        setScanPlateInput(truckPlateInput.trim() || '51C-889.24');
      }
      setSelectedSlotIndex(targetSlotIdx);
      await fetchTasAndState();

      if (resultingStatus === 'CONFIRMED' || issuedToken) {
        setBanner({
          type: 'success',
          textEn: 'Confirmed! All 3 checks passed — signed QR Gate Pass issued.',
          textVi: 'Đã xác nhận! Đủ 3 điều kiện — đã cấp mã QR qua cổng.',
        });
      } else {
        setBanner({
          type: 'warning',
          textEn: 'Soft-hold placed. Complete Customs & Payment before T−4h to unlock QR pass.',
          textVi: 'Đã giữ chỗ tạm (SOFT_HOLD). Hoàn tất Hải quan & Phí trước T−4h để nhận mã QR.',
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Booking failed: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi đặt lịch: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!selectedContainer) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await fetch('/api/tas/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ containerId: selectedContainer.id }),
      });
      const data = (await res.json()) as {
        error?: string;
        errorEn?: string;
        errorVi?: string;
      };
      if (!res.ok) {
        throw new Error(data?.errorEn || data?.error || `HTTP ${res.status}`);
      }
      if (scanTokenInput && selectedContainer.qrToken === scanTokenInput) {
        setScanTokenInput('');
      }
      await fetchTasAndState();
      setBanner({
        type: 'success',
        textEn: `Cancelled slot for ${selectedContainer.containerNo} (0 VND fee) and returned capacity to the pool.`,
        textVi: `Đã hủy lịch hẹn cho ${selectedContainer.containerNo} (phí 0₫) và trả slot về quỹ chung.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Cancel failed: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi hủy slot: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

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
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      const released =
        data?.expiredCount ??
        data?.releasedCount ??
        data?.expiredBookings?.length ??
        data?.expiredContainers?.length ??
        0;
      await fetchTasAndState();
      setBanner({
        type: 'warning',
        textEn: `T−4h expiry executed — reclaimed ${released} unvalidated soft-hold slot(s).`,
        textVi: `Đã chạy thu hồi T−4h — giải phóng ${released} slot giữ tạm chưa đủ chứng từ.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Expiry failed: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi thu hồi: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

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
        errorEn: 'Select or enter a QR Gate Pass before scanning.',
        errorVi: 'Chọn hoặc nhập mã QR Gate Pass trước khi quét.',
      });
      return;
    }

    // Real Offline 4h Gate Edge Cache mode: verify locally with zero WAN request
    if (offlineEdgeCacheMode && !simulateException) {
      const t0 = performance.now();
      const normPlate = (p: string) => p.toUpperCase().replace(/[\s\-._]/g, '');
      const cachedMatch = confirmedContainersWithQr.find(
        (c) => c.qrToken === tokenToScan
      );
      const elapsed = Math.max(2, Math.round(performance.now() - t0 + 2));

      if (!cachedMatch) {
        setGateScanResult({
          ok: false,
          latencyMs: elapsed,
          offlineVerified: true,
          errorEn:
            'Offline 4h Edge Cache miss: QR token not found in locally synced valid-pass list (forged, revoked, or already gated out).',
          errorVi:
            'Bộ đệm biên 4h từ chối: Không tìm thấy mã QR trong danh sách thẻ hợp lệ đồng bộ cục bộ (giả mạo, bị thu hồi hoặc đã qua cổng).',
        });
        return;
      }

      const expectedPlate = cachedMatch.truckPlate || '';
      if (!plateToScan || normPlate(plateToScan) !== normPlate(expectedPlate)) {
        setGateScanResult({
          ok: false,
          latencyMs: elapsed,
          offlineVerified: true,
          errorEn: `Offline Edge OCR Mismatch: Camera read '${plateToScan || 'EMPTY'}', expected cached plate '${expectedPlate}'.`,
          errorVi: `Sai khớp biển số tại Bộ đệm biên: Camera đọc '${plateToScan || 'TRỐNG'}', biển số đồng bộ là '${expectedPlate}'.`,
        });
        return;
      }

      const offlineEirNo = `EIR-EDGE-${cachedMatch.containerNo.slice(-4)}`;
      setGateScanResult({
        ok: true,
        latencyMs: elapsed,
        offlineVerified: true,
        eir: {
          eirNo: offlineEirNo,
          containerId: cachedMatch.id,
          containerNo: cachedMatch.containerNo,
          blNo: cachedMatch.blNo,
          truckPlate: expectedPlate,
          slotLabel: cachedMatch.bookedSlotLabel || '07:00–08:00',
          yardBlock: cachedMatch.yardBlock,
          dualExportContainerNo: cachedMatch.dualExportContainerNo,
          gateLane: 'Gate C - Offline Edge Lane 02',
          processingSec: 120.0,
          r2ObjectKey: `pending-sync/${offlineEirNo}.json`,
          signatureHash: 'LOCAL_EDGE_CACHE_QUEUED_FOR_WAN_SYNC',
          closedAt: new Date().toISOString(),
        },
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
          errorEn: data?.errorEn || data?.error || 'Access denied: invalid QR, plate mismatch, or customs hold.',
          errorVi: data?.errorVi || data?.error || 'Từ chối mở cổng: mã QR sai, lệch biển số hoặc vướng hải quan.',
        });
        return;
      }

      setGateScanResult({
        ok: true,
        latencyMs: elapsed,
        offlineVerified: false,
        eir: data?.eir ?? data?.eirRecord,
      });
      await fetchTasAndState();
    } catch (err) {
      setGateScanResult({
        ok: false,
        latencyMs: 25,
        errorEn: `Scanner error: ${err instanceof Error ? err.message : 'Unknown'}`,
        errorVi: `Lỗi quét cổng: ${err instanceof Error ? err.message : 'Không xác định'}`,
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
    () => containers.filter((c) => c.tasStatus === 'CONFIRMED' && Boolean(c.qrToken)),
    [containers]
  );

  const eirRecords = stateData?.eirRecords ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Truck Appointment & Smart Gate', 'Đặt lịch Xe (TAS) & Cổng Thông minh')}
        subtitle={t(
          'Hourly quota capped at 153 trucks/h (0 VND trucker fee) with 3-condition pre-validation and Gate C QR scanning.',
          'Hạn ngạch 153 xe/giờ (miễn phí cho nhà xe) kết hợp khóa tiền kiểm 3 điều kiện và quét mã QR tại Cổng C.'
        )}
        actions={
          <>
            <button
              type="button"
              onClick={handleExpireSoftHolds}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-semibold transition cursor-pointer"
            >
              <AlarmClockOff className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {t(`Expire T−4h Holds (${softHoldCountTotal})`, `Thu hồi T−4h (${softHoldCountTotal})`)}
              </span>
            </button>
            <button
              type="button"
              onClick={fetchTasAndState}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t('Refresh', 'Làm mới')}</span>
            </button>
          </>
        }
      />

      {banner && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2 border ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : banner.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : banner.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{t(banner.textEn, banner.textVi)}</span>
        </div>
      )}

      {/* Clean 2-Step Workflow Tabs */}
      <SubTabs<TasViewTab>
        activeId={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'booking', label: t('1. Book Slot & QR Pass', '1. Đặt Slot & Nhận QR') },
          {
            id: 'gate',
            label: t('2. Gate C Scanner & e-EIR', '2. Quét Cổng C & e-EIR'),
            badge: eirRecords.length > 0 ? eirRecords.length : undefined,
          },
        ]}
      />

      {/* TAB 1: SLOT BOOKING & QR PASS */}
      {activeTab === 'booking' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Clean 16-Slot Grid */}
            <div className="lg:col-span-7 rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {t('Gate C Hourly Slots (06:00–22:00)', '16 Khung giờ Cổng C (06:00–22:00)')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t('Pick a 60-min window. Quota cap: 153 trucks/h.', 'Chọn khung 60 phút. Hạn ngạch tối đa: 153 xe/giờ.')}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    {t('Open', 'Trống')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    {t('Busy', 'Đông')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    {t('Full', 'Đầy')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {slots.map((slot) => {
                  const isSelected = slot.slotIndex === selectedSlotIndex;
                  const pct = Math.min(100, Math.round(slot.fillRate * 100));
                  const dotColor =
                    slot.status === 'FULL'
                      ? 'bg-rose-500'
                      : slot.status === 'AMBER'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';
                  const barColor =
                    slot.status === 'FULL'
                      ? 'bg-rose-500'
                      : slot.status === 'AMBER'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';

                  return (
                    <button
                      key={slot.slotIndex}
                      type="button"
                      onClick={() => {
                        setSelectedSlotIndex(slot.slotIndex);
                        setAdvisorySlots([]);
                      }}
                      className={`text-left rounded-lg p-2.5 border transition cursor-pointer ${
                        isSelected
                          ? 'border-sky-600 bg-sky-50/50 ring-1 ring-sky-600'
                          : slot.status === 'FULL'
                          ? 'border-rose-200 bg-rose-50/40 hover:border-rose-300'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {slot.label.slice(0, 5)}
                        </span>
                        <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                      </div>
                      <div className="mt-1.5 font-mono text-xs text-slate-600">
                        <strong className="text-slate-900">{slot.totalReserved}</strong>/{slot.quota}
                      </div>
                      <div className="w-full h-1 rounded-full bg-slate-100 overflow-hidden mt-1.5">
                        <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Slot Detail Strip */}
              {selectedSlot && (
                <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedSlot.label}
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono">
                    <span>
                      {t('Open:', 'Trống:')} <strong>{selectedSlot.available}</strong>
                    </span>
                    <span>
                      {t('Soft holds:', 'Giữ tạm:')} <strong>{selectedSlot.softHolds}</strong>
                    </span>
                    <span>
                      {t('Est. wait:', 'Chờ dự kiến:')}{' '}
                      <strong>~{selectedSlot.expectedWaitMin.toFixed(1)}m</strong>
                    </span>
                  </div>
                </div>
              )}

              {/* Advisory Nearby Slots When Full */}
              {(advisorySlots.length > 0 ||
                (selectedSlot && selectedSlot.status === 'FULL' && proactiveGreenNeighbors.length > 0)) && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {t(
                        `Slot ${selectedSlot?.label} is full — book a nearby open slot:`,
                        `Khung ${selectedSlot?.label} đã đầy — chọn nhanh khung giờ trống gần nhất:`
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(advisorySlots.length > 0 ? advisorySlots : proactiveGreenNeighbors).map((adv) => (
                      <button
                        key={adv.slotIndex}
                        type="button"
                        onClick={() => {
                          setSelectedSlotIndex(adv.slotIndex);
                          handleBookSlot(adv.slotIndex);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        <span>{adv.label}</span>
                        <span className="font-mono text-[11px] opacity-90">
                          ({adv.available} {t('open', 'trống')})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right: 3-Condition Lock & QR Pass */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    {allThreeValid ? (
                      <Unlock className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Lock className="w-4 h-4 text-amber-600" />
                    )}
                    {t('Pre-Validation & Booking', 'Kiểm tra Điều kiện & Đặt lịch')}
                  </h3>
                  {!allThreeValid && selectedContainer && (
                    <button
                      type="button"
                      onClick={() => onNavigate?.('pcs', selectedContainer.id)}
                      className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
                    >
                      {t('Fix in PCS →', 'Hoàn tất bên PCS →')}
                    </button>
                  )}
                </div>

                {/* Container Select */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t('Container', 'Chọn Container')}
                  </label>
                  <select
                    value={selectedContainer?.id ?? ''}
                    onChange={(e) => setSelectedContainerId(e.target.value)}
                    className="w-full rounded-lg px-3 py-2 text-xs font-mono font-semibold border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
                  >
                    {containers.map((c) => {
                      const ready =
                        c.edoValid && c.customsStatus === 'CLEAR' && c.paymentStatus === 'PAID';
                      return (
                        <option key={c.id} value={c.id}>
                          {c.containerNo} · {c.tasStatus} · {ready ? 'Ready ✓' : 'Incomplete'}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* 3-Condition Checklist */}
                {selectedContainer && (
                  <div className="space-y-1.5">
                    {[
                      {
                        ok: condEdo,
                        label: t(`e-D/O valid (${selectedContainer.edoNumber})`, `e-D/O hợp lệ (${selectedContainer.edoNumber})`),
                      },
                      {
                        ok: condCustoms,
                        label: t(`Customs VASSCM: ${selectedContainer.customsStatus}`, `Hải quan VASSCM: ${selectedContainer.customsStatus}`),
                      },
                      {
                        ok: condPaid,
                        label: t(`Fees settled: ${selectedContainer.paymentStatus}`, `Thanh toán phí: ${selectedContainer.paymentStatus}`),
                      },
                    ].map((chk) => (
                      <div
                        key={chk.label}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs border ${
                          chk.ok
                            ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                            : 'bg-amber-50/60 border-amber-200 text-amber-900'
                        }`}
                      >
                        <span className="font-medium">{chk.label}</span>
                        {chk.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Plate & Dual-Tx */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {t('Tractor Plate', 'Biển số xe')}
                    </label>
                    <input
                      type="text"
                      value={truckPlateInput}
                      onChange={(e) => setTruckPlateInput(e.target.value.toUpperCase())}
                      className="w-full rounded-lg px-3 py-1.5 text-xs font-mono font-semibold border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {t('Selected Window', 'Khung giờ')}
                    </label>
                    <div className="rounded-lg px-3 py-1.5 text-xs font-mono font-semibold bg-slate-50 border border-slate-200 text-slate-800">
                      {selectedSlot?.label ?? '08:00–09:00'}
                    </div>
                  </div>
                </div>

                {/* Optional Dual Transaction */}
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <label className="flex items-center justify-between text-xs font-medium text-slate-700 cursor-pointer">
                    <span className="flex items-center gap-1.5">
                      <ArrowLeftRight className="w-3.5 h-3.5 text-sky-600" />
                      {t('Pair with Export Drop-off (Dual Trip)', 'Ghép chuyến đôi (Hạ xuất + Lấy nhập)')}
                    </span>
                    <input
                      type="checkbox"
                      checked={enableDualTx}
                      onChange={(e) => setEnableDualTx(e.target.checked)}
                      className="accent-sky-600"
                    />
                  </label>
                  {enableDualTx && (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={dualExportContainer}
                        onChange={(e) => setDualExportContainer(e.target.value.toUpperCase())}
                        className="flex-1 rounded-lg px-2.5 py-1 text-xs font-mono border border-slate-200 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setDualExportContainer(generateValidContainerNumber('TCNU'))}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-xs font-medium cursor-pointer"
                      >
                        {t('Gen', 'Sinh mã')}
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleBookSlot(selectedSlotIndex)}
                  disabled={submitting || !selectedContainer}
                  className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold text-white transition cursor-pointer flex items-center justify-center gap-2 ${
                    allThreeValid
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  <QrCode className="w-4 h-4" />
                  <span>
                    {allThreeValid
                      ? t(`Confirm ${selectedSlot?.label ?? ''} & Issue QR`, `Xác nhận ${selectedSlot?.label ?? ''} & Cấp QR`)
                      : t(`Place Soft Hold (${selectedSlot?.label ?? ''})`, `Giữ chỗ tạm (${selectedSlot?.label ?? ''})`)}
                  </span>
                </button>
              </div>

              {/* Clean QR Gate Pass Card */}
              {selectedContainer && (
                <div className="rounded-xl bg-white border border-slate-200/90 p-5">
                  {selectedContainer.tasStatus === 'GATE_OUT_CLOSED' ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 text-xs">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-[11px]">
                          <FileCheck2 className="w-3 h-3 text-emerald-600" />
                          {t('Gate-Out Completed (e-EIR Closed)', 'Đã qua Cổng C — Đóng phiếu e-EIR')}
                        </span>
                        <div className="font-mono text-base font-bold text-slate-900">
                          {selectedContainer.containerNo}
                        </div>
                        <div className="text-slate-500 font-mono">
                          {selectedContainer.eirNo || 'e-EIR'} · {selectedContainer.bookedSlotLabel} · {selectedContainer.truckPlate}
                        </div>
                      </div>
                      {selectedContainer.eirNo && (
                        <a
                          href={`/api/eir/${encodeURIComponent(selectedContainer.eirNo)}?download=1`}
                          download={`${selectedContainer.eirNo}.json`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{t('Download e-EIR (R2)', 'Tải e-EIR (R2)')}</span>
                        </a>
                      )}
                    </div>
                  ) : selectedContainer.qrToken && selectedContainer.tasStatus === 'CONFIRMED' ? (
                    <div className="flex items-center gap-4">
                      <div className="p-2 rounded-lg border border-slate-200 bg-white shrink-0">
                        <QRCodeSVG value={selectedContainer.qrToken} size={108} level="M" />
                      </div>
                      <div className="space-y-1.5 text-xs min-w-0 flex-1">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                          <CheckCircle2 className="w-3 h-3" />
                          {t('Signed QR Pass', 'Mã QR Hợp lệ')}
                        </span>
                        <div className="font-mono text-base font-bold text-slate-900">
                          {selectedContainer.containerNo}
                        </div>
                        <div className="text-slate-500">
                          {selectedContainer.bookedSlotLabel} ·{' '}
                          <span className="font-mono text-slate-700">{selectedContainer.truckPlate}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const tok = selectedContainer.qrToken || '';
                              const plt = selectedContainer.truckPlate || '51C-889.24';
                              setScanTokenInput(tok);
                              setScanPlateInput(plt);
                              setActiveTab('gate');
                              handleGateScan(tok, plt);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition cursor-pointer"
                          >
                            <ScanLine className="w-3.5 h-3.5" />
                            <span>{t('Scan at Gate C →', 'Quét tại Cổng C →')}</span>
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleCancelBooking}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{t('Cancel Slot', 'Hủy Slot')}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-3 space-y-2">
                      <ShieldAlert className="w-6 h-6 text-amber-500 mx-auto" />
                      <div className="text-sm font-semibold text-slate-900">
                        {selectedContainer.tasStatus === 'SOFT_HOLD'
                          ? t('Soft Hold Active — QR Locked', 'Đang Giữ chỗ Tạm — Khóa QR')
                          : selectedContainer.tasStatus === 'EXPIRED'
                          ? t('Soft Hold Expired at T−4h', 'Đã Hết hạn Giữ chỗ T−4h')
                          : t('No QR Pass Issued Yet', 'Chưa Cấp Mã QR')}
                      </div>
                      <p className="text-xs text-slate-500 max-w-xs mx-auto">
                        {t(
                          'QR unlocks automatically once e-D/O, Customs CLEAR, and Fees PAID are verified.',
                          'Mã QR tự động mở khóa khi đủ e-D/O, Hải quan CLEAR và Phí PAID.'
                        )}
                      </p>
                      {selectedContainer.tasStatus === 'SOFT_HOLD' && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleCancelBooking}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t('Release Soft Hold (0 VND)', 'Hủy Giữ chỗ Tạm (0₫)')}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Collapsible TAS Rules */}
          <CollapsibleSection
            title={t('TAS Slot & Quota Rules', 'Quy tắc Đặt lịch & Hạn ngạch TAS')}
            subtitle={t('Quota qt = 153/h (85% of 180/h), 0 VND booking fee, T−4h hold release, mandatory lanes.', 'Hạn ngạch 153 xe/giờ, miễn phí đặt lịch, nhả giữ chỗ trước T−4h, làn ưu tiên.')}
            badge="Table 10 & 17"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-1">
              {[
                {
                  tEn: '1. Quota Cap (153/h)',
                  tVi: '1. Trần Hạn ngạch (153/h)',
                  dEn: 'qt = ⌊0.85 × 180⌋ = 153 trucks/h; moves only 4% of trucks vs 27% without PCS.',
                  dVi: 'qt = ⌊0,85 × 180⌋ = 153 xe/h; chỉ dời 4% số xe so với 27% nếu không có PCS.',
                },
                {
                  tEn: '2. Free & Fair Access',
                  tVi: '2. Miễn phí & Công bằng',
                  dEn: 'Opens 48h ahead; suggests nearest open slot when full; 0 VND booking fee for truckers.',
                  dVi: 'Mở trước 48h; tự gợi ý khung trống gần nhất; 0 đồng phí đặt lịch cho nhà xe.',
                },
                {
                  tEn: '3. 3-Check Lock & T−4h',
                  tVi: '3. Khóa 3 ĐK & Nhả T−4h',
                  dEn: 'QR requires e-D/O + Customs + Paid; incomplete holds auto-return to pool 4h before slot.',
                  dVi: 'QR đòi hỏi đủ e-D/O + Hải quan + Phí; chỗ giữ tạm tự trả lại quỹ trước 4 tiếng.',
                },
                {
                  tEn: '4. Dedicated Lanes',
                  tVi: '4. Làn Ưu tiên',
                  dEn: 'Mandatory after pilot with reserved lanes (c = 85%), free swaps up to T−4h.',
                  dVi: 'Bắt buộc sau thí điểm kèm làn ưu tiên (c = 85%), đổi miễn phí trước T−4h.',
                },
              ].map((rule) => (
                <div key={rule.tEn} className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                  <div className="font-semibold text-slate-900">{t(rule.tEn, rule.tVi)}</div>
                  <p className="text-slate-600 mt-1 leading-relaxed">{t(rule.dEn, rule.dVi)}</p>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        </div>
      )}

      {/* TAB 2: GATE C SMART SCANNER & CLOSED e-EIR */}
      {activeTab === 'gate' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Kiosk Controls */}
          <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('Gate C Autogate Kiosk', 'Ki-ốt Cổng Tự động Gate C')}
              </h3>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={offlineEdgeCacheMode}
                  onChange={(e) => setOfflineEdgeCacheMode(e.target.checked)}
                  className="accent-sky-600"
                />
                <WifiOff className="w-3.5 h-3.5 text-slate-400" />
                <span>{t('Offline 4h Cache', 'Chạy Offline 4h')}</span>
              </label>
            </div>

            {offlineEdgeCacheMode && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                {t(
                  `WAN outage simulated: verifying against local 4h Gate Edge Cache (${confirmedContainersWithQr.length} passes).`,
                  `Giả lập mất mạng: đối chiếu trên Bộ đệm biên 4h (${confirmedContainersWithQr.length} thẻ hợp lệ).`
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t('Select Issued QR Pass', 'Chọn Thẻ QR Đã Cấp')}
              </label>
              <select
                value={scanTokenInput}
                onChange={(e) => {
                  const tok = e.target.value;
                  setScanTokenInput(tok);
                  const found = containers.find((c) => c.qrToken === tok);
                  if (found?.truckPlate) setScanPlateInput(found.truckPlate);
                }}
                className="w-full rounded-lg px-3 py-2 text-xs font-mono border border-slate-200 bg-white"
              >
                <option value="">
                  {t('-- Pick a confirmed QR pass --', '-- Chọn thẻ QR hợp lệ --')}
                </option>
                {confirmedContainersWithQr.map((c) => (
                  <option key={c.id} value={c.qrToken || ''}>
                    {c.containerNo} · {c.truckPlate} · {c.bookedSlotLabel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t('Camera OCR License Plate', 'Biển số Xe Camera OCR Đọc')}
              </label>
              <input
                type="text"
                value={scanPlateInput}
                onChange={(e) => setScanPlateInput(e.target.value.toUpperCase())}
                className="w-full rounded-lg px-3 py-2 font-mono text-xs font-semibold border border-slate-200"
              />
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowRawToken((v) => !v)}
                className="text-xs text-sky-700 hover:underline font-medium cursor-pointer"
              >
                {showRawToken
                  ? t('Hide raw QR payload', 'Ẩn chuỗi token QR')
                  : t('Inspect / edit raw QR token', 'Xem / sửa chuỗi token QR')}
              </button>
              {showRawToken && (
                <textarea
                  rows={2}
                  value={scanTokenInput}
                  onChange={(e) => setScanTokenInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg p-2 font-mono text-[11px] border border-slate-200"
                  placeholder="CLPCS...."
                />
              )}
            </div>

            <button
              type="button"
              onClick={() => handleGateScan()}
              disabled={scanningGate}
              className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2"
            >
              <ScanLine className="w-4 h-4 text-sky-400" />
              <span>{t('Scan QR & Open Barrier', 'Quét QR & Xác thực Cổng')}</span>
            </button>

            {/* Quick Exception Tests */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {t('Test Exception Cases', 'Thử Tình huống Ngoại lệ')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {confirmedContainersWithQr[0] && (
                  <button
                    type="button"
                    onClick={() => {
                      const c = confirmedContainersWithQr[0];
                      setScanTokenInput(c.qrToken || '');
                      setScanPlateInput(c.truckPlate || '51C-889.24');
                    }}
                    className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 text-xs font-medium hover:bg-emerald-100 cursor-pointer"
                  >
                    {t('Valid QR', 'QR hợp lệ')}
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
                  className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 text-xs font-medium hover:bg-amber-100 cursor-pointer"
                >
                  {t('Wrong Plate', 'Sai biển số')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScanTokenInput('CLPCS.FORGED_PAYLOAD.BAD_HMAC_SIG_000');
                    setScanPlateInput('51C-889.24');
                  }}
                  className="px-2.5 py-1 rounded-md bg-rose-50 text-rose-800 text-xs font-medium hover:bg-rose-100 cursor-pointer"
                >
                  {t('Forged QR', 'QR giả mạo')}
                </button>
                <button
                  type="button"
                  onClick={() => handleGateScan(scanTokenInput, scanPlateInput, 'CUSTOMS_RED_HOLD')}
                  className="px-2.5 py-1 rounded-md bg-rose-50 text-rose-800 text-xs font-medium hover:bg-rose-100 cursor-pointer"
                >
                  {t('Customs Hold', 'Giữ Hải quan')}
                </button>
                <button
                  type="button"
                  onClick={() => handleGateScan(scanTokenInput, scanPlateInput, 'EXPIRED_EDO')}
                  className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-medium hover:bg-slate-200 cursor-pointer"
                >
                  {t('Expired e-D/O', 'e-D/O quá hạn')}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Scan Result & Closed e-EIR Ledger */}
          <div className="lg:col-span-7 space-y-5">
            {gateScanResult ? (
              gateScanResult.ok && gateScanResult.eir ? (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/40 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-200">
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="w-5 h-5 text-emerald-600" />
                      <div>
                        <div className="text-sm font-bold text-emerald-950">
                          {t('BARRIER OPEN — Closed e-EIR Issued', 'MỞ BARIE — Đã Cấp Phiếu e-EIR Đóng')}
                        </div>
                        <div className="text-xs text-emerald-700 font-mono">
                          {gateScanResult.offlineVerified
                            ? t('Offline 4h Edge Cache (No WAN)', 'Bộ đệm biên 4h (Không cần mạng WAN)')
                            : t('Cloud Verified', 'Xác thực Cloud')}{' '}
                          · {gateScanResult.latencyMs} ms · s = 2.0 min
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white font-mono text-xs font-bold">
                        {gateScanResult.eir.eirNo}
                      </span>
                      {!gateScanResult.offlineVerified && (
                        <a
                          href={`/api/eir/${encodeURIComponent(gateScanResult.eir.eirNo)}?download=1`}
                          download={`${gateScanResult.eir.eirNo}.json`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-semibold transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>JSON</span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block">{t('Container', 'Container')}</span>
                      <span className="font-mono font-bold text-slate-900">{gateScanResult.eir.containerNo}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('OCR Plate', 'Biển số OCR')}</span>
                      <span className="font-mono font-bold text-slate-900">{gateScanResult.eir.truckPlate}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('Lane → Yard', 'Làn → Bãi')}</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {gateScanResult.eir.gateLane} → {gateScanResult.eir.yardBlock}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">B/L</span>
                      <span className="font-mono text-slate-700">{gateScanResult.eir.blNo}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-500 block">{t('R2 Archive', 'Lưu trữ R2')}</span>
                      <span className="font-mono text-sky-700 truncate block">
                        {gateScanResult.eir.r2ObjectKey || `edocs/${gateScanResult.eir.eirNo}.json`}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-rose-300 bg-rose-50/70 p-5 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    <span>
                      {t('ACCESS DENIED', 'TỪ CHỐI MỞ CỔNG')} ({gateScanResult.latencyMs} ms)
                    </span>
                  </div>
                  <p className="text-xs text-rose-800">
                    {t(gateScanResult.errorEn || '', gateScanResult.errorVi || '')}
                  </p>
                </div>
              )
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                <Truck className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                {t(
                  'Choose an issued QR pass on the left and click "Scan QR & Open Barrier".',
                  'Chọn thẻ QR bên trái và bấm "Quét QR & Xác thực Cổng" để mô phỏng qua cổng.'
                )}
              </div>
            )}

            {/* Recent Closed e-EIR Table */}
            {eirRecords.length > 0 && (
              <div className="rounded-xl bg-white border border-slate-200/90 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 text-xs font-semibold text-slate-900">
                  {t('Recent Closed e-EIR Receipts', 'Phiếu e-EIR Đã Đóng Gần đây')}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <th className="py-2 px-3">e-EIR</th>
                        <th className="py-2 px-3">{t('Container', 'Container')}</th>
                        <th className="py-2 px-3">{t('Plate', 'Biển số')}</th>
                        <th className="py-2 px-3">{t('Slot', 'Khung giờ')}</th>
                        <th className="py-2 px-3 text-right">{t('R2 File', 'Tệp R2')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {eirRecords.slice(0, 5).map((eir) => (
                        <tr key={eir.eirNo}>
                          <td className="py-2 px-3 font-semibold text-emerald-700">{eir.eirNo}</td>
                          <td className="py-2 px-3 text-slate-900">{eir.containerNo}</td>
                          <td className="py-2 px-3 text-slate-600">{eir.truckPlate}</td>
                          <td className="py-2 px-3 text-slate-500">{eir.slotLabel}</td>
                          <td className="py-2 px-3 text-right font-sans">
                            <a
                              href={`/api/eir/${encodeURIComponent(eir.eirNo)}?download=1`}
                              download={`${eir.eirNo}.json`}
                              className="inline-flex items-center gap-1 text-sky-700 hover:underline font-medium"
                            >
                              <Download className="w-3 h-3" />
                              <span>JSON</span>
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default TasGatePage;
