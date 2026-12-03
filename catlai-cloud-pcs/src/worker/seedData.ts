import { validateContainerNumber } from '../shared/iso6346';
import type { CloudLayerInfo, Tenant } from '../shared/types';

function makeIso6346(prefix4: string, serial6: string): string {
  const probe = validateContainerNumber(`${prefix4}${serial6}`);
  const check = probe.expectedCheckDigit ?? 0;
  return `${prefix4}${serial6}${check}`;
}

// Guaranteed 100% authentic ISO 6346 container numbers for Tan Cang - Cat Lai
export const SEED_CONTAINER_NOS = {
  MAERSK_CONFIRMED: makeIso6346('MAEU', '840215'), // Ready to scan QR at Gate C (cached in 4h Edge Cache)
  ONE_READY_TO_BOOK: makeIso6346('ONEU', '519304'), // All 3 conditions passed -> 1-click book QR (153/h quota)
  CMACGM_SOFT_HOLD: makeIso6346('CMAU', '730492'), // Missing Customs & Payment -> on T-4h SOFT_HOLD
  MSC_FRESH_INGEST: 'MSCU1234566', // Newly ingested at Stage 1 (T-48h)
  TCNU_CLOSED_EIR: makeIso6346('TCNU', '608241'), // Completed Gate C e-EIR
  HAPAG_CUSTOMS_INSPECT: makeIso6346('HLCU', '904512'), // VASSCM Inspection hold
} as const;

/**
 * Reference Terminal Systems & Stakeholders (Final Report Section 1.1 & Table 19):
 * - TOPX TOS since 2008 (Saigon Newport Corporation, n.d.), ePort portal since 2012 (Hoàng Liêm & Quang Quý, 2025),
 *   TOPOVN since 2015, VASSCM customs link since 2018 (Viet Nam News, 2018), e-DO from 2019–2020,
 *   Gate C Autogate OCR since May 2024.
 */
export const SEED_TENANTS: Tenant[] = [
  {
    id: 'tenant-snp',
    name: 'Tan Cang – Cat Lai Terminal (SNP: TOPX 2008 / ePort 2012 / TOPOVN 2015 / Autogate 2024)',
    role: 'TERMINAL',
    code: 'SNP-CATLAI',
    channelType: 'Private Link mTLS: TOS Adaptor + ePort SSO + Gate 4h Edge Cache',
    active: true,
  },
  {
    id: 'tenant-maersk',
    name: 'Maersk Vietnam Shipping Agency',
    role: 'SHIPPING_LINE',
    code: 'MAEU',
    channelType: 'UN/EDIFACT COPRAR + REST API (Mapped Once)',
    active: true,
  },
  {
    id: 'tenant-one',
    name: 'Ocean Network Express (ONE) Vietnam',
    role: 'SHIPPING_LINE',
    code: 'ONEU',
    channelType: 'DCSA / REST API + Shared e-D/O (2019–2020)',
    active: true,
  },
  {
    id: 'tenant-cmacgm',
    name: 'CMA CGM Vietnam Shipping Line',
    role: 'SHIPPING_LINE',
    code: 'CMAU',
    channelType: 'UN/EDIFACT BAPLIE / COPRAR / CODECO',
    active: true,
  },
  {
    id: 'tenant-vietfracht',
    name: 'Vietfracht Logistics & Forwarding JSC',
    role: 'FORWARDER',
    code: 'VFR-FWD',
    channelType: 'Cloud PCS Web Portal / ERP API + Bank Payment Callback',
    active: true,
  },
  {
    id: 'tenant-tancang-truck',
    name: 'Tan Cang Overland Trucking Fleet (SME — 0 Booking Fee)',
    role: 'TRUCKER',
    code: 'TCT-TRK',
    channelType: 'Mobile App / Web TAS (153/h Quota) + Signed QR Gate Pass',
    active: true,
  },
  {
    id: 'tenant-customs',
    name: 'Cat Lai Customs Sub-Department (VNACCS / VASSCM since 2018)',
    role: 'CUSTOMS',
    code: 'VNACCS-CL',
    channelType: 'Read-Only VASSCM Clearance Status Subscription (Declaration stays in VNACCS)',
    active: true,
  },
];

