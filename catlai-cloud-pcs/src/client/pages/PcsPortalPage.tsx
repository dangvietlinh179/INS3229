import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Container,
  CreditCard,
  FileCode2,
  KeyRound,
  Lock,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Ship,
  Sparkles,
  Truck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  validateContainerNumber,
  generateValidContainerNumber,
} from '../../shared/iso6346';
import type {
  AppStateResponse,
  ContainerRecord,
  CustomsStatus,
  EdifactParseResponse,
  Tenant,
  TenantRole,
  WebhookEventRecord,
} from '../../shared/types';
import type { PageId } from '../components/Layout';

interface PcsPortalPageProps {
  onNavigate?: (tab: PageId, containerId?: string) => void;
  initialContainerId?: string | null;
}

const SAMPLE_EDIFACT_MESSAGES: Array<{
  id: string;
  labelEn: string;
  labelVi: string;
  raw: string;
}> = [
  {
    id: 'coprar-valid',
    labelEn: 'COPRAR Discharge List (Valid ISO 6346)',
    labelVi: 'Bản tin dỡ tàu COPRAR (Chuẩn ISO 6346)',
    raw: [
      "UNB+UNOA:2+MAEU:ZZZ+VNSGNCL:ZZZ+261202:0615+ICR90481'",
      "UNH+1+COPRAR:D:95B:UN:ITG13'",
      "BGM+43+COPRAR-CL-20261202+9'",
      "TDT+20+648S+1++MAEU:172:20+++9V7412:103::MAERSK SAIGON'",
      "LOC+11+VNSGN:139:6:TAN CANG CAT LAI'",
      "DTM+132:202612020600:203'",
      "NAD+CA+MAEU:172:20'",
      "EQD+CN+MAEU8402159+45G1:102:5++2+5'",
      "RFF+BM:MAEU26904182'",
      "LOC+147+B040282::5'",
      "MEA+AAE+G+KGM:24850'",
      "EQD+CN+MSCU1234566+42G1:102:5++2+5'",
      "RFF+BM:MEDU77412095'",
      "LOC+147+A020412::5'",
      "MEA+AAE+G+KGM:19400'",
      "CNT+16:2'",
      "UNT+16+1'",
      "UNZ+1+ICR90481'",
    ].join('\n'),
  },
  {
    id: 'baplie-valid',
    labelEn: 'BAPLIE Vessel Bayplan Stowage',
    labelVi: 'Sơ đồ xếp hàng tàu BAPLIE',
    raw: [
      "UNB+UNOA:2+ONEU:ZZZ+VNSGNCL:ZZZ+261202:0530+BPL77210'",
      "UNH+1+BAPLIE:D:95B:UN:SMDG20'",
      "BGM++BAPLIE-ONE-612E+9'",
      "TDT+20+612E+1++ONEU:172:20+++3FQA8:103::ONE HARBOUR'",
      "LOC+11+VNSGN:139:6'",
      "LOC+147+0220484::5'",
      "EQD+CN+ONEU5193040+45G1:102:5+++5'",
      "RFF+BM:ONEYSGN049281'",
      "MEA+WT++KGM:26100'",
      "UNT+9+1'",
      "UNZ+1+BPL77210'",
    ].join('\n'),
  },
  {
    id: 'coprar-typo',
    labelEn: 'COPRAR with Typo Check-Digit (Tests P1 Gate)',
    labelVi: 'Bản tin COPRAR sai số kiểm tra (Kiểm thử chặn lỗi P1)',
    raw: [
      "UNB+UNOA:2+CMAU:172+VNSNP:ZZ+261202:0900+ICR90501'",
      "UNH+1+COPRAR:D:95B:UN:SMDG16'",
      "BGM+43+CMA-ERR-TEST+9'",
      "TDT+20+119E+1++CMAU:172:20+++FMGZ:103::CMA CGM MEKONG'",
      "LOC+11+VNSGN:139:6'",
      "EQD+CN+MSCU1234560+45G1:102:5++2+5'",
      "RFF+BM:CMASGN40912'",
      "LOC+147+C010182::5'",
      "MEA+AAE+G+KGM:22100'",
      "UNT+9+1'",
      "UNZ+1+ICR90501'",
    ].join('\n'),
  },
];

const ROLE_TABS: Array<{
  role: TenantRole;
  labelEn: string;
  labelVi: string;
  subEn: string;
  subVi: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    role: 'SHIPPING_LINE',
    labelEn: 'Shipping Line / Agent',
    labelVi: 'Hãng tàu / Đại lý',
    subEn: 'Step 1 · Manifest, e-D/O & ISO 6346',
    subVi: 'Bước 1 · Manifest, e-D/O & ISO 6346',
    icon: Ship,
  },
  {
    role: 'FORWARDER',
    labelEn: 'Forwarder / Broker',
    labelVi: 'Giao nhận (Forwarder)',
    subEn: 'Step 2–3 · Single Entry, Pay & Delegate',
    subVi: 'Bước 2–3 · Kế thừa, Nộp phí & Ủy quyền',
    icon: Building2,
  },
  {
    role: 'CUSTOMS',
    labelEn: 'Customs (VASSCM)',
    labelVi: 'Hải quan (VASSCM)',
    subEn: 'Step 2 · Live Clearance Webhook',
    subVi: 'Bước 2 · Đẩy thông quan tức thời',
    icon: ShieldCheck,
  },
  {
    role: 'TRUCKER',
    labelEn: 'Trucker / Dispatcher',
    labelVi: 'Nhà xe / Điều vận',
    subEn: 'Step 3 · RBAC Job & Readiness',
    subVi: 'Bước 3 · Nhận lệnh RBAC & Tiền kiểm',
    icon: Truck,
  },
  {
    role: 'TERMINAL',
    labelEn: 'SNP Terminal (TOS)',
    labelVi: 'Cảng SNP (TOPX/TOPOVN)',
    subEn: 'Step 4–5 · Pre-Marshal & e-EIR',
    subVi: 'Bước 4–5 · Đảo bãi & Phiếu e-EIR',
    icon: Container,
  },
];

