import React, { useState, useMemo } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  KeyRound,
  Network,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useLanguage } from '../i18n/LanguageContext';
import { computeChannelCounts } from '../../shared/queueModel';
import type { PageId } from '../components/Layout';
import {
  PageHeader,
  SubTabs,
  KpiStatCard,
  CollapsibleSection,
} from '../components/UiPrimitives';

interface OverviewPageProps {
  onNavigate?: (tab: PageId, containerId?: string) => void;
}

type OverviewTab = 'solution' | 'architecture' | 'network' | 'updates';

const STAKEHOLDERS = [
  {
    id: 'terminal',
    actorEn: 'Terminal Operator (SNP – Cat Lai)',
    actorVi: 'Cảng Tân Cảng – Cát Lái (SNP)',
    asIsEn: 'TOPX (2008), ePort (2012), TOPOVN (2015), e-DO (2019–20), Gate OCR (2024)',
    asIsVi: 'TOPX (2008), ePort (2012), TOPOVN (2015), e-DO (2019–20), OCR Cổng C (2024)',
    painEn: 'Cannot smooth truck surges or plan RTG crane moves ahead of arrival',
    painVi: 'Không điều tiết được giờ xe đến và phải đảo bãi bị động',
    gainEn: 'Keeps TOS on-site; gets booked ETAs + 4h Gate Edge Cache (3.0 → 2.0 min)',
    gainVi: 'Giữ nguyên TOS tại cảng; nhận ETA đặt lịch + bộ đệm cổng 4h (3,0 → 2,0 phút)',
  },
  {
    id: 'line',
    actorEn: 'Shipping Line / Agent',
    actorVi: 'Hãng tàu / Đại lý',
    asIsEn: '1-to-1 BAPLIE/COPRAR EDI; manual payment email check for D/O',
    asIsVi: 'EDI song phương từng cặp; kiểm tra ủy nhiệm chi thủ công qua email',
    painEn: 'High EDI maintenance cost; slow manual D/O release',
    painVi: 'Tốn chi phí duy trì EDI 1:1; giải phóng D/O chậm',
    gainEn: 'Connects once via API/EDIFACT; bank callback auto-releases e-D/O',
    gainVi: 'Kết nối 1 lần qua API/EDIFACT; callback ngân hàng tự động mở e-D/O',
  },
  {
    id: 'forwarder',
    actorEn: 'Forwarder / Customs Broker',
    actorVi: 'Giao nhận (Forwarder)',
    asIsEn: 'ERP/Excel, VNACCS, separate terminal ePort logins',
    asIsVi: 'ERP/Excel, VNACCS, nhiều tài khoản ePort riêng lẻ',
    painEn: 'Re-keys the same B/L & container data 4 times across systems',
    painVi: 'Phải gõ tay lặp lại dữ liệu vận đơn 4 lần qua các hệ thống',
    gainEn: 'Inherits manifest automatically (ne: 4 → 1.3), pays online & delegates job',
    gainVi: 'Tự động kế thừa dữ liệu (ne: 4 → 1,3), thanh toán online & ủy quyền nhà xe',
  },
  {
    id: 'trucker',
    actorEn: 'Trucking Company / Driver',
    actorVi: 'Nhà xe / Tài xế',
    asIsEn: 'Phone, Zalo, paper D/O & EIR; no appointment slots',
    asIsVi: 'Điện thoại, Zalo, giấy tờ D/O & EIR; không có lịch hẹn giờ',
    painEn: 'Clusters at 09–11h & 14–16h peaks; waits 2–3 h with zero hold alerts',
    painVi: 'Dồn cục giờ cao điểm 09–11h & 14–16h; chờ 2–3 giờ, không biết hàng bị giữ',
    gainEn: 'Free Web/App slot booking (0 VND fee), QR pass, receives 84% of CBA value',
    gainVi: 'Đặt slot miễn phí (0đ), mã QR qua cổng nhanh, hưởng 84% tổng lợi ích kinh tế',
  },
  {
    id: 'customs',
    actorEn: 'Customs (VNACCS / VASSCM)',
    actorVi: 'Hải quan (VNACCS / VASSCM)',
    asIsEn: 'VNACCS declarations; VASSCM port link since 2018',
    asIsVi: 'Khai báo VNACCS; giám sát hải quan tự động VASSCM từ 2018',
    painEn: 'Clearance reaches terminal, not truckers prior to dispatch',
    painVi: 'Thông tin thông quan tới cảng nhưng nhà xe không biết trước khi chạy',
    gainEn: 'Declarations stay in VNACCS; read-only status feeds 3-condition pre-check',
    gainVi: 'Tờ khai giữ tại VNACCS; trạng thái chỉ đọc nối thẳng vào khóa tiền kiểm',
  },
];