export interface SeedContainerRow {
  id: string;
  tenant_id: string;
  container_no: string;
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
  customs_status: 'CLEAR' | 'HOLD' | 'INSPECTION';
  declaration_no: string | null;
  payment_status: 'PAID' | 'UNPAID';
  payment_method: string | null;
  tas_status:
    | 'UNBOOKED'
    | 'SOFT_HOLD'
    | 'CONFIRMED'
    | 'EXPIRED'
    | 'GATE_OUT_CLOSED';
  booked_date: string | null;
  booked_slot: number | null;
  booked_slot_label: string | null;
  dual_export_container_no: string | null;
  pre_marshalled: number;
  eir_no: string | null;
  edifact_source: string | null;
}

export function buildSeedContainers(demoDate: string): SeedContainerRow[] {
  return [
    {
      id: 'cnt-maeu-01',
      tenant_id: 'tenant-maersk',
      container_no: SEED_CONTAINER_NOS.MAERSK_CONFIRMED,
      bl_no: 'MAEU26904182',
      vessel_name: 'MAERSK SAIGON',
      voyage_no: '648S',
      shipping_line: 'Maersk Line',
      forwarder_tenant: 'tenant-vietfracht',
      trucker_tenant: 'tenant-tancang-truck',
      truck_plate: '51C-889.24',
      size_type: '40HC',
      yard_block: 'B04-RTG02',
      edo_number: 'EDO-MAEU-904182',
      edo_valid: 1,
      edo_expiry: `${demoDate}T23:59:00Z`,
      customs_status: 'CLEAR',
      declaration_no: '106284910220',
      payment_status: 'PAID',
      payment_method: 'Bank Payment API Callback (Vietcombank / NAPAS)',
      tas_status: 'CONFIRMED',
      booked_date: demoDate,
      booked_slot: 1,
      booked_slot_label: '07:00–08:00',
      dual_export_container_no: makeIso6346('MAEU', '331098'),
      pre_marshalled: 1,
      eir_no: null,
      edifact_source: 'COPRAR D.95B',
    },
    {
      id: 'cnt-oneu-02',
      tenant_id: 'tenant-one',
      container_no: SEED_CONTAINER_NOS.ONE_READY_TO_BOOK,
      bl_no: 'ONEYSGN049281',
      vessel_name: 'ONE HARBOUR',
      voyage_no: '612E',
      shipping_line: 'ONE (Ocean Network Express)',
      forwarder_tenant: 'tenant-vietfracht',
      trucker_tenant: 'tenant-tancang-truck',
      truck_plate: '51D-412.68',
      size_type: '40HC',
      yard_block: 'A06-RTG01',
      edo_number: 'EDO-ONEU-049281',
      edo_valid: 1,
      edo_expiry: `${demoDate}T23:59:00Z`,
      customs_status: 'CLEAR',
      declaration_no: '106284955180',
      payment_status: 'PAID',
      payment_method: 'Vietcombank Payment API Callback',
      tas_status: 'UNBOOKED',
      booked_date: null,
      booked_slot: null,
      booked_slot_label: null,
      dual_export_container_no: null,
      pre_marshalled: 0,
      eir_no: null,
      edifact_source: 'BAPLIE D.95B',
    },
    {
      id: 'cnt-cmau-03',
      tenant_id: 'tenant-cmacgm',
      container_no: SEED_CONTAINER_NOS.CMACGM_SOFT_HOLD,
      bl_no: 'CMDUVNSGN7731',
      vessel_name: 'CMA CGM MEKONG',
      voyage_no: '088W',
      shipping_line: 'CMA CGM',
      forwarder_tenant: 'tenant-vietfracht',
      trucker_tenant: 'tenant-tancang-truck',
      truck_plate: '50H-239.15',
      size_type: '20GP',
      yard_block: 'C02-RTG04',
      edo_number: 'EDO-CMAU-773109',
      edo_valid: 1,
      edo_expiry: `${demoDate}T23:59:00Z`,
      customs_status: 'HOLD',
      declaration_no: '106284988012',
      payment_status: 'UNPAID',
      payment_method: null,
      tas_status: 'SOFT_HOLD',
      booked_date: demoDate,
      booked_slot: 3,
      booked_slot_label: '09:00–10:00',
      dual_export_container_no: null,
      pre_marshalled: 0,
      eir_no: null,
      edifact_source: 'COPRAR D.95B',
    },
    {
      id: 'cnt-mscu-04',
      tenant_id: 'tenant-maersk',
      container_no: SEED_CONTAINER_NOS.MSC_FRESH_INGEST,
      bl_no: 'MEDU77412095',
      vessel_name: 'MSC CAT LAI EXPRESS',
      voyage_no: '419A',
      shipping_line: 'MSC Mediterranean Shipping',
      forwarder_tenant: 'tenant-vietfracht',
      trucker_tenant: null,
      truck_plate: null,
      size_type: '40GP',
      yard_block: 'A02-RTG03',
      edo_number: 'EDO-MSCU-741209',
      edo_valid: 1,
      edo_expiry: `${demoDate}T23:59:00Z`,
      customs_status: 'HOLD',
      declaration_no: null,
      payment_status: 'UNPAID',
      payment_method: null,
      tas_status: 'UNBOOKED',
      booked_date: null,
      booked_slot: null,
      booked_slot_label: null,
      dual_export_container_no: null,
      pre_marshalled: 0,
      eir_no: null,
      edifact_source: 'REST JSON API',
    },
    {
      id: 'cnt-hlcu-05',
      tenant_id: 'tenant-one',
      container_no: SEED_CONTAINER_NOS.HAPAG_CUSTOMS_INSPECT,
      bl_no: 'HLCUSGN260914',
      vessel_name: 'SAIGON BRIDGE',
      voyage_no: '215N',
      shipping_line: 'Hapag-Lloyd',
      forwarder_tenant: 'tenant-vietfracht',
      trucker_tenant: 'tenant-tancang-truck',
      truck_plate: '51C-604.91',
      size_type: '40RH (Reefer)',
      yard_block: 'R01-REEFER',
      edo_number: 'EDO-HLCU-260914',
      edo_valid: 1,
      edo_expiry: `${demoDate}T23:59:00Z`,
      customs_status: 'INSPECTION',
      declaration_no: '106285001940',
      payment_status: 'PAID',
      payment_method: 'Bank Payment API Callback',
      tas_status: 'UNBOOKED',
      booked_date: null,
      booked_slot: null,
      booked_slot_label: null,
      dual_export_container_no: null,
      pre_marshalled: 0,
      eir_no: null,
      edifact_source: 'COPRAR D.95B',
    },
    {
      id: 'cnt-tcnu-06',
      tenant_id: 'tenant-cmacgm',
      container_no: SEED_CONTAINER_NOS.TCNU_CLOSED_EIR,
      bl_no: 'CMDUVNSGN9102',
      vessel_name: 'SITC HOCHIMINH',
      voyage_no: '904S',
      shipping_line: 'SITC Container Lines',
      forwarder_tenant: 'tenant-vietfracht',
      trucker_tenant: 'tenant-tancang-truck',
      truck_plate: '51C-512.08',
      size_type: '40HC',
      yard_block: 'B01-RTG01',
      edo_number: 'EDO-SITC-910244',
      edo_valid: 1,
      edo_expiry: `${demoDate}T23:59:00Z`,
      customs_status: 'CLEAR',
      declaration_no: '106284800112',
      payment_status: 'PAID',
      payment_method: 'ePort SSO Wallet Instant',
      tas_status: 'GATE_OUT_CLOSED',
      booked_date: demoDate,
      booked_slot: 0,
      booked_slot_label: '06:00–07:00',
      dual_export_container_no: null,
      pre_marshalled: 1,
      eir_no: 'EIR-CL-261202-001',
      edifact_source: 'CODECO D.95B',
    },
  ];
}

