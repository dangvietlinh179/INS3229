import React, { useState, useMemo } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  Building2,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  GitCompare,
  HardDrive,
  History,
  KeyRound,
  Layers,
  Link2,
  Network,
  Server,
  ShieldAlert,
  Sparkles,
  Users,
  Workflow,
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
import { AS_IS_PARAMS } from '../../shared/baselineData';
import { computeChannelCounts } from '../../shared/queueModel';
import type { PageId } from '../components/Layout';

interface OverviewPageProps {
  onNavigate?: (tab: PageId, containerId?: string) => void;
}

interface StakeholderRow {
  id: string;
  actorEn: string;
  actorVi: string;
  roleEn: string;
  roleVi: string;
  asIsTechEn: string;
  asIsTechVi: string;
  conflictEn: string;
  conflictVi: string;
  toBeGainEn: string;
  toBeGainVi: string;
  badge: string;
}

// Exact Final Report Table 4 (p.8) with corrected ePort (2012) & e-DO (2019–2020) dates
const STAKEHOLDERS: StakeholderRow[] = [
  {
    id: 'terminal',
    actorEn: 'Terminal Operator (SNP – Cat Lai)',
    actorVi: 'Đơn vị Khai thác Cảng (SNP – Cát Lái)',
    roleEn: 'Berths, yard blocks, RTG cranes, 6-lane Gate C cluster',
    roleVi: 'Cầu bến, bãi container, cẩu RTG, cụm 6 làn Cổng C',
    asIsTechEn: 'TOPX (2008) [37], ePort (2012) & TOPOVN (2015) [16], e-DO (2019–2020) [16, 30], Gate C OCR (May 2024)',
    asIsTechVi: 'TOPX (2008) [37], ePort (2012) & TOPOVN (2015) [16], e-DO (2019–2020) [16, 30], OCR Cổng C (05/2024)',
    conflictEn: 'Wants even arrivals & fewer crane reshuffles, but cannot steer truckers',
    conflictVi: 'Muốn xe đến đều & giảm đảo chuyển bãi, nhưng không điều tiết được nhà xe',
    toBeGainEn: 'Keeps TOS/ePort/Gate on-premises; receives booked slot pick-up lists & ETAs + 4h Gate Edge Cache (s: 3.0 → 2.0 min)',
    toBeGainVi: 'Giữ nguyên TOS/ePort/Cổng tại chỗ; nhận danh sách slot & ETA để đảo bãi trước + bộ đệm Edge Cache 4 giờ tại cổng (s: 3,0 → 2,0 phút)',
    badge: 'Setting Actor 1',
  },
  {
    id: 'line',
    actorEn: 'Shipping Line or Agent',
    actorVi: 'Hãng tàu / Đại lý Hãng tàu',
    roleEn: 'Issues Bill of Lading (B/L) and Delivery Order (D/O)',
    roleVi: 'Phát hành Vận đơn (B/L) và Lệnh giao hàng (D/O)',
    asIsTechEn: 'Own system; bilateral BAPLIE/COPRAR EDI; e-DO or PDF by email',
    asIsTechVi: 'Hệ thống riêng; EDI song phương BAPLIE/COPRAR; e-DO hoặc PDF qua email',
    conflictEn: 'Releases D/O only after a manual payment check; maintains 1-to-1 EDI mappings',
    conflictVi: 'Chỉ nhả lệnh D/O sau khi kiểm tra chứng từ thanh toán thủ công; tốn chi phí duy trì EDI từng cặp',
    toBeGainEn: 'Maps EDIFACT/REST API once to Cloud PCS; bank payment callback triggers automated e-D/O release',
    toBeGainVi: 'Ánh xạ EDIFACT/REST API 1 lần duy nhất lên Cloud PCS; callback ngân hàng tự động mở khóa e-D/O',
    badge: 'Setting Actor 2',
  },
  {
    id: 'forwarder',
    actorEn: 'Forwarder or Customs Broker',
    actorVi: 'Giao nhận (Forwarder) / Đại lý Hải quan',
    roleEn: 'Declares cargo; pays fees; obtains D/O and EIR',
    roleVi: 'Khai báo hải quan; nộp phí; lấy lệnh D/O và phiếu EIR',
    asIsTechEn: 'ERP or Excel; VNACCS; separate ePort account per terminal',
    asIsTechVi: 'ERP hoặc Excel; VNACCS; tài khoản ePort riêng cho từng cảng',
    conflictEn: 'Wants fast pick-up; depends on shipping line and customs; re-keys data 4 times',
    conflictVi: 'Cần lấy hàng nhanh nhưng phụ thuộc hãng tàu & hải quan; phải gõ tay lại dữ liệu 4 lần',
    toBeGainEn: 'Inherits manifest data (only VNACCS declaration keyed → ne = 1.3), pays online & delegates job to trucker',
    toBeGainVi: 'Kế thừa dữ liệu hãng tàu (chỉ khai tờ khai trên VNACCS → ne = 1,3), thanh toán online & ủy quyền cho nhà xe',
    badge: 'Setting Actor 3',
  },
  {
    id: 'trucker',
    actorEn: 'Trucking Company / Driver',
    actorVi: 'Doanh nghiệp Vận tải Bộ / Tài xế',
    roleEn: 'Dispatches tractor-trailers and drivers for container pick-up',
    roleVi: 'Điều phối xe đầu kéo và tài xế vào cảng nhận container',
    asIsTechEn: 'Telephone, Zalo; paper D/O & EIR; no slot booking',
    asIsTechVi: 'Điện thoại, Zalo; giấy D/O & EIR; không có đặt lịch hẹn giờ',
    conflictEn: 'Wants most trips a day; drivers cluster at 09:00–11:00 & 14:00–16:00 peaks',
    conflictVi: 'Muốn quay vòng nhiều chuyến/ngày; tài xế dồn cục vào giờ cao điểm 09–11h & 14–16h',
    toBeGainEn: 'Free web/mobile TAS booking (0 VND booking fee [36]), quota qt = 153/h, QR Gate Pass & 84% of total CBA benefit!',
    toBeGainVi: 'Đặt slot miễn phí trên Web/App (0đ phí đặt lịch [36]), hạn ngạch qt = 153 xe/giờ, thẻ QR & hưởng 84% tổng lợi ích kinh tế!',
    badge: 'Setting Actor 4',
  },
  {
    id: 'customs',
    actorEn: 'Customs & Port Authority',
    actorVi: 'Hải quan (VNACCS/VASSCM) & Cảng vụ',
    roleEn: 'Clearance, duties, security & port supervision',
    roleVi: 'Thông quan, thu thuế, giám sát an ninh & cảng vụ',
    asIsTechEn: 'VNACCS; automated VASSCM port supervision link since 2018 [41]',
    asIsTechVi: 'VNACCS; kết nối giám sát hải quan tự động VASSCM từ 2018 [41]',
    conflictEn: 'Clearance status reaches the terminal TOS, but not the trucker before dispatch',
    conflictVi: 'Trạng thái thông quan tới cảng nhưng nhà xe không biết trước khi điều xe xuất phát',
    toBeGainEn: 'Declaration stays in VNACCS; read-only status event feeds PCS 3-condition pre-validation lock',
    toBeGainVi: 'Tờ khai giữ nguyên trong VNACCS; sự kiện trạng thái chỉ đọc cấp trực tiếp cho khóa tiền kiểm 3 điều kiện',
    badge: 'Regulatory Feed',
  },
];

// Exact Final Report Table 3 (p.7) — Main changes since the mid-term report
const CHANGES_SINCE_MIDTERM = [
  {
    areaEn: 'Gate Model (Sec. 4.1)',
    areaVi: 'Mô hình Hàng đợi Cổng (Mục 4.1)',
    detailEn:
      'Deterministic fluid queue (W̄ = 19.57m, Qmax = 111) is kept as a verification check (reproduced within −0.5% by deterministic DES = 19.47m); a 200-day stochastic DES (seed 12, Poisson arrivals, Gamma service) now gives the KPI values because random bunching adds delay near capacity.',
    detailVi:
      'Mô hình dòng chảy tất định (W̄ = 19,57p, Qmax = 111) được giữ làm bước kiểm chứng logic (khớp −0,5% với DES tất định = 19,47p); mô phỏng sự kiện rời rạc DES 200 ngày (seed 12) cung cấp bộ KPI chính thức vì dao động ngẫu nhiên làm tăng trễ giờ cao điểm.',
  },
  {
    areaEn: 'As-Is KPI Values (S0)',
    areaVi: 'Giá trị 5 KPI Hiện trạng (S0)',
    detailEn:
      'W̄ rises from 19.6 → 23.5 ± 1.0 min; TTT: 54.6 → 58.5 min; Qmax: 111 → 121 trucks (95th-pct: 158); Eidle: 4.38 → 4.91 kg CO₂. FTR (92.0%) and Cadmin (21,667 VND) and all 5 KPI definitions stay unchanged.',
    detailVi:
      'Chờ cổng W̄ tăng từ 19,6 → 23,5 ± 1,0 phút; TTT: 54,6 → 58,5 phút; Qmax: 111 → 121 xe (phân vị 95%: 158 xe); Eidle: 4,38 → 4,91 kg CO₂. Giữ nguyên FTR (92,0%), Cadmin (21.667đ) và công thức gốc của cả 5 KPI.',
  },
  {
    areaEn: 'Historical Facts Corrected',
    areaVi: 'Hiệu đính Mốc Thời gian Thực tế',
    detailEn:
      'SNP ePort portal start year corrected from 2016 to 2012 [16]; electronic delivery order (e-DO) dated 2019–2020 as the two public sources differ [16], [30]; TOPX (2008), TOPOVN (2015), VASSCM (2018), Gate C OCR (May 2024).',
    detailVi:
      'Năm triển khai cổng ePort của SNP được hiệu đính từ 2016 về đúng 2012 [16]; lệnh giao hàng điện tử e-DO ghi nhận giai đoạn 2019–2020 do hai nguồn công bố khác nhau [16], [30].',
  },
  {
    areaEn: 'Report Structure & Figure 3',
    areaVi: 'Cấu trúc Báo cáo & Kiến trúc Hình 3',
    detailEn:
      'Mid-term Sections 3–5 replaced by To-Be Design (Sec. 3), 200-Day DES & 10-Yr CBA Evaluation (Sec. 4), 36-Month Roadmap & 10-Risk Register (Sec. 5), AI Transparence (Table 36), and 45 APA references; 4-layer diagram upgraded to 5-Layer Hybrid Deployment Architecture (Figure 3).',
    detailVi:
      'Các mục 3–5 giữa kỳ được phát triển thành Thiết kế To-Be (Chương 3), Đánh giá DES 200 ngày & CBA 10 năm (Chương 4), Lộ trình 36 tháng & 10 Rủi ro (Chương 5), Minh bạch AI (Bảng 36) và 45 tài liệu APA; nâng cấp sơ đồ 4 tầng lên Kiến trúc Triển khai Lai 5 Tầng (Hình 3).',
  },
];