const STAGE_STEPS = [
  {
    stage: 1,
    nameEn: 'Arrival Notice',
    nameVi: 'Thông báo hàng đến',
    asIsEn: 'PDF/email notice; forwarder re-keys B/L manually.',
    asIsVi: 'Gửi email/PDF; Forwarder gõ tay lại dữ liệu.',
    toBeEn: 'Shipping line uploads once; ISO 6346 check & auto webhook push.',
    toBeVi: 'Hãng tàu gửi 1 lần; kiểm chuẩn ISO 6346 & đẩy tự động.',
  },
  {
    stage: 2,
    nameEn: 'Payment & D/O',
    nameVi: 'Thanh toán & D/O',
    asIsEn: 'Bank slip emailed and verified manually; slow D/O release.',
    asIsVi: 'Gửi ủy nhiệm chi qua email kiểm thủ công; cấp D/O chậm.',
    toBeEn: 'Bank Payment API callback matches fees & releases e-D/O instantly.',
    toBeVi: 'Callback API Ngân hàng khớp phí & giải phóng e-D/O tức thời.',
  },
  {
    stage: 3,
    nameEn: 'Customs Pre-Check',
    nameVi: 'Hải quan & Tiền kiểm',
    asIsEn: 'Re-keyed in portals; trucker cannot see customs holds.',
    asIsVi: 'Nhập lặp nhiều cổng; nhà xe không thấy lệnh giữ hải quan.',
    toBeEn: 'VASSCM status feeds 3-condition lock (e-D/O + Customs + Fees).',
    toBeVi: 'VASSCM cập nhật khóa 3 điều kiện (e-D/O + Hải quan + Phí).',
  },
  {
    stage: 4,
    nameEn: 'Slot & Dispatch',
    nameVi: 'Đặt slot & Điều xe',
    asIsEn: 'Phone/Zalo dispatch; 42% of trucks surge in 4 peak hours.',
    asIsVi: 'Điều xe qua ĐT/Zalo; 42% lượng xe dồn vào 4 giờ cao điểm.',
    toBeEn: 'RBAC delegation + free slot booking (153/h cap) + signed QR pass.',
    toBeVi: 'Ủy quyền RBAC + đặt slot miễn phí (153 xe/giờ) + cấp mã QR.',
  },
  {
    stage: 5,
    nameEn: 'Gate-In (QR + OCR)',
    nameVi: 'Qua Cổng (QR + OCR)',
    asIsEn: '3.0 min paper check; 8% errors divert to 20-min exception lane.',
    asIsVi: 'Kiểm giấy 3,0 phút; 8% lỗi dạt sang làn ngoại lệ 20 phút.',
    toBeEn: 'QR + OCR against 4h Edge Cache in 2.0 min (180/h, 98.3% FTR).',
    toBeVi: 'Quét QR + OCR với Edge Cache 4h chỉ 2,0 phút (180 xe/h, FTR 98,3%).',
  },
  {
    stage: 6,
    nameEn: 'Yard & Gate-Out',
    nameVi: 'Bãi & Ra cổng',
    asIsEn: 'Unplanned RTG reshuffles; idling CO₂; paper EIR.',
    asIsVi: 'Cẩu đảo bãi bị động; xe nổ máy chờ; đóng EIR giấy.',
    toBeEn: 'Container staged before slot; gate-out closes digital e-EIR.',
    toBeVi: 'Đảo bãi sẵn theo giờ hẹn; ra cổng đóng e-EIR điện tử cho mọi bên.',
  },
];

const FIVE_CLOUD_LAYERS = [
  {
    layer: 1,
    nameEn: 'Access Layer',
    nameVi: 'Tầng 1 — Truy cập Đa kênh',
    tech: 'API Gateway · WAF · Web Portal · Mobile · EDIFACT',
    proto: 'Cloudflare Edge WAF + Workers Static Assets + Hono API',
    summaryEn: 'Connects every actor through the channel they can afford: EDI/API for large lines, free Vietnamese web/mobile for small firms and truckers.',
    summaryVi: 'Mỗi tác nhân kết nối theo năng lực: EDI/API cho hãng lớn, Web/App miễn phí cho doanh nghiệp nhỏ và tài xế.',
  },
  {
    layer: 2,
    nameEn: 'Identity & Consent',
    nameVi: 'Tầng 2 — Định danh & Phân quyền',
    tech: 'SSO (OAuth 2.0 / OIDC) · MFA · Tenant RBAC · Audit Log',
    proto: 'Object-level tenant_id Guard + HMAC-SHA256',
    summaryEn: 'Enforces "sender owns the data" and per-container delegation so competitors can never view another firm’s shipments.',
    summaryVi: 'Thực thi nguyên tắc "người gửi làm chủ dữ liệu" và ủy quyền theo từng container, ngăn rò rỉ dữ liệu giữa các đối thủ.',
  },
  {
    layer: 3,
    nameEn: 'Integration & Events',
    nameVi: 'Tầng 3 — Tích hợp & Sự kiện',
    tech: 'UN/EDIFACT ↔ JSON · REST API · Webhooks · ISO 6346 Check',
    proto: 'Canonical Parser + ISO 6346 Gate + Cloudflare Queues',
    summaryEn: 'Replaces n(n−1)/2 pairwise EDI links with n hub connections, catches container typos at entry, and pushes real-time alerts instead of hourly batches.',
    summaryVi: 'Thay n(n−1)/2 kênh EDI 1:1 bằng n kết nối chuẩn, chặn gõ sai mã container tại nguồn và đẩy thông báo tức thời.',
  },
  {
    layer: 4,
    nameEn: 'Community Services (PCS + TAS)',
    nameVi: 'Tầng 4 — Lõi PCS & Đặt lịch TAS',
    tech: 'e-D/O · Bank Callback · VASSCM Lock · Slot Quotas (153/h) · QR Pass',
    proto: 'PCS Services + SlotCoordinatorDO (SQLite + T−4h Alarm)',
    summaryEn: 'Couples document readiness with gate slots: QR passes unlock only when e-D/O, Customs, and Fees are cleared, sending confirmed ETAs to TOS.',
    summaryVi: 'Gắn chặt chứng từ với đặt lịch cổng: chỉ mở mã QR khi đủ e-D/O, Hải quan và Phí; đồng bộ ETA sang TOS.',
  },
  {
    layer: 5,
    nameEn: 'Multi-Tenant Data (In-Country)',
    nameVi: 'Tầng 5 — Lưu trữ Đa thuê bao Nội địa',
    tech: 'Tenant-scoped DB · Separate PII Keys · Event Store · Immutable Backups',
    proto: 'Cloudflare D1 (PITR) + Cloudflare R2 Signed e-EIR',
    summaryEn: 'Primary database hosted inside Viet Nam (e.g. AWS Hanoi Local Zone) complying with Personal Data Protection Law 91/2025 & Cybersecurity Law 116/2025.',
    summaryVi: 'CSDL chính đặt tại Việt Nam (như AWS Hanoi Local Zone), tuân thủ Luật BVDLCN 91/2025 và Luật An ninh mạng 116/2025.',
  },
];