export const PcsPortalPage: React.FC<PcsPortalPageProps> = ({
  onNavigate,
  initialContainerId,
}) => {
  const { t } = useLanguage();

  const [stateData, setStateData] = useState<AppStateResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeRole, setActiveRole] = useState<TenantRole>('SHIPPING_LINE');
  const [selectedTenantId, setSelectedTenantId] = useState<string>('ALL_ROLE');
  const [selectedContainerId, setSelectedContainerId] = useState<string | null>(
    initialContainerId ?? null
  );

  // Action feedback banner
  const [banner, setBanner] = useState<{
    type: 'success' | 'error' | 'info';
    textEn: string;
    textVi: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Shipping Line Ingest Form State
  const [containerInput, setContainerInput] = useState<string>(() =>
    generateValidContainerNumber('MSCU')
  );
  const [blInput, setBlInput] = useState<string>('MAEU26119042');
  const [vesselInput, setVesselInput] = useState<string>('MAERSK CAT LAI');
  const [voyageInput, setVoyageInput] = useState<string>('412W');
  const [sizeTypeInput, setSizeTypeInput] = useState<string>('40HC');
  const [yardBlockInput, setYardBlockInput] = useState<string>('B4-RTG02');
  const [forwarderTarget, setForwarderTarget] = useState<string>('');
  const [allowInvalidServerTest, setAllowInvalidServerTest] = useState<boolean>(false);

  // EDIFACT Translator State
  const [edifactRaw, setEdifactRaw] = useState<string>(SAMPLE_EDIFACT_MESSAGES[0].raw);
  const [edifactResult, setEdifactResult] = useState<EdifactParseResponse | null>(null);
  const [parsingEdifact, setParsingEdifact] = useState<boolean>(false);

  // Forwarder Pay & Delegate State
  const [paymentMethod, setPaymentMethod] = useState<string>('NAPAS 24/7 Instant API');
  const [delegateTruckerId, setDelegateTruckerId] = useState<string>('');
  const [delegatePlate, setDelegatePlate] = useState<string>('51C-889.24');

  // Customs Form State
  const [declarationInput, setDeclarationInput] = useState<string>('106482910440');

  const fetchAppState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as AppStateResponse;
      setStateData(json);

      // Initialize default dropdown selections once tenants/containers arrive
      const fwd = json.tenants?.find((tn) => tn.role === 'FORWARDER');
      if (fwd) {
        setForwarderTarget((prev) => prev || fwd.id);
      }
      const trk = json.tenants?.find((tn) => tn.role === 'TRUCKER');
      if (trk) {
        setDelegateTruckerId((prev) => prev || trk.id);
      }
      if (json.containers?.length) {
        setSelectedContainerId((prev) => {
          if (prev && json.containers.some((c) => c.id === prev)) return prev;
          return json.containers[0].id;
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Unable to load /api/state (${err instanceof Error ? err.message : 'network error'}).`,
        textVi: `Không thể tải /api/state (${err instanceof Error ? err.message : 'lỗi mạng'}).`,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAppState();
  }, [fetchAppState]);

  useEffect(() => {
    if (initialContainerId) {
      setSelectedContainerId(initialContainerId);
    }
  }, [initialContainerId]);

  // Reset specific tenant filter when switching actor role
  const handleRoleChange = (role: TenantRole) => {
    setActiveRole(role);
    setSelectedTenantId('ALL_ROLE');
  };

  const roleTenants: Tenant[] = useMemo(() => {
    if (!stateData?.tenants) return [];
    return stateData.tenants.filter((tn) => tn.role === activeRole);
  }, [stateData, activeRole]);

  // RBAC-scoped container list demonstrating Layer 2 Multi-Tenant isolation
  const visibleContainers: ContainerRecord[] = useMemo(() => {
    const all = stateData?.containers ?? [];
    if (activeRole === 'TERMINAL' || activeRole === 'CUSTOMS') {
      return all;
    }
    if (activeRole === 'SHIPPING_LINE') {
      if (selectedTenantId === 'ALL_ROLE') return all;
      return all.filter((c) => c.tenantId === selectedTenantId);
    }
    if (activeRole === 'FORWARDER') {
      if (selectedTenantId === 'ALL_ROLE') return all;
      return all.filter((c) => c.forwarderTenant === selectedTenantId);
    }
    if (activeRole === 'TRUCKER') {
      if (selectedTenantId === 'ALL_ROLE') {
        return all.filter((c) => Boolean(c.truckerTenant));
      }
      return all.filter((c) => c.truckerTenant === selectedTenantId);
    }
    return all;
  }, [stateData, activeRole, selectedTenantId]);

  const selectedContainer: ContainerRecord | null = useMemo(() => {
    if (!visibleContainers.length) {
      return stateData?.containers?.[0] ?? null;
    }
    return (
      visibleContainers.find((c) => c.id === selectedContainerId) ??
      visibleContainers[0]
    );
  }, [visibleContainers, selectedContainerId, stateData]);

  // Live ISO 6346 Check-Digit Evaluation
  const isoCheck = useMemo(
    () => validateContainerNumber(containerInput),
    [containerInput]
  );

  const forwarderTenants = useMemo(
    () => (stateData?.tenants ?? []).filter((tn) => tn.role === 'FORWARDER'),
    [stateData]
  );

  const truckerTenants = useMemo(
    () => (stateData?.tenants ?? []).filter((tn) => tn.role === 'TRUCKER'),
    [stateData]
  );

  const getTenantLabel = (id: string | null | undefined): string => {
    if (!id) return '—';
    const found = stateData?.tenants?.find((tn) => tn.id === id);
    return found ? `${found.name} (${found.id})` : id;
  };

  // API Action 1: Ingest Container Manifest / e-D/O
  const handleIngestContainer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setBanner(null);
    try {
      const lineTenant =
        selectedTenantId !== 'ALL_ROLE' && activeRole === 'SHIPPING_LINE'
          ? stateData?.tenants?.find((tn) => tn.id === selectedTenantId)
          : stateData?.tenants?.find((tn) => tn.role === 'SHIPPING_LINE');

      const res = await fetch('/api/containers/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          containerNo: containerInput.trim(),
          blNo: blInput.trim(),
          vesselName: vesselInput.trim(),
          voyageNo: voyageInput.trim(),
          shippingLine: lineTenant?.name ?? 'Maersk Line Vietnam',
          tenantId: lineTenant?.id,
          forwarderTenant:
            forwarderTarget || forwarderTenants[0]?.id || 'tenant-fwd-vietfracht',
          sizeType: sizeTypeInput,
          yardBlock: yardBlockInput,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        errorEn?: string;
        errorVi?: string;
        container?: ContainerRecord | null;
      };
      if (!res.ok) {
        setBanner({
          type: 'error',
          textEn:
            data?.errorEn ||
            data?.error ||
            'Layer 3 API Gateway rejected container: ISO 6346 check-digit failed!',
          textVi:
            data?.errorVi ||
            data?.error ||
            'Cổng API Tầng 3 đã chặn lô hàng: Sai chữ số kiểm tra chuẩn ISO 6346!',
        });
        return;
      }

      const createdId = data?.container?.id;
      await fetchAppState();
      if (createdId) {
        setSelectedContainerId(createdId);
      }
      const nextValid = generateValidContainerNumber('ONEU');
      setContainerInput(nextValid);
      setBlInput(`MAEU${Math.floor(26100000 + Math.random() * 89999)}`);
      setBanner({
        type: 'success',
        textEn: `Single-entry e-D/O ingested for ${data?.container?.containerNo ?? containerInput}! Forwarder inherits all fields with 0 re-keying.`,
        textVi: `Đã tiếp nhận e-D/O nhập 1 lần cho ${data?.container?.containerNo ?? containerInput}! Forwarder tự động kế thừa không cần gõ lại.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Ingest error: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi tiếp nhận: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // API Action 2: Parse UN/EDIFACT Message
  const handleParseEdifact = async () => {
    setParsingEdifact(true);
    setBanner(null);
    try {
      const res = await fetch('/api/edifact/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawEdifact: edifactRaw }),
      });
      const data = (await res.json()) as EdifactParseResponse;
      setEdifactResult(data);
      setBanner({
        type: data.valid ? 'success' : 'info',
        textEn: data.valid
          ? `Translated ${data.messageType} (${data.segmentCount} segments) into Canonical JSON with 100% ISO 6346 pass.`
          : `Translated ${data.messageType}, but ISO 6346 check flagged invalid container digit(s)!`,
        textVi: data.valid
          ? `Đã dịch bản tin ${data.messageType} (${data.segmentCount} phân đoạn) sang JSON chuẩn, đạt 100% ISO 6346.`
          : `Đã đọc bản tin ${data.messageType} và phát hiện ngay container sai chữ số kiểm tra ISO 6346!`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `EDIFACT parser error: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi dịch EDIFACT: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setParsingEdifact(false);
    }
  };

  // API Action 3: Customs VASSCM Status Update
  const handleCustomsUpdate = async (status: CustomsStatus) => {
    if (!selectedContainer) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/containers/${selectedContainer.id}/customs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          declarationNo: declarationInput.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        errorEn?: string;
        errorVi?: string;
        container?: ContainerRecord | null;
      };
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      await fetchAppState();
      setBanner({
        type: status === 'CLEAR' ? 'success' : 'info',
        textEn: `VASSCM status for ${selectedContainer.containerNo} set to ${status} — pushed immediately via Webhook Queue!`,
        textVi: `Trạng thái VASSCM của ${selectedContainer.containerNo} chuyển sang ${status} — đã đẩy tức thời qua Webhook!`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Customs update failed: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi cập nhật hải quan: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // API Action 4: Online e-Payment
  const handlePayFees = async () => {
    if (!selectedContainer) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/containers/${selectedContainer.id}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: paymentMethod }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        errorEn?: string;
        errorVi?: string;
        container?: ContainerRecord | null;
      };
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      await fetchAppState();
      setBanner({
        type: 'success',
        textEn: `Online e-Payment confirmed (${paymentMethod}) for ${selectedContainer.containerNo} — zero manual bank-slip email delay!`,
        textVi: `Xác nhận nộp phí điện tử (${paymentMethod}) cho ${selectedContainer.containerNo} — xóa bỏ trễ kiểm ủy nhiệm chi thủ công!`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Payment failed: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi thanh toán: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // API Action 5: RBAC Delegation to Trucker
  const handleDelegateTrucker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContainer) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const targetTrucker =
        delegateTruckerId || truckerTenants[0]?.id || 'tenant-trk-tancang';
      const res = await fetch(`/api/containers/${selectedContainer.id}/delegate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          truckerTenant: targetTrucker,
          truckPlate: delegatePlate.trim() || '51C-889.24',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        errorEn?: string;
        errorVi?: string;
        container?: ContainerRecord | null;
      };
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      await fetchAppState();
      setBanner({
        type: 'success',
        textEn: `RBAC delegation granted to ${targetTrucker} (Tractor ${delegatePlate}) for ${selectedContainer.containerNo}!`,
        textVi: `Đã cấp quyền RBAC container ${selectedContainer.containerNo} cho nhà xe ${targetTrucker} (Biển số ${delegatePlate})!`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Delegation failed: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi ủy quyền nhà xe: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const webhooks: WebhookEventRecord[] = stateData?.webhooks ?? [];

  return (
    <div className="space-y-6">
      {/* Top Role Switcher & Multi-Tenant RBAC Header */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700">
              <KeyRound className="w-3.5 h-3.5" />
              {t(
                'Layers 2–4 Live Prototype · Sender Owns Data [36] & Object-Level tenant_id RBAC',
                'Nguyên mẫu Sống Tầng 2–4 · Người gửi Làm chủ Dữ liệu [36] & Phân quyền tenant_id'
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">
              {t(
                'Multi-Tenant Cloud PCS Workspace (Figure 5: Messages 1–15, T − 48h → T)',
                'Không gian Vận hành Cloud PCS Đa Vai trò (Hình 5: Bản tin 1–15, T − 48h → T)'
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'Switch across actors to inspect single-entry manifest inheritance (ne: 4 → 1.3; VNACCS declaration kept in VNACCS), Bank Payment API callback, VASSCM lock, and cost-recovery fee fp = 2,937 VND (0 VND booking fee for truckers).',
                'Chuyển vai để kiểm chứng kế thừa dữ liệu nhập 1 lần (ne giảm 4 → 1,3; tờ khai giữ tại VNACCS), callback API Ngân hàng, khóa VASSCM và phí thu hồi vốn fp = 2.937đ (0đ phí đặt lịch cho nhà xe).'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Tenant_id Filter Selector */}
            <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
              <Lock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="font-semibold text-slate-600">
                {t('Active Tenant Scope:', 'Phạm vi tenant_id:')}
              </span>
              <select
                value={selectedTenantId}
                onChange={(e) => setSelectedTenantId(e.target.value)}
                className="bg-white border border-slate-300 rounded-md px-2 py-0.5 font-mono text-xs text-slate-800 focus:outline-none focus:border-sky-500"
              >
                <option value="ALL_ROLE">
                  {t(`All ${activeRole} Tenants`, `Tất cả thuê bao ${activeRole}`)}
                </option>
                {roleTenants.map((tn) => (
                  <option key={tn.id} value={tn.id}>
                    {tn.name} [{tn.id}]
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={fetchAppState}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t('Sync D1 State', 'Đồng bộ D1')}</span>
            </button>
          </div>
        </div>

        {/* 5 Role Selector Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {ROLE_TABS.map((rt) => {
            const Icon = rt.icon;
            const active = activeRole === rt.role;
            return (
              <button
                key={rt.role}
                type="button"
                onClick={() => handleRoleChange(rt.role)}
                className={`text-left p-3 rounded-xl border transition cursor-pointer flex items-start gap-2.5 ${
                  active
                    ? 'bg-slate-900 text-white border-sky-500 shadow-sm'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                }`}
              >
                <div
                  className={`p-1.5 rounded-lg shrink-0 ${
                    active ? 'bg-sky-500 text-white' : 'bg-white text-sky-600 border border-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">
                    {t(rt.labelEn, rt.labelVi)}
                  </div>
                  <div
                    className={`text-[10px] truncate mt-0.5 ${
                      active ? 'text-sky-300' : 'text-slate-500'
                    }`}
                  >
                    {t(rt.subEn, rt.subVi)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {banner && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs font-medium flex items-center gap-2 border ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : banner.type === 'error'
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : 'bg-sky-50 border-sky-300 text-sky-900'
            }`}
          >
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : banner.type === 'error' ? (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-sky-600 shrink-0" />
            )}
            <span>{t(banner.textEn, banner.textVi)}</span>
          </div>
        )}
      </section>

      {/* Main Split Grid: Container Ledger + Role Operational Workspace + Live Webhook Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (4 cols): Shared Container Ledger Scoped by RBAC */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3.5 bg-slate-900 text-white flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">
                {t('Canonical Container Ledger (D1)', 'Sổ cái Container Chuẩn hóa (D1)')}
              </h3>
              <p className="text-[11px] text-slate-400">
                {t(
                  `Showing ${visibleContainers.length} RBAC-authorised record(s)`,
                  `Hiển thị ${visibleContainers.length} container theo phân quyền RBAC`
                )}
              </p>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-sky-500/20 text-sky-300 border border-sky-400/30">
              Single Source
            </span>
          </div>

          <div className="divide-y divide-slate-200 max-h-[620px] overflow-y-auto">
            {visibleContainers.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {t(
                  'No containers delegated to this tenant yet. Switch to Forwarder to delegate a container via RBAC.',
                  'Chưa có container nào được ủy quyền cho thuê bao này. Hãy chuyển sang vai Forwarder để cấp quyền RBAC.'
                )}
              </div>
            ) : (
              visibleContainers.map((c) => {
                const isSelected = selectedContainer?.id === c.id;
                const threeLockReady =
                  c.edoValid && c.customsStatus === 'CLEAR' && c.paymentStatus === 'PAID';
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedContainerId(c.id)}
                    className={`w-full text-left p-3.5 transition cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50/90 border-l-4 border-l-sky-600'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {c.containerNo}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          c.tasStatus === 'GATE_OUT_CLOSED'
                            ? 'bg-slate-800 text-white border-slate-700'
                            : c.tasStatus === 'CONFIRMED'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : c.tasStatus === 'SOFT_HOLD'
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : c.tasStatus === 'EXPIRED'
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-slate-100 text-slate-700 border-slate-300'
                        }`}
                      >
                        {c.tasStatus}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>B/L: <strong className="text-slate-700 font-mono">{c.blNo}</strong></span>
                      <span>·</span>
                      <span>{c.sizeType}</span>
                      <span>·</span>
                      <span>{c.yardBlock}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          c.edoValid
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        e-D/O ✓
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          c.customsStatus === 'CLEAR'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : c.customsStatus === 'INSPECTION'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        VASSCM: {c.customsStatus}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          c.paymentStatus === 'PAID'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {c.paymentStatus}
                      </span>
                      {threeLockReady && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800">
                          3-Lock Ready
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Center/Right Column (8 cols): Selected Container 5-Step Lifecycle + Active Role Controls */}
        <div className="lg:col-span-8 space-y-6">
          {/* Selected Container Single-Window Inspector */}
          {selectedContainer && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-lg font-bold text-slate-900">
                      {selectedContainer.containerNo}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-100 text-emerald-800 font-semibold border border-emerald-300">
                      ISO 6346 Verified
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                      {t(
                        `0 Re-keying (${selectedContainer.rekeyCountSaved} manual entries eliminated)`,
                        `0 Gõ lại (Đã xóa bỏ ${selectedContainer.rekeyCountSaved} lần nhập tay lặp)`
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {selectedContainer.vesselName} ({selectedContainer.voyageNo}) ·{' '}
                    {selectedContainer.shippingLine} · e-D/O:{' '}
                    <code className="text-slate-700">{selectedContainer.edoNumber}</code>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate?.('tas', selectedContainer.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition cursor-pointer shrink-0"
                >
                  <span>{t('Book TAS Slot / Scan QR →', 'Đặt Slot TAS / Quét QR →')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Figure 5 & Table 16: 15-Message Booking, Pre-Validation & Gate Sequence */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                {[
                  {
                    step: 'Msg 1 · T−48h',
                    labelEn: 'ISO 6346 & e-D/O',
                    labelVi: 'ISO 6346 & e-D/O',
                    done: selectedContainer.edoValid && selectedContainer.isoCheckValid,
                  },
                  {
                    step: 'Msg 2–3 · Bank',
                    labelEn: `Pay (${selectedContainer.paymentStatus})`,
                    labelVi: `Phí (${selectedContainer.paymentStatus})`,
                    done: selectedContainer.paymentStatus === 'PAID',
                  },
                  {
                    step: 'Msg 4–5 · Lock',
                    labelEn: `VASSCM (${selectedContainer.customsStatus})`,
                    labelVi: `Hải quan (${selectedContainer.customsStatus})`,
                    done: selectedContainer.customsStatus === 'CLEAR',
                  },
                  {
                    step: 'Msg 6–8 · TAS',
                    labelEn: selectedContainer.bookedSlotLabel || 'Slot q=153 & QR',
                    labelVi: selectedContainer.bookedSlotLabel || 'Slot q=153 & QR',
                    done:
                      selectedContainer.tasStatus === 'CONFIRMED' ||
                      selectedContainer.tasStatus === 'GATE_OUT_CLOSED',
                  },
                  {
                    step: 'Msg 9–11 · T−4h',
                    labelEn: 'TOS + 4h Edge Cache',
                    labelVi: 'TOS + Đệm Cổng 4h',
                    done:
                      selectedContainer.preMarshalled ||
                      selectedContainer.tasStatus === 'CONFIRMED' ||
                      selectedContainer.tasStatus === 'GATE_OUT_CLOSED',
                  },
                  {
                    step: 'Msg 12–15 · T',
                    labelEn: selectedContainer.eirNo || 'Closed e-EIR',
                    labelVi: selectedContainer.eirNo || 'Đóng phiếu e-EIR',
                    done: selectedContainer.tasStatus === 'GATE_OUT_CLOSED',
                  },
                ].map((s) => (
                  <div
                    key={s.step}
                    className={`rounded-lg p-2.5 border ${
                      s.done
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                      <span>{s.step}</span>
                      {s.done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                      )}
                    </div>
                    <div className="font-semibold text-[11px] mt-1 truncate">
                      {t(s.labelEn, s.labelVi)}
                    </div>
                  </div>
                ))}
              </div>

              {/* RBAC Ownership Metadata Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 rounded-xl border border-slate-200 p-3 text-[11px]">
                <div>
                  <span className="text-slate-400 uppercase font-semibold block">
                    {t('Source Line Tenant', 'Thuê bao Hãng tàu gốc')}
                  </span>
                  <span className="font-mono font-semibold text-slate-800">
                    {getTenantLabel(selectedContainer.tenantId)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase font-semibold block">
                    {t('Authorised Forwarder', 'Forwarder Thụ hưởng')}
                  </span>
                  <span className="font-mono font-semibold text-slate-800">
                    {getTenantLabel(selectedContainer.forwarderTenant)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase font-semibold block">
                    {t('Delegated Trucker (RBAC)', 'Nhà xe được Ủy quyền')}
                  </span>
                  <span className="font-mono font-semibold text-sky-800">
                    {selectedContainer.truckerTenant
                      ? `${getTenantLabel(selectedContainer.truckerTenant)} · ${
                          selectedContainer.truckPlate ?? ''
                        }`
                      : t('Not delegated yet', 'Chưa ủy quyền nhà xe')}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ROLE 1: SHIPPING LINE — ISO 6346 Ingest + UN/EDIFACT Translator */}
          {activeRole === 'SHIPPING_LINE' && (
            <div className="space-y-6">
              {/* Live ISO 6346 Check-Digit Validator & Single-Entry Ingest */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Ship className="w-4 h-4 text-sky-600" />
                      {t(
                        'Step 1 (T − 48h): Single-Entry Manifest / e-D/O Ingestion & ISO 6346 Gate',
                        'Bước 1 (T − 48h): Phát hành e-D/O Nhập 1 lần & Kiểm chuẩn Chữ số ISO 6346'
                      )}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {t(
                        'Eliminates Pain Point P1 at source: checks 4 letters + 6 serial digits + modulo-11 check digit before saving to D1.',
                        'Triệt tiêu điểm nghẽn P1 ngay tại nguồn: tính trọng số 2⁰..2⁹ mod 11 của 10 ký tự đầu trước khi cho phép lưu vào D1.'
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setContainerInput(generateValidContainerNumber('MSCU'))}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-semibold cursor-pointer"
                    >
                      {t('+ Valid MSCU', '+ Sinh mã MSCU đúng')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const valid = generateValidContainerNumber('ONEU');
                        const last = Number(valid.slice(-1));
                        const wrongDigit = (last + 1) % 10;
                        setContainerInput(`${valid.slice(0, 10)}${wrongDigit}`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-semibold cursor-pointer"
                    >
                      {t('⚡ Inject 1-Digit Typo', '⚡ Thử mã gõ sai 1 số')}
                    </button>
                  </div>
                </div>

                <form onSubmit={handleIngestContainer} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('Container Number (ISO 6346)', 'Số Container (Chuẩn ISO 6346)')}
                      </label>
                      <input
                        type="text"
                        value={containerInput}
                        onChange={(e) => setContainerInput(e.target.value.toUpperCase())}
                        maxLength={13}
                        className={`w-full rounded-lg px-3 py-2 font-mono text-sm font-bold border focus:outline-none ${
                          isoCheck.valid
                            ? 'border-emerald-400 bg-emerald-50/40 text-emerald-950'
                            : 'border-rose-400 bg-rose-50/40 text-rose-950'
                        }`}
                        placeholder="MSCU1234566"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('Bill of Lading (B/L No.)', 'Số Vận đơn (B/L)')}
                      </label>
                      <input
                        type="text"
                        value={blInput}
                        onChange={(e) => setBlInput(e.target.value.toUpperCase())}
                        className="w-full rounded-lg px-3 py-2 font-mono text-sm border border-slate-300 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('Consignee Forwarder Tenant', 'Forwarder Nhận lệnh (RBAC)')}
                      </label>
                      <select
                        value={forwarderTarget}
                        onChange={(e) => setForwarderTarget(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 text-xs font-medium border border-slate-300 bg-white focus:outline-none focus:border-sky-500"
                      >
                        {forwarderTenants.map((fw) => (
                          <option key={fw.id} value={fw.id}>
                            {fw.name} ({fw.id})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('Vessel Name', 'Tên Tàu')}
                      </label>
                      <input
                        type="text"
                        value={vesselInput}
                        onChange={(e) => setVesselInput(e.target.value)}
                        className="w-full rounded-lg px-3 py-1.5 text-xs border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('Voyage', 'Chuyến')}
                      </label>
                      <input
                        type="text"
                        value={voyageInput}
                        onChange={(e) => setVoyageInput(e.target.value)}
                        className="w-full rounded-lg px-3 py-1.5 text-xs font-mono border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('Size / Type', 'Kích cỡ / Loại')}
                      </label>
                      <select
                        value={sizeTypeInput}
                        onChange={(e) => setSizeTypeInput(e.target.value)}
                        className="w-full rounded-lg px-3 py-1.5 text-xs border border-slate-300 bg-white"
                      >
                        <option value="40HC">40HC (45G1)</option>
                        <option value="20DC">20DC (22G1)</option>
                        <option value="40RF">40RF Reefer</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('Cat Lai Yard Block', 'Block Bãi Cát Lái')}
                      </label>
                      <select
                        value={yardBlockInput}
                        onChange={(e) => setYardBlockInput(e.target.value)}
                        className="w-full rounded-lg px-3 py-1.5 text-xs font-mono border border-slate-300 bg-white"
                      >
                        <option value="B4-RTG02">B4-RTG02</option>
                        <option value="A2-RTG04">A2-RTG04</option>
                        <option value="C1-RTG01">C1-RTG01</option>
                        <option value="D3-RTG05">D3-RTG05</option>
                      </select>
                    </div>
                  </div>

                  {/* Step-by-Step ISO 6346 Calculation Inspector */}
                  <div
                    className={`rounded-xl p-3.5 border text-xs space-y-2.5 ${
                      isoCheck.valid
                        ? 'bg-emerald-50/60 border-emerald-300'
                        : 'bg-rose-50/60 border-rose-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold flex items-center gap-1.5">
                        {isoCheck.valid ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-600" />
                        )}
                        <span className={isoCheck.valid ? 'text-emerald-900' : 'text-rose-900'}>
                          {isoCheck.valid
                            ? t(
                                `ISO 6346 PASS: Check digit ${isoCheck.providedCheckDigit} matches (Σ = ${isoCheck.weightedSum}, mod 11 = ${isoCheck.remainder})`,
                                `ĐẠT CHUẨN ISO 6346: Chữ số kiểm tra ${isoCheck.providedCheckDigit} khớp chính xác (Tổng Σ = ${isoCheck.weightedSum}, mod 11 = ${isoCheck.remainder})`
                              )
                            : t(
                                isoCheck.errorEn || 'Invalid container number',
                                isoCheck.errorVi || 'Mã container không hợp lệ'
                              )}
                        </span>
                      </div>

                      {!isoCheck.valid && isoCheck.expectedCheckDigit !== null && isoCheck.normalized.length >= 10 && (
                        <button
                          type="button"
                          onClick={() =>
                            setContainerInput(
                              `${isoCheck.normalized.slice(0, 10)}${isoCheck.expectedCheckDigit}`
                            )
                          }
                          className="px-2.5 py-1 rounded bg-slate-900 text-white text-[11px] font-mono font-semibold cursor-pointer"
                        >
                          {t(
                            `Auto-fix → ${isoCheck.normalized.slice(0, 10)}${isoCheck.expectedCheckDigit}`,
                            `Sửa đúng → ${isoCheck.normalized.slice(0, 10)}${isoCheck.expectedCheckDigit}`
                          )}
                        </button>
                      )}
                    </div>

                    {isoCheck.steps && isoCheck.steps.length === 10 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-[11px] font-mono border-collapse bg-white rounded-lg overflow-hidden">
                          <thead>
                            <tr className="bg-slate-800 text-slate-200">
                              <th className="py-1 px-2 text-left">{t('Pos', 'Vị trí')}</th>
                              {isoCheck.steps.map((st) => (
                                <th key={st.position} className="py-1 px-1.5 text-center">
                                  #{st.position}
                                </th>
                              ))}
                              <th className="py-1 px-2 text-center bg-sky-900">Check #11</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            <tr>
                              <td className="py-1 px-2 font-sans font-semibold text-slate-600">
                                {t('Char', 'Ký tự')}
                              </td>
                              {isoCheck.steps.map((st) => (
                                <td key={st.position} className="py-1 px-1.5 text-center font-bold text-slate-900">
                                  {st.char}
                                </td>
                              ))}
                              <td className="py-1 px-2 text-center font-bold bg-sky-50 text-sky-900">
                                {isoCheck.providedCheckDigit ?? '?'}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-1 px-2 font-sans text-slate-500">
                                {t('Value', 'Giá trị')}
                              </td>
                              {isoCheck.steps.map((st) => (
                                <td key={st.position} className="py-1 px-1.5 text-center text-slate-600">
                                  {st.numericValue}
                                </td>
                              ))}
                              <td className="py-1 px-2 text-center text-slate-500">mod 11</td>
                            </tr>
                            <tr>
                              <td className="py-1 px-2 font-sans text-slate-500">
                                {t('× 2^(i-1)', '× 2^(i-1)')}
                              </td>
                              {isoCheck.steps.map((st) => (
                                <td key={st.position} className="py-1 px-1.5 text-center text-slate-500">
                                  ×{st.weight}
                                </td>
                              ))}
                              <td className="py-1 px-2 text-center font-bold text-emerald-700">
                                ={isoCheck.expectedCheckDigit}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowInvalidServerTest}
                        onChange={(e) => setAllowInvalidServerTest(e.target.checked)}
                        className="accent-sky-600"
                      />
                      <span>
                        {t(
                          'Allow sending invalid ISO 6346 ID to test server-side HTTP 400 rejection',
                          'Cho phép gửi thử mã sai lên máy chủ để kiểm chứng API chặn lỗi HTTP 400'
                        )}
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={submitting || (!isoCheck.valid && !allowInvalidServerTest)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {t(
                          'Ingest Manifest & Issue Canonical e-D/O',
                          'Gửi Manifest & Phát hành e-D/O Chuẩn hóa'
                        )}
                      </span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Layer 3 UN/EDIFACT (COPRAR / BAPLIE) Canonical Translator */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <FileCode2 className="w-4 h-4 text-sky-600" />
                      {t(
                        'Layer 3 UN/EDIFACT (COPRAR / BAPLIE) → Canonical JSON Translator',
                        'Bộ Biên dịch UN/EDIFACT (COPRAR / BAPLIE) → JSON Chuẩn (Tầng 3)'
                      )}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {t(
                        'Replaces N×(N−1)/2 bilateral carrier mappings with a single gateway parser.',
                        'Thay thế hàng trăm bảng ánh xạ EDI 1:1 bằng bộ phân tích cú pháp chuẩn duy nhất tại API Gateway.'
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_EDIFACT_MESSAGES.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => {
                          setEdifactRaw(sample.raw);
                          setEdifactResult(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-[11px] font-semibold cursor-pointer"
                      >
                        {t(sample.labelEn, sample.labelVi)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <textarea
                      rows={8}
                      value={edifactRaw}
                      onChange={(e) => setEdifactRaw(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs p-3 border border-slate-800 focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={handleParseEdifact}
                      disabled={parsingEdifact}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                      <span>
                        {t(
                          'Parse UN/EDIFACT via /api/edifact/parse',
                          'Biên dịch UN/EDIFACT qua /api/edifact/parse'
                        )}
                      </span>
                    </button>
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5 max-h-72 overflow-y-auto text-xs">
                    {!edifactResult ? (
                      <div className="text-slate-400 py-8 text-center">
                        {t(
                          'Click "Parse UN/EDIFACT" to inspect extracted containers, ISO 6346 check digits, and canonical JSON.',
                          'Bấm nút biên dịch bên trái để xem danh sách container bóc tách, kết quả ISO 6346 và cấu trúc JSON chuẩn.'
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                          <span className="font-bold text-slate-900">
                            {edifactResult.messageType} · {edifactResult.vesselName} (
                            {edifactResult.voyageNo})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              edifactResult.valid
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {edifactResult.valid ? 'ALL ISO 6346 VALID' : 'ISO 6346 ERROR DETECTED'}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {edifactResult.containers.map((ec) => (
                            <div
                              key={ec.containerNo}
                              className="bg-white rounded-lg border border-slate-200 p-2 flex items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-mono font-bold text-slate-900">
                                  {ec.containerNo}
                                </span>{' '}
                                <span className="text-slate-500">
                                  ({ec.sizeType} · B/L {ec.blNo} · {ec.yardOrStowageLoc})
                                </span>
                                {!ec.isoValid && (
                                  <div className="text-[11px] text-rose-600 font-semibold">
                                    {t(
                                      `Check-digit mismatch! Expected ${ec.expectedCheckDigit}`,
                                      `Sai chữ số kiểm tra! Đúng phải là ${ec.expectedCheckDigit}`
                                    )}
                                  </div>
                                )}
                              </div>
                              {ec.isoValid && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setContainerInput(ec.containerNo);
                                    setBlInput(ec.blNo || 'MAEU26098841');
                                    setVesselInput(edifactResult.vesselName || 'MAERSK SEOUL');
                                    setVoyageInput(edifactResult.voyageNo || '648W');
                                  }}
                                  className="px-2 py-1 rounded bg-sky-100 hover:bg-sky-200 text-sky-800 font-semibold text-[11px] shrink-0 cursor-pointer"
                                >
                                  {t('Load to Form', 'Nạp vào Form')}
                                </button>
                              )}
                            </div>
                          ))}
                        </div>

                        <pre className="bg-slate-900 text-sky-200 p-2.5 rounded-lg text-[10px] overflow-x-auto">
                          {JSON.stringify(edifactResult.canonicalJson, null, 2)}
                        </pre>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ROLE 2: FORWARDER SINGLE-WINDOW WORKSPACE */}
          {activeRole === 'FORWARDER' && selectedContainer && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-sky-600" />
                  {t(
                    'Steps 2–3: Forwarder Single-Window Inheritance, e-Payment & RBAC Delegation',
                    'Bước 2–3: Kế thừa Dữ liệu Một cửa (0 Gõ lại), Nộp phí Điện tử & Ủy quyền Nhà xe'
                  )}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t(
                    'All shipment fields below are inherited directly from the Shipping Line’s canonical record — 0 manual re-entries vs. 4 in As-Is!',
                    'Toàn bộ trường dữ liệu dưới đây được kế thừa trực tiếp từ bản ghi gốc của Hãng tàu — 0 lần nhập tay lặp lại so với 4 lần ở quy trình cũ!'
                  )}
                </p>
              </div>

              {/* Read-Only Inherited Fields Proof */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-emerald-50/50 border border-emerald-200 rounded-xl p-3.5 text-xs">
                <div>
                  <span className="text-[10px] uppercase text-emerald-700 font-bold block">
                    {t('Inherited Container ID', 'Mã Cont Kế thừa')}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {selectedContainer.containerNo}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-emerald-700 font-bold block">
                    {t('Inherited B/L', 'Số Vận đơn Kế thừa')}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {selectedContainer.blNo}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-emerald-700 font-bold block">
                    {t('Inherited e-D/O', 'Số e-D/O Kế thừa')}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {selectedContainer.edoNumber}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-emerald-700 font-bold block">
                    {t('Yard Location', 'Vị trí Bãi Cát Lái')}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {selectedContainer.yardBlock} ({selectedContainer.sizeType})
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* One-Click Online e-Payment */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/60">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-emerald-600" />
                      {t('Online Terminal & D/O e-Payment', 'Thanh toán Phí Cảng & D/O Trực tuyến')}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        selectedContainer.paymentStatus === 'PAID'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {selectedContainer.paymentStatus}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {t(
                      'Msg 3 Bank Payment API callback replaces manual slip emails (tr: 10.0 → 2.8 min weighted; cost-recovery platform fee fp = 2,937 VND, 0 VND trucker fee).',
                      'Callback API Ngân hàng (Bản tin 3) thay kiểm tay UNC (giảm tr 10,0 → 2,8 phút; phí thu hồi vốn fp = 2.937đ/cont, 0đ phí cho nhà xe).'
                    )}
                  </p>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-lg px-3 py-2 text-xs border border-slate-300 bg-white"
                  >
                    <option value="NAPAS 24/7 Instant API">NAPAS 24/7 Instant Corporate API</option>
                    <option value="VietQR Enterprise">VietQR Dynamic Port Settlement</option>
                    <option value="SNP ePort Wallet">SNP ePort Prepaid Escrow</option>
                  </select>
                  <button
                    type="button"
                    onClick={handlePayFees}
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>
                      {selectedContainer.paymentStatus === 'PAID'
                        ? t('Re-verify Instant Receipt', 'Xác nhận lại Biên lai Điện tử')
                        : t('Confirm Instant e-Payment', 'Xác nhận Nộp phí Tức thời')}
                    </span>
                  </button>
                </div>

                {/* RBAC Per-Container Delegation to Trucker */}
                <form
                  onSubmit={handleDelegateTrucker}
                  className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/60"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-sky-600" />
                      {t('RBAC Per-Container Trucker Delegation', 'Ủy quyền RBAC theo Container cho Nhà xe')}
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-sky-100 text-sky-800 font-semibold">
                      Layer 2 IAM
                    </span>
                  </div>
                  <div className="space-y-2">
                    <select
                      value={delegateTruckerId}
                      onChange={(e) => setDelegateTruckerId(e.target.value)}
                      className="w-full rounded-lg px-3 py-2 text-xs border border-slate-300 bg-white"
                    >
                      {truckerTenants.map((trk) => (
                        <option key={trk.id} value={trk.id}>
                          {trk.name} ({trk.id})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={delegatePlate}
                      onChange={(e) => setDelegatePlate(e.target.value.toUpperCase())}
                      placeholder="51C-889.24"
                      className="w-full rounded-lg px-3 py-2 text-xs font-mono border border-slate-300 bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>
                      {t('Grant Container RBAC to Trucker', 'Cấp Quyền RBAC Nhận hàng cho Nhà xe')}
                    </span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ROLE 3: CUSTOMS VASSCM WEBHOOK SIMULATOR */}
          {activeRole === 'CUSTOMS' && selectedContainer && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-sky-600" />
                  {t(
                    'VNACCS / VASSCM Automated Customs Status Simulator (Fixes Defect D2)',
                    'Mô phỏng Luồng Hải quan Tự động VNACCS / VASSCM (Xóa bỏ Khuyết tật D2)'
                  )}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t(
                    'In As-Is, VASSCM reaches the terminal but truckers cannot see holds prior to dispatch. Here, status changes push instantly via Cloudflare Queue Webhooks to Forwarder, Trucker, and TAS Lock.',
                    'Ở hiện trạng, VASSCM chỉ nối về cảng nên tài xế không biết tờ khai bị giữ trước khi chạy xe. Tại đây, mọi thay đổi trạng thái được đẩy tức thời qua Webhook tới Forwarder, Nhà xe và Khóa TAS.'
                  )}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('VNACCS Declaration Number', 'Số Tờ khai Hải quan VNACCS')}
                  </label>
                  <input
                    type="text"
                    value={declarationInput}
                    onChange={(e) => setDeclarationInput(e.target.value)}
                    className="w-full rounded-lg px-3 py-2 font-mono text-xs border border-slate-300"
                  />
                </div>
                <div className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                  {t('Current Status:', 'Trạng thái hiện tại:')}{' '}
                  <strong className="font-mono text-slate-900">
                    {selectedContainer.customsStatus}
                  </strong>{' '}
                  ({selectedContainer.declarationNo || 'Pending'})
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleCustomsUpdate('CLEAR')}
                  className="p-3.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 text-left transition cursor-pointer"
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>CLEAR (Green)</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="text-[11px] text-emerald-800 mt-1">
                    {t(
                      'Releases cargo & satisfies Condition #2 of TAS QR Lock.',
                      'Cho phép thông quan & mở điều kiện #2 của Khóa TAS.'
                    )}
                  </p>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleCustomsUpdate('HOLD')}
                  className="p-3.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-950 text-left transition cursor-pointer"
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>HOLD (Doc Hold)</span>
                    <XCircle className="w-4 h-4 text-rose-600" />
                  </div>
                  <p className="text-[11px] text-rose-800 mt-1">
                    {t(
                      'Blocks QR Gate Pass & alerts trucker BEFORE leaving depot.',
                      'Khóa cấp mã QR & báo ngay cho nhà xe TRƯỚC KHI xe lăn bánh.'
                    )}
                  </p>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleCustomsUpdate('INSPECTION')}
                  className="p-3.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-left transition cursor-pointer"
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>INSPECTION (Red)</span>
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                  </div>
                  <p className="text-[11px] text-amber-800 mt-1">
                    {t(
                      'Flags physical scanner/yard inspection; suspends gate pass.',
                      'Chuyển luồng đỏ kiểm hóa thực tế; tạm dừng cấp thẻ cổng.'
                    )}
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* ROLE 4: TRUCKER VIEW */}
          {activeRole === 'TRUCKER' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Truck className="w-4 h-4 text-sky-600" />
                    {t(
                      'Trucker Dispatch Console (Connected Digitally for the First Time)',
                      'Bảng Điều vận Nhà xe (Xóa bỏ điều xe mù thông tin qua ĐT/Zalo)'
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t(
                      'Truckers see ONLY containers delegated to their tenant_id and verify 3-condition readiness before booking a 60-min TAS slot.',
                      'Nhà xe chỉ thấy đúng các container được ủy quyền RBAC và kiểm tra đủ 3 điều kiện trước khi đặt lịch TAS 60 phút.'
                    )}
                  </p>
                </div>
                {selectedContainer && (
                  <button
                    type="button"
                    onClick={() => onNavigate?.('tas', selectedContainer.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <span>{t('Open 16-Slot TAS Booking →', 'Mở Bảng Đặt 16 Slot TAS →')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {selectedContainer ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                    <span className="text-slate-500 block">
                      {t('Assigned Tractor Plate', 'Biển số Đầu kéo Đăng ký')}
                    </span>
                    <span className="font-mono text-base font-bold text-slate-900 mt-1 block">
                      {selectedContainer.truckPlate || t('Unassigned', 'Chưa gán biển số')}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                    <span className="text-slate-500 block">
                      {t('3-Condition Pre-Validation', 'Khóa Tiền kiểm 3 Điều kiện')}
                    </span>
                    <span
                      className={`font-bold text-sm mt-1 block ${
                        selectedContainer.edoValid &&
                        selectedContainer.customsStatus === 'CLEAR' &&
                        selectedContainer.paymentStatus === 'PAID'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {selectedContainer.edoValid &&
                      selectedContainer.customsStatus === 'CLEAR' &&
                      selectedContainer.paymentStatus === 'PAID'
                        ? t('READY FOR QR PASS', 'ĐỦ ĐIỀU KIỆN CẤP QR')
                        : t('INCOMPLETE (SOFT-HOLD ONLY)', 'THIẾU ĐK (CHỈ GIỮ CHỖ TẠM)')}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                    <span className="text-slate-500 block">
                      {t('TAS Appointment Window', 'Khung Giờ Hẹn Cổng C')}
                    </span>
                    <span className="font-mono text-sm font-bold text-sky-800 mt-1 block">
                      {selectedContainer.bookedSlotLabel || t('Not booked yet', 'Chưa đặt slot')}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* ROLE 5: TERMINAL TOS (SNP TOPX / TOPOVN) VIEW */}
          {activeRole === 'TERMINAL' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Container className="w-4 h-4 text-sky-600" />
                  {t(
                    'SNP Terminal Operating System (TOPX / TOPOVN) Pre-Marshalling & e-EIR Feed',
                    'Phân hệ Điều hành Bãi Cảng SNP (TOPX / TOPOVN): Đảo bãi Trước & Hồ sơ e-EIR'
                  )}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t(
                    'Receives confirmed TAS appointment ETAs at T − 4h to pre-stage import containers with RTG cranes in off-peak hours (fixing P4: Tyard 30 → 20 min).',
                    'Nhận luồng giờ hẹn ETA xác nhận trước T − 4h để cẩu RTG đảo chuyển sẵn container giờ thấp điểm (xóa P4: giảm Tyard từ 30 xuống 20 phút).'
                  )}
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="p-2.5">{t('Container', 'Số Container')}</th>
                      <th className="p-2.5">{t('Yard Block', 'Vị trí Bãi')}</th>
                      <th className="p-2.5">{t('Booked ETA Slot', 'Khung giờ ETA')}</th>
                      <th className="p-2.5">{t('RTG Pre-Marshalled', 'Đảo bãi Trước')}</th>
                      <th className="p-2.5">{t('Closed e-EIR', 'Phiếu e-EIR')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(stateData?.containers ?? []).map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="p-2.5 font-mono font-bold text-slate-900">{c.containerNo}</td>
                        <td className="p-2.5 font-mono text-slate-700">{c.yardBlock}</td>
                        <td className="p-2.5 font-mono text-sky-700">
                          {c.bookedSlotLabel || '—'}
                        </td>
                        <td className="p-2.5">
                          {c.preMarshalled ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                              STAGED (TOPX)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px]">
                              Awaiting Slot
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 font-mono text-emerald-700 font-semibold">
                          {c.eirNo || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Real-Time Asynchronous Webhook Event Stream (Fixes D2) */}
          <div className="bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400 animate-pulse-soft" />
                <h3 className="text-sm font-bold">
                  {t(
                    'Cloudflare Queues — Asynchronous Webhook Event Stream (Eliminates Batch Polling D2)',
                    'Luồng Đẩy Sự kiện Webhook Bất đồng bộ qua Cloudflare Queues (Xóa bỏ trễ theo lô D2)'
                  )}
                </h3>
              </div>
              <span className="text-[11px] font-mono text-cyan-300">
                {webhooks.length} {t('events', 'sự kiện')}
              </span>
            </div>

            <div className="divide-y divide-slate-800/90 max-h-72 overflow-y-auto">
              {webhooks.length === 0 ? (
                <div className="p-5 text-xs text-slate-400 text-center">
                  {t('Waiting for PCS events...', 'Đang chờ sự kiện trên Cloud PCS...')}
                </div>
              ) : (
                webhooks.slice(0, 12).map((wh) => (
                  <div key={wh.id} className="px-5 py-3 text-xs hover:bg-slate-900/70 transition">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-400/30">
                          {wh.eventType}
                        </span>
                        {wh.containerNo && (
                          <span className="font-mono font-bold text-white">
                            {wh.containerNo}
                          </span>
                        )}
                        <span className="text-slate-400">
                          {wh.sourceActor} →{' '}
                          <span className="text-emerald-300">
                            {Array.isArray(wh.targetActors)
                              ? wh.targetActors.join(', ')
                              : String(wh.targetActors)}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                          {wh.deliveryMode} · {wh.latencyMs}ms
                        </span>
                        <span>{wh.createdAt}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PcsPortalPage;