// Exact Final Report Table 15 (p.17) — As-is and to-be process by stage (6 stages)
interface StageComparisonRow {
  stage: number;
  nameEn: string;
  nameVi: string;
  asIsEn: string;
  asIsVi: string;
  toBeEn: string;
  toBeVi: string;
  removes: string;
}

const STAGE_COMPARISON_TABLE15: StageComparisonRow[] = [
  {
    stage: 1,
    nameEn: 'Pre-arrival notice',
    nameVi: 'Thông báo hàng đến',
    asIsEn: 'BAPLIE/COPRAR to TOS by EDI; email/PDF notice to forwarder, who manually re-keys B/L data.',
    asIsVi: 'BAPLIE/COPRAR gửi EDI tới TOS; báo hàng đến gửi email/PDF khiến Forwarder phải gõ tay lại.',
    toBeEn: 'Shipping line sends manifest & e-D/O data once (EDIFACT/API); PCS checks ISO 6346 & pushes webhook notices.',
    toBeVi: 'Hãng tàu gửi dữ liệu 1 lần (EDIFACT/API); PCS kiểm chuẩn ISO 6346 và đẩy thông báo tự động.',
    removes: 'P1',
  },
  {
    stage: 2,
    nameEn: 'Payment and D/O',
    nameVi: 'Thanh toán & cấp D/O',
    asIsEn: 'Bank transfer proof checked by hand via email; D/O issued late as PDF or per-line e-DO.',
    asIsVi: 'Kiểm tra ủy nhiệm chi thủ công qua email; cấp lệnh D/O chậm dưới dạng PDF hoặc e-DO riêng lẻ.',
    toBeEn: 'Online payment matched automatically via Bank Payment API callback; canonical e-D/O released in PCS.',
    toBeVi: 'Khớp lệnh thanh toán tự động qua API Ngân hàng (callback); giải phóng e-D/O tức thời trên PCS.',
    removes: 'P1, P2',
  },
  {
    stage: 3,
    nameEn: 'Customs & pre-validation',
    nameVi: 'Hải quan & khóa tiền kiểm',
    asIsEn: 'Re-keyed declaration in VNACCS & ePort; VASSCM status unseen by trucker before dispatch.',
    asIsVi: 'Gõ lại tờ khai vào VNACCS & ePort; nhà xe không thấy trạng thái VASSCM trước khi cho xe chạy.',
    toBeEn: 'Declaration stays in VNACCS; VASSCM status event triggers PCS 3-check pre-validation lock (D/O + Customs + Fees).',
    toBeVi: 'Tờ khai giữ tại VNACCS; sự kiện VASSCM kích hoạt khóa tiền kiểm 3 điều kiện (D/O + Hải quan + Phí).',
    removes: 'P2',
  },
  {
    stage: 4,
    nameEn: 'Booking and dispatch',
    nameVi: 'Đặt slot hẹn & điều xe',
    asIsEn: 'Container details sent by telephone or Zalo; zero slot quotas → 42% of trucks surge in two peaks.',
    asIsVi: 'Điều xe qua điện thoại/Zalo không có giờ hẹn → 42% lượng xe dồn cục vào 2 khung cao điểm.',
    toBeEn: 'Forwarder delegates job (consent); trucker books slot (qt = 153/h), gets QR pass; pick-up list & ETA sent to TOS.',
    toBeVi: 'Forwarder ủy quyền trên PCS; nhà xe đặt slot (qt = 153/giờ), nhận mã QR; đẩy danh sách & ETA sang TOS.',
    removes: 'P3, P4',
  },
  {
    stage: 5,
    nameEn: 'Gate-in (QR + OCR)',
    nameVi: 'Cổng vào (Quét QR + OCR)',
    asIsEn: '3.0 min manual paper check & ID re-keying; 8.0% errors sent to 20-min exception lane while queue grows.',
    asIsVi: 'Kiểm giấy & gõ lại mã mất 3,0 phút; 8,0% lỗi bị đẩy sang làn ngoại lệ (20 phút) gây ùn ứ dây chuyền.',
    toBeEn: 'QR scan + OCR of plate & box against Gate Edge Cache (s = 2.0 min, μ = 180/h, φ = 90% pass share, FTR 98.3%).',
    toBeVi: 'Quét mã QR + OCR biển số/mã cont đối chiếu bộ đệm Edge Cache tại cổng (s = 2,0p, μ = 180/giờ, FTR 98,3%).',
    removes: 'P1, P3',
  },
  {
    stage: 6,
    nameEn: 'Yard and gate-out',
    nameVi: 'Bốc xếp bãi & ra cổng',
    asIsEn: 'RTG crane reshuffles boxes without prior ETA; trucks idle emitting CO₂; paper EIR closed.',
    asIsVi: 'Cẩu RTG phải đảo chuyển cont do không biết giờ xe đến; xe nổ máy chờ phát thải CO₂; đóng EIR giấy.',
    toBeEn: 'Box pre-marshalled before slot from TOS feed; gate-out closes digital e-EIR & shares with all parties.',
    toBeVi: 'Container được đảo bãi trước giờ hẹn; ra cổng đóng phiếu e-EIR điện tử đồng bộ cho tất cả các bên.',
    removes: 'P4',
  },
];

type FlowMedium = 'edi' | 'portal' | 'manual' | 'webhook' | 'none';

interface FlowCell {
  from: number;
  to: number;
  medium: FlowMedium;
  labelEn: string;
  labelVi: string;
  detailEn: string;
  detailVi: string;
}

const MATRIX_ACTORS_EN = [
  'Shipping Line',
  'Forwarder',
  'Customs',
  'Trucker',
  'Terminal (TOS/Gate)',
];
const MATRIX_ACTORS_VI = [
  'Hãng tàu',
  'Forwarder',
  'Hải quan',
  'Nhà xe',
  'Cảng (TOS/Cổng)',
];

// Exact 9 inter-organisational flows from Figure 2 (Section 1.3)
const AS_IS_FLOWS: FlowCell[] = [
  {
    from: 0,
    to: 1,
    medium: 'manual',
    labelEn: 'Notice, D/O (Email/PDF/e-DO)',
    labelVi: 'Báo hàng đến, D/O (Email/PDF)',
    detailEn: 'Arrival notice & PDF D/O sent via email; Forwarder manually re-keys B/L & container IDs (Pain point P1).',
    detailVi: 'Giấy báo hàng đến & D/O gửi qua email/PDF; Forwarder phải gõ tay lại dữ liệu (Điểm nghẽn P1).',
  },
  {
    from: 0,
    to: 4,
    medium: 'edi',
    labelEn: 'BAPLIE, COPRAR (Bilateral EDI)',
    labelVi: 'BAPLIE, COPRAR (EDI 1:1)',
    detailEn: 'System-to-system UN/EDIFACT over bilateral channel, requiring custom mapping per pair (Defect D1).',
    detailVi: 'Truyền tự động UN/EDIFACT song phương nhưng mỗi cặp phải duy trì kênh & bảng ánh xạ riêng (Khuyết tật D1).',
  },
  {
    from: 1,
    to: 0,
    medium: 'manual',
    labelEn: 'Payment proof (Bank + Email)',
    labelVi: 'Ủy nhiệm chi (Email)',
    detailEn: 'Bank transfer slip emailed for manual verification before D/O release (Pain point P2).',
    detailVi: 'Gửi chứng từ chuyển khoản qua email chờ nhân viên hãng tàu kiểm thủ công (Điểm nghẽn P2).',
  },
  {
    from: 1,
    to: 2,
    medium: 'portal',
    labelEn: 'Declaration (VNACCS)',
    labelVi: 'Tờ khai (VNACCS)',
    detailEn: 'Web portal keyed manually by Forwarder (Pain point P1; kept in VNACCS in To-Be while PCS reads status).',
    detailVi: 'Cổng khai báo hải quan nhập tay (Ở thiết kế To-Be, tờ khai giữ nguyên tại VNACCS, PCS chỉ đọc trạng thái).',
  },
  {
    from: 1,
    to: 3,
    medium: 'manual',
    labelEn: 'Dispatch order (Phone / Zalo)',
    labelVi: 'Lệnh điều xe (ĐT / Zalo)',
    detailEn: 'Telephone/Zalo dispatch cut off from customs status and gate capacity (Defects D1, D3).',
    detailVi: 'Điều xe qua điện thoại/Zalo tách rời khỏi trạng thái thông quan và năng lực cổng (Khuyết tật D1, D3).',
  },
  {
    from: 1,
    to: 4,
    medium: 'portal',
    labelEn: 'Booking, fees (ePort since 2012)',
    labelVi: 'Đăng ký EIR, phí (ePort 2012)',
    detailEn: 'Terminal portal keyed by hand per terminal; migrated behind PCS Single Sign-On in To-Be.',
    detailVi: 'Cổng riêng từng cảng phải nhập tay lại; sang To-Be được tích hợp đăng nhập một lần (SSO) với PCS.',
  },
  {
    from: 2,
    to: 4,
    medium: 'edi',
    labelEn: 'Clearance status (VASSCM 2018)',
    labelVi: 'Thông quan (VASSCM 2018)',
    detailEn: 'Customs-to-terminal link since 2018 [41], unseen by truckers prior to dispatch (Defect D2).',
    detailVi: 'Kết nối Hải quan – Cảng từ 2018 [41], nhưng tài xế không biết lệnh bị giữ trước khi chạy (Khuyết tật D2).',
  },
  {
    from: 3,
    to: 4,
    medium: 'manual',
    labelEn: 'D/O, EIR, truck (Paper at gate)',
    labelVi: 'Giấy D/O, EIR tại cổng',
    detailEn: 'Zero electronic flow reaches the trucker; TOS sees the truck only at the gate booth (s = 3.0 min, 8% error).',
    detailVi: 'Không có luồng điện tử nào tới nhà xe; TOS chỉ thấy xe tại bốt cổng (s = 3,0 phút, 8% lỗi).',
  },
  {
    from: 4,
    to: 0,
    medium: 'edi',
    labelEn: 'CODECO, COARRI (Batch EDI)',
    labelVi: 'CODECO, COARRI (EDI lô)',
    detailEn: 'Sent hourly or per shift in batches rather than real-time webhooks (Defect D2).',
    detailVi: 'Gửi theo lô hàng giờ hoặc theo ca thay vì đẩy sự kiện tức thời (Khuyết tật D2).',
  },
];