const RECOVERY_TARGETS = [
  {
    serviceEn: 'Gate validation & QR pass list',
    serviceVi: 'Xác thực cổng & danh sách thẻ QR',
    patternEn: 'Active/active 2 zones + 4h local gate edge cache',
    patternVi: 'Active/active 2 vùng + bộ đệm biên 4h tại cổng',
    rto: '≤ 5 min',
    rpo: '≈ 0',
  },
  {
    serviceEn: 'Slot booking & e-D/O release',
    serviceVi: 'Đặt lịch TAS & phát hành e-D/O',
    patternEn: 'Warm standby in second geographic DR location',
    patternVi: 'Dự phòng ấm (Warm standby) tại địa điểm thứ hai',
    rto: '≤ 1 h',
    rpo: '≤ 5 min',
  },
  {
    serviceEn: 'Tracking & notifications',
    serviceVi: 'Theo dõi hành trình & thông báo',
    patternEn: 'Pilot light; replay queued events',
    patternVi: 'Pilot light; phát lại sự kiện từ hàng đợi',
    rto: '≤ 4 h',
    rpo: '≤ 15 min',
  },
  {
    serviceEn: 'Invoicing & KPI reports',
    serviceVi: 'Hóa đơn phí & báo cáo KPI',
    patternEn: 'Versioned immutable backups',
    patternVi: 'Sao lưu bất biến đa phiên bản',
    rto: '≤ 24 h',
    rpo: '≤ 24 h',
  },
];

const INTEGRATION_POINTS = [
  { sys: 'TOS TOPX / TOPOVN (SNP)', ifaceEn: 'Adaptor with message queue (slots/ETAs ↔ gate events)', ifaceVi: 'Adaptor qua hàng đợi tin nhắn (slot/ETA ↔ sự kiện cổng)', risk: 'R5' },
  { sys: 'ePort / e-DO (SNP)', ifaceEn: 'Single Sign-On (SSO); staged migration keeping history', ifaceVi: 'Đăng nhập một lần (SSO); chuyển đổi từng bước giữ lịch sử', risk: 'User confusion' },
  { sys: 'Gate C OCR & Booths', ifaceEn: 'QR readers + 4h offline edge cache; face images stay at edge', ifaceVi: 'Đầu đọc QR + Edge Cache 4h; ảnh khuôn mặt giữ tại biên', risk: 'R6, R7' },
  { sys: 'Shipping-Line Systems', ifaceEn: 'UN/EDIFACT or REST mapped once per line (15 lines)', ifaceVi: 'Ánh xạ UN/EDIFACT hoặc REST 1 lần mỗi hãng (15 hãng)', risk: 'R2' },
  { sys: 'Forwarder ERP / Excel', ifaceEn: 'REST API for large firms; free Vietnamese web forms for SMEs', ifaceVi: 'REST API cho DN lớn; biểu mẫu Web miễn phí cho DN nhỏ', risk: 'R1' },
  { sys: 'Customs VNACCS / VASSCM', ifaceEn: 'Read-only status subscription (declarations stay in VNACCS)', ifaceVi: 'Nhận trạng thái chỉ đọc (tờ khai giữ nguyên tại VNACCS)', risk: 'R2' },
  { sys: 'Commercial Banks', ifaceEn: 'Signed Payment API webhook callbacks (2–3 banks)', ifaceVi: 'Callback API thanh toán ký số (2–3 ngân hàng)', risk: 'Low' },
  { sys: 'Truckers & Drivers', ifaceEn: 'Free mobile/web app + scannable QR pass (0 VND fee)', ifaceVi: 'App/Web miễn phí + thẻ QR qua cổng (0đ phí đặt lịch)', risk: 'R3' },
];

type FlowMedium = 'edi' | 'portal' | 'manual' | 'webhook';
interface FlowCell {
  from: number;
  to: number;
  medium: FlowMedium;
  labelEn: string;
  labelVi: string;
  detailEn: string;
  detailVi: string;
}

const MATRIX_ACTORS_EN = ['Line', 'Forwarder', 'Customs', 'Trucker', 'Terminal'];
const MATRIX_ACTORS_VI = ['Hãng tàu', 'Forwarder', 'Hải quan', 'Nhà xe', 'Cảng'];

const AS_IS_FLOWS: FlowCell[] = [
  { from: 0, to: 1, medium: 'manual', labelEn: 'Notice, D/O (Email)', labelVi: 'Báo hàng, D/O (Email)', detailEn: 'PDF/email notice requires manual B/L re-keying by the forwarder.', detailVi: 'Gửi email/PDF khiến Forwarder phải gõ tay lại thông tin vận đơn.' },
  { from: 0, to: 4, medium: 'edi', labelEn: 'BAPLIE/COPRAR (EDI)', labelVi: 'BAPLIE/COPRAR (EDI)', detailEn: 'Bilateral 1:1 UN/EDIFACT link maintained separately per carrier-terminal pair.', detailVi: 'Kênh EDI song phương riêng lẻ tốn công duy trì theo từng cặp.' },
  { from: 1, to: 0, medium: 'manual', labelEn: 'Payment slip (Email)', labelVi: 'Ủy nhiệm chi (Email)', detailEn: 'Manual verification of bank transfer screenshots delays D/O release.', detailVi: 'Kiểm tra thủ công chứng từ chuyển khoản làm chậm cấp D/O.' },
  { from: 1, to: 2, medium: 'portal', labelEn: 'Declaration (VNACCS)', labelVi: 'Tờ khai (VNACCS)', detailEn: 'Manual customs entry in VNACCS (legally kept in VNACCS in To-Be).', detailVi: 'Nhập tờ khai trên VNACCS (giữ nguyên thẩm quyền ở thiết kế mới).' },
  { from: 1, to: 3, medium: 'manual', labelEn: 'Dispatch (Phone/Zalo)', labelVi: 'Điều xe (ĐT/Zalo)', detailEn: 'Trucker receives job by phone/Zalo with no visibility into holds or gate queues.', detailVi: 'Điều xe qua Zalo/ĐT không có thông tin tình trạng thông quan hay hàng đợi.' },
  { from: 1, to: 4, medium: 'portal', labelEn: 'EIR & fees (ePort)', labelVi: 'EIR & phí (ePort)', detailEn: 'Manual data re-entry into terminal ePort portal.', detailVi: 'Nhập lặp dữ liệu vào cổng ePort riêng của cảng.' },
  { from: 2, to: 4, medium: 'edi', labelEn: 'Clearance (VASSCM)', labelVi: 'Thông quan (VASSCM)', detailEn: 'Customs-to-terminal automated link (since 2018), unseen by truckers.', detailVi: 'Kết nối Hải quan – Cảng từ 2018 nhưng nhà xe không xem được trước khi chạy.' },
  { from: 3, to: 4, medium: 'manual', labelEn: 'Paper D/O & EIR', labelVi: 'Giấy D/O & EIR', detailEn: 'Zero electronic flow reaches truckers; 3.0 min booth check with 8% errors.', detailVi: 'Không có kết nối điện tử tới nhà xe; kiểm giấy mất 3,0 phút và 8% lỗi.' },
  { from: 4, to: 0, medium: 'edi', labelEn: 'CODECO/COARRI (Batch)', labelVi: 'CODECO/COARRI (Lô)', detailEn: 'Sent hourly or per shift in batches instead of instant updates.', detailVi: 'Gửi theo lô hàng giờ/ca thay vì đẩy sự kiện tức thời.' },
];

