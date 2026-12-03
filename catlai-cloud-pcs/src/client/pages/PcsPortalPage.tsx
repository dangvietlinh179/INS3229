import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Container,
  CreditCard,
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
import { PageHeader, CollapsibleSection } from '../components/UiPrimitives';

interface PcsPortalPageProps {
  onNavigate?: (tab: PageId, containerId?: string) => void;
  initialContainerId?: string | null;
}

const SAMPLE_EDIFACT_MESSAGES = [
  {
    id: 'coprar-valid',
    labelEn: 'COPRAR (Valid)',
    labelVi: 'COPRAR (Hợp lệ)',
    raw: [
      "UNB+UNOA:2+MAEU:ZZZ+VNSGNCL:ZZZ+261202:0615+ICR90481'",
      "UNH+1+COPRAR:D:95B:UN:ITG13'",
      "BGM+43+COPRAR-CL-20261202+9'",
      "TDT+20+648S+1++MAEU:172:20+++9V7412:103::MAERSK SAIGON'",
      "LOC+11+VNSGN:139:6:TAN CANG CAT LAI'",
      "DTM+132:202612020600:203'",
      "NAD+CA+MAEU:172:20'",
      "EQD+CN+MAEU8402153+45G1:102:5++2+5'",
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
    labelEn: 'BAPLIE (Bayplan)',
    labelVi: 'BAPLIE (Xếp tàu)',
    raw: [
      "UNB+UNOA:2+ONEU:ZZZ+VNSGNCL:ZZZ+261202:0530+BPL77210'",
      "UNH+1+BAPLIE:D:95B:UN:SMDG20'",
      "BGM++BAPLIE-ONE-612E+9'",
      "TDT+20+612E+1++ONEU:172:20+++3FQA8:103::ONE HARBOUR'",
      "LOC+11+VNSGN:139:6'",
      "LOC+147+0220484::5'",
      "EQD+CN+ONEU5193043+45G1:102:5+++5'",
      "RFF+BM:ONEYSGN049281'",
      "MEA+WT++KGM:26100'",
      "UNT+9+1'",
      "UNZ+1+BPL77210'",
    ].join('\n'),
  },
  {
    id: 'coprar-typo',
    labelEn: 'COPRAR (Typo Test)',
    labelVi: 'COPRAR (Thử mã sai)',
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
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { role: 'SHIPPING_LINE', labelEn: 'Shipping Line', labelVi: 'Hãng tàu', icon: Ship },
  { role: 'FORWARDER', labelEn: 'Forwarder', labelVi: 'Giao nhận', icon: Building2 },
  { role: 'CUSTOMS', labelEn: 'Customs', labelVi: 'Hải quan', icon: ShieldCheck },
  { role: 'TRUCKER', labelEn: 'Trucker', labelVi: 'Nhà xe', icon: Truck },
  { role: 'TERMINAL', labelEn: 'Terminal (TOS)', labelVi: 'Cảng SNP', icon: Container },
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

  const [banner, setBanner] = useState<{
    type: 'success' | 'error' | 'info';
    textEn: string;
    textVi: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Shipping Line Ingest State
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
  const [showIsoMath, setShowIsoMath] = useState<boolean>(false);

  // EDIFACT Translator State
  const [edifactRaw, setEdifactRaw] = useState<string>(SAMPLE_EDIFACT_MESSAGES[0].raw);
  const [edifactResult, setEdifactResult] = useState<EdifactParseResponse | null>(null);
  const [parsingEdifact, setParsingEdifact] = useState<boolean>(false);

  // Forwarder State
  const [paymentMethod, setPaymentMethod] = useState<string>('NAPAS 24/7 Instant API');
  const [delegateTruckerId, setDelegateTruckerId] = useState<string>('');
  const [delegatePlate, setDelegatePlate] = useState<string>('51C-889.24');

  // Customs State
  const [declarationInput, setDeclarationInput] = useState<string>('106482910440');

  const fetchAppState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as AppStateResponse;
      setStateData(json);

      const fwd = json.tenants?.find((tn) => tn.role === 'FORWARDER');
      if (fwd) setForwarderTarget((prev) => prev || fwd.id);

      const trk = json.tenants?.find((tn) => tn.role === 'TRUCKER');
      if (trk) setDelegateTruckerId((prev) => prev || trk.id);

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

  const handleRoleChange = (role: TenantRole) => {
    setActiveRole(role);
    setSelectedTenantId('ALL_ROLE');
  };

  const roleTenants: Tenant[] = useMemo(() => {
    if (!stateData?.tenants) return [];
    return stateData.tenants.filter((tn) => tn.role === activeRole);
  }, [stateData, activeRole]);

  const visibleContainers: ContainerRecord[] = useMemo(() => {
    const all = stateData?.containers ?? [];
    if (activeRole === 'TERMINAL' || activeRole === 'CUSTOMS') return all;
    if (activeRole === 'SHIPPING_LINE') {
      return selectedTenantId === 'ALL_ROLE'
        ? all
        : all.filter((c) => c.tenantId === selectedTenantId);
    }
    if (activeRole === 'FORWARDER') {
      return selectedTenantId === 'ALL_ROLE'
        ? all
        : all.filter((c) => c.forwarderTenant === selectedTenantId);
    }
    if (activeRole === 'TRUCKER') {
      return selectedTenantId === 'ALL_ROLE'
        ? all.filter((c) => Boolean(c.truckerTenant))
        : all.filter((c) => c.truckerTenant === selectedTenantId);
    }
    return all;
  }, [stateData, activeRole, selectedTenantId]);

  const selectedContainer: ContainerRecord | null = useMemo(() => {
    if (!visibleContainers.length) return stateData?.containers?.[0] ?? null;
    return (
      visibleContainers.find((c) => c.id === selectedContainerId) ??
      visibleContainers[0]
    );
  }, [visibleContainers, selectedContainerId, stateData]);

  // Keep Forwarder & Customs inputs synced with the currently selected container
  useEffect(() => {
    if (!selectedContainer) return;
    setDelegatePlate(selectedContainer.truckPlate || '51C-889.24');
    if (selectedContainer.truckerTenant) {
      setDelegateTruckerId(selectedContainer.truckerTenant);
    }
    setDeclarationInput(selectedContainer.declarationNo || '106482910440');
  }, [selectedContainer?.id]);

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

  const getTenantName = (id: string | null | undefined): string => {
    if (!id) return '—';
    const found = stateData?.tenants?.find((tn) => tn.id === id);
    return found ? found.name : id;
  };

  // API Action 1: Ingest Manifest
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
            forwarderTarget || forwarderTenants[0]?.id || 'tenant-vietfracht',
          sizeType: sizeTypeInput,
          yardBlock: yardBlockInput,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        errorEn?: string;
        errorVi?: string;
        container?: ContainerRecord | null;
      };
      if (!res.ok) {
        setBanner({
          type: 'error',
          textEn: data?.errorEn || data?.error || 'Rejected: Invalid ISO 6346 check digit.',
          textVi: data?.errorVi || data?.error || 'Từ chối: Sai chữ số kiểm tra chuẩn ISO 6346.',
        });
        return;
      }

      const createdId = data?.container?.id;
      await fetchAppState();
      if (createdId) setSelectedContainerId(createdId);
      setContainerInput(generateValidContainerNumber('ONEU'));
      setBlInput(`MAEU${Math.floor(26100000 + Math.random() * 89999)}`);
      setBanner({
        type: 'success',
        textEn: `Manifest & e-D/O created for ${data?.container?.containerNo ?? containerInput}. Forwarder inherits automatically.`,
        textVi: `Đã phát hành e-D/O cho ${data?.container?.containerNo ?? containerInput}. Forwarder tự động kế thừa.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `Ingest failed: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi tiếp nhận: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // API Action 2: Parse EDIFACT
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
          ? `Parsed ${data.messageType} (${data.segmentCount} segments) — all containers pass ISO 6346.`
          : `Parsed ${data.messageType} — detected invalid ISO 6346 check digit.`,
        textVi: data.valid
          ? `Đã dịch ${data.messageType} (${data.segmentCount} phân đoạn) — 100% đạt ISO 6346.`
          : `Đã đọc ${data.messageType} — phát hiện container sai chữ số kiểm tra ISO 6346.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        textEn: `EDIFACT error: ${err instanceof Error ? err.message : 'Unknown'}`,
        textVi: `Lỗi dịch EDIFACT: ${err instanceof Error ? err.message : 'Không xác định'}`,
      });
    } finally {
      setParsingEdifact(false);
    }
  };

  // API Action 3: Customs Update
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
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await fetchAppState();
      setBanner({
        type: status === 'CLEAR' ? 'success' : 'info',
        textEn: `Customs status set to ${status} for ${selectedContainer.containerNo} (pushed via webhook).`,
        textVi: `Đã cập nhật Hải quan ${status} cho ${selectedContainer.containerNo} (đẩy qua Webhook).`,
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

  // API Action 4: Online Payment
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
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await fetchAppState();
      setBanner({
        type: 'success',
        textEn: `Payment confirmed via ${paymentMethod} for ${selectedContainer.containerNo}.`,
        textVi: `Đã xác nhận thanh toán qua ${paymentMethod} cho ${selectedContainer.containerNo}.`,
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

  // API Action 5: Delegate to Trucker
  const handleDelegateTrucker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContainer) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const targetTrucker =
        delegateTruckerId || truckerTenants[0]?.id || 'tenant-tancang-truck';
      const res = await fetch(`/api/containers/${selectedContainer.id}/delegate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          truckerTenant: targetTrucker,
          truckPlate: delegatePlate.trim() || '51C-889.24',
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await fetchAppState();
      setBanner({
        type: 'success',
        textEn: `Container ${selectedContainer.containerNo} delegated to ${getTenantName(targetTrucker)} (${delegatePlate}).`,
        textVi: `Đã ủy quyền container ${selectedContainer.containerNo} cho ${getTenantName(targetTrucker)} (${delegatePlate}).`,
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
      <PageHeader
        title={t('Cloud PCS Workspace', 'Cổng Vận hành Cloud PCS')}
        subtitle={t(
          'Switch roles to follow one container from manifest to gate-out — enter once, share across all parties.',
          'Chuyển vai trò để theo dõi container từ lúc phát hành lệnh đến khi ra cổng — nhập 1 lần, dùng chung toàn chuỗi.'
        )}
        actions={
          <>
            <div className="inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs">
              <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={selectedTenantId}
                onChange={(e) => setSelectedTenantId(e.target.value)}
                aria-label={t('Filter by tenant', 'Lọc theo đơn vị')}
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="ALL_ROLE">
                  {t('All Tenants in Role', 'Tất cả đơn vị')}
                </option>
                {roleTenants.map((tn) => (
                  <option key={tn.id} value={tn.id}>
                    {tn.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={fetchAppState}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t('Sync', 'Đồng bộ')}</span>
            </button>
          </>
        }
      />

      {/* Clean Single-Line Role Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {ROLE_TABS.map((rt) => {
          const Icon = rt.icon;
          const active = activeRole === rt.role;
          return (
            <button
              key={rt.role}
              type="button"
              onClick={() => handleRoleChange(rt.role)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition cursor-pointer border ${
                active
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-sky-400' : 'text-slate-400'}`} />
              <span>{t(rt.labelEn, rt.labelVi)}</span>
            </button>
          );
        })}
      </div>

      {/* Feedback Alert */}
      {banner && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2 border ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : banner.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-sky-50 border-sky-200 text-sky-900'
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

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Container List */}
        <div className="lg:col-span-4 rounded-xl bg-white border border-slate-200/90 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              {t('Containers', 'Danh sách Container')}
            </h3>
            <span className="text-xs font-mono text-slate-500">
              {visibleContainers.length}
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {visibleContainers.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {t(
                  'No containers assigned to this tenant yet. Delegate one from Forwarder view.',
                  'Chưa có container nào được ủy quyền cho đơn vị này. Hãy cấp quyền từ vai Giao nhận.'
                )}
              </div>
            ) : (
              visibleContainers.map((c) => {
                const isSelected = selectedContainer?.id === c.id;
                const ready =
                  c.edoValid && c.customsStatus === 'CLEAR' && c.paymentStatus === 'PAID';
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedContainerId(c.id)}
                    className={`w-full text-left px-4 py-3 transition cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50/70 border-l-3 border-l-sky-600'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {c.containerNo}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          c.tasStatus === 'GATE_OUT_CLOSED'
                            ? 'bg-slate-100 text-slate-700'
                            : c.tasStatus === 'CONFIRMED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : c.tasStatus === 'SOFT_HOLD'
                            ? 'bg-amber-50 text-amber-800'
                            : c.tasStatus === 'EXPIRED'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {c.tasStatus}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex items-center justify-between">
                      <span className="truncate">
                        {c.blNo} · {c.sizeType}
                      </span>
                      <span
                        className={`text-[11px] font-medium shrink-0 ${
                          ready ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {ready ? t('Ready ✓', 'Đủ ĐK ✓') : t('Pending', 'Chờ ĐK')}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Selected Container Status + Active Role Controls */}
        <div className="lg:col-span-8 space-y-5">
          {selectedContainer && (
            <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-lg font-bold text-slate-900">
                      {selectedContainer.containerNo}
                    </span>
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ISO 6346 ✓
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedContainer.vesselName} ({selectedContainer.voyageNo}) · B/L{' '}
                    <span className="font-mono text-slate-700">{selectedContainer.blNo}</span> ·{' '}
                    {selectedContainer.yardBlock}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate?.('tas', selectedContainer.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                >
                  <span>{t('Book Slot / Scan QR', 'Đặt Slot / Quét QR')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Clean 4-Step Lifecycle Progress */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {[
                  {
                    labelEn: '1. e-D/O',
                    labelVi: '1. e-D/O',
                    status: selectedContainer.edoValid ? 'Valid' : 'Missing',
                    done: selectedContainer.edoValid,
                  },
                  {
                    labelEn: '2. Payment',
                    labelVi: '2. Nộp phí',
                    status: selectedContainer.paymentStatus,
                    done: selectedContainer.paymentStatus === 'PAID',
                  },
                  {
                    labelEn: '3. Customs',
                    labelVi: '3. Hải quan',
                    status: selectedContainer.customsStatus,
                    done: selectedContainer.customsStatus === 'CLEAR',
                  },
                  {
                    labelEn: '4. Gate / e-EIR',
                    labelVi: '4. Slot & Cổng',
                    status:
                      selectedContainer.eirNo ||
                      selectedContainer.bookedSlotLabel ||
                      t('Not booked', 'Chưa đặt'),
                    done:
                      selectedContainer.tasStatus === 'CONFIRMED' ||
                      selectedContainer.tasStatus === 'GATE_OUT_CLOSED',
                  },
                ].map((step) => (
                  <div
                    key={step.labelEn}
                    className={`rounded-lg px-3 py-2 border ${
                      step.done
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-medium">
                      <span>{t(step.labelEn, step.labelVi)}</span>
                      {step.done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                      )}
                    </div>
                    <div className="font-mono text-xs font-semibold truncate mt-0.5">
                      {step.status}
                    </div>
                  </div>
                ))}
              </div>

              {/* Concise RBAC Chain */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1 border-t border-slate-100">
                <span>
                  {t('Line:', 'Hãng tàu:')}{' '}
                  <strong className="text-slate-700 font-medium">
                    {getTenantName(selectedContainer.tenantId)}
                  </strong>
                </span>
                <span>
                  {t('Forwarder:', 'Giao nhận:')}{' '}
                  <strong className="text-slate-700 font-medium">
                    {getTenantName(selectedContainer.forwarderTenant)}
                  </strong>
                </span>
                <span>
                  {t('Trucker:', 'Nhà xe:')}{' '}
                  <strong className="text-slate-700 font-medium">
                    {selectedContainer.truckerTenant
                      ? `${getTenantName(selectedContainer.truckerTenant)} (${selectedContainer.truckPlate ?? ''})`
                      : t('Unassigned', 'Chưa giao')}
                  </strong>
                </span>
              </div>
            </div>
          )}

          {/* ROLE 1: SHIPPING LINE */}
          {activeRole === 'SHIPPING_LINE' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {t('Issue Manifest & e-D/O (Single Entry)', 'Phát hành Manifest & e-D/O (Nhập 1 lần)')}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {t('ISO 6346 check catches container typos before saving.', 'Kiểm tra chữ số ISO 6346 ngay khi nhập để chặn sai mã container.')}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setContainerInput(generateValidContainerNumber('MSCU'))}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                    >
                      {t('+ Valid ID', '+ Mã đúng')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const valid = generateValidContainerNumber('ONEU');
                        const wrong = (Number(valid.slice(-1)) + 1) % 10;
                        setContainerInput(`${valid.slice(0, 10)}${wrong}`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium cursor-pointer"
                    >
                      {t('Test Typo', 'Thử mã sai')}
                    </button>
                  </div>
                </div>

                <form onSubmit={handleIngestContainer} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t('Container No. (ISO 6346)', 'Số Container (ISO 6346)')}
                      </label>
                      <input
                        type="text"
                        value={containerInput}
                        onChange={(e) => setContainerInput(e.target.value.toUpperCase())}
                        maxLength={13}
                        className={`w-full rounded-lg px-3 py-2 font-mono text-sm font-semibold border focus:outline-none ${
                          isoCheck.valid
                            ? 'border-emerald-300 bg-emerald-50/40 text-slate-900'
                            : 'border-rose-300 bg-rose-50/40 text-rose-900'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t('Bill of Lading (B/L)', 'Số Vận đơn (B/L)')}
                      </label>
                      <input
                        type="text"
                        value={blInput}
                        onChange={(e) => setBlInput(e.target.value.toUpperCase())}
                        className="w-full rounded-lg px-3 py-2 font-mono text-sm border border-slate-200 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {t('Forwarder Tenant', 'Forwarder Thụ hưởng')}
                      </label>
                      <select
                        value={forwarderTarget}
                        onChange={(e) => setForwarderTarget(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 text-xs border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
                      >
                        {forwarderTenants.map((fw) => (
                          <option key={fw.id} value={fw.id}>
                            {fw.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        {t('Vessel', 'Tên tàu')}
                      </label>
                      <input
                        type="text"
                        value={vesselInput}
                        onChange={(e) => setVesselInput(e.target.value)}
                        className="w-full rounded-lg px-3 py-1.5 text-xs border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        {t('Voyage', 'Chuyến')}
                      </label>
                      <input
                        type="text"
                        value={voyageInput}
                        onChange={(e) => setVoyageInput(e.target.value)}
                        className="w-full rounded-lg px-3 py-1.5 text-xs font-mono border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        {t('Size / Type', 'Kích cỡ')}
                      </label>
                      <select
                        value={sizeTypeInput}
                        onChange={(e) => setSizeTypeInput(e.target.value)}
                        className="w-full rounded-lg px-3 py-1.5 text-xs border border-slate-200 bg-white"
                      >
                        <option value="40HC">40HC</option>
                        <option value="20DC">20DC</option>
                        <option value="40RF">40RF Reefer</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        {t('Yard Block', 'Block bãi')}
                      </label>
                      <select
                        value={yardBlockInput}
                        onChange={(e) => setYardBlockInput(e.target.value)}
                        className="w-full rounded-lg px-3 py-1.5 text-xs font-mono border border-slate-200 bg-white"
                      >
                        <option value="B4-RTG02">B4-RTG02</option>
                        <option value="A2-RTG04">A2-RTG04</option>
                        <option value="C1-RTG01">C1-RTG01</option>
                        <option value="D3-RTG05">D3-RTG05</option>
                      </select>
                    </div>
                  </div>

                  {/* Compact ISO 6346 Status Line + Expandable Math */}
                  <div
                    className={`rounded-lg px-3.5 py-2.5 border text-xs space-y-2 ${
                      isoCheck.valid
                        ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50/60 border-rose-200 text-rose-900'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-medium">
                        {isoCheck.valid ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                        <span>
                          {isoCheck.valid
                            ? t(
                                `Valid ISO 6346 (check digit ${isoCheck.providedCheckDigit})`,
                                `Hợp lệ ISO 6346 (chữ số kiểm tra ${isoCheck.providedCheckDigit})`
                              )
                            : t(
                                isoCheck.errorEn || 'Invalid container number',
                                isoCheck.errorVi || 'Mã container không hợp lệ'
                              )}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {!isoCheck.valid &&
                          isoCheck.expectedCheckDigit !== null &&
                          isoCheck.normalized.length >= 10 && (
                            <button
                              type="button"
                              onClick={() =>
                                setContainerInput(
                                  `${isoCheck.normalized.slice(0, 10)}${isoCheck.expectedCheckDigit}`
                                )
                              }
                              className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] cursor-pointer"
                            >
                              {t('Auto-fix', 'Sửa tự động')}
                            </button>
                          )}
                        {isoCheck.steps && isoCheck.steps.length === 10 && (
                          <button
                            type="button"
                            onClick={() => setShowIsoMath((v) => !v)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium underline cursor-pointer"
                          >
                            {showIsoMath
                              ? t('Hide math', 'Ẩn cách tính')
                              : t('Show math', 'Xem cách tính')}
                            {showIsoMath ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {showIsoMath && isoCheck.steps && isoCheck.steps.length === 10 && (
                      <div className="overflow-x-auto pt-1">
                        <table className="w-full text-[11px] font-mono bg-white rounded border border-slate-200 border-collapse">
                          <thead>
                            <tr className="bg-slate-100 text-slate-600">
                              <th className="py-1 px-2 text-left">Pos</th>
                              {isoCheck.steps.map((st) => (
                                <th key={st.position} className="py-1 px-1.5 text-center">
                                  #{st.position}
                                </th>
                              ))}
                              <th className="py-1 px-2 text-center">#11</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            <tr>
                              <td className="py-1 px-2 font-sans text-slate-500">Char</td>
                              {isoCheck.steps.map((st) => (
                                <td key={st.position} className="py-1 px-1.5 text-center font-bold">
                                  {st.char}
                                </td>
                              ))}
                              <td className="py-1 px-2 text-center font-bold text-sky-700">
                                {isoCheck.providedCheckDigit ?? '?'}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-1 px-2 font-sans text-slate-500">Val×2ⁱ</td>
                              {isoCheck.steps.map((st) => (
                                <td key={st.position} className="py-1 px-1.5 text-center text-slate-600">
                                  {st.numericValue}×{st.weight}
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

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowInvalidServerTest}
                        onChange={(e) => setAllowInvalidServerTest(e.target.checked)}
                        className="accent-sky-600"
                      />
                      <span>
                        {t('Allow testing server-side rejection (HTTP 400)', 'Cho phép gửi mã sai để thử API chặn HTTP 400')}
                      </span>
                    </label>
                    <button
                      type="submit"
                      disabled={submitting || (!isoCheck.valid && !allowInvalidServerTest)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t('Issue e-D/O', 'Phát hành e-D/O')}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Collapsible UN/EDIFACT Translator */}
              <CollapsibleSection
                title={t('UN/EDIFACT Translator (COPRAR / BAPLIE)', 'Bộ Dịch UN/EDIFACT (COPRAR / BAPLIE)')}
                subtitle={t('Convert raw carrier EDIFACT messages into canonical JSON with ISO 6346 checks.', 'Chuyển đổi bản tin EDIFACT hãng tàu sang JSON chuẩn kèm kiểm tra ISO 6346.')}
                badge="Layer 3"
              >
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_EDIFACT_MESSAGES.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => {
                          setEdifactRaw(sample.raw);
                          setEdifactResult(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                      >
                        {t(sample.labelEn, sample.labelVi)}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <textarea
                        rows={7}
                        value={edifactRaw}
                        onChange={(e) => setEdifactRaw(e.target.value)}
                        className="w-full rounded-lg bg-slate-900 text-emerald-300 font-mono text-xs p-3 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleParseEdifact}
                        disabled={parsingEdifact}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                        <span>{t('Parse to Canonical JSON', 'Biên dịch sang JSON chuẩn')}</span>
                      </button>
                    </div>

                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2 max-h-64 overflow-y-auto text-xs">
                      {!edifactResult ? (
                        <div className="text-slate-400 py-8 text-center">
                          {t('Click "Parse" to inspect containers & JSON.', 'Bấm nút bên trái để xem kết quả phân tích.')}
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between font-semibold">
                            <span>
                              {edifactResult.messageType} · {edifactResult.vesselName}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                edifactResult.valid
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {edifactResult.valid ? 'VALID' : 'ISO ERROR'}
                            </span>
                          </div>
                          {edifactResult.containers.map((ec) => (
                            <div
                              key={ec.containerNo}
                              className="bg-white rounded border border-slate-200 p-2 flex items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-mono font-bold">{ec.containerNo}</span>{' '}
                                <span className="text-slate-500">({ec.sizeType})</span>
                                {!ec.isoValid && (
                                  <div className="text-rose-600 text-[11px]">
                                    {t(`Expected digit ${ec.expectedCheckDigit}`, `Chữ số đúng: ${ec.expectedCheckDigit}`)}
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
                                  className="px-2 py-1 rounded bg-sky-50 text-sky-700 font-medium text-[11px] cursor-pointer"
                                >
                                  {t('Use in form', 'Nạp vào form')}
                                </button>
                              )}
                            </div>
                          ))}
                          <pre className="bg-slate-900 text-sky-200 p-2 rounded text-[10px] overflow-x-auto">
                            {JSON.stringify(edifactResult.canonicalJson, null, 2)}
                          </pre>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </CollapsibleSection>
            </div>
          )}

          {/* ROLE 2: FORWARDER */}
          {activeRole === 'FORWARDER' && selectedContainer && (
            <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('Pay Terminal Fees & Delegate to Trucker', 'Nộp Phí Điện tử & Ủy quyền Nhà xe')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t(
                    'All shipment details are inherited from the shipping line (0 re-keying).',
                    'Dữ liệu lô hàng được kế thừa tự động từ hãng tàu (không cần nhập lại).'
                  )}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="flex items-center gap-1.5 text-slate-900">
                      <CreditCard className="w-4 h-4 text-emerald-600" />
                      {t('Online Payment', 'Thanh toán Online')}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] ${
                        selectedContainer.paymentStatus === 'PAID'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {selectedContainer.paymentStatus}
                    </span>
                  </div>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-lg px-3 py-2 text-xs border border-slate-200 bg-white"
                  >
                    <option value="NAPAS 24/7 Instant API">NAPAS 24/7 Instant API</option>
                    <option value="VietQR Enterprise">VietQR Enterprise</option>
                    <option value="SNP ePort Wallet">SNP ePort Wallet</option>
                  </select>
                  <button
                    type="button"
                    onClick={handlePayFees}
                    disabled={submitting}
                    className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    {selectedContainer.paymentStatus === 'PAID'
                      ? t('Re-verify Receipt', 'Xác nhận lại Biên lai')
                      : t('Confirm Payment', 'Xác nhận Thanh toán')}
                  </button>
                </div>

                <form
                  onSubmit={handleDelegateTrucker}
                  className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <UserCheck className="w-4 h-4 text-sky-600" />
                    <span>{t('Delegate to Trucker (RBAC)', 'Ủy quyền Nhà xe (RBAC)')}</span>
                  </div>
                  <div className="space-y-2">
                    <select
                      value={delegateTruckerId}
                      onChange={(e) => setDelegateTruckerId(e.target.value)}
                      className="w-full rounded-lg px-3 py-2 text-xs border border-slate-200 bg-white"
                    >
                      {truckerTenants.map((trk) => (
                        <option key={trk.id} value={trk.id}>
                          {trk.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={delegatePlate}
                      onChange={(e) => setDelegatePlate(e.target.value.toUpperCase())}
                      placeholder="51C-889.24"
                      className="w-full rounded-lg px-3 py-2 text-xs font-mono border border-slate-200 bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    {t('Grant Access', 'Cấp quyền Nhận hàng')}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ROLE 3: CUSTOMS */}
          {activeRole === 'CUSTOMS' && selectedContainer && (
            <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('VASSCM Customs Clearance Update', 'Cập nhật Thông quan Hải quan VASSCM')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t(
                    'Status changes notify the trucker immediately and unlock/block the QR pass.',
                    'Mọi thay đổi được đẩy ngay cho nhà xe và mở hoặc khóa cấp mã QR qua cổng.'
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t('VNACCS Declaration No.', 'Số tờ khai VNACCS')}
                  </label>
                  <input
                    type="text"
                    value={declarationInput}
                    onChange={(e) => setDeclarationInput(e.target.value)}
                    className="w-full rounded-lg px-3 py-2 font-mono text-xs border border-slate-200"
                  />
                </div>
                <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 mt-4">
                  {t('Current:', 'Hiện tại:')}{' '}
                  <strong className="font-mono text-slate-900">
                    {selectedContainer.customsStatus}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleCustomsUpdate('CLEAR')}
                  className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 text-left transition cursor-pointer"
                >
                  <div className="text-xs font-bold text-emerald-900 flex items-center justify-between">
                    <span>CLEAR</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="text-xs text-emerald-800 mt-1">
                    {t('Release cargo for QR pass', 'Thông quan & mở khóa QR')}
                  </p>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleCustomsUpdate('HOLD')}
                  className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100/70 text-left transition cursor-pointer"
                >
                  <div className="text-xs font-bold text-rose-900 flex items-center justify-between">
                    <span>HOLD</span>
                    <XCircle className="w-4 h-4 text-rose-600" />
                  </div>
                  <p className="text-xs text-rose-800 mt-1">
                    {t('Block QR & alert trucker', 'Khóa QR & báo nhà xe')}
                  </p>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleCustomsUpdate('INSPECTION')}
                  className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 text-left transition cursor-pointer"
                >
                  <div className="text-xs font-bold text-amber-900 flex items-center justify-between">
                    <span>INSPECTION</span>
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                  </div>
                  <p className="text-xs text-amber-800 mt-1">
                    {t('Physical check required', 'Kiểm hóa thực tế')}
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* ROLE 4: TRUCKER */}
          {activeRole === 'TRUCKER' && selectedContainer && (
            <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {t('Trucker Dispatch Readiness', 'Kiểm tra Sẵn sàng Điều xe')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t('Verify pre-validation before dispatching to Cat Lai.', 'Kiểm tra đủ 3 điều kiện trước khi cho xe xuất bến.')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate?.('tas', selectedContainer.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <span>{t('Book 60-Min Slot', 'Đặt Slot 60 Phút')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                  <div className="text-slate-500">{t('Tractor Plate', 'Biển số xe')}</div>
                  <div className="font-mono text-sm font-bold text-slate-900 mt-1">
                    {selectedContainer.truckPlate || t('Unassigned', 'Chưa gán')}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                  <div className="text-slate-500">{t('3-Condition Lock', 'Khóa 3 điều kiện')}</div>
                  <div
                    className={`font-semibold text-sm mt-1 ${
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
                      ? t('Ready for QR', 'Đủ ĐK cấp QR')
                      : t('Incomplete', 'Chưa đủ ĐK')}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                  <div className="text-slate-500">{t('Slot Window', 'Khung giờ hẹn')}</div>
                  <div className="font-mono text-sm font-bold text-sky-700 mt-1">
                    {selectedContainer.bookedSlotLabel || t('Not booked', 'Chưa đặt')}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ROLE 5: TERMINAL */}
          {activeRole === 'TERMINAL' && (
            <div className="rounded-xl bg-white border border-slate-200/90 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  {t('SNP Terminal (TOPX) Pre-Marshalling & e-EIR', 'Điều hành Bãi SNP (TOPX) & Hồ sơ e-EIR')}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t('Confirmed slots feed T−4h ETAs to stage containers in advance.', 'Các slot xác nhận đẩy ETA trước 4 giờ giúp cẩu RTG đảo bãi sẵn.')}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="py-2.5 px-4 font-semibold">{t('Container', 'Container')}</th>
                      <th className="py-2.5 px-3 font-semibold">{t('Yard', 'Bãi')}</th>
                      <th className="py-2.5 px-3 font-semibold">{t('Booked Slot', 'Khung giờ')}</th>
                      <th className="py-2.5 px-3 font-semibold">{t('Staging', 'Đảo bãi')}</th>
                      <th className="py-2.5 px-4 font-semibold">e-EIR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(stateData?.containers ?? []).map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">{c.containerNo}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{c.yardBlock}</td>
                        <td className="py-2.5 px-3 font-mono text-sky-700">{c.bookedSlotLabel || '—'}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                              c.preMarshalled
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {c.preMarshalled ? 'Staged' : 'Waiting'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-emerald-700">{c.eirNo || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Collapsible Live Webhook Stream */}
          <CollapsibleSection
            title={t('Live Webhook Event Stream', 'Luồng Sự kiện Webhook Trực tiếp')}
            subtitle={
              webhooks[0]
                ? `${t('Latest:', 'Mới nhất:')} ${webhooks[0].eventType} ${webhooks[0].containerNo ?? ''} (${webhooks[0].latencyMs}ms)`
                : t('Asynchronous push events delivered via Cloudflare Queues.', 'Sự kiện đẩy tức thời qua Cloudflare Queues.')
            }
            badge={`${webhooks.length}`}
          >
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto pt-1">
              {webhooks.length === 0 ? (
                <div className="py-4 text-xs text-slate-400 text-center">
                  {t('No events yet.', 'Chưa có sự kiện nào.')}
                </div>
              ) : (
                webhooks.slice(0, 10).map((wh) => (
                  <div
                    key={wh.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Radio className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="font-mono font-semibold text-sky-700">
                        {wh.eventType}
                      </span>
                      {wh.containerNo && (
                        <span className="font-mono text-slate-900">{wh.containerNo}</span>
                      )}
                      <span className="text-slate-500">
                        {wh.sourceActor} →{' '}
                        {Array.isArray(wh.targetActors)
                          ? wh.targetActors.join(', ')
                          : String(wh.targetActors)}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">
                      {wh.latencyMs}ms
                    </span>
                  </div>
                ))
              )}
            </div>
          </CollapsibleSection>
        </div>
      </div>
    </div>
  );
};

export default PcsPortalPage;