const TO_BE_FLOWS: FlowCell[] = [
  {
    from: 0,
    to: 1,
    medium: 'webhook',
    labelEn: 'Msg 1–2: Manifest & e-D/O Push',
    labelVi: 'Bản tin 1–2: Kế thừa Manifest & e-D/O',
    detailEn: 'Ingested once at T−48h with ISO 6346 check; PCS pushes arrival notice & inherited B/L data to Forwarder.',
    detailVi: 'Tiếp nhận 1 lần ở T−48h kèm kiểm chuẩn ISO 6346; PCS đẩy thông báo và dữ liệu kế thừa cho Forwarder.',
  },
  {
    from: 0,
    to: 4,
    medium: 'webhook',
    labelEn: 'Canonical BAPLIE/COPRAR API',
    labelVi: 'Luồng chuẩn BAPLIE/COPRAR',
    detailEn: 'Mapped once to Cloud PCS Layer 3 translator and synchronised with SNP TOS adaptor.',
    detailVi: 'Ánh xạ 1 lần lên bộ dịch Tầng 3 Cloud PCS và đồng bộ qua bộ chuyển đổi TOS của cảng.',
  },
  {
    from: 1,
    to: 0,
    medium: 'webhook',
    labelEn: 'Msg 3: Bank Payment Callback',
    labelVi: 'Bản tin 3: Callback Ngân hàng',
    detailEn: 'Payment API callback confirms local charges & terminal fees instantaneously — releasing e-D/O.',
    detailVi: 'API Ngân hàng xác nhận thanh toán tức thời qua callback — tự động giải phóng lệnh e-D/O.',
  },
  {
    from: 1,
    to: 2,
    medium: 'portal',
    labelEn: 'VNACCS Declaration (Kept)',
    labelVi: 'Tờ khai VNACCS (Giữ nguyên)',
    detailEn: 'Customs declaration stays legally in VNACCS (Table 15 & 18); PCS links declaration No. without replacing VNACCS.',
    detailVi: 'Tờ khai hải quan giữ nguyên trên VNACCS đúng thẩm quyền (Bảng 15 & 18); PCS chỉ đối chiếu mã tờ khai.',
  },
  {
    from: 1,
    to: 3,
    medium: 'webhook',
    labelEn: 'Msg 6: Consent Job Delegation',
    labelVi: 'Bản tin 6: Ủy quyền Chuyến hàng',
    detailEn: 'Forwarder delegates specific container pick-up right to Trucker tenant (sender owns data [36]).',
    detailVi: 'Forwarder ủy quyền nhận từng container cụ thể cho Nhà xe trên nền tảng (người gửi làm chủ dữ liệu [36]).',
  },
  {
    from: 2,
    to: 3,
    medium: 'webhook',
    labelEn: 'Msg 4–5: VASSCM Lock Alert',
    labelVi: 'Bản tin 4–5: Sự kiện VASSCM',
    detailEn: 'Read-only VASSCM clearance event evaluates 3-condition lock & notifies Trucker before dispatch.',
    detailVi: 'Sự kiện thông quan chỉ đọc từ VASSCM cập nhật khóa 3 điều kiện và báo ngay cho Nhà xe trước khi chạy.',
  },
  {
    from: 2,
    to: 4,
    medium: 'webhook',
    labelEn: 'Msg 4–5: Pre-Validation Status',
    labelVi: 'Bản tin 4–5: Khóa Tiền kiểm',
    detailEn: 'Ensures only customs-released containers receive a valid QR pass synced to the Gate Edge Cache.',
    detailVi: 'Đảm bảo chỉ các container đã thông quan mới được cấp mã QR đồng bộ xuống bộ đệm Edge Cache tại cổng.',
  },
  {
    from: 3,
    to: 4,
    medium: 'webhook',
    labelEn: 'Msg 7–13: Slot (q=153) + QR/OCR',
    labelVi: 'Bản tin 7–13: Đặt Slot + Quét QR',
    detailEn: 'Slot booked (qt = 153/h), pick-up list & ETA sent to TOS (T−4h), valid pass cached locally, QR+OCR scanned in 2.0m.',
    detailVi: 'Đặt slot (qt = 153/giờ), gửi danh sách & ETA sang TOS (T−4h), lưu đệm tại cổng, quét QR+OCR trong 2,0 phút.',
  },
  {
    from: 4,
    to: 0,
    medium: 'webhook',
    labelEn: 'Msg 14–15: Real-Time Closed e-EIR',
    labelVi: 'Bản tin 14–15: Đóng e-EIR Tức thời',
    detailEn: 'Gate-out closes digital e-EIR and publishes webhook events immediately to Line, Forwarder & Trucker.',
    detailVi: 'Khi xe ra cổng, hệ thống đóng phiếu e-EIR điện tử và phát sự kiện tức thời cho Hãng tàu, Forwarder & Nhà xe.',
  },
];

// Exact Final Report Figure 3 (p.16) — 5-Layer Community-Cloud SaaS Architecture
interface FiveLayerSpec {
  layer: number;
  nameEn: string;
  nameVi: string;
  figure3ComponentsEn: string;
  figure3ComponentsVi: string;
  cloudflareProtoMap: string;
  purposeEn: string;
  purposeVi: string;
  painsRemoved: string;
}