const TO_BE_FLOWS: FlowCell[] = [
  { from: 0, to: 1, medium: 'webhook', labelEn: 'Manifest & e-D/O Push', labelVi: 'Kế thừa Manifest & e-D/O', detailEn: 'Uploaded once with ISO 6346 validation; forwarder inherits fields with zero re-entry.', detailVi: 'Nhập 1 lần đạt chuẩn ISO 6346; Forwarder tự kế thừa không phải gõ lại.' },
  { from: 0, to: 4, medium: 'webhook', labelEn: 'Canonical EDI / API', labelVi: 'Luồng chuẩn EDI / API', detailEn: 'Mapped once to Cloud PCS Layer 3 and synced to SNP TOS.', detailVi: 'Ánh xạ 1 lần lên Tầng 3 Cloud PCS và đồng bộ tới TOS cảng.' },
  { from: 1, to: 0, medium: 'webhook', labelEn: 'Bank Callback', labelVi: 'Callback Ngân hàng', detailEn: 'Instant signed bank callback reconciles fees and unlocks e-D/O.', detailVi: 'API Ngân hàng xác nhận tức thời và tự động mở khóa lệnh e-D/O.' },
  { from: 1, to: 2, medium: 'portal', labelEn: 'VNACCS (Kept)', labelVi: 'VNACCS (Giữ nguyên)', detailEn: 'Declaration remains legally inside VNACCS; PCS links by declaration ID.', detailVi: 'Tờ khai vẫn khai trên VNACCS; PCS đối chiếu theo số tờ khai.' },
  { from: 1, to: 3, medium: 'webhook', labelEn: 'RBAC Job Delegation', labelVi: 'Ủy quyền RBAC', detailEn: 'Forwarder delegates container access securely to assigned trucker tenant.', detailVi: 'Forwarder cấp quyền xem và đặt slot container cho đúng nhà xe.' },
  { from: 2, to: 3, medium: 'webhook', labelEn: 'VASSCM Status Alert', labelVi: 'Cảnh báo VASSCM', detailEn: 'Read-only customs status notifies trucker before leaving depot.', detailVi: 'Thông báo tức thời trạng thái hải quan trước khi xe xuất bến.' },
  { from: 2, to: 4, medium: 'webhook', labelEn: 'Pre-Validation Lock', labelVi: 'Khóa Tiền kiểm', detailEn: 'Only customs-cleared boxes receive a QR pass synced to Gate Edge Cache.', detailVi: 'Chỉ container thông quan mới được cấp mã QR đồng bộ xuống cổng.' },
  { from: 3, to: 4, medium: 'webhook', labelEn: 'Slot (153/h) + QR/OCR', labelVi: 'Slot (153/h) + QR/OCR', detailEn: 'Booked slot sends ETA to TOS at T−4h; QR + OCR clears gate in 2.0 min.', detailVi: 'Đặt slot gửi ETA trước 4h cho TOS; quét QR + OCR qua cổng trong 2,0 phút.' },
  { from: 4, to: 0, medium: 'webhook', labelEn: 'Instant Closed e-EIR', labelVi: 'Đóng e-EIR Tức thời', detailEn: 'Gate-out closes digital e-EIR and notifies all authorized parties immediately.', detailVi: 'Ra cổng tự động đóng phiếu e-EIR và đẩy sự kiện cho tất cả các bên.' },
];

const MIDTERM_UPDATES = [
  {
    titleEn: '200-Day Stochastic Simulation',
    titleVi: 'Nâng cấp Mô phỏng DES 200 Ngày',
    bodyEn: 'Deterministic fluid model (W̄ = 19.57m) is kept as a logic check (−0.5% vs deterministic DES); official KPIs now come from 200 random days (seed 12) capturing peak bunching.',
    bodyVi: 'Mô hình dòng chảy (19,57p) giữ làm chuẩn kiểm chứng (khớp −0,5% với DES tất định); bộ KPI chính thức tính từ 200 ngày ngẫu nhiên (seed 12).',
  },
  {
    titleEn: 'Updated As-Is Baseline (S0)',
    titleVi: 'Cập nhật Hiện trạng S0',
    bodyEn: 'Randomness raises As-Is wait from 19.6 → 23.5m, TTT 54.6 → 58.5m, Qmax 111 → 121 trucks, and CO₂ 4.38 → 4.91 kg. FTR (92%) and Cadmin (21,667 ₫) are unchanged.',
    bodyVi: 'Dao động ngẫu nhiên nâng chờ cổng S0 từ 19,6 → 23,5p, TTT 54,6 → 58,5p, Qmax 111 → 121 xe và CO₂ 4,38 → 4,91 kg. Giữ nguyên FTR (92%) và Cadmin (21.667₫).',
  },
  {
    titleEn: 'Verified Historical Dates',
    titleVi: 'Hiệu đính Mốc Lịch sử Thực tế',
    bodyEn: 'SNP ePort start corrected from 2016 to 2012; e-DO dated 2019–2020 across public sources; TOPX (2008), TOPOVN (2015), VASSCM (2018), Gate C OCR (May 2024).',
    bodyVi: 'Hiệu đính ePort từ 2016 về đúng 2012; e-DO giai đoạn 2019–2020; TOPX (2008), TOPOVN (2015), VASSCM (2018), OCR Cổng C (05/2024).',
  },
  {
    titleEn: '5-Layer Hybrid Cloud & Full CBA',
    titleVi: 'Kiến trúc 5 Tầng & CBA 10 Năm',
    bodyEn: 'Expanded into Viet Nam-hosted 5-layer SaaS + 2nd-site DR + 4h edge cache, 10-year bottom-up CBA (300 PM), 36-month roadmap, 10 risks, SimPy 4.1.2 verification, Table 4 mid-term response, and 50 unnumbered APA references.',
    bodyVi: 'Mở rộng thành kiến trúc Cloud 5 tầng đặt tại VN + trạm DR + đệm cổng 4h, mô hình CBA 10 năm (300 PM), lộ trình 36 tháng, 10 rủi ro, kiểm chứng SimPy 4.1.2, Bảng 4 phản hồi giữa kỳ và 50 nguồn APA không đánh số.',
  },
];