/**
 * Official Final Report Section 3.1 (Figure 3, Table 14, Table 15):
 * 5-Layer Community-Cloud SaaS hosted in Viet Nam (Zone A active + Zone B active + Second-Location DR warm standby)
 * linked via Private Link / mTLS to on-premise Tan Cang – Cat Lai (TOPX/TOPOVN, ePort/e-DO SSO, Gate C OCR + 4h Edge Cache).
 */
export const CLOUD_ARCHITECTURE_LAYERS: CloudLayerInfo[] = [
  {
    layer: 1,
    nameEn: '1. Access Layer — API Gateway, WAF, Web & Mobile Back End',
    nameVi: '1. Tầng Truy cập (Access) — Cổng API, Tường lửa WAF, Web & Mobile',
    cloudflareServices: [
      'Cloudflare WAF + Rate Limiting',
      'Workers Static Assets (React 19 SPA)',
      'EDIFACT & REST Endpoints',
    ],
    pcsComponentsEn:
      'API gateway + WAF, rate limits, free Vietnamese web portal for SMEs, trucker mobile back end, UN/EDIFACT endpoint (1 connection per party, Eq. 1)',
    pcsComponentsVi:
      'Cổng API + tường lửa WAF, giới hạn tốc độ, cổng web tiếng Việt miễn phí cho doanh nghiệp nhỏ, back-end ứng dụng tài xế, điểm cuối UN/EDIFACT (K = n)',
    slaTarget: 'Gate API RTO ≤ 5 min | RPO ≈ 0',
    rtoRpoStrategyEn:
      'Active/active across Zone A & Zone B in Viet Nam + 4-hour local Gate Edge Cache at Gate C (keeps lanes running even if cloud region fails, per Oct 19–20, 2025 AWS outage lesson — AWS, 2025)',
    rtoRpoStrategyVi:
      'Active/Active trên Zone A & Zone B tại Việt Nam + Bộ đệm Biên 4 giờ tại Cổng C (cổng vẫn quét QR ngoại tuyến khi mất mạng vùng, rút kinh nghiệm sự cố AWS 19–20/10/2025 — AWS, 2025)',
    painPointsSolved: ['P1', 'P3'],
  },
  {
    layer: 2,
    nameEn: '2. Identity and Consent — OAuth 2.0 / OIDC SSO, Tenant RBAC & Delegation',
    nameVi: '2. Tầng Định danh & Đồng thuận — Đăng nhập SSO, RBAC Đa thuê bao & Ủy quyền',
    cloudflareServices: [
      'OAuth 2.0 / OIDC + ePort (2012) SSO',
      'Tenant-Scoped Object Authorization',
      'Web Crypto HMAC-SHA256 Signatures',
    ],
    pcsComponentsEn:
      'Single sign-on migrating ePort (since 2012) & e-DO (2019–2020), role-based access per tenant_id, forwarder-to-trucker consent delegation, immutable audit log (data owner = sender, PDP Law 91/2025/QH15)',
    pcsComponentsVi:
      'Đăng nhập một lần (SSO) tích hợp ePort (từ 2012) & e-DO (2019–2020), kiểm soát theo tenant_id (OWASP API Top 10), ủy quyền chuyến cho nhà xe, nhật ký kiểm toán (người gửi sở hữu dữ liệu, Luật 91/2025/QH15)',
    slaTarget: 'Zero Cross-Tenant Leakage | mTLS',
    rtoRpoStrategyEn:
      'Gate C face images stay at the terminal edge and are never sent to the cloud PCS (Table 34); mutual TLS protects hybrid private link to SNP premises',
    rtoRpoStrategyVi:
      'Ảnh khuôn mặt Autogate xử lý tại biên Cổng C, tuyệt đối không tải lên Cloud PCS (Bảng 34); kết nối riêng mTLS về hạ tầng nội bộ Tân Cảng',
    painPointsSolved: ['P2'],
  },
  {
    layer: 3,
    nameEn: '3. Integration Layer — EDIFACT ↔ JSON Translator, Event Bus & Webhooks',
    nameVi: '3. Tầng Tích hợp — Bộ dịch EDIFACT ↔ JSON, Bus Sự kiện & Đẩy Webhook',
    cloudflareServices: [
      'Hono API Router on Workers',
      'Cloudflare Queues (Event Bus & Webhook Push)',
      'ISO 6346 Check-Digit Gatekeeper',
    ],
    pcsComponentsEn:
      'UN/EDIFACT (COPRAR/BAPLIE/CODECO) ↔ JSON translator, REST APIs, ISO 6346 check at source, push webhooks within seconds (polling only as fallback; removes Defect D2)',
    pcsComponentsVi:
      'Bộ dịch UN/EDIFACT ↔ JSON chuẩn, REST API, kiểm tra chữ số ISO 6346 ngay từ gốc, đẩy sự kiện Webhook trong vài giây (xóa bỏ độ trễ gửi theo lô D2)',
    slaTarget: 'Tracking RTO ≤ 4 h | RPO ≤ 15 min',
    rtoRpoStrategyEn:
      'Pilot-light event bus with durable queue replay across 8 existing interfaces (Table 19: Lines, Forwarders, VASSCM 2018, Banks Payment API, Truckers, TOPX/TOPOVN, ePort, Autogate)',
    rtoRpoStrategyVi:
      'Kiến trúc Pilot-light phát lại sự kiện hàng đợi qua 8 điểm tích hợp hiện hữu (Bảng 19: Hãng tàu, Forwarder, VASSCM 2018, API Ngân hàng, Nhà xe, TOPX/TOPOVN, ePort, Autogate)',
    painPointsSolved: ['P1', 'P2'],
  },
  {
    layer: 4,
    nameEn: '4. Community Services — PCS Core + Supporting TAS Module (153/h Quota)',
    nameVi: '4. Dịch vụ Cộng đồng — Lõi PCS + Mô-đun Đặt lịch TAS bổ trợ (153 xe/giờ)',
    cloudflareServices: [
      'Cloud PCS Workflow Engine',
      'Durable Objects (SlotCoordinatorDO + T−4h Alarms)',
      'TOS Pre-Marshalling & Edge Pass Feed',
    ],
    pcsComponentsEn:
      'PCS services (e-D/O release, bank payment callback matching, VASSCM status, 3-condition pre-validation lock φ=90%, e-EIR, KPI dashboard) + TAS module (qt = ⌊0.85·180⌋ = 153/h, Eq. 6 nearest free slot, 0 trucker booking fee)',
    pcsComponentsVi:
      'Dịch vụ PCS (e-D/O, khớp thanh toán ngân hàng, trạng thái VASSCM, khóa tiền kiểm 3 điều kiện φ=90%, e-EIR) + Mô-đun TAS (hạn ngạch qt = 153 xe/giờ ở μ = 180/h, gợi ý slot gần nhất PT 6, miễn phí đặt lịch cho nhà xe)',
    slaTarget: 'Booking & e-D/O RTO ≤ 1 h | RPO ≤ 5 min',
    rtoRpoStrategyEn:
      'Warm standby in a second location (DR site) + autoscaling on booking backlog before popular slots; pushes booked slots & ETAs to TOPX/TOPOVN and valid passes to Gate Edge Cache every few minutes',
    rtoRpoStrategyVi:
      'Dự phòng nóng (Warm standby) tại địa điểm thứ hai (DR site) + tự động co giãn theo hàng đợi đặt chỗ; đẩy danh sách slot & ETA sang TOPX/TOPOVN và đồng bộ danh sách QR hợp lệ xuống Bộ đệm Cổng',
    painPointsSolved: ['P1', 'P2', 'P3', 'P4'],
  },
  {
    layer: 5,
    nameEn: '5. Data Layer — In-Country Multi-Tenant Store, Separate PII Keys & DR Backups',
    nameVi: '5. Tầng Dữ liệu — Lưu trữ Đa thuê bao trong nước, Khóa PII riêng & Sao lưu DR',
    cloudflareServices: [
      'Cloudflare D1 (Multi-Tenant SQL + Time Travel)',
      'Cloudflare R2 (Encrypted e-EIR Archive)',
      'Workers Observability (Logs & Traces)',
    ],
    pcsComponentsEn:
      'Shared database with tenant_id on every record, separate encryption keys for personal data, event store, versioned immutable backups, standard UN/EDIFACT & DCSA export (exit plan against lock-in)',
    pcsComponentsVi:
      'CSDL dùng chung gắn tenant_id trên mọi bản ghi, khóa mã hóa riêng cho dữ liệu cá nhân, kho sự kiện, bản sao lưu bất biến đa phiên bản (chống mã độc tống tiền), xuất chuẩn mở chống phụ thuộc nhà cung cấp',
    slaTarget: 'Invoicing & KPI RTO ≤ 24 h | RPO ≤ 24 h',
    rtoRpoStrategyEn:
      'Primary data hosted in Viet Nam (AWS Hanoi Local Zone, June 2026; Cybersecurity Law 116/2025/QH15 Art. 38(1) — ≥ 15% security share for SOEs like SNP, prudent benchmark otherwise); backup & restore for billing and KPI reports',
    rtoRpoStrategyVi:
      'Dữ liệu gốc lưu trữ tại Việt Nam (AWS Hanoi Local Zone 06/2026; Luật An ninh mạng 116/2025/QH15 Điều 38(1) — ≥ 15% vốn an ninh cho DNNN như SNP, giữ làm chuẩn thận trọng nếu tư nhân đầu tư); sao lưu & khôi phục cho đối soát phí và báo cáo KPI',
    painPointsSolved: ['P1', 'P2', 'P3', 'P4'],
  },
];