const FIVE_CLOUD_LAYERS: FiveLayerSpec[] = [
  {
    layer: 1,
    nameEn: 'Layer 1 — Access',
    nameVi: 'Tầng 1 — Truy cập Đa kênh (Access)',
    figure3ComponentsEn: 'API gateway + Web Application Firewall (WAF), rate limits · Web portal · Mobile back end · EDIFACT endpoint',
    figure3ComponentsVi: 'API Gateway + Tường lửa ứng dụng Web (WAF), giới hạn tần suất · Cổng Web · Mobile Backend · Điểm cuối EDIFACT',
    cloudflareProtoMap: 'Cloudflare Edge WAF / TLS 1.3 + Workers Static Assets (React 19 SPA) + Hono Gateway',
    purposeEn: 'Every community actor connects once through the channel it can afford: EDI for lines, web/mobile for small forwarders & truckers [9].',
    purposeVi: 'Mỗi tác nhân kết nối 1 lần qua kênh phù hợp năng lực: EDI/API cho hãng lớn, Web/App miễn phí cho đại lý và nhà xe nhỏ [9].',
    painsRemoved: 'P1 · D1 (SME Inclusion)',
  },
  {
    layer: 2,
    nameEn: 'Layer 2 — Identity and Consent',
    nameVi: 'Tầng 2 — Định danh & Ủy quyền Dữ liệu (Identity & Consent)',
    figure3ComponentsEn: 'Single Sign-On (OAuth 2.0 / OIDC, MFA) · Role-based access per tenant · Forwarder-to-trucker delegation · Audit log',
    figure3ComponentsVi: 'Đăng nhập một lần SSO (OAuth 2.0 / OIDC, MFA) · Phân quyền RBAC theo thuê bao · Ủy quyền Forwarder–Nhà xe · Nhật ký kiểm toán',
    cloudflareProtoMap: 'Object-Level `tenant_id` Guard + Per-Container RBAC Delegation + Web Crypto HMAC-SHA256',
    purposeEn: 'Enforces "sender owns the data" [36] & OWASP API object-level checks so competitors never see another firm’s containers.',
    purposeVi: 'Thực thi nguyên tắc "người gửi làm chủ dữ liệu" [36] & kiểm tra quyền mức bản ghi theo chuẩn OWASP API Top 10.',
    painsRemoved: 'P2 · R2, R6, R8',
  },
  {
    layer: 3,
    nameEn: 'Layer 3 — Integration',
    nameVi: 'Tầng 3 — Tích hợp & Hướng Sự kiện (Integration)',
    figure3ComponentsEn: 'UN/EDIFACT ↔ JSON translator · REST APIs · Event bus with webhooks (push, no polling) · ISO 6346 check',
    figure3ComponentsVi: 'Bộ dịch UN/EDIFACT ↔ JSON · REST API · Trục sự kiện đẩy Webhook (không hỏi-đáp theo lô) · Kiểm chuẩn ISO 6346',
    cloudflareProtoMap: 'Canonical EDIFACT Parser + Live ISO 6346 Modulo-11 Gatekeeper + Cloudflare Queues Event Bus',
    purposeEn: 'Replaces n(n−1)/2 bilateral mappings with K = n links (Eq. 1), blocks container typos at source, and removes batch delay D2 [11].',
    purposeVi: 'Thay thế n(n−1)/2 kênh riêng bằng K = n kết nối (PT 1), chặn lỗi gõ sai số cont từ gốc và xóa độ trễ theo lô D2 [11].',
    painsRemoved: 'P1, P2 · D1, D2',
  },
  {
    layer: 4,
    nameEn: 'Layer 4 — Community Services (PCS Core + Supporting TAS Module)',
    nameVi: 'Tầng 4 — Dịch vụ Cộng đồng (Lõi PCS + Mô-đun Hỗ trợ TAS)',
    figure3ComponentsEn:
      'PCS services: e-D/O release · payment matching · customs status · pre-validation lock · notifications · e-EIR · KPI dashboard | Supporting TAS module: slot quotas per hour (qt=153) · booking · QR gate pass · no-show rules',
    figure3ComponentsVi:
      'Dịch vụ PCS: cấp e-D/O · khớp thanh toán · trạng thái hải quan · khóa tiền kiểm 3 ĐK · e-EIR · bảng KPI | Mô-đun TAS hỗ trợ: hạn ngạch giờ (qt=153) · đặt lịch · mã QR qua cổng · quy tắc chống bỏ slot',
    cloudflareProtoMap: 'PCS Domain Services + `SlotCoordinatorDO` (SQLite Durable Object + T−4h Soft-Hold Alarm)',
    purposeEn: 'Links document flow to physical truck flow: QR pass issued ONLY when D/O + Customs + Fees are valid, feeding confirmed slots to TOS.',
    purposeVi: 'Khép kín luồng chứng từ và luồng xe vật lý: chỉ cấp mã QR khi đủ 3 điều kiện và gửi danh sách slot sang TOS để đảo bãi.',
    painsRemoved: 'P1–P4 · D3 [12, 42]',
  },
  {
    layer: 5,
    nameEn: 'Layer 5 — Multi-Tenant Data & In-Country Storage',
    nameVi: 'Tầng 5 — Dữ liệu Đa thuê bao & Lưu trữ Nội địa',
    figure3ComponentsEn: 'Multi-tenant database (every record carries a tenant ID) · Separate keys for personal data · Event store · Encrypted documents · Versioned immutable backups',
    figure3ComponentsVi: 'CSDL đa thuê bao (gắn tenant_id mọi bản ghi) · Khóa mã hóa riêng cho dữ liệu cá nhân · Kho sự kiện · Chứng từ mã hóa · Sao lưu bất biến đa phiên bản',
    cloudflareProtoMap: 'Cloudflare D1 (Time Travel PITR) + Cloudflare R2 (Immutable Signed e-EIR Archive)',
    purposeEn: 'Primary data hosted in Viet Nam (e.g. AWS Hanoi Local Zone [3]) complying with PDP Law 91/2025/QH15 [29] & Cyber Law 116/2025/QH15 [28].',
    purposeVi: 'Lưu trữ dữ liệu chính tại Việt Nam (như AWS Hanoi Local Zone [3]), tuân thủ Luật BVDLCN 91/2025/QH15 & Luật ANM 116/2025/QH15.',
    painsRemoved: 'Compliance · R6–R9',
  },
];

// Exact Final Report Table 14 (p.15) — Recovery targets by service
const RECOVERY_TARGETS_TABLE14 = [
  {
    serviceEn: 'Gate validation and pass list',
    serviceVi: 'Xác thực cổng & danh sách thẻ QR hợp lệ',
    ifStopsEn: 'Trucks queue immediately at the gate',
    ifStopsVi: 'Xe ùn tắc ngay lập tức trước cổng cảng',
    patternEn: 'Active/active in two zones + 4h local gate edge cache',
    patternVi: 'Active/active trên 2 vùng (Zone A/B) + bộ đệm Edge Cache 4 giờ tại cổng',
    rto: '≤ 5 min',
    rpo: '≈ 0',
  },
  {
    serviceEn: 'Slot booking, e-D/O release',
    serviceVi: 'Đặt lịch hẹn TAS & phát hành e-D/O',
    ifStopsEn: 'New bookings and releases halt',
    ifStopsVi: 'Tạm ngưng đặt chỗ mới và giải phóng lệnh',
    patternEn: 'Warm standby in a second geographic location (DR site)',
    patternVi: 'Dự phòng ấm (Warm standby) tại địa điểm thứ hai (DR site)',
    rto: '≤ 1 h',
    rpo: '≤ 5 min',
  },
  {
    serviceEn: 'Tracking and notifications',
    serviceVi: 'Theo dõi hành trình & thông báo sự kiện',
    ifStopsEn: 'Container status briefly stale',
    ifStopsVi: 'Trạng thái cập nhật chậm tạm thời',
    patternEn: 'Pilot light; queued events replayed from event store',
    patternVi: 'Pilot light; phát lại sự kiện từ hàng đợi lưu trữ',
    rto: '≤ 4 h',
    rpo: '≤ 15 min',
  },
  {
    serviceEn: 'Invoicing and KPI reports',
    serviceVi: 'Đối soát hóa đơn phí & báo cáo KPI',
    ifStopsEn: 'Billing batch can wait safely',
    ifStopsVi: 'Có thể chờ mà không ảnh hưởng vận hành cổng',
    patternEn: 'Versioned immutable backup and restore',
    patternVi: 'Sao lưu bất biến đa phiên bản & khôi phục (Backup & restore)',
    rto: '≤ 24 h',
    rpo: '≤ 24 h',
  },
];

// Exact Final Report Table 18 (p.20) — 8 Integration points with existing systems
const INTEGRATION_POINTS_TABLE18 = [
  {
    systemEn: '1. TOS TOPX / TOPOVN (SNP)',
    systemVi: '1. Hệ thống TOS TOPX / TOPOVN (SNP)',
    interfaceEn: 'Adaptor: receives slots, ETAs, pick-up lists; publishes yard & gate events',
    interfaceVi: 'Bộ chuyển đổi (Adaptor): nhận slot, ETA, danh sách bốc hàng; phát sự kiện bãi & cổng',
    changeEn: 'Build adaptor with message queue; joint testing (on-premises kept)',
    changeVi: 'Xây dựng Adaptor gắn hàng đợi tin nhắn; kiểm thử liên thông (giữ TOS tại cảng)',
    risk: 'Delay (R5)',
  },
  {
    systemEn: '2. ePort / e-DO Portal (SNP, since 2012/2019)',
    systemVi: '2. Cổng ePort (2012) / e-DO (2019–2020)',
    interfaceEn: 'Single sign-on (SSO); core functions move behind the Cloud PCS',
    interfaceVi: 'Đăng nhập một lần (SSO); chuyển dần tác vụ về một cửa trên Cloud PCS',
    changeEn: 'Staged migration plan; historic records kept readable',
    changeVi: 'Lộ trình chuyển đổi theo giai đoạn; giữ nguyên khả năng tra cứu lịch sử',
    risk: 'User confusion',
  },
  {
    systemEn: '3. Gate: Autogate OCR (2024) & Booths',
    systemVi: '3. Cổng: Autogate OCR (2024) & Bốt cổng',
    interfaceEn: 'OCR plate/box checked against valid-pass list in local 4h Edge Cache',
    interfaceVi: 'Đối chiếu kết quả OCR biển số/cont với danh sách thẻ hợp lệ trong Edge Cache 4h',
    changeEn: 'Install QR readers on every lane (40M VND/lane); offline mode; face images stay at edge',
    changeVi: 'Lắp đầu đọc QR mọi làn (40 triệu/làn); chế độ chạy offline; ảnh khuôn mặt giữ tại biên',
    risk: 'Outage (R6, R7)',
  },
  {
    systemEn: '4. Shipping-Line Systems',
    systemVi: '4. Hệ thống của các Hãng tàu',
    interfaceEn: 'UN/EDIFACT (BAPLIE/COPRAR/CODECO) or REST API mapped once to platform',
    interfaceVi: 'UN/EDIFACT hoặc REST API ánh xạ 1 lần duy nhất lên nền tảng PCS',
    changeEn: 'One canonical mapping per line (15 lines × 1.5 PM), not per pair',
    changeVi: 'Mỗi hãng chỉ tích hợp 1 lần (15 hãng × 1,5 tháng công), xóa bỏ nối từng cặp',
    risk: 'Reluctance (R2)',
  },
  {
    systemEn: '5. Forwarder ERP or Excel',
    systemVi: '5. Hệ thống ERP / Excel của Forwarder',
    interfaceEn: 'REST API for large forwarders; free bilingual web forms for SMEs',
    interfaceVi: 'REST API cho đại lý lớn; biểu mẫu Web tiếng Việt miễn phí cho doanh nghiệp nhỏ',
    changeEn: 'Onboarding with associations & 8h document staff training',
    changeVi: 'Đồng hành cùng hiệp hội & đào tạo 8 giờ cho nhân viên chứng từ',
    risk: 'Adoption (R1)',
  },
  {
    systemEn: '6. Customs VNACCS / VASSCM (2018)',
    systemVi: '6. Hải quan VNACCS / VASSCM (2018)',
    interfaceEn: 'Read-only clearance status subscription feeding the 3-condition lock',
    interfaceVi: 'Đăng ký nhận trạng thái thông quan chỉ đọc cho khóa tiền kiểm 3 điều kiện',
    changeEn: 'Inter-agency data-sharing agreement (declaration stays inside VNACCS)',
    changeVi: 'Thỏa thuận chia sẻ dữ liệu (tờ khai hải quan vẫn nằm tại VNACCS)',
    risk: 'Reluctance (R2)',
  },
  {
    systemEn: '7. Commercial Banks',
    systemVi: '7. Ngân hàng Thương mại',
    interfaceEn: 'Payment API with instant signed webhook callbacks (Msg 3)',
    interfaceVi: 'API Thanh toán kèm callback xác nhận phí tức thời (Bản tin số 3)',
    changeEn: 'Integration contracts with 2–3 settlement banks (15 PM)',
    changeVi: 'Ký kết kết nối API với 2–3 ngân hàng thanh toán (15 tháng công)',
    risk: 'Low',
  },
  {
    systemEn: '8. Trucking Companies & Drivers',
    systemVi: '8. Doanh nghiệp Vận tải & Tài xế',
    interfaceEn: 'Mobile app or web portal; scannable QR gate pass (0 VND booking fee)',
    interfaceVi: 'Ứng dụng di động / Web; nhận mã QR qua cổng (0 đồng phí đặt lịch)',
    changeEn: 'Dispatcher 8h training + 1h driver video & on-site kiosk help',
    changeVi: 'Đào tạo 8h cho điều vận + video 1h & hỗ trợ tại cổng cho tài xế',
    risk: 'Compliance (R3)',
  },
];