export const OverviewPage: React.FC<OverviewPageProps> = ({ onNavigate }) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<OverviewTab>('solution');
  const [orgCountN, setOrgCountN] = useState<number>(20);
  const [matrixMode, setMatrixMode] = useState<'as-is' | 'to-be'>('as-is');
  const [selectedCell, setSelectedCell] = useState<FlowCell | null>(AS_IS_FLOWS[0]);
  const [activeLayer, setActiveLayer] = useState<number>(4);

  const channelStats = useMemo(() => computeChannelCounts(orgCountN), [orgCountN]);

  const scalingSeries = useMemo(
    () =>
      [6, 10, 20, 40, 60, 100, 150, 200].map((n) => ({
        n,
        bilateral: (n * (n - 1)) / 2,
        platform: n,
      })),
    []
  );

  const currentFlows = matrixMode === 'as-is' ? AS_IS_FLOWS : TO_BE_FLOWS;
  const getCellFlow = (r: number, c: number) =>
    currentFlows.find((f) => f.from === r && f.to === c);
  const currentLayer =
    FIVE_CLOUD_LAYERS.find((l) => l.layer === activeLayer) ?? FIVE_CLOUD_LAYERS[3];

  return (
    <div className="space-y-6">
      {/* Clean Page Header */}
      <PageHeader
        title={t(
          'Cat Lai Cloud Port Community System',
          'Hệ thống Cảng Đám mây & Đặt lịch Cát Lái'
        )}
        subtitle={t(
          'Unifying shipping lines, forwarders, customs, truckers, and Cat Lai Terminal to cut gate queues, manual re-entry, and truck idling emissions.',
          'Kết nối hãng tàu, giao nhận, hải quan, nhà xe và cảng Tân Cảng – Cát Lái trên một nền tảng đám mây giúp giảm chờ cổng, nhập tay lặp lại và khí thải.'
        )}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate?.('pcs')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold shadow-xs transition cursor-pointer"
            >
              <span>{t('Try PCS Portal', 'Mở Cổng PCS')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('tas')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-medium transition cursor-pointer"
            >
              {t('Book Gate Slot', 'Đặt Slot Cổng')}
            </button>
          </>
        }
      />

      {/* 5 Headline KPI Impact Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <KpiStatCard
          label={t('Turnaround Time', 'Quay vòng xe (TTT)')}
          value="34.3 min"
          delta="−41%"
          detail={t('from 58.5m · Wait 0.3m', 'từ 58,5p · Chờ 0,3p')}
        />
        <KpiStatCard
          label={t('Peak Gate Queue', 'Hàng đợi cực đại')}
          value={t('4.5 trucks', '4,5 xe')}
          delta="−96%"
          detail={t('from 121 trucks', 'từ 121 xe')}
        />
        <KpiStatCard
          label={t('First-Time-Right', 'Đạt chuẩn lần đầu')}
          value="98.3%"
          delta="+6.3 pts"
          detail={t('from 92.0% · 90% pass', 'từ 92,0% · 90% QR')}
        />
        <KpiStatCard
          label={t('Admin Cost', 'Chi phí chứng từ')}
          value="8,710 ₫"
          delta="−60%"
          detail={t('from 21,667 ₫ (incl. fee)', 'từ 21.667₫ (gồm phí)')}
        />
        <KpiStatCard
          label={t('Idling CO₂', 'Phát thải CO₂')}
          value="1.70 kg"
          delta="−65%"
          detail={t('from 4.91 kg · −19.2k t/yr', 'từ 4,91 kg · −19,2k tấn/năm')}
        />
      </section>

      {/* Focused Section Tabs */}
      <SubTabs<OverviewTab>
        activeId={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'solution', label: t('How It Works', 'Tổng quan Giải pháp') },
          { id: 'architecture', label: t('5-Layer Architecture', 'Kiến trúc 5 Tầng') },
          { id: 'network', label: t('Flows & Stakeholders', 'Luồng Dữ liệu & Các bên') },
          { id: 'updates', label: t('Report Updates & Files', 'Cập nhật & Tải về') },
        ]}
      />

      {/* TAB 1: HOW IT WORKS (Default — Clean & Scannable) */}
      {activeTab === 'solution' && (
        <div className="space-y-6">
          {/* 3 Core Problems -> Solutions */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                num: '01',
                titleEn: 'Single Data Entry',
                titleVi: 'Nhập Liệu Một Lần',
                beforeEn: 'B/L & container IDs re-keyed 4× across separate portals (8% gate errors).',
                beforeVi: 'Dữ liệu B/L & mã cont phải gõ lặp 4 lần qua nhiều cổng (8% lỗi cổng).',
                afterEn: 'Shipping line uploads once with ISO 6346 check; everyone else inherits.',
                afterVi: 'Hãng tàu nạp 1 lần đạt chuẩn ISO 6346; các bên sau tự động kế thừa.',
              },
              {
                num: '02',
                titleEn: 'Pre-Validated QR Gate Pass',
                titleVi: 'Khóa Tiền kiểm & Mã QR',
                beforeEn: 'Truckers arrive without knowing customs holds or unpaid fees.',
                beforeVi: 'Tài xế chạy đến cổng mới biết vướng giữ hải quan hoặc thiếu phí.',
                afterEn: 'QR unlocks only when e-D/O, VASSCM Customs & Fees are all cleared.',
                afterVi: 'Chỉ cấp QR khi đủ cả e-D/O, Hải quan CLEAR và đã thanh toán phí.',
              },
              {
                num: '03',
                titleEn: 'Balanced Hourly Slots',
                titleVi: 'Điều tiết Slot Theo Giờ',
                beforeEn: '42% of trucks surge into 4 peak hours (121-truck queues).',
                beforeVi: '42% lượng xe dồn vào 4 giờ cao điểm (hàng đợi tới 121 xe).',
                afterEn: 'Free booking capped at 153 trucks/h (μ = 180/h); shifts only 4% of trucks.',
                afterVi: 'Đặt slot miễn phí giới hạn 153 xe/giờ; chỉ dời 4% xe khỏi giờ mong muốn.',
              },
            ].map((item) => (
              <div
                key={item.num}
                className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded">
                    {item.num}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">
                    {t(item.titleEn, item.titleVi)}
                  </h3>
                </div>
                <div className="space-y-2 text-xs leading-relaxed">
                  <p className="text-slate-500">
                    <span className="font-semibold text-rose-600">
                      {t('Before:', 'Trước đây:')}{' '}
                    </span>
                    {t(item.beforeEn, item.beforeVi)}
                  </p>
                  <p className="text-slate-700">
                    <span className="font-semibold text-emerald-700">
                      {t('With PCS + TAS:', 'Giải pháp:')}{' '}
                    </span>
                    {t(item.afterEn, item.afterVi)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* 6-Stage Process Comparison Table */}
          <div className="rounded-xl bg-white border border-slate-200/90 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('6-Stage Import Container Flow', 'Quy trình Lấy Container Nhập gồm 6 Bước')}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t(
                    'How Cloud PCS + TAS streamlines every handoff from vessel arrival to gate-out.',
                    'Cách Cloud PCS + TAS rút gọn từng bước từ lúc tàu cập bến đến khi xe ra cổng.'
                  )}
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-3 px-4 font-semibold w-44">{t('Stage', 'Công đoạn')}</th>
                    <th className="py-3 px-4 font-semibold">{t('Before (As-Is)', 'Hiện trạng (As-Is)')}</th>
                    <th className="py-3 px-4 font-semibold">{t('After (Cloud PCS + TAS)', 'Thiết kế Mới (PCS + TAS)')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {STAGE_STEPS.map((st) => (
                    <tr key={st.stage} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900 align-top">
                        <div className="flex items-start gap-2">
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px] shrink-0 mt-0.5">
                            {st.stage}
                          </span>
                          <span>{t(st.nameEn, st.nameVi)}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-500 align-top">
                        {t(st.asIsEn, st.asIsVi)}
                      </td>
                      <td className="py-3 px-4 text-slate-800 font-medium align-top">
                        <span className="inline-flex items-start gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{t(st.toBeEn, st.toBeVi)}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Concise Economic Summary Callout */}
          <div className="rounded-xl bg-white border border-slate-200/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-bold text-slate-900">
                {t(
                  'Whole-Terminal Impact: ~575.3 bn VND / year in benefits',
                  'Hiệu quả Toàn cảng: ~575,3 tỷ VNĐ lợi ích mỗi năm'
                )}
              </div>
              <p className="text-xs text-slate-500">
                {t(
                  '10-year Base NPV 2,929 bn VND (rounded ≈ 2,930 bn & BCR ~30× in Table 29; exact BCR 31.1×, Year 1 payback). Even in the Pessimistic case, BCR stays 4.5×.',
                  'NPV Cơ sở 10 năm đạt 2.929 tỷ VNĐ (Báo cáo Bảng 29 làm tròn bậc độ lớn ≈ 2.930 tỷ, BCR ~30×; tính chính xác 31,1×, hoàn vốn Năm 1). Kịch bản Bi quan vẫn đạt BCR 4,5×.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('evaluation')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer shrink-0"
            >
              <span>{t('View Cost–Benefit', 'Xem Chi phí – Lợi ích')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: 5-LAYER HYBRID ARCHITECTURE */}
      {activeTab === 'architecture' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Layer Selector */}
            <div className="lg:col-span-5 space-y-2">
              {FIVE_CLOUD_LAYERS.map((item) => {
                const selected = item.layer === activeLayer;
                const Icon =
                  item.layer === 1
                    ? Cloud
                    : item.layer === 2
                    ? KeyRound
                    : item.layer === 3
                    ? Network
                    : item.layer === 4
                    ? Building2
                    : Database;
                return (
                  <button
                    key={item.layer}
                    type="button"
                    onClick={() => setActiveLayer(item.layer)}
                    className={`w-full text-left rounded-xl p-3.5 border transition cursor-pointer flex items-center gap-3 ${
                      selected
                        ? 'bg-sky-50/80 border-sky-400 text-slate-900 shadow-xs'
                        : 'bg-white border-slate-200/90 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        selected
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold truncate">
                        {t(item.nameEn, item.nameVi)}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">
                        {item.tech}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Compact On-Premises Cat Lai Strip */}
              <div className="rounded-xl bg-slate-100/80 border border-slate-200 p-3.5 text-xs space-y-1.5">
                <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-sky-600" />
                  {t('Kept On-Premises at Cat Lai (mTLS Private Link)', 'Giữ Tại chỗ ở Cát Lái (Kênh riêng mTLS)')}
                </div>
                <p className="text-slate-600">
                  TOPX / TOPOVN · ePort / e-DO (SSO) · Gate OCR + QR (4h Offline Cache)
                </p>
              </div>
            </div>

            {/* Selected Layer Details */}
            <div className="lg:col-span-7 rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="text-xs font-mono font-semibold text-sky-700">
                    Layer {currentLayer.layer} / 5
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">
                    {t(currentLayer.nameEn, currentLayer.nameVi)}
                  </h3>
                </div>
                <a
                  href="/diagrams/catlai_5layer_architecture.drawio"
                  download="catlai_5layer_architecture.drawio"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('Diagram (.drawio)', 'Sơ đồ (.drawio)')}</span>
                </a>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">
                    {t('What It Does', 'Vai trò')}
                  </div>
                  <p className="text-slate-700 leading-relaxed">
                    {t(currentLayer.summaryEn, currentLayer.summaryVi)}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase">
                      {t('Core Components', 'Thành phần chính')}
                    </div>
                    <div className="text-xs text-slate-800 mt-1 font-medium">
                      {currentLayer.tech}
                    </div>
                  </div>
                  <div className="rounded-lg bg-sky-50/50 border border-sky-200/80 p-3">
                    <div className="text-[11px] font-semibold text-sky-700 uppercase">
                      {t('Prototype Implementation', 'Triển khai Nguyên mẫu')}
                    </div>
                    <div className="text-xs font-mono text-slate-800 mt-1">
                      {currentLayer.proto}
                    </div>
                  </div>
                </div>
              </div>

              {/* Resilience Note */}
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 flex items-start gap-2.5 text-xs text-slate-600">
                <Zap className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">
                    {t('Resilience Design: ', 'Thiết kế Dự phòng: ')}
                  </strong>
                  {t(
                    'Hosted in Viet Nam (Zone A + Zone B) + Warm-Standby DR in a second location + 4-hour local Gate Edge Cache so trucks keep moving even during WAN outages.',
                    'Lưu trữ tại Việt Nam (Zone A + B) + trạm DR ở địa điểm thứ hai + Bộ đệm biên 4 giờ ngay tại cổng để xe vẫn thông suốt khi mất mạng.'
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Collapsible Deep Tables */}
          <CollapsibleSection
            title={t('Recovery Targets by Service (RTO / RPO)', 'Mục tiêu Khôi phục Dịch vụ (RTO / RPO)')}
            subtitle={t('Table 15 — From ≤ 5 min at the gate to ≤ 24 h for billing.', 'Bảng 15 — Từ ≤ 5 phút tại cổng đến ≤ 24 giờ cho đối soát.')}
            badge="Table 15"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4 font-semibold">{t('Service', 'Dịch vụ')}</th>
                    <th className="py-2 pr-4 font-semibold">{t('Recovery Pattern', 'Mô hình Dự phòng')}</th>
                    <th className="py-2 pr-4 font-semibold font-mono">RTO</th>
                    <th className="py-2 font-semibold font-mono">RPO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {RECOVERY_TARGETS.map((rt) => (
                    <tr key={rt.serviceEn}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">
                        {t(rt.serviceEn, rt.serviceVi)}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600">
                        {t(rt.patternEn, rt.patternVi)}
                      </td>
                      <td className="py-2.5 pr-4 font-mono font-semibold text-emerald-700">
                        {rt.rto}
                      </td>
                      <td className="py-2.5 font-mono font-semibold text-sky-700">
                        {rt.rpo}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title={t('8 Integration Points with Existing Systems', '8 Điểm Tích hợp với Hệ thống Hiện hữu')}
            subtitle={t('Connects existing Cat Lai systems rather than replacing them.', 'Kết nối các hệ thống sẵn có tại Cát Lái thay vì đập bỏ xây mới.')}
            badge="Table 19"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4 font-semibold">{t('System', 'Hệ thống')}</th>
                    <th className="py-2 pr-4 font-semibold">{t('Interface', 'Cách kết nối')}</th>
                    <th className="py-2 font-semibold">{t('Risk', 'Rủi ro')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {INTEGRATION_POINTS.map((ip) => (
                    <tr key={ip.sys}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{ip.sys}</td>
                      <td className="py-2.5 pr-4 text-slate-600">{t(ip.ifaceEn, ip.ifaceVi)}</td>
                      <td className="py-2.5">
                        <span className="px-2 py-0.5 rounded text-xs font-mono bg-slate-100 text-slate-700">
                          {ip.risk}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CollapsibleSection>
        </div>
      )}

      {/* TAB 3: FLOWS & STAKEHOLDERS */}
      {activeTab === 'network' && (
        <div className="space-y-5">
          {/* Channel Complexity Explorer */}
          <div className="rounded-xl bg-white border border-slate-200/90 p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('Why a Hub Beats 1-to-1 Connections', 'Vì sao Nền tảng Chung Giảm Mạnh Số Kênh Kết nối')}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t('Bilateral links grow as n(n−1)/2, while Cloud PCS needs only n.', 'Kết nối song phương tăng theo n(n−1)/2, trong khi Cloud PCS chỉ cần n.')}
                </p>
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>{t('Organisations (n)', 'Số lượng tổ chức (n)')}</span>
                  <span className="font-mono font-bold text-sky-700">
                    {orgCountN.toLocaleString()}
                  </span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={6000}
                  step={1}
                  value={orgCountN}
                  onChange={(e) => setOrgCountN(Number(e.target.value))}
                  className="w-full accent-sky-600 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[6, 20, 150, 1000, 6000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setOrgCountN(val)}
                      className={`px-2 py-1 rounded text-xs font-mono border transition cursor-pointer ${
                        orgCountN === val
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      n={val.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-rose-50/60 border border-rose-200 p-3">
                  <div className="text-[11px] font-medium text-rose-700">
                    {t('Bilateral 1:1', 'Song phương 1:1')}
                  </div>
                  <div className="text-xl font-bold font-mono text-rose-700 mt-0.5">
                    {channelStats.bilateral.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg bg-emerald-50/60 border border-emerald-200 p-3">
                  <div className="text-[11px] font-medium text-emerald-700">
                    {t('Cloud PCS Hub', 'Trục Cloud PCS')}
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-700 mt-0.5">
                    {channelStats.platform.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-emerald-700">
                    −{channelStats.reductionPercent.toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={scalingSeries} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="n" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="bilateral"
                    name={t('Bilateral n(n−1)/2', 'Song phương n(n−1)/2')}
                    stroke="#e11d48"
                    fill="#fda4af"
                    fillOpacity={0.25}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="platform"
                    name={t('Cloud PCS (n)', 'Cloud PCS (n)')}
                    stroke="#059669"
                    fill="#6ee7b7"
                    fillOpacity={0.35}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Interactive 5x5 Information Flow Matrix */}
          <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('Information-Flow Matrix (Click Any Flow)', 'Ma trận Luồng Thông tin (Bấm vào ô để xem chi tiết)')}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {matrixMode === 'as-is'
                    ? t('As-Is: 4 manual email/phone/paper flows and 0 electronic links to truckers.', 'Hiện trạng: 4 luồng thủ công/giấy và 0 kết nối điện tử tới nhà xe.')
                    : t('To-Be: Real-time webhook hub linking all 5 parties including truckers.', 'Thiết kế mới: Trục webhook thời gian thực nối cả 5 bên bao gồm nhà xe.')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setMatrixMode('as-is');
                      setSelectedCell(AS_IS_FLOWS[0]);
                    }}
                    className={`px-3 py-1.5 rounded-md transition cursor-pointer ${
                      matrixMode === 'as-is'
                        ? 'bg-white text-rose-700 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {t('As-Is', 'Hiện trạng')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMatrixMode('to-be');
                      setSelectedCell(TO_BE_FLOWS[7]);
                    }}
                    className={`px-3 py-1.5 rounded-md transition cursor-pointer ${
                      matrixMode === 'to-be'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {t('To-Be PCS + TAS', 'Thiết kế Mới')}
                  </button>
                </div>
                <a
                  href="/diagrams/catlai_data_sharing_map.drawio"
                  download="catlai_data_sharing_map.drawio"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  .drawio
                </a>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-xs border-collapse min-w-[640px]">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="p-2.5 text-left font-semibold border-r border-slate-200 w-28">
                      {t('From ↓ / To →', 'Từ ↓ / Tới →')}
                    </th>
                    {MATRIX_ACTORS_EN.map((actorEn, idx) => (
                      <th key={actorEn} className="p-2.5 text-center font-semibold border-r border-slate-200 last:border-r-0">
                        {t(actorEn, MATRIX_ACTORS_VI[idx])}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {MATRIX_ACTORS_EN.map((rowEn, rIdx) => (
                    <tr key={rowEn}>
                      <td className="p-2.5 font-semibold bg-slate-50/70 text-slate-800 border-r border-slate-200">
                        {t(rowEn, MATRIX_ACTORS_VI[rIdx])}
                      </td>
                      {MATRIX_ACTORS_EN.map((_, cIdx) => {
                        if (rIdx === cIdx) {
                          return (
                            <td key={cIdx} className="p-2 text-center bg-slate-50 text-slate-300 border-r border-slate-200 last:border-r-0">
                              —
                            </td>
                          );
                        }
                        const flow = getCellFlow(rIdx, cIdx);
                        if (!flow) {
                          return (
                            <td key={cIdx} className="p-2 text-center text-slate-300 border-r border-slate-200 last:border-r-0">
                              ·
                            </td>
                          );
                        }
                        const isSelected = selectedCell?.from === rIdx && selectedCell?.to === cIdx;
                        const styles: Record<FlowMedium, string> = {
                          edi: 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100',
                          portal: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100',
                          manual: 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100',
                          webhook: 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100',
                        };
                        return (
                          <td key={cIdx} className="p-1.5 border-r border-slate-200 last:border-r-0">
                            <button
                              type="button"
                              onClick={() => setSelectedCell(flow)}
                              className={`w-full text-left p-2 rounded-md border text-[11px] leading-snug transition cursor-pointer ${
                                styles[flow.medium]
                              } ${isSelected ? 'ring-2 ring-slate-900 font-semibold' : ''}`}
                            >
                              {t(flow.labelEn, flow.labelVi)}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedCell && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
                <strong className="text-slate-900">
                  {t(MATRIX_ACTORS_EN[selectedCell.from], MATRIX_ACTORS_VI[selectedCell.from])} →{' '}
                  {t(MATRIX_ACTORS_EN[selectedCell.to], MATRIX_ACTORS_VI[selectedCell.to])}:{' '}
                </strong>
                {t(selectedCell.detailEn, selectedCell.detailVi)}
              </div>
            )}
          </div>

          {/* Collapsible Stakeholders Table */}
          <CollapsibleSection
            title={t('5 Port Community Stakeholders & Goals', '5 Nhóm Tác nhân Cộng đồng Cảng')}
            subtitle={t('Current systems, conflicting goals, and how each benefits from Cloud PCS + TAS.', 'Hệ thống hiện tại, mâu thuẫn lợi ích và hiệu quả nhận được.')}
            badge="Table 5"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4 font-semibold">{t('Stakeholder', 'Tác nhân')}</th>
                    <th className="py-2 pr-4 font-semibold">{t('Current Gap', 'Điểm nghẽn')}</th>
                    <th className="py-2 font-semibold">{t('To-Be Gain', 'Lợi ích To-Be')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {STAKEHOLDERS.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 pr-4 align-top">
                        <div className="font-semibold text-slate-900">{t(row.actorEn, row.actorVi)}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{t(row.asIsEn, row.asIsVi)}</div>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600 align-top">{t(row.painEn, row.painVi)}</td>
                      <td className="py-2.5 text-emerald-800 align-top font-medium">{t(row.gainEn, row.gainVi)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CollapsibleSection>
        </div>
      )}

      {/* TAB 4: REPORT UPDATES & OFFICIAL FILES */}
      {activeTab === 'updates' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MIDTERM_UPDATES.map((item) => (
              <div
                key={item.titleEn}
                className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>{t(item.titleEn, item.titleVi)}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t(item.bodyEn, item.bodyVi)}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              {t('Official Project Artifacts', 'Tệp Mô hình & Sơ đồ Chính thức')}
            </h3>
            <div className="flex flex-wrap gap-2.5">
              <a
                href="/Group12_Final_Model.xlsx"
                download="Group12_Final_Model.xlsx"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{t('Final Excel Model (.xlsx)', 'Bảng tính Cuối kỳ (.xlsx)')}</span>
              </a>
              <a
                href="/diagrams/catlai_5layer_architecture.drawio"
                download="catlai_5layer_architecture.drawio"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition"
              >
                <Download className="w-3.5 h-3.5 text-sky-600" />
                <span>{t('5-Layer Architecture (.drawio)', 'Kiến trúc 5 Tầng (.drawio)')}</span>
              </a>
              <a
                href="/diagrams/catlai_data_sharing_map.drawio"
                download="catlai_data_sharing_map.drawio"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition"
              >
                <Download className="w-3.5 h-3.5 text-sky-600" />
                <span>{t('Data-Sharing Map (.drawio)', 'Sơ đồ Luồng Dữ liệu (.drawio)')}</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OverviewPage;