export const OverviewPage: React.FC<OverviewPageProps> = ({ onNavigate }) => {
  const { t } = useLanguage();
  const [orgCountN, setOrgCountN] = useState<number>(20);
  const [matrixMode, setMatrixMode] = useState<'as-is' | 'to-be'>('as-is');
  const [selectedCell, setSelectedCell] = useState<FlowCell | null>(AS_IS_FLOWS[0]);
  const [activeLayer, setActiveLayer] = useState<number>(4);

  const channelStats = useMemo(() => {
    const res = computeChannelCounts(orgCountN);
    return {
      bilateral: res.bilateral,
      platform: res.platform,
      reductionPct: res.reductionPercent,
    };
  }, [orgCountN]);

  const scalingSeries = useMemo(() => {
    const points = [6, 10, 20, 40, 60, 100, 150, 200];
    return points.map((n) => ({
      n,
      bilateral: (n * (n - 1)) / 2,
      platform: n,
    }));
  }, []);

  const currentFlows = matrixMode === 'as-is' ? AS_IS_FLOWS : TO_BE_FLOWS;

  const getCellFlow = (rowIdx: number, colIdx: number): FlowCell | undefined =>
    currentFlows.find((f) => f.from === rowIdx && f.to === colIdx);

  const currentLayerSpec =
    FIVE_CLOUD_LAYERS.find((l) => l.layer === activeLayer) ?? FIVE_CLOUD_LAYERS[3];

  return (
    <div className="space-y-8">
      {/* Section 0: Executive Hero + Official Final Report S0 -> S3 Headline KPIs */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-sky-950 px-6 py-5 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
              <Sparkles className="w-3.5 h-3.5" />
              {t(
                'Official Final Report · Sections 1–3 (CLO1 & CLO2) · 200-Day Verified DES',
                'Báo cáo Cuối kỳ Chính thức · Chương 1–3 (CLO1 & CLO2) · Mô phỏng DES 200 Ngày'
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              {t(
                'Connecting Cat Lai’s Siloed Digital Systems via Hybrid Community-Cloud PCS & TAS',
                'Liên thông Hệ sinh thái Tân Cảng – Cát Lái bằng Cloud PCS Lai 5 Tầng & Đặt lịch TAS'
              )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {t(
                'Tan Cang – Cat Lai (~16,400 trucks/day, 2–3 h peak waits [24]) already runs TOPX (2008), ePort (2012), TOPOVN (2015), VASSCM (2018), e-DO (2019–2020), and Gate C OCR (May 2024) [16, 30, 37, 41] — yet paper and queues persist because platforms do not interoperate. Pairing a Viet Nam-hosted Community-Cloud PCS with a Pre-Validated TAS delivers ~575.3 bn VND/yr in whole-terminal benefits (Base NPV 2,929 bn VND, BCR 31.1; Pessimistic BCR 4.5).',
                'Tân Cảng – Cát Lái (~16.400 xe/ngày, chờ cổng 2–3 giờ [24]) đã vận hành TOPX (2008), ePort (2012), TOPOVN (2015), VASSCM (2018), e-DO (2019–2020) và OCR Cổng C (05/2024) — nhưng giấy tờ và ùn tắc vẫn tồn tại do thiếu tính liên thông. Kết hợp Cloud PCS đặt tại Việt Nam với mô-đun TAS có khóa tiền kiểm mang lại ~575,3 tỷ VNĐ lợi ích/năm toàn cảng (NPV cơ sở 2.929 tỷ VNĐ, BCR 31,1; kịch bản bi quan BCR vẫn đạt 4,5).'
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <a
              href="/Group12_Final_Model.xlsx"
              download="Group12_Final_Model.xlsx"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t('Download Final Excel Model (.xlsx)', 'Tải Bảng tính Mô hình Cuối kỳ (.xlsx)')}</span>
            </a>
            <button
              type="button"
              onClick={() => onNavigate?.('pcs')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold shadow-sm transition cursor-pointer"
            >
              <span>{t('Launch Cloud PCS', 'Mở Cổng Cloud PCS')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Final Report Table 24 Headline KPIs Strip (S0 As-Is -> S3 To-Be across 200 DES Days) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/80">
          <div className="p-3.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              {t('Gate Cluster (DES)', 'Cụm Cổng (200 ngày DES)')}
            </div>
            <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
              {AS_IS_PARAMS.N.toLocaleString()} <span className="text-xs font-normal text-slate-500">{t('visits/d', 'xe/ngày')}</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {t('L=6 · μ: 120 → 180/h', 'L=6 làn · μ: 120 → 180/giờ')}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              {t('KPI 1 · TTT (−41.3%)', 'KPI 1 · TTT (−41,3%)')}
            </div>
            <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
              <span className="text-rose-600">58.5</span> → <span className="text-emerald-600">34.3m</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {t('W̄: 23.5 → 0.31 min', 'Chờ cổng W̄: 23,5 → 0,31p')}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              {t('KPI 2 · Qmax (−96.3%)', 'KPI 2 · Qmax (−96,3%)')}
            </div>
            <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
              <span className="text-rose-600">121</span> → <span className="text-emerald-600">4.5</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {t('95th-pct: 158 → 10 trucks', 'Phân vị 95%: 158 → 10 xe')}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              {t('KPI 3 · FTR (+6.3 pts)', 'KPI 3 · FTR (+6,3 điểm %)')}
            </div>
            <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
              <span className="text-amber-600">92.0%</span> → <span className="text-emerald-600">98.3%</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {t('φ = 90% pass, ev = 1%', 'φ = 90% có thẻ, ev = 1%')}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              {t('KPI 4 · Cadmin (−59.8%)', 'KPI 4 · Cadmin (−59,8%)')}
            </div>
            <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
              <span className="text-rose-600">21,667</span> → <span className="text-emerald-600">8,710₫</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {t('Incl. φ·fp = 2,644₫ fee', 'Đã gồm phí nền tảng 2.644₫')}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">
              {t('KPI 5 · Eidle (−65.3%)', 'KPI 5 · Eidle (−65,3%)')}
            </div>
            <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
              <span className="text-rose-600">4.91</span> → <span className="text-emerald-600">1.70 kg</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {t('−19,200 t CO₂ & 7.2M L/yr', 'Giảm 19.200 tấn CO₂/năm')}
            </div>
          </div>
        </div>
      </section>

      {/* Section 0B: Summary & Main Changes Since the Mid-Term Report (Table 3 — Trần Hà Anh) */}
      <section className="bg-white rounded-2xl border border-sky-200 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <History className="w-5 h-5 text-sky-600" />
              <h3 className="text-lg font-bold text-slate-900">
                {t(
                  'Summary & Main Changes Since the Mid-Term Report (Table 3, p. vi)',
                  'Tóm tắt & Các Cập nhật Chính từ Báo cáo Giữa kỳ lên Cuối kỳ (Bảng 3, trang vi)'
                )}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'Authorship: Trần Hà Anh (23070526) — Demonstrates transparent revision from Week 2 feedback while preserving unchanged KPI definitions.',
                'Phụ trách: Trần Hà Anh (23070526) — Thể hiện rõ việc tiếp thu phản hồi giữa kỳ và giữ nguyên định nghĩa gốc của cả 5 KPI.'
              )}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 self-start">
            {t('Fluid Verification: 19.57m vs. 19.47m (−0.5%)', 'Kiểm chứng Fluid vs DES tất định: −0,5%')}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {CHANGES_SINCE_MIDTERM.map((item) => (
            <div
              key={item.areaEn}
              className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5"
            >
              <div className="text-xs font-bold text-sky-900 uppercase tracking-wide">
                {t(item.areaEn, item.areaVi)}
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {t(item.detailEn, item.detailVi)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 1: Stakeholders & Conflicting Goals (Final Report Table 4) */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-sky-600" />
              <h3 className="text-lg font-bold text-slate-900">
                {t(
                  '1. Operating Context, Stakeholders & Conflicting Goals (Table 4)',
                  '1. Bối cảnh Tân Cảng – Cát Lái, Các Tác nhân & Xung đột Mục tiêu (Bảng 4)'
                )}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'Authorship: Trần Hà Anh (23070526) — Section 1.1 · Equal-scope setting: one container terminal community, import pick-up process, vs. Bilateral EDI/Email.',
                'Phụ trách: Trần Hà Anh (23070526) — Mục 1.1 · Đúng phạm vi: 1 cộng đồng cảng, quy trình lấy container nhập, đối chứng với EDI song phương/Email.'
              )}
            </p>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
            {t('ePort (2012) · e-DO (2019–2020) · Gate C OCR (2024)', 'ePort (2012) · e-DO (2019–2020) · OCR Cổng C (2024)')}
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-900 text-slate-100">
                <th className="py-3 px-3.5 font-semibold">{t('Stakeholder', 'Tác nhân')}</th>
                <th className="py-3 px-3.5 font-semibold">{t('Role in Process', 'Vai trò')}</th>
                <th className="py-3 px-3.5 font-semibold">{t('Current As-Is Tech', 'Công nghệ Hiện tại')}</th>
                <th className="py-3 px-3.5 font-semibold">{t('Goal & Conflict', 'Mục tiêu & Mâu thuẫn')}</th>
                <th className="py-3 px-3.5 font-semibold">{t('To-Be Cloud PCS + TAS Effect', 'Hiệu quả Thiết kế To-Be')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {STAKEHOLDERS.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/90 transition">
                  <td className="py-3 px-3.5 align-top font-semibold text-slate-900">
                    <div>{t(row.actorEn, row.actorVi)}</div>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 text-slate-600 border border-slate-200">
                      {row.badge}
                    </span>
                  </td>
                  <td className="py-3 px-3.5 align-top text-slate-700">{t(row.roleEn, row.roleVi)}</td>
                  <td className="py-3 px-3.5 align-top font-mono text-xs text-slate-600">
                    {t(row.asIsTechEn, row.asIsTechVi)}
                  </td>
                  <td className="py-3 px-3.5 align-top text-rose-700 bg-rose-50/40">
                    {t(row.conflictEn, row.conflictVi)}
                  </td>
                  <td className="py-3 px-3.5 align-top text-emerald-800 bg-emerald-50/40 font-medium">
                    {t(row.toBeGainEn, row.toBeGainVi)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: As-Is vs To-Be Stage-by-Stage BPMN Comparison (Table 5, Table 7, Table 15) */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div>
          <div className="flex items-center gap-2">
            <Workflow className="w-5 h-5 text-sky-600" />
            <h3 className="text-lg font-bold text-slate-900">
              {t(
                '2. Six-Stage Process Comparison: As-Is BPMN (Figure 1) vs. To-Be BPMN (Figure 4 & Table 15)',
                '2. Đối sánh 6 Công đoạn BPMN: Quy trình Hiện tại (Hình 1) vs. Quy trình Đề xuất (Hình 4 & Bảng 15)'
              )}
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {t(
              'Authorship: Trần Hà Anh (Sections 1.2 & 3.2), Lưu Bảo Châu (Defects D1–D3 & Pain Points P1–P4), Tống Thị Thanh Tuyền (Virginia [42] & LA/LB [12] TAS Synthesis).',
              'Phụ trách: Trần Hà Anh (Mục 1.2 & 3.2), Lưu Bảo Châu (Khuyết tật D1–D3 & P1–P4), Tống Thị Thanh Tuyền (Tổng hợp thực nghiệm cảng Virginia [42] & LA/LB [12]).'
            )}
          </p>
        </div>

        {/* 3 Structural Defects + Empirical Anchor Cards (Table 9 & Table 11) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5">
            <div className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
              <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0" />
              {t('D1 · Terminal-Centric Islands', 'D1 · Ốc đảo Số quanh Cảng')}
            </div>
            <p className="text-xs text-rose-900/80 mt-1 leading-relaxed">
              {t(
                'Large lines use 1:1 EDI, while SME forwarders & truckers key B/L data 4 times across portals (causes P1, P2; KPI 3, 4).',
                'Hãng lớn dùng EDI riêng, còn đại lý và nhà xe nhỏ phải nhập tay lại 4 lần qua các cổng rời rạc (gây P1, P2; giảm KPI 3, 4).'
              )}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5">
            <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
              <AlertOctagon className="w-4 h-4 text-amber-600 shrink-0" />
              {t('D2 · Batch & Pull Latency', 'D2 · Truyền Lô & Hỏi-Đáp')}
            </div>
            <p className="text-xs text-amber-900/80 mt-1 leading-relaxed">
              {t(
                'CODECO/COARRI run hourly/per shift and portals must be polled, so vessel delays & customs holds reach truckers late.',
                'Bản tin EDI gửi theo lô hàng giờ/ca và cổng phải tra cứu tay, khiến thông tin giữ hàng đến tài xế quá muộn.'
              )}
            </p>
          </div>
          <div className="rounded-xl bg-orange-50 border border-orange-200 p-3.5">
            <div className="text-xs font-bold text-orange-900 flex items-center gap-1.5">
              <AlertOctagon className="w-4 h-4 text-orange-600 shrink-0" />
              {t('D3 · Doc–Truck Disconnect', 'D3 · Đứt gãy Chứng từ – Xe')}
            </div>
            <p className="text-xs text-orange-900/80 mt-1 leading-relaxed">
              {t(
                'TOS sees a truck only at the gate booth. PCS alone fixes docs, while TAS alone shifts 27% of trucks by 3.6h — both are needed!',
                'TOS chỉ thấy xe tại cổng. PCS đơn lẻ không chặn đỉnh xe; TAS đơn lẻ đẩy 27% xe lệch 3,6 giờ — bắt buộc kết hợp cả hai!'
              )}
            </p>
          </div>
          <div className="rounded-xl bg-sky-50 border border-sky-200 p-3.5">
            <div className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-sky-600 shrink-0" />
              {t('LA/LB [12] & Virginia [42] Proof', 'Thực chứng LA/LB [12] & Virginia [42]')}
            </div>
            <p className="text-xs text-sky-900/80 mt-1 leading-relaxed">
              {t(
                'LA/LB failed without doc links [12]; Port of Virginia made slots mandatory with dedicated lanes, cutting gate time 6 → ≤3 min & raising compliance to 96–100% [42].',
                'LA/LB thất bại do tách rời chứng từ [12]; Cảng Virginia bắt buộc đặt lịch kèm làn ưu tiên giúp giảm xử lý cổng 6 → ≤3 phút [42].'
              )}
            </p>
          </div>
        </div>

        {/* Exact Table 15 Stage Comparison */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="py-3 px-3.5 font-semibold w-44">{t('Stage (Fig. 1 & 4)', 'Công đoạn (Hình 1 & 4)')}</th>
                <th className="py-3 px-3.5 font-semibold">{t('As-Is Process (Manual / Siloed)', 'Hiện trạng As-Is (Thủ công / Rời rạc)')}</th>
                <th className="py-3 px-3.5 font-semibold">{t('To-Be Process (Cloud PCS + TAS)', 'Thiết kế To-Be (Cloud PCS + TAS)')}</th>
                <th className="py-3 px-3.5 font-semibold text-center w-28">{t('Removes', 'Xóa điểm nghẽn')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {STAGE_COMPARISON_TABLE15.map((st) => (
                <tr key={st.stage} className="hover:bg-slate-50 transition">
                  <td className="py-3 px-3.5 font-bold text-slate-900 align-top">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] mr-1.5">
                      {st.stage}
                    </span>
                    {t(st.nameEn, st.nameVi)}
                  </td>
                  <td className="py-3 px-3.5 text-rose-900 bg-rose-50/30 align-top">
                    {t(st.asIsEn, st.asIsVi)}
                  </td>
                  <td className="py-3 px-3.5 text-emerald-950 bg-emerald-50/30 font-medium align-top">
                    {t(st.toBeEn, st.toBeVi)}
                  </td>
                  <td className="py-3 px-3.5 text-center align-top">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      {st.removes}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Channel Scaling n(n-1)/2 vs n + Flow Matrix + Official Downloads (.xlsx & .drawio) */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <GitCompare className="w-5 h-5 text-sky-600" />
              <h3 className="text-lg font-bold text-slate-900">
                {t(
                  '3. Information-Flow Matrix (Figure 2 & Figure 6) & Channel Count Eq. (1)',
                  '3. Ma trận Luồng Thông tin (Hình 2 & Hình 6) & Độ phức tạp Kênh Phương trình (1)'
                )}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'Authorship: Lưu Bảo Châu (23070252) — Sections 1.3, 2.1 & 3.4 · Table 6, Table 9 Global Benchmarks (Portbase €245M/yr, Dubai, Cotonou 269h→3h).',
                'Phụ trách: Lưu Bảo Châu (23070252) — Mục 1.3, 2.1 & 3.4 · Bảng 6, Bảng 9 Đối sánh Quốc tế (Portbase tiết kiệm €245M/năm, Dubai, Cotonou 269h→3h).'
              )}
            </p>
          </div>

          {/* Official Artifact Downloads (.xlsx + .drawio) */}
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/diagrams/catlai_data_sharing_map.drawio"
              download="catlai_data_sharing_map.drawio"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('Fig. 2 & 6 Data-Sharing Map (.drawio)', 'Sơ đồ Chia sẻ Dữ liệu Hình 2 & 6 (.drawio)')}</span>
            </a>
            <a
              href="/diagrams/catlai_4layer_architecture.drawio"
              download="catlai_4layer_architecture.drawio"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold shadow-xs transition"
            >
              <Download className="w-3.5 h-3.5 text-cyan-300" />
              <span>{t('Fig. 3 5-Layer Architecture (.drawio)', 'Kiến trúc 5 Tầng Hình 3 (.drawio)')}</span>
            </a>
          </div>
        </div>

        {/* Interactive Channel Calculator + Scaling Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {t('Equation (1) & Table 6 Explorer', 'Trình tính Kênh – PT (1) & Bảng 6')}
              </span>
              <code className="text-xs bg-slate-900 text-sky-300 px-2 py-0.5 rounded font-mono">
                K = n(n−1)/2 vs. n
              </code>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
                <span>{t('Organisations (n):', 'Số lượng Tổ chức (n):')}</span>
                <span className="font-mono text-sm font-bold text-sky-700">
                  n = {orgCountN.toLocaleString()}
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
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {[
                  { n: 6, labelEn: 'n=6 Groups (15 vs 6)', labelVi: 'n=6 Nhóm (15 vs 6)' },
                  { n: 10, labelEn: 'n=10 (45 vs 10)', labelVi: 'n=10 (45 vs 10)' },
                  { n: 20, labelEn: 'n=20 (190 vs 20)', labelVi: 'n=20 (190 vs 20)' },
                  { n: 150, labelEn: 'n=150 SME Cluster', labelVi: 'n=150 Cụm SME' },
                  { n: 1000, labelEn: 'n=1,000 Cat Lai', labelVi: 'n=1.000 Cát Lái' },
                  { n: 6000, labelEn: 'n=6,000 Portbase [2]', labelVi: 'n=6.000 Portbase [2]' },
                ].map((preset) => (
                  <button
                    key={preset.n}
                    type="button"
                    onClick={() => setOrgCountN(preset.n)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                      orgCountN === preset.n
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {t(preset.labelEn, preset.labelVi)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-lg border border-rose-200 p-3">
                <div className="text-[11px] font-semibold text-rose-700">
                  {t('Bilateral EDI: n(n−1)/2', 'EDI Song phương: n(n−1)/2')}
                </div>
                <div className="text-xl font-bold font-mono text-rose-600 mt-1">
                  {channelStats.bilateral.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {t('1:1 mappings & tests', 'Kênh & ánh xạ từng cặp')}
                </div>
              </div>
              <div className="bg-white rounded-lg border border-emerald-200 p-3">
                <div className="text-[11px] font-semibold text-emerald-700">
                  {t('Shared Cloud PCS: K = n', 'Cloud PCS Dùng chung: K = n')}
                </div>
                <div className="text-xl font-bold font-mono text-emerald-600 mt-1">
                  {channelStats.platform.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {t(
                    `−${channelStats.reductionPct.toFixed(1)}% channels`,
                    `Giảm ${channelStats.reductionPct.toFixed(1)}% số kênh`
                  )}
                </div>
              </div>
            </div>

            {/* Global PCS Evidence Summary (Table 9) */}
            <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-1.5 text-[11px] text-slate-600">
              <div className="text-xs font-bold text-slate-800">
                {t(
                  'Global PCS Outcomes & Fee Benchmarks (Table 9)',
                  'Bằng chứng Thực tế Hệ thống PCS Thế giới (Bảng 9)'
                )}
              </div>
              <div>
                <strong className="text-slate-800">Portbase (NL) [2, 34, 44]:</strong>{' '}
                {t(
                  'Saves €245M/yr across >6,000 firms on AWS; €0.40/box fee (~11,668 VND) vs. Group 12 cost-recovery fp = 2,937 VND.',
                  'Tiết kiệm €245 triệu/năm cho >6.000 DN trên AWS; phí €0,40/cont (~11.668đ) so với mức thu hồi vốn fp = 2.937đ của Nhóm 12.'
                )}
              </div>
              <div>
                <strong className="text-slate-800">Dubai & Djibouti [44]:</strong>{' '}
                {t(
                  '42.47M paper exchanges removed in Dubai; 1–2 min online booking in Djibouti.',
                  'Xóa bỏ 42,47 triệu chứng từ giấy tại Dubai; đặt lịch 1–2 phút tại Djibouti.'
                )}
              </div>
              <div>
                <strong className="text-slate-800">Cotonou (Benin) [36]:</strong>{' '}
                {t(
                  'Truck stay time cut from 269 h to 3 h within 1 year of PCS launch.',
                  'Giảm thời gian lưu xe tải từ 269 giờ xuống 3 giờ chỉ sau 1 năm vận hành PCS.'
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-sm font-bold text-slate-900">
              {t(
                'Pairwise EDI Channel Growth n(n−1)/2 vs. Single-Connection Cloud Hub (n)',
                'Đồ thị Tăng trưởng Kênh Kết nối Song phương n(n−1)/2 so với Cloud Hub (n)'
              )}
            </h4>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={scalingSeries} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="n" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val: number, name: string) => [
                      val.toLocaleString(),
                      name === 'bilateral'
                        ? t('Bilateral n(n−1)/2', 'EDI Song phương n(n−1)/2')
                        : t('Cloud PCS (n)', 'Cloud PCS (n)'),
                    ]}
                  />
                  <Legend
                    formatter={(value) =>
                      value === 'bilateral'
                        ? t('Bilateral EDI Channels n(n−1)/2', 'Số kênh EDI Song phương n(n−1)/2')
                        : t('Cloud PCS Connections (n)', 'Số kết nối Cloud PCS (n)')
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="bilateral"
                    stroke="#e11d48"
                    fill="#fda4af"
                    fillOpacity={0.35}
                    strokeWidth={2.5}
                  />
                  <Area
                    type="monotone"
                    dataKey="platform"
                    stroke="#059669"
                    fill="#6ee7b7"
                    fillOpacity={0.45}
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Interactive 5x5 Information-Flow Matrix */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h4 className="text-sm sm:text-base font-bold text-slate-900">
                {t(
                  'Interactive 5×5 Flow Matrix: As-Is (Figure 2) vs. To-Be Hub Flows (Figure 5 & 6)',
                  'Ma trận Luồng Thông tin 5×5 Tương tác: Hiện trạng (Hình 2) vs. Qua Trục Cloud PCS (Hình 5 & 6)'
                )}
              </h4>
              <p className="text-xs text-slate-500">
                {t(
                  'In As-Is: 3 EDI/VASSCM links, 2 manual portals, 4 email/phone/paper flows, and 0 electronic links to the trucker.',
                  'Ở As-Is: 3 luồng tự động EDI/VASSCM, 2 cổng nhập tay, 4 luồng email/Zalo/giấy gõ lại và 0 luồng điện tử tới nhà xe.'
                )}
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
              <button
                type="button"
                onClick={() => {
                  setMatrixMode('as-is');
                  setSelectedCell(AS_IS_FLOWS[0]);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  matrixMode === 'as-is'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('As-Is Matrix (Figure 2)', 'Ma trận Hiện trạng (Hình 2)')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMatrixMode('to-be');
                  setSelectedCell(TO_BE_FLOWS[7]);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  matrixMode === 'to-be'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('To-Be Cloud PCS + TAS (Fig. 5–6)', 'Ma trận To-Be Cloud PCS + TAS')}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs border-collapse min-w-[720px]">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="p-2.5 text-left font-semibold border-r border-slate-700 w-36">
                    {t('From ↓  \\  To →', 'Từ ↓  \\  Tới →')}
                  </th>
                  {MATRIX_ACTORS_EN.map((actorEn, idx) => (
                    <th key={actorEn} className="p-2.5 text-center font-semibold border-r border-slate-800 last:border-r-0">
                      {t(actorEn, MATRIX_ACTORS_VI[idx])}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {MATRIX_ACTORS_EN.map((rowActorEn, rIdx) => (
                  <tr key={rowActorEn}>
                    <td className="p-2.5 font-bold bg-slate-50 text-slate-800 border-r border-slate-200">
                      {t(rowActorEn, MATRIX_ACTORS_VI[rIdx])}
                    </td>
                    {MATRIX_ACTORS_EN.map((_, cIdx) => {
                      if (rIdx === cIdx) {
                        return (
                          <td
                            key={cIdx}
                            className="p-2 text-center bg-slate-100/80 text-slate-400 font-mono text-[11px] border-r border-slate-200 last:border-r-0"
                          >
                            —
                          </td>
                        );
                      }
                      const flow = getCellFlow(rIdx, cIdx);
                      if (!flow) {
                        return (
                          <td
                            key={cIdx}
                            className="p-2 text-center bg-white text-slate-300 text-[11px] border-r border-slate-200 last:border-r-0"
                          >
                            {t('No direct flow', 'Không có luồng')}
                          </td>
                        );
                      }
                      const isSelected =
                        selectedCell?.from === rIdx && selectedCell?.to === cIdx;
                      const styleByMedium: Record<FlowMedium, string> = {
                        edi: 'bg-sky-50 border-sky-300 text-sky-900 hover:bg-sky-100',
                        portal: 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100',
                        manual: 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100',
                        webhook: 'bg-emerald-50 border-emerald-400 text-emerald-900 hover:bg-emerald-100',
                        none: 'bg-slate-50 border-slate-200 text-slate-400',
                      };
                      return (
                        <td
                          key={cIdx}
                          className="p-1.5 border-r border-slate-200 last:border-r-0 align-stretch"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedCell(flow)}
                            className={`w-full h-full text-left p-2 rounded-lg border transition cursor-pointer ${
                              styleByMedium[flow.medium]
                            } ${isSelected ? 'ring-2 ring-slate-900 font-bold' : 'font-medium'}`}
                          >
                            <div className="text-[11px] leading-snug">
                              {t(flow.labelEn, flow.labelVi)}
                            </div>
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
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 text-xs text-slate-700 flex items-start gap-2">
              <Network className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-slate-900">
                  {t(MATRIX_ACTORS_EN[selectedCell.from], MATRIX_ACTORS_VI[selectedCell.from])} →{' '}
                  {t(MATRIX_ACTORS_EN[selectedCell.to], MATRIX_ACTORS_VI[selectedCell.to])}:{' '}
                </span>
                <span>{t(selectedCell.detailEn, selectedCell.detailVi)}</span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 4: 5-Layer Hybrid Community-Cloud Architecture (Figure 3), Table 13 Decisions & Table 14 RTO/RPO */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-sky-600" />
              <h3 className="text-lg font-bold text-slate-900">
                {t(
                  '4. Five-Layer Hybrid Community-Cloud Architecture (Figure 3) & Recovery Targets (Table 14)',
                  '4. Kiến trúc Cloud PCS Lai 5 Tầng Đặt tại Việt Nam (Hình 3) & Mục tiêu Khôi phục RTO/RPO (Bảng 14)'
                )}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'Authorship: Lưu Bảo Châu (23070252) — Section 3.1 (Lectures 8–9 [10, 11]) · Hosted in Viet Nam (Zone A + Zone B + 2nd-Location DR after Oct 19–20, 2025 AWS outage) + Private mTLS Link to On-Premises Cat Lai.',
                'Phụ trách: Lưu Bảo Châu (23070252) — Mục 3.1 (Bài giảng 8–9 [10, 11]) · Đặt máy chủ đám mây tại Việt Nam (Zone A + Zone B + DR khác vị trí địa lý từ bài học sự cố AWS 19–20/10/2025) + Kênh riêng mTLS nối Cát Lái.'
              )}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-cyan-50 text-cyan-800 border border-cyan-200 self-start">
            <Cloud className="w-3.5 h-3.5" />
            {t('Primary Data In-Country (Law 91/2025/QH15)', 'Lưu trữ Nội địa (Luật 91/2025/QH15)')}
          </span>
        </div>

        {/* Interactive 5-Layer Stack + Topology Side-by-Side */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-2">
            {FIVE_CLOUD_LAYERS.map((item) => {
              const selected = item.layer === activeLayer;
              const LayerIcon =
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
                  className={`w-full text-left rounded-xl p-3.5 border transition cursor-pointer flex items-start gap-3 ${
                    selected
                      ? 'bg-slate-900 text-white border-sky-500 shadow-md'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                  }`}
                >
                  <div
                    className={`p-2 rounded-lg shrink-0 ${
                      selected ? 'bg-sky-500 text-white' : 'bg-white text-sky-600 border border-slate-200'
                    }`}
                  >
                    <LayerIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-bold">
                        {t(item.nameEn, item.nameVi)}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded shrink-0 ${
                          selected
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {item.painsRemoved}
                      </span>
                    </div>
                    <div
                      className={`text-[11px] font-mono mt-1 truncate ${
                        selected ? 'text-sky-300' : 'text-slate-500'
                      }`}
                    >
                      {item.cloudflareProtoMap}
                    </div>
                  </div>
                </button>
              );
            })}

            {/* Hybrid On-Premises Terminal Site Strip (Figure 3 Bottom Box) */}
            <div className="rounded-xl bg-slate-900 text-slate-200 p-3.5 border border-slate-700 space-y-2 text-xs">
              <div className="flex items-center justify-between font-bold text-amber-300">
                <span className="flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4" />
                  {t('On-Premises Kept at Tan Cang – Cat Lai', 'Hệ thống Giữ tại Chỗ (On-Premises Cát Lái)')}
                </span>
                <span className="font-mono text-[10px] text-cyan-300">Private Link / mTLS</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div className="bg-slate-800 rounded-lg p-2 border border-slate-700">
                  <strong className="text-white block">TOS: TOPX/TOPOVN</strong>
                  <span className="text-slate-400">
                    {t('Pre-marshalling from slot ETAs', 'Đảo bãi từ danh sách slot')}
                  </span>
                </div>
                <div className="bg-slate-800 rounded-lg p-2 border border-slate-700">
                  <strong className="text-white block">ePort / e-DO</strong>
                  <span className="text-slate-400">
                    {t('Behind SSO; history readable', 'Sau lớp SSO; giữ lịch sử')}
                  </span>
                </div>
                <div className="bg-slate-800 rounded-lg p-2 border border-slate-700">
                  <strong className="text-white block">Gate OCR + QR</strong>
                  <span className="text-slate-400">
                    {t('4h Offline Edge Cache', 'Bộ đệm Offline 4 giờ')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Layer Detail + Zones + Exact Table 14 Recovery Targets */}
          <div className="lg:col-span-7 bg-slate-50 rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <span className="text-[11px] font-mono font-bold uppercase text-sky-700">
                {currentLayerSpec.cloudflareProtoMap}
              </span>
              <h4 className="text-base font-bold text-slate-900 mt-0.5">
                {t(currentLayerSpec.nameEn, currentLayerSpec.nameVi)}
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-white rounded-lg border border-slate-200 p-3.5 space-y-1">
                <div className="font-bold text-slate-900">
                  {t('Figure 3 Architectural Components', 'Thành phần trong Kiến trúc Hình 3')}
                </div>
                <p className="text-slate-600 leading-relaxed">
                  {t(currentLayerSpec.figure3ComponentsEn, currentLayerSpec.figure3ComponentsVi)}
                </p>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-3.5 space-y-1">
                <div className="font-bold text-slate-900">
                  {t('Design Rationale (Table 13)', 'Lý giải Quyết định Thiết kế (Bảng 13)')}
                </div>
                <p className="text-slate-600 leading-relaxed">
                  {t(currentLayerSpec.purposeEn, currentLayerSpec.purposeVi)}
                </p>
              </div>
            </div>

            {/* Deployment Zones Banner (Zone A + Zone B + DR Site) */}
            <div className="bg-sky-950 text-sky-100 rounded-xl p-3.5 text-xs space-y-2">
              <div className="font-bold text-sky-300 flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-300" />
                {t(
                  'Resilience Lesson from the Oct 19–20, 2025 AWS Outage (Lecture 9 [11])',
                  'Bài học Dự phòng từ Sự cố AWS ngày 19–20/10/2025 (Bài giảng 9 [11])'
                )}
              </div>
              <p className="text-slate-200 leading-relaxed">
                {t(
                  'Spreading across Zone A (active) and Zone B (active) in one region is insufficient when a regional control-plane endpoint fails. Figure 3 adds a Warm-Standby DR Site in a second geographic location plus a 4-hour local Gate Edge Cache so Gate C keeps clearing trucks offline.',
                  'Chỉ chạy Active/Active trên 2 vùng (Zone A & Zone B) trong cùng một cụm là chưa đủ nếu điểm cuối điều khiển vùng gặp sự cố. Hình 3 bổ sung Trung tâm DR Dự phòng Ấm ở vị trí địa lý thứ hai cùng Bộ đệm Edge Cache 4 giờ ngay tại cổng để Cổng C vẫn thông xe khi đứt mạng.'
                )}
              </p>
            </div>

            {/* Exact Table 14 Recovery Targets by Service */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-900 text-white text-xs font-bold flex items-center gap-2">
                <Server className="w-3.5 h-3.5 text-cyan-400" />
                {t(
                  'Table 14 — Recovery Targets by Service (Group 12 Design Targets)',
                  'Bảng 14 — Mục tiêu Khôi phục theo Từng Dịch vụ (Thiết kế của Nhóm 12)'
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <th className="p-2.5 font-bold">{t('Service', 'Dịch vụ')}</th>
                      <th className="p-2.5 font-bold">{t('DR Pattern', 'Mô hình Dự phòng')}</th>
                      <th className="p-2.5 font-bold font-mono">RTO</th>
                      <th className="p-2.5 font-bold font-mono">RPO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {RECOVERY_TARGETS_TABLE14.map((rt) => (
                      <tr key={rt.serviceEn} className="hover:bg-slate-50">
                        <td className="p-2.5 font-semibold text-slate-900">
                          <div>{t(rt.serviceEn, rt.serviceVi)}</div>
                          <div className="text-[10px] text-slate-500 font-normal">
                            {t(rt.ifStopsEn, rt.ifStopsVi)}
                          </div>
                        </td>
                        <td className="p-2.5 text-slate-700">
                          {t(rt.patternEn, rt.patternVi)}
                        </td>
                        <td className="p-2.5 font-mono font-bold text-emerald-700 whitespace-nowrap">
                          {rt.rto}
                        </td>
                        <td className="p-2.5 font-mono font-bold text-sky-700 whitespace-nowrap">
                          {rt.rpo}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: 8 Integration Points with Existing Systems (Figure 6 & Table 18) */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Link2 className="w-5 h-5 text-sky-600" />
              <h3 className="text-lg font-bold text-slate-900">
                {t(
                  '5. Integration Points with Existing Systems (Section 3.4 · Figure 6 & Table 18)',
                  '5. Các Điểm Tích hợp với Hệ thống Hiện hữu tại Cát Lái (Mục 3.4 · Hình 6 & Bảng 18)'
                )}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'Authorship: Lưu Bảo Châu (23070252) — Connects rather than replaces core terminal systems; custom declarations stay in VNACCS.',
                'Phụ trách: Lưu Bảo Châu (23070252) — Không đập bỏ hệ thống lõi của cảng mà kết nối qua chuẩn trung gian; tờ khai giữ nguyên trong VNACCS.'
              )}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 self-start">
            {t('8 External & On-Premises Interfaces (300 PM Base Effort)', '8 Giao diện Tích hợp (300 tháng công cơ sở)')}
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="py-3 px-3.5 font-semibold">{t('System (Owner)', 'Hệ thống (Đơn vị quản lý)')}</th>
                <th className="py-3 px-3.5 font-semibold">{t('Interface with Cloud PCS', 'Giao diện Kết nối với PCS')}</th>
                <th className="py-3 px-3.5 font-semibold">{t('Change Needed', 'Thay đổi Cần thực hiện')}</th>
                <th className="py-3 px-3.5 font-semibold w-32">{t('Linked Risk', 'Rủi ro Gắn kèm')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {INTEGRATION_POINTS_TABLE18.map((ip) => (
                <tr key={ip.systemEn} className="hover:bg-slate-50 transition">
                  <td className="py-2.5 px-3.5 font-semibold text-slate-900 align-top">
                    {t(ip.systemEn, ip.systemVi)}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-700 align-top">
                    {t(ip.interfaceEn, ip.interfaceVi)}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-600 align-top">
                    {t(ip.changeEn, ip.changeVi)}
                  </td>
                  <td className="py-2.5 px-3.5 align-top">
                    <span className="px-2 py-0.5 rounded font-mono text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      {ip.risk}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default OverviewPage;
