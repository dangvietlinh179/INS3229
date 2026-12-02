import React, { useState, useMemo } from 'react';
import {
  Map,
  ShieldAlert,
  Lock,
  Users,
  Leaf,
  GraduationCap,
  CheckCircle2,
  BookOpen,
  Sparkles,
  FileCheck2,
  Eye,
  HelpCircle,
  RotateCcw,
  AlertOctagon,
  Search,
  Download,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import FormulaCard from '../components/FormulaCard';
import {
  AS_IS_PARAMS,
  SLOT_LABELS,
  type BaselineParams,
} from '../../shared/baselineData';
import {
  evaluateGateAndKpis,
  computeChannelCounts,
} from '../../shared/queueModel';

type MemberTabId = 'ha_anh' | 'bao_chau' | 'thanh_tuyen';

interface FinalRiskItem {
  id: string;
  riskEn: string;
  riskVi: string;
  likelihood: number; // 1..5 (Table 32 / Figure 14)
  impact: number; // 1..5
  score: number; // L * I
  mitigationEn: string;
  mitigationVi: string;
  ownerEn: string;
  ownerVi: string;
  triggerEn: string;
  triggerVi: string;
}

/**
 * Exact Final Report Table 32 & Figure 14 (10 Risks R1–R10, Trần Hà Anh)
 */
const FINAL_RISK_REGISTER: FinalRiskItem[] = [
  {
    id: 'R1',
    riskEn: 'Small forwarders and truckers do not adopt (skills, cost)',
    riskVi: 'Forwarder và nhà xe nhỏ không tham gia sử dụng (rào cản kỹ năng, chi phí)',
    likelihood: 4,
    impact: 4,
    score: 16,
    mitigationEn:
      'Free web and app access in Vietnamese; help desk; onboarding with associations; no booking fee for truckers.',
    mitigationVi:
      'Truy cập Web & App Tiếng Việt miễn phí; bàn trợ giúp; phối hợp hiệp hội đào tạo; miễn phí đặt slot cho nhà xe.',
    ownerEn: 'Platform operator',
    ownerVi: 'Đơn vị vận hành nền tảng',
    triggerEn: '< 70% of visits with a pass at M15',
    triggerVi: '< 70% lượt xe có mã QR Pass tại tháng M15',
  },
  {
    id: 'R2',
    riskEn: 'Lines, agents or customs reluctant to share data [36]',
    riskVi: 'Hãng tàu, đại lý hoặc hải quan ngại chia sẻ dữ liệu [36]',
    likelihood: 3,
    impact: 4,
    score: 12,
    mitigationEn:
      'Neutral governance; sender owns data; role-based views; start with data already exchanged.',
    mitigationVi:
      'Cơ chế quản trị trung lập; bên gửi giữ quyền sở hữu dữ liệu; phân quyền theo vai trò; bắt đầu từ các trường dữ liệu vốn đã trao đổi.',
    ownerEn: 'Steering committee',
    ownerVi: 'Ban chỉ đạo liên ngành',
    triggerEn: '< 8 of top 10 lines at M15',
    triggerVi: '< 8/10 hãng tàu lớn kết nối tại tháng M15',
  },
  {
    id: 'R3',
    riskEn: 'Low slot compliance or no-shows [12]',
    riskVi: 'Tỷ lệ tuân thủ khung giờ thấp hoặc bỏ hẹn (no-show) [12]',
    likelihood: 3,
    impact: 4,
    score: 12,
    mitigationEn:
      'Mandatory after pilot; dedicated reservation lanes [42]; no-show rules; free slot swaps up to T − 4 h.',
    mitigationVi:
      'Bắt buộc sau thí điểm; mở làn ưu tiên riêng cho xe đặt hẹn [42]; quy tắc trừ hạn ngạch khi bỏ chuyến; cho đổi slot miễn phí trước T − 4h.',
    ownerEn: 'Terminal (SNP)',
    ownerVi: 'Cảng Tân Cảng – Cát Lái (SNP)',
    triggerEn: 'Compliance < 80% for two weeks',
    triggerVi: 'Tỷ lệ đúng giờ < 80% liên tiếp trong 2 tuần',
  },
  {
    id: 'R4',
    riskEn: 'Quota set wrongly: idle gate or displaced trucks',
    riskVi: 'Đặt hạn ngạch sai: gây lãng phí làn cổng hoặc đẩy xe sang giờ quá xa',
    likelihood: 3,
    impact: 3,
    score: 9,
    mitigationEn:
      'Start at 0.80–0.85 μ (153 trucks/h at μ = 180/h); monthly review from KPI data; keep initial walk-in share.',
    mitigationVi:
      'Khởi đầu ở mức 0,80–0,85 μ (153 xe/h khi μ = 180/h); rà soát điều chỉnh hàng tháng từ dữ liệu KPI; giữ tỷ lệ dự phòng cho xe vãng lai.',
    ownerEn: 'Terminal planning',
    ownerVi: 'Bộ phận Kế hoạch Khai thác Cảng',
    triggerEn: 'W̄ > 5 min or > 15% trucks moved',
    triggerVi: 'Chờ TB W̄ > 5 phút hoặc > 15% xe bị dời khung giờ',
  },
  {
    id: 'R5',
    riskEn: 'TOS adaptor (TOPX / TOPOVN) late or unstable',
    riskVi: 'Bộ kết nối TOS (TOPX / TOPOVN) chậm tiến độ hoặc thiếu ổn định',
    likelihood: 3,
    impact: 4,
    score: 12,
    mitigationEn:
      'Asynchronous message queue; staged interfaces; manual pick-up list export as fallback.',
    mitigationVi:
      'Dùng hàng đợi tin nhắn bất đồng bộ; tích hợp từng bước; dự phòng xuất danh sách bốc hàng thủ công khi lỗi.',
    ownerEn: 'Terminal IT',
    ownerVi: 'Bộ phận CNTT Cảng (SNP IT)',
    triggerEn: 'Adaptor not certified at M12',
    triggerVi: 'Chưa nghiệm thu bộ kết nối tại tháng M12',
  },
  {
    id: 'R6',
    riskEn: 'Cyber-attack stops the gate or leaks data [8]',
    riskVi: 'Tấn công mạng làm tê liệt cổng cảng hoặc rò rỉ dữ liệu [8]',
    likelihood: 3,
    impact: 5,
    score: 15,
    mitigationEn:
      'OWASP API controls, multi-factor login, network segmentation, immutable backups, recovery drills, mandatory 15% security budget [6, 28].',
    mitigationVi:
      'Kiểm soát API theo OWASP, xác thực đa nhân tố (MFA), phân vùng mạng, sao lưu bất biến, diễn tập ứng cứu, dành 15% vốn cho an ninh mạng [6, 28].',
    ownerEn: 'Security officer',
    ownerVi: 'Giám đốc An toàn Thông tin',
    triggerEn: 'Security incident; failed penetration test',
    triggerVi: 'Xảy ra sự cố an ninh hoặc trượt kiểm thử xâm nhập',
  },
  {
    id: 'R7',
    riskEn: 'Cloud region or network outage [11]',
    riskVi: 'Sự cố sập vùng đám mây hoặc đứt đường truyền mạng [11]',
    likelihood: 2,
    impact: 5,
    score: 10,
    mitigationEn:
      'Active/active across two zones + warm standby in a second location (Oct 2025 AWS lesson) + 4 h local gate edge cache + quarterly manual fallback drills.',
    mitigationVi:
      'Chạy song song 2 vùng Active/Active + dự phòng nóng tại địa điểm thứ hai + bộ đệm biên tại cổng hoạt động ngoại tuyến ≥ 4 giờ + diễn tập hàng quý.',
    ownerEn: 'Platform operator',
    ownerVi: 'Đơn vị vận hành nền tảng',
    triggerEn: 'Availability < 99.9%',
    triggerVi: 'Độ sẵn sàng hệ thống < 99,9%',
  },
  {
    id: 'R8',
    riskEn: 'Breach of Personal Data Protection Law No. 91/2025/QH15 [29]',
    riskVi: 'Vi phạm Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 [29]',
    likelihood: 3,
    impact: 4,
    score: 12,
    mitigationEn:
      'Pre-pilot privacy impact assessment, data minimisation, explicit consent, 12-month retention limit, in-country primary storage, Gate C face images kept strictly at the edge.',
    mitigationVi:
      'Đánh giá tác động quyền riêng tư trước thí điểm, tối thiểu hóa dữ liệu, xin sự đồng ý, xóa sau 12 tháng, lưu trữ tại Việt Nam, ảnh khuôn mặt Autogate xử lý tại biên.',
    ownerEn: 'Data protection officer',
    ownerVi: 'Cán bộ Bảo vệ Dữ liệu (DPO)',
    triggerEn: 'Data-subject complaint or audit finding',
    triggerVi: 'Có khiếu nại chủ thể dữ liệu hoặc lỗi kiểm toán',
  },
  {
    id: 'R9',
    riskEn: 'Cloud SaaS vendor lock-in or fee increases',
    riskVi: 'Khóa chặt nhà cung cấp (Vendor lock-in) hoặc tăng phí dịch vụ',
    likelihood: 3,
    impact: 3,
    score: 9,
    mitigationEn:
      'Open message standards (UN/EDIFACT, DCSA), full data export & contract exit clauses, multi-year price caps.',
    mitigationVi:
      'Chuẩn dữ liệu mở (UN/EDIFACT, DCSA), điều khoản xuất toàn bộ dữ liệu khi chuyển đổi và trần tăng giá theo lạm phát.',
    ownerEn: 'Procurement',
    ownerVi: 'Bộ phận Mua sắm & Đấu thầu',
    triggerEn: 'Fee rise above inflation',
    triggerVi: 'Đề xuất tăng phí vượt mức lạm phát',
  },
  {
    id: 'R10',
    riskEn: 'Staff resistance; fear of job loss',
    riskVi: 'Nhân sự phản ứng ngầm với thay đổi do lo ngại mất việc',
    likelihood: 3,
    impact: 3,
    score: 9,
    mitigationEn:
      'Redeploy ~17 min/container freed clerical time to exception desk, help desk & data-quality checks; structured 8–40 h training; early HR communication.',
    mitigationVi:
      'Điều chuyển nhân viên dôi dư (~17 phút/cont) sang bàn xử lý ngoại lệ, trợ giúp & kiểm soát chất lượng dữ liệu; đào tạo 8–40 giờ; truyền thông sớm.',
    ownerEn: 'Human resources (HR)',
    ownerVi: 'Phòng Tổ chức Nhân sự (HR)',
    triggerEn: 'Low training attendance',
    triggerVi: 'Tỷ lệ tham gia đào tạo chuyển đổi thấp',
  },
];

/**
 * Exact 45 APA 7 References from Final Report (pp. 36–39, Lưu Bảo Châu)
 */
const ALL_45_REFERENCES: Array<{ num: number; text: string }> = [
  { num: 1, text: 'Abdelmagid, A. M., Gheith, M. S., & Eltawil, A. B. (2022). A comprehensive review of the truck appointment scheduling models and directions for future research. Transport Reviews, 42(1), 102–126. https://doi.org/10.1080/01441647.2021.1955034' },
  { num: 2, text: 'Amazon Web Services. (n.d.). Scaling critical infrastructure while reducing resource consumption using AWS with Portbase [Case study]. https://aws.amazon.com/solutions/case-studies/portbase/' },
  { num: 3, text: 'Amazon Web Services. (2026, June 19). Announcing the general availability of a new AWS Local Zone in Hanoi, Vietnam. https://aws.amazon.com/about-aws/whats-new/2026/06/aws-local-zones-hanoi-vietnam/' },
  { num: 4, text: 'Caldeirinha, V., Felício, J. A., Salvador, A. S., Nabais, J., & Pinho, T. (2020). The impact of port community systems (PCS) characteristics on performance. Research in Transportation Economics, 80, Article 100818.' },
  { num: 5, text: 'Carlan, V., Sys, C., & Vanelslander, T. (2016). How port community systems can contribute to port competitiveness: Developing a cost–benefit framework. Research in Transportation Business & Management, 19, 51–64.' },
  { num: 6, text: 'Châu Anh. (2026, July 1). Luật An ninh mạng 2025: Bước đột phá chiến lược bảo vệ chủ quyền số quốc gia [Cybersecurity Law 2025: 15% investment requirement]. Thị trường Tài chính Tiền tệ.' },
  { num: 7, text: 'Digital Container Shipping Association. (2023, February 15). DCSA’s member carriers commit to a fully standardised, electronic bill of lading by 2030 [Press release].' },
  { num: 8, text: 'DP World Australia. (2023, November 28). Media statement: Update on cybersecurity incident [Nov 10–13, 2023 three-day landside stoppage].' },
  { num: 9, text: 'Giap, V.-T. (2026a). Lecture 5: Role of web applications in logistics [Lecture slides]. INS3229, VNU-IS, Hanoi.' },
  { num: 10, text: 'Giap, V.-T. (2026b). Lecture 8: Role of cloud computing in logistics and supply chain management [Lecture slides]. INS3229, VNU-IS, Hanoi.' },
  { num: 11, text: 'Giap, V.-T. (2026c). Lecture 9: Cloud under the hood – How it runs logistics [Lecture slides: RTO/RPO, Oct 19–20, 2025 AWS outage]. INS3229, VNU-IS, Hanoi.' },
  { num: 12, text: 'Giuliano, G., & O’Brien, T. (2007). Reducing port-related truck emissions: The terminal gate appointment system at the Ports of Los Angeles and Long Beach. Transportation Research Part D, 12(7), 460–473.' },
  { num: 13, text: 'Gracia, M. D., Mar-Ortiz, J., & Vargas, M. (2025). Truck appointment scheduling: A review of models and algorithms. Mathematics, 13(3), Article 503.' },
  { num: 14, text: 'Heilig, L., & Voß, S. (2017). Information systems in seaports: A categorization and overview. Information Technology and Management, 18(3), 179–201.' },
  { num: 15, text: 'High-Level Commission on Carbon Prices. (2017). Report of the High-Level Commission on Carbon Prices [US$40–100/tCO₂]. World Bank.' },
  { num: 16, text: 'Hoàng Liêm, & Quang Quý. (2025, July 11). Xây dựng trung tâm cảng biển thông minh – Bài 1 [ePort 2012, TOPOVN 2015, e-DO 2019, Gate C Autogate May 2024]. Nhân Dân.' },
  { num: 17, text: 'Huynh, N., & Walton, C. M. (2008). Robust scheduling of truck arrivals at marine container terminals. Journal of Transportation Engineering, 134(8), 347–353.' },
  { num: 18, text: 'IDOM. (2023). Smart and sustainable ports: Tools for implementing port community systems (Tech. Note IDB-TN-02754). Inter-American Development Bank.' },
  { num: 19, text: 'Intergovernmental Panel on Climate Change. (2006). 2006 IPCC guidelines for national greenhouse gas inventories: Vol. 2. Energy [EF = 2.68 kg CO₂/L].' },
  { num: 20, text: 'ITviec. (n.d.). Báo cáo lương & thị trường tuyển dụng IT 2025–2026 [Median back-end salary 37.8M VND/month].' },
  { num: 21, text: 'JobOKO. (n.d.). Tài xế container tại Hồ Chí Minh [2026 container driver salary listings: 16–35M VND/month, base 25M].' },
  { num: 22, text: 'Lange, A.-K., Kreuz, F., Langkau, S., Jahn, C., & Clausen, U. (2020). Defining the quota of truck appointment systems. HICL Vol. 30, pp. 211–246.' },
  { num: 23, text: 'Lange, A.-K., Nellen, N., & Jahn, C. (2022). Truck appointment systems: How can they be improved and what are their limits? HICL Vol. 33, pp. 615–655.' },
  { num: 24, text: 'Le Thu, & Ha Thanh. (2022). Urgently reducing congestion and facilitating logistics at Cat Lai port [16,400 trucks/day, 2–3 h waits]. Vietnam Customs News.' },
  { num: 25, text: 'Lim, H. (2003). Study of exhaust emissions from idling heavy duty diesel trucks (SAE Technical Paper 2003-01-0288) [f = 3.1 L/h].' },
  { num: 26, text: 'Moros-Daza, A., Amaya-Mier, R., & Paternina-Arboleda, C. (2020). Port community systems: A structured literature review. Transportation Research Part A, 133, 27–46.' },
  { num: 27, text: 'Nadi, A., Nugteren, A., Snelder, M., van Lint, J. W. C., & Rezaei, J. (2022). Advisory-based time slot management system to mitigate waiting time at container terminal gates. Transportation Research Record, 2676(10), 656–669.' },
  { num: 28, text: 'National Assembly of Viet Nam. (2025a). Luật An ninh mạng số 116/2025/QH15 [Cybersecurity Law No. 116/2025/QH15, in force 1 July 2026].' },
  { num: 29, text: 'National Assembly of Viet Nam. (2025b). Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 [Law on Personal Data Protection No. 91/2025/QH15, in force 1 January 2026].' },
  { num: 30, text: 'Nguyễn Huyền. (2024, March 13). Tân Cảng Sài Gòn hành trình 35 năm vươn tầm thế giới [e-DO 2020]. Thị trường Tài chính Tiền tệ.' },
  { num: 31, text: 'Pagano, A. M., & Liotine, M. (2020). Technology in supply chain management and logistics: Current practice and future applications. Elsevier.' },
  { num: 32, text: 'Phan, M.-H., & Kim, K. H. (2016). Collaborative truck scheduling and appointments for trucking companies and container terminals. Transportation Research Part B, 86, 37–50.' },
  { num: 33, text: 'Phương án làm đường liên cảng TP.HCM rộng 60m [60m Cat Lai–Phu Huu inter-port road due end-2028]. (2025, December 24). Tuổi Trẻ.' },
  { num: 34, text: 'Portbase. (n.d.). Hinterland Container Notification: Costs [€0.40 per pre-notified full container + €11.36/month].' },
  { num: 35, text: 'Prime Minister of Viet Nam. (2025). Quyết định số 232/QĐ-TTg [Vietnam Carbon Market pilot 2025–2028, official from 2029].' },
  { num: 36, text: 'Sahu, S. P., Saragiotis, P., & Ollivier, P. (Eds.). (2023). Port community systems: Lessons from global experience. World Bank & IAPH.' },
  { num: 37, text: 'Saigon Newport Corporation. (n.d.). Our history [TOPX TOS since 2008].' },
  { num: 38, text: 'Toka, A., Aivazidou, E., Antoniou, A., & Arvanitopoulos-Darginis, K. (2013). Cloud computing in supply chain management: An overview. IGI Global.' },
  { num: 39, text: 'TPHCM xoay trục gần 100 cảng biển thế nào? [HCMC port relocation study]. (2026, July 24). Tiền Phong.' },
  { num: 40, text: 'Văn Khoa. (2026, November 12). Cập nhật giá xăng dầu hôm nay 12/11/2026 [Diesel 0.05S retail price 26,820 VND/L]. Báo Lâm Đồng.' },
  { num: 41, text: 'Viet Nam News. (2018, August 27). HCM City launches automated system for seaport customs management [VASSCM since 2018].' },
  { num: 42, text: 'Virginia Port Authority. (2023). Truck Reservation System expansion (TRS 2.0) final report [Mandatory reservation lanes cut gate time 6 → ≤ 3 min; compliance 61.7–87.4% → 96–100%]. FHWA.' },
  { num: 43, text: 'Webgia. (2026, November 16). Tỷ giá ngoại tệ Vietcombank ngày 16/11/2026 [USD 25,910 VND; EUR 29,169.6 VND].' },
  { num: 44, text: 'World Bank. (2023, November 1). Port community systems: Driving trade in the 21st century [Portbase €245M/yr; Dubai 42.47M paper exchanges removed].' },
  { num: 45, text: 'Zhao, W., & Goodchild, A. V. (2013). Using the truck appointment system to improve yard efficiency in container terminals. Maritime Economics & Logistics, 15(1), 101–119.' },
];

export default function RoadmapQaPage(): React.ReactElement {
  const { lang, t } = useLanguage();

  // Risk Register Interactive State
  const [selectedRiskId, setSelectedRiskId] = useState<string>('R1');

  // References Search & Toggle
  const [showReferences, setShowReferences] = useState<boolean>(false);
  const [refQuery, setRefQuery] = useState<string>('');

  // 60% Individual Q&A Drill State (Mapped 1:1 to Official Final Report Table 1)
  const [activeMember, setActiveMember] = useState<MemberTabId>('ha_anh');

  // Member 1: Trần Hà Anh (23070526) — Eqs. (10)–(12) Weighted KPI 3–4 + Eqs. (15)–(16) CBA Fee & Break-even
  const [haAnhDrill, setHaAnhDrill] = useState({
    phi: 0.9, // Share with valid QR pass (90% base)
    ev: 0.01, // Residual error rate with pass (1.0%)
    em: 0.08, // As-is error rate without pass (8.0%)
    neAsIs: 4,
    nePcs: 1,
    te: 3.0,
    trAsIs: 10.0,
    trPcs: 2.0,
    tx: 20.0,
    wagePerHour: 50000,
    paperCost: 2000,
    capexBn: 32.4706,
    opexBn: 10.54,
    discountRate: 0.1,
    customFeeOverride: null as number | null, // e.g. Portbase 11,668 VND
  });

  // Member 2: Lưu Bảo Châu (23070252) — Eq. (1) Channels + Eq. (13) KPI 5 Idling CO2 + Table 29 Doc Cost
  const [baoChauDrill, setBaoChauDrill] = useState({
    orgsN: 6,
    wBarMin: 0.3124, // S3 To-be DES W̄ (23.4776 in S0 As-is)
    tidleYardMin: 12.0,
    fuelRate: 3.1,
    co2Factor: 2.68,
    clusterVisitsPerDay: 1570,
    terminalVisitsPerDay: 16400,
  });

  // Member 3: Tống Thị Thanh Tuyền (23070002) — Eqs. (2)–(9) Fluid & DES Queue, Quota qt = floor(rho* * mu), Sensitivity
  const [tuyenFluidParams, setTuyenFluidParams] = useState<BaselineParams>({
    ...AS_IS_PARAMS,
  });
  const [tuyenRhoStar, setTuyenRhoStar] = useState<number>(0.85);
  const [tuyenDesWait, setTuyenDesWait] = useState<number>(0.3124);
  const [inspectedSlotIdx, setInspectedSlotIdx] = useState<number>(7); // Slot 8: 13:00–14:00 Case 2 mid-slot clearing!

  const selectedRisk = useMemo(
    () => FINAL_RISK_REGISTER.find((r) => r.id === selectedRiskId) ?? FINAL_RISK_REGISTER[0],
    [selectedRiskId]
  );

  const filteredRefs = useMemo(() => {
    const q = refQuery.trim().toLowerCase();
    if (!q) return ALL_45_REFERENCES;
    return ALL_45_REFERENCES.filter(
      (r) => String(r.num) === q || r.text.toLowerCase().includes(q)
    );
  }, [refQuery]);

  // Live Calculations for Trần Hà Anh (Eqs. 10–12 & Eqs. 15–16)
  const haAnhCalc = useMemo(() => {
    const {
      phi,
      ev,
      em,
      neAsIs,
      nePcs,
      te,
      trAsIs,
      trPcs,
      tx,
      wagePerHour,
      paperCost,
      capexBn,
      opexBn,
      discountRate,
      customFeeOverride,
    } = haAnhDrill;

    // Eq. (11) weighted parameters
    const px = phi * ev + (1 - phi) * em;
    const ftrPct = (1 - px) * 100; // Eq. (10)
    const neBar = phi * nePcs + (1 - phi) * neAsIs;
    const trBar = phi * trPcs + (1 - phi) * trAsIs;
    const clericalMin = neBar * te + trBar + px * tx;
    const labourVnd = clericalMin * (wagePerHour / 60);
    const paperRemVnd = (1 - phi) * paperCost;

    // Eq. (16) CRF & Cost-recovery fee fp
    const V = 16400 * 365; // 5,986,000 visits/yr
    const r = Math.max(0.001, discountRate);
    const crf = r / (1 - Math.pow(1 + r, -10));
    const annualisedCostBn = capexBn * crf + opexBn;
    const fpDerived =
      phi > 0 ? (annualisedCostBn * 1_000_000_000) / (phi * V) : 0;
    const fpUsed = customFeeOverride !== null ? customFeeOverride : fpDerived;
    const weightedFeeVnd = phi * fpUsed;

    // Eq. (12) Cadmin
    const cadmin = labourVnd + paperRemVnd + weightedFeeVnd;
    const cadminWithoutFee = labourVnd + paperRemVnd;

    // Eq. (16) Break-even idle minutes Δt*
    const vd = 25_000_000 / 208; // 120,192.31 VND/h
    const pd = 26_820; // VND/L
    const breakEvenIdleMin =
      (annualisedCostBn * 1_000_000_000) /
      ((V * (vd + 3.1 * pd)) / 60);
    const breakEvenClericalVnd = (annualisedCostBn * 1_000_000_000) / V;
    const breakEvenClericalMin = breakEvenClericalVnd / (wagePerHour / 60);

    return {
      px,
      ftrPct,
      neBar,
      trBar,
      clericalMin,
      labourVnd,
      paperRemVnd,
      crf,
      annualisedCostBn,
      fpUsed,
      weightedFeeVnd,
      cadmin,
      cadminWithoutFee,
      breakEvenIdleMin,
      breakEvenClericalVnd,
      breakEvenClericalMin,
    };
  }, [haAnhDrill]);

  // Live Calculations for Lưu Bảo Châu (Eq. 1 & Eq. 13)
  const baoChauCalc = useMemo(() => {
    const ch = computeChannelCounts(baoChauDrill.orgsN);
    const tidle = baoChauDrill.wBarMin + baoChauDrill.tidleYardMin;
    const eidle =
      (tidle / 60) * baoChauDrill.fuelRate * baoChauDrill.co2Factor;
    const clusterDailyTonnes =
      (eidle * baoChauDrill.clusterVisitsPerDay) / 1000;
    const asIsEidle = ((23.4776 + 12.0) / 60) * 3.1 * 2.68; // 4.9125 kg
    const deltaCo2Kg = asIsEidle - eidle;
    const annualTonnesSaved =
      (deltaCo2Kg * baoChauDrill.terminalVisitsPerDay * 365) / 1000;
    const annualDieselLitresSaved =
      (((23.4776 + 12.0 - tidle) / 60) *
        baoChauDrill.fuelRate *
        baoChauDrill.terminalVisitsPerDay *
        365);
    return {
      ch,
      tidle,
      eidle,
      clusterDailyTonnes,
      asIsEidle,
      annualTonnesSaved,
      annualDieselLitresSaved,
    };
  }, [baoChauDrill]);

  // Live Calculations for Tống Thị Thanh Tuyền (Eqs. 2–9)
  const tuyenFluidCalc = useMemo(
    () => evaluateGateAndKpis(tuyenFluidParams),
    [tuyenFluidParams]
  );
  const inspectedSlot =
    tuyenFluidCalc.slots[inspectedSlotIdx] ?? tuyenFluidCalc.slots[0];
  const tuyenQuotaQt = Math.floor(tuyenRhoStar * tuyenFluidCalc.mu);
  const tuyenDesTtt =
    tuyenDesWait + tuyenFluidParams.s + tuyenFluidParams.Tyard + tuyenFluidParams.Tout;

  const getHeatmapCellStyle = (score: number): string => {
    if (score >= 15) return 'bg-rose-100 border-rose-400 text-rose-950';
    if (score >= 10) return 'bg-amber-100 border-amber-400 text-amber-950';
    if (score >= 5) return 'bg-sky-50 border-sky-300 text-sky-950';
    return 'bg-slate-50 border-slate-200 text-slate-700';
  };

  // Exact Table 31 & Figure 13: 36-Month 4-Phase Implementation Roadmap
  const roadmapPhases = [
    {
      phase: 'Phase 0 · Mobilise',
      phaseVi: 'Giai đoạn 0 · Huy động & Chuẩn bị',
      months: 'M0–M6',
      milestone: 'M6: Go / no-go',
      scopeEn: [
        'Form steering committee of SNP terminal, shipping lines, forwarders’ & truckers’ associations, customs and port authority.',
        'Sign inter-organisational data-sharing agreement (sender owns data).',
        'Conduct field baseline time study of s, Tyard and gate logs (FTR).',
        'Complete vendor & in-country Viet Nam cloud selection, Privacy Impact Assessment (DPIA) and security architecture.',
      ],
      scopeVi: [
        'Thành lập Ban chỉ đạo gồm Cảng SNP, hãng tàu, hiệp hội giao nhận & vận tải, hải quan và cảng vụ.',
        'Ký thỏa thuận chia sẻ dữ liệu liên tổ chức (nguyên tắc bên gửi sở hữu dữ liệu).',
        'Đo đạc thực địa bộ tham số cơ sở s, Tyard và nhật ký lỗi cổng (FTR).',
        'Lựa chọn nhà cung cấp & hạ tầng Cloud lưu trữ tại Việt Nam, đánh giá tác động dữ liệu cá nhân (DPIA) và thiết kế an ninh.',
      ],
      exitEn: 'Data-sharing agreement signed; baseline s, Tyard and FTR measured; budget approved.',
      exitVi: 'Ký xong thỏa thuận chia sẻ dữ liệu; đo xong s, Tyard, FTR thực tế; phê duyệt ngân sách.',
    },
    {
      phase: 'Phase 1 · Pilot',
      phaseVi: 'Giai đoạn 1 · Thí điểm Cụm Cổng',
      months: 'M6–M15',
      milestone: 'M15: Pilot review',
      scopeEn: [
        'Deploy PCS core (e-D/O release, bank payment callback, VASSCM customs status, 3-condition pre-validation lock) for import pick-ups.',
        'Build TOPX/TOPOVN TOS adaptor with message queue; install QR readers + 4 h edge cache in one pilot gate cluster.',
        'Onboard top 10 shipping lines & 100 forwarders; launch advisory TAS with dedicated reservation lane.',
      ],
      scopeVi: [
        'Triển khai lõi PCS (e-D/O, thanh toán ngân hàng, trạng thái VASSCM, khóa 3 điều kiện) cho container nhập khẩu.',
        'Xây dựng bộ kết nối TOS TOPX/TOPOVN qua hàng đợi tin nhắn; lắp đầu đọc QR + bộ đệm biên 4h tại 1 cụm cổng thí điểm.',
        'Kết nối 10 hãng tàu lớn & 100 forwarder; vận hành TAS khuyến nghị kèm làn ưu tiên đặt hẹn.',
      ],
      exitEn: '≥ 8 of top 10 lines connected; FTR ≥ 97% for pass holders; pilot mean wait W̄ ≤ 5 min.',
      exitVi: '≥ 8/10 hãng tàu lớn kết nối; FTR ≥ 97% với xe có QR pass; thời gian chờ thí điểm W̄ ≤ 5 phút.',
    },
    {
      phase: 'Phase 2 · Scale',
      phaseVi: 'Giai đoạn 2 · Mở rộng Toàn Cảng',
      months: 'M15–M27',
      milestone: 'M27: Full roll-out',
      scopeEn: [
        'Roll out mandatory TAS for import pick-ups across all gate clusters in staged hours (Virginia lesson [42]).',
        'Expand trucker onboarding to ≥ 90% of visits (free Vietnamese web/app, help desk, zero booking fee).',
        'Activate warm-standby DR site in second location + quarterly offline-gate fallback drills; tune monthly slot quotas.',
      ],
      scopeVi: [
        'Áp dụng TAS bắt buộc theo khung giờ cho hàng nhập trên toàn bộ các cụm cổng (theo bài học cảng Virginia [42]).',
        'Đưa tỷ lệ nhà xe sử dụng QR pass đạt ≥ 90% tổng lượt xe (miễn phí đặt lịch, hỗ trợ tại hiện trường).',
        'Đưa trung tâm DR dự phòng địa điểm thứ hai vào hoạt động + diễn tập cổng ngoại tuyến hàng quý; tinh chỉnh hạn ngạch hàng tháng.',
      ],
      exitEn: 'Compliance c ≥ 85%; Qmax ≤ 10 trucks; TTT ≤ 40 min; Cadmin ≤ 10,000 VND.',
      exitVi: 'Tuân thủ slot c ≥ 85%; Qmax ≤ 10 xe; TTT ≤ 40 phút; Cadmin ≤ 10.000 VNĐ/cont.',
    },
    {
      phase: 'Phase 3 · Optimise',
      phaseVi: 'Giai đoạn 3 · Tối ưu & Liên thông',
      months: 'M27–M36',
      milestone: 'M36: Review',
      scopeEn: [
        'Publish shared community KPI dashboard (aggregated data only).',
        'Connect Layer 3 API interface to Port Authority and Vietnam National Maritime Single Window [36].',
        'Conduct formal post-implementation audit against all five KPI targets and carbon reporting readiness.',
      ],
      scopeVi: [
        'Vận hành bảng chỉ số KPI chung cho cộng đồng cảng (chỉ hiển thị dữ liệu tổng hợp ẩn danh).',
        'Kết nối giao diện API với Cảng vụ và Cơ chế Một cửa Hàng hải Quốc gia [36].',
        'Đánh giá hậu triển khai đối với cả 5 KPI mục tiêu và sẵn sàng dữ liệu kiểm kê phát thải các-bon.',
      ],
      exitEn: 'All five KPI targets met for three consecutive months.',
      exitVi: 'Đạt trọn vẹn cả 5 chỉ tiêu KPI trong 3 tháng liên tiếp.',
    },
  ];

  // Viva Flashcards mapped strictly to Final Report Table 1
  const vivaFlashcards: Record<
    MemberTabId,
    Array<{ tag: string; qEn: string; qVi: string; aEn: string; aVi: string }>
  > = {
    ha_anh: [
      {
        tag: 'Summary & Table 3 · Mid-Term → Final Changes',
        qEn: 'Why did As-Is TTT change from 54.6 min in the mid-term to 58.5 min in the final report, while FTR (92.0%) and Cadmin (21,667 VND) stayed identical?',
        qVi: 'Vì sao TTT hiện trạng tăng từ 54,6 phút ở giữa kỳ lên 58,5 phút ở báo cáo cuối kỳ, trong khi FTR (92,0%) và Cadmin (21.667 ₫) giữ nguyên?',
        aEn: 'Per Table 3, all five KPI definitions are unchanged, and the deterministic fluid queue (W̄ = 19.6 min, Qmax = 111) is kept as a verification check. However, our final KPIs come from a 200-day discrete-event simulation (DES): random Poisson arrivals and gamma service times (CV = 0.5) add +3.9 min of peak bunching delay (W̄: 19.6 → 23.5 min), raising TTT from 54.6 to 58.5 min and Qmax from 111 to 121. Document KPIs (3 and 4) do not depend on gate queuing, so 92.0% and 21,667 VND are unchanged.',
        aVi: 'Theo Bảng 3, định nghĩa cả 5 KPI giữ nguyên tuyệt đối và mô hình dòng chảy tất định (W̄ = 19,6p; Qmax = 111) được giữ làm bước kiểm chứng. Tuy nhiên ở cuối kỳ, bộ KPI chính lấy từ mô phỏng sự kiện rời rạc (DES) 200 ngày: xe đến ngẫu nhiên Poisson và thời gian phục vụ phân phối Gamma (CV = 0,5) làm tăng thêm 3,9 phút chờ giờ cao điểm (W̄: 19,6 → 23,5p), kéo TTT lên 58,5p và Qmax lên 121 xe.',
      },
      {
        tag: 'Section 4.3 · Weighted Eqs. (10)–(12) & Fee fp',
        qEn: 'Reproduce To-Be FTR = 98.3% and Cadmin = 8,710 VND by hand, and explain what happens if the fee matches Portbase (€0.40).',
        qVi: 'Hãy tính tay FTR = 98,3% và Cadmin = 8.710 ₫ ở kịch bản To-Be, và giải thích điều gì xảy ra nếu thu phí ngang mức Portbase (€0,40)?',
        aEn: 'With pass share φ = 0.90, residual pass error ev = 1% and paper error em = 8%: Eq. (11) gives error share px = 0.9×0.01 + 0.1×0.08 = 0.017 → FTR = 98.3%. Weighted entries ne = 0.9×1 + 0.1×4 = 1.3 (×3m = 3.9m); weighted check tr = 0.9×2 + 0.1×10 = 2.8m; exceptions = 0.017×20 = 0.34m → Clerical time = 7.04 min → Labour = 7.04×50,000/60 = 5,867 ₫ + Paper 0.1×2,000 = 200 ₫ + Platform fee 0.9×2,937 = 2,644 ₫ = 8,710 VND (−59.8%). At Portbase’s €0.40 = 11,668 VND (0.9×11,668 = 10,501 ₫), Cadmin rises to 16,568 VND (−23.5% only), hurting small firms!',
        aVi: 'Với tỷ lệ dùng QR pass φ = 0,90, lỗi còn sót ev = 1%, lỗi giấy em = 8%: px = 0,9×1% + 0,1×8% = 1,7% → FTR = 98,3%. Số lần nhập gia quyền ne = 0,9×1 + 0,1×4 = 1,3 lần (3,9p); kiểm D/O tr = 0,9×2 + 0,1×10 = 2,8p; ngoại lệ 0,017×20 = 0,34p → Tổng 7,04 phút = 5.867 ₫ nhân công + 200 ₫ giấy + phí nền tảng 0,9×2.937 = 2.644 ₫ = 8.710 ₫ (−59,8%). Nếu thu bằng Portbase (€0,40 = 11.668 ₫) thì Cadmin tăng lên 16.568 ₫ (chỉ giảm 23,5%), gây khó cho doanh nghiệp nhỏ!',
      },
      {
        tag: 'Section 4.7 · 10-Yr CBA, Break-Even & Who Gains',
        qEn: 'Why is the business case insensitive to CAPEX/OPEX errors, and why do PCS projects still stall when BCR is 31.1?',
        qVi: 'Vì sao hiệu quả dự án không nhạy cảm với sai số ước tính chi phí CAPEX/OPEX, và tại sao nhiều dự án PCS trên thế giới vẫn đình trệ dù BCR đạt 31,1 lần?',
        aEn: 'Base annualised cost is I0·CRF + O = 32.47×0.16275 + 10.54 = 15.82 bn VND/yr across V = 5.986M visits, vs 575.3 bn VND/yr in benefits (NPV = 2,929 bn; Pessimistic still NPV = 920 bn, BCR = 4.5). By Eq. (16), break-even requires saving just 0.78 min of idling per truck or 2,644 VND (3.17 min) of clerical work! Yet Table 27 reveals an incentive split: 84% of benefits (482 bn VND/yr) go to trucking firms while the terminal & platform bear the investment — explaining why public/terminal co-funding and a low ~2,937 VND fee are essential [36].',
        aVi: 'Chi phí quy đổi hàng năm chỉ 15,82 tỷ ₫/năm trên 5,986 triệu lượt xe, trong khi lợi ích đạt 575,3 tỷ ₫/năm (kịch bản Bi quan nhất BCR vẫn đạt 4,5 lần). Theo PT (16), chỉ cần tiết kiệm 0,78 phút xe nổ máy chờ hoặc 2.644 ₫ (3,17 phút) hành chính là hòa vốn! Tuy nhiên Bảng 27 chỉ ra lệch pha lợi ích: 84% lợi ích thuộc về các nhà xe trong khi cảng và nền tảng gánh chi phí đầu tư — do đó cảng/nhà nước cần đồng tài trợ CAPEX và giữ phí ở mức ~2.937 ₫/cont [36].',
      },
      {
        tag: 'Section 5.1, 5.2 & 5.7 · Sequencing & Limitations',
        qEn: 'Why must Phase 1 deploy the PCS before Phase 2 makes TAS mandatory, and what are the main limitations of your evaluation?',
        qVi: 'Vì sao Giai đoạn 1 phải chạy PCS trước rồi Giai đoạn 2 mới bắt buộc đặt lịch TAS, và các giới hạn chính của mô hình đánh giá là gì?',
        aEn: 'Simulation Scenario S2 shows that enforcing TAS at manual booth speed (s = 3.0m) displaces 27% of trucks by ~3.6 hours and collapses at +30% demand (55.6m wait), whereas shortening s to 2.0m via PCS passes first means S3 moves only 4% of trucks! Main limitations (Sec 5.7): unmeasured field times prior to Phase 0, single representative cluster ignoring road/yard networks, no re-queuing of rejected trucks, yard pre-marshalling upside omitted from base Tyard = 30m, and work-package cost estimates rather than vendor quotes.',
        aVi: 'Kịch bản S2 chứng minh nếu áp đặt TAS khi cổng vẫn kiểm giấy 3,0 phút sẽ đẩy 27% xe lệch 3,6 tiếng và vỡ trận khi cầu tăng 30% (chờ 55,6p); ngược lại triển khai PCS rút ngắn s xuống 2,0 phút trước giúp S3 chỉ phải dời 4% số xe! Năm giới hạn chính (Mục 5.7): tham số s, Tyard chưa đo thực địa trước Pha 0, mô phỏng 1 cụm cổng đại diện chưa nối mạng đường bộ/bãi, chưa cộng lợi ích đảo bãi trước vào Tyard = 30p, và chi phí tính theo gói công việc thay vì báo giá thầu.',
      },
    ],
    bao_chau: [
      {
        tag: 'Section 3.1 · 5-Layer Viet Nam SaaS & Oct 2025 AWS Outage',
        qEn: 'Explain Figure 3’s hybrid community-cloud architecture, in-country hosting, and why spreading across two zones is NOT enough for recovery.',
        qVi: 'Hãy giải thích kiến trúc đám mây cộng đồng lai ở Hình 3, yêu cầu lưu trữ trong nước, và vì sao chỉ chạy 2 vùng (zones) vẫn CHƯA đủ an toàn?',
        aEn: 'The PCS + TAS runs as 5-layer multi-tenant community-cloud SaaS hosted in Viet Nam (enabled by AWS Hanoi Local Zone since June 2026 [3] and required by Personal Data Protection Law 91/2025/QH15 [29]), while SNP keeps TOPX/TOPOVN, ePort and Gate C hardware on-premises over a private mTLS link. Per Lecture 9 [11], the AWS regional endpoint outage of 19–20 Oct 2025 proved multi-AZ inside one region can still fail together — so Table 14 adds a warm-standby DR site in a second location (RTO ≤ 1h) plus a 4-hour local Gate Edge Cache (RTO ≤ 5 min, RPO ≈ 0).',
        aVi: 'PCS + TAS vận hành theo mô hình SaaS đám mây cộng đồng 5 tầng đặt máy chủ chính tại Việt Nam (nhờ AWS Hanoi Local Zone từ tháng 6/2026 [3] và đáp ứng Luật BVDLCN 91/2025/QH15 [29]), kết nối kênh riêng mTLS với TOS/cổng tại Cát Lái. Theo Bài giảng L09 [11], sự cố sập endpoint vùng của AWS ngày 19–20/10/2025 chứng minh 2 zone cùng một vùng vẫn có thể sập chung — vì vậy Bảng 14 thiết kế thêm trạm DR ở địa điểm thứ hai (RTO ≤ 1h) và Bộ đệm biên tại cổng chạy độc lập 4 giờ (RTO ≤ 5p, RPO ≈ 0).',
      },
      {
        tag: 'Section 4.4 · KPI 5 Idling CO₂ & Shadow Carbon Price',
        qEn: 'Show how KPI 5 drops from 4.91 to 1.70 kg CO₂/visit (−65.3%), and why the 19.9–49.7 bn VND carbon value is excluded from NPV.',
        qVi: 'Hãy trình bày phép tính KPI 5 giảm từ 4,91 xuống 1,70 kg CO₂/lượt (−65,3%), và vì sao giá trị 19,9–49,7 tỷ ₫ của CO₂ không cộng vào NPV?',
        aEn: 'Using Eq. (13) Eidle = ((W̄ + Tidle,yard)/60) × 3.1 × 2.68: in S0 As-is, Tidle = 23.48 + 12.0 = 35.48 min → Eidle = (35.48/60)×8.308 = 4.91 kg CO₂/visit (7.7 t/day in cluster). In S3 To-be, gate wait drops to 0.31 min while 12.0 min yard idling stays untouched → Tidle = 12.31 min → Eidle = 1.70 kg (−3.21 kg/visit = −65.3%). Across 5.986M annual visits at Cat Lai, that saves 19,201 t CO₂ and 7.2M L diesel/yr. Because Vietnam’s carbon market (Decision 232/QD-TTg [35]) is in pilot until 2028 and official only from 2029, the US$40–100/t shadow value (19.9–49.7 bn VND) is reported separately rather than added to cash NPV.',
        aVi: 'Theo PT (13): ở S0, Tidle = 23,48 + 12,0 = 35,48 phút → Eidle = (35,48/60)×3,1×2,68 = 4,91 kg CO₂/lượt. Ở S3, chờ cổng giảm còn 0,31 phút (12 phút chờ cẩu bãi giữ nguyên) → Tidle = 12,31 phút → Eidle = 1,70 kg (−3,21 kg/lượt = −65,3%), tiết kiệm 19.201 tấn CO₂ và 7,2 triệu lít dầu/năm toàn cảng. Do thị trường các-bon Việt Nam (QĐ 232/QĐ-TTg [35]) mới thí điểm 2025–2028 và vận hành chính thức từ 2029 nên giá trị bóng 40–100 USD/tấn (19,9–49,7 tỷ ₫) được tách riêng minh bạch, không cộng vào NPV tài chính.',
      },
      {
        tag: 'Section 4.8 · Balanced Comparison with Bilateral EDI/Email',
        qEn: 'On which three criteria in Table 29 does Bilateral EDI or Email beat Cloud PCS + TAS, and why does Cloud PCS still win overall?',
        qVi: 'Trong Bảng 29, phương án EDI song phương / Email thắng Cloud PCS + TAS ở 3 tiêu chí nào, và vì sao tổng thể Cloud PCS vẫn vượt trội?',
        aEn: 'Bilateral EDI/Email genuinely wins on 3 of 10 criteria: (1) Near-zero up-front investment vs 32.5 bn VND base CAPEX; (2) No central single point of failure (each 1:1 link fails alone); and (3) Full bilateral partner control with zero platform governance or vendor lock-in. However, it loses on all 7 operational criteria: O(n²) channel scaling, excluding small truckers, batch/manual delays, 92.0% vs 98.3% FTR, zero gate queue control (121 vs 4.5 trucks), and 129.7 bn vs 52.1 bn VND annual document cost.',
        aVi: 'EDI song phương / Email thực sự tốt hơn ở 3/10 tiêu chí: (1) Chi phí đầu tư ban đầu gần bằng 0 (so với 32,5 tỷ ₫); (2) Không có điểm lỗi duy nhất tập trung; (3) Hai bên tự kiểm soát hoàn toàn, không lo phụ thuộc nhà vận hành nền tảng. Tuy nhiên nó thua tuyệt đối ở cả 7 tiêu chí vận hành: số kênh O(n²), bỏ rơi nhà xe nhỏ, trễ theo lô, FTR 92% so với 98,3%, không điều tiết được hàng đợi cổng (121 so với 4,5 xe) và chi phí chứng từ toàn cảng tốn 129,7 tỷ so với 52,1 tỷ ₫/năm.',
      },
      {
        tag: 'Section 5.3 & 5.4 · Laws 91/2025 & 116/2025 + Gate Biometrics',
        qEn: 'How do you handle Gate C Autogate facial recognition images and multi-tenant API security under Vietnam’s 2025–2026 laws?',
        qVi: 'Thiết kế xử lý ảnh nhận diện khuôn mặt tại Autogate Cổng C và bảo mật API đa thuê bao như thế nào theo hai đạo luật mới 2025–2026 của Việt Nam?',
        aEn: 'Under Personal Data Protection Law 91/2025/QH15 (in force 1 Jan 2026 [29]), Gate C Autogate face images are the most sensitive biometric item — so Table 33 processes them strictly at the gate edge and NEVER transmits them to the Cloud PCS! Driver ID numbers are masked and purged 12 months after last visit. Under Cybersecurity Law 116/2025/QH15 (in force 1 July 2026 [28]), 15% of investment goes to security, enforcing OWASP object-level tenant_id checks, OAuth 2.0/OIDC, mTLS, and DP World/NotPetya-grade immutable backups.',
        aVi: 'Theo Luật Bảo vệ DLCN 91/2025/QH15 (hiệu lực 1/1/2026 [29]), ảnh khuôn mặt camera Autogate Cổng C là dữ liệu sinh trắc nhạy cảm nhất nên Bảng 33 quy định chỉ đối sánh ngay tại thiết bị biên ở cổng, TUYỆT ĐỐI không gửi lên Cloud PCS! CCCD tài xế được che mờ và xóa sau 12 tháng. Theo Luật An ninh mạng 116/2025/QH15 (hiệu lực 1/7/2026 [28]), dự án dành 15% tổng mức đầu tư cho an ninh, kiểm tra tenant_id mức đối tượng theo OWASP, mTLS và sao lưu bất biến.',
      },
    ],
    thanh_tuyen: [
      {
        tag: 'Section 4.1 · Fluid Verification vs 200-Day DES (Table 20)',
        qEn: 'How did you verify that your Python discrete-event simulation (Equations 5–7) has no coding bugs before trusting its 200-day outputs?',
        qVi: 'Bạn đã kiểm chứng (verify) mã nguồn mô phỏng sự kiện rời rạc Python (PT 5–7) bằng quy trình 3 bước nào trước khi tin dùng kết quả 200 ngày?',
        aEn: 'In Table 20 we ran three verification checks: (1) Deterministic mode (randomness off, evenly spaced arrivals, constant s = 3.0m): DES gives W̄ = 19.47 min and Qmax = 111 vs Fluid 19.57 min and 111 (−0.5% difference, confirming exact multi-lane FIFO recursion Eq. 5); (2) Stochastic As-Is (200 days, seed 12, Poisson N=1570, Gamma CV=0.5): W̄ rises to 23.5 ± 1.0 min (+3.9m from peak bunching); (3) Sub-capacity check (PCS s=2.0m at −20% demand): W̄ = 0.1 min ≈ 0 as queueing theory predicts.',
        aVi: 'Bảng 20 thực hiện 3 bước kiểm chứng chặt chẽ: (1) Tắt ngẫu nhiên (xe đến cách đều, s = 3,0p hằng số): DES cho W̄ = 19,47 phút và Qmax = 111 xe so với mô hình dòng chảy 19,57 phút và 111 xe (sai khác chỉ −0,5%, chứng minh thuật toán đệ quy 6 làn PT 5 hoàn toàn chính xác); (2) Bật ngẫu nhiên 200 ngày (seed 12): W̄ tăng lên 23,5 ± 1,0 phút (sai số chuẩn chỉ ~4%); (3) Kiểm tra dưới tải (−20% cầu): W̄ = 0,1 phút khớp lý thuyết.',
      },
      {
        tag: 'Section 4.2 · S1 (PCS Only) vs S2 (TAS Only) vs S3 (Both)',
        qEn: 'At today’s volume S1 (PCS only) already gives W̄ = 0.67 min! Why do we still need the TAS module at all?',
        qVi: 'Ở lưu lượng hiện tại, riêng S1 (chỉ có PCS) đã kéo thời gian chờ xuống 0,67 phút! Vậy tại sao cảng vẫn bắt buộc phải có thêm phân hệ TAS?',
        aEn: 'At base N = 1,570, PCS raises μ from 120 to 180/h, barely above the 172.7/h morning peak — which is fragile! Section 4.6 (Table 25 & Fig 10) proves two failure modes without TAS: (1) If demand grows +30% (2,041/d), PCS-only wait jumps 12× to 8.2 min (Qmax = 133), whereas PCS+TAS stays at 0.58 min (Qmax = 8); (2) If QR pass shortens s only to 2.5m instead of 2.0m, PCS-only wait jumps to 6.3 min (and 22.2m if s=3.0m), while PCS+TAS stays ≤ 1.0 min! Conversely, TAS-only (S2) displaces 27% of trucks by 3.6h and fails at +30% demand (55.6m wait). Each covers the other’s weakness.',
        aVi: 'Ở mức nền N = 1.570, PCS nâng μ lên 180 xe/h chỉ nhỉnh hơn chút ít so với đỉnh sáng 172,7 xe/h nên rất mong manh! Mục 4.6 (Bảng 25 & Hình 10) chứng minh 2 kịch bản PCS đứng một mình sẽ thất bại: (1) Khi lưu lượng tăng +30% (2.041 xe/ngày), chờ ở S1 vọt lên 8,2 phút (Qmax = 133 xe), trong khi S3 (PCS+TAS) giữ vững 0,58 phút; (2) Nếu quét QR chỉ giảm s xuống 2,5p thay vì 2,0p, chờ ở S1 tăng vọt lên 6,3 phút, còn S3 chỉ 0,6 phút! Ngược lại TAS đơn lẻ (S2) làm 27% xe bị dời lịch TB 3,6 tiếng. TAS chính là lớp bảo hiểm công suất cho PCS.',
      },
      {
        tag: 'Section 3.3 & 4.6 · Quota Trade-Off ρ* & Compliance c',
        qEn: 'How is the slot quota qt = 153 calculated in Equation (6), and what is the trade-off if you tighten ρ* to 0.65 or loosen it to 1.00?',
        qVi: 'Hạn ngạch qt = 153 xe/giờ ở Phương trình (6) được tính như thế nào, và đánh đổi gì xảy ra nếu siết ρ* xuống 0,65 hoặc nới lên 1,00?',
        aEn: 'By Eq. (6), qt = floor(ρ* × μ) = floor(0.85 × 180) = 153 trucks/slot, with full-slot requests offered the nearest slot with spare quota (ties going to the later slot) and compliance c = 85% (Eq. 7). Figure 11B shows the exact trade-off: tightening ρ* to 0.65 (117/h) cuts W̄ to 0.12 min, but forces 18% of trucks out of their preferred hour (vs 4% at ρ*=0.85); loosening ρ* to 1.00 (180/h) moves 0.3% today, but at +30% demand wait balloons to 2.55 min. Thus ρ* = 0.80–0.85 is the sweet spot.',
        aVi: 'Theo PT (6), qt = ⌊ρ* × μ⌋ = ⌊0,85 × 180⌋ = 153 xe/giờ; khi đầy hệ thống gợi ý khung giờ trống gần nhất (nếu cách đều thì ưu tiên giờ muộn hơn). Hình 11B chỉ rõ sự đánh đổi: nếu siết ρ* = 0,65 (117 xe/h), chờ giảm còn 0,12 phút nhưng tới 18% số xe bị đẩy lệch khung giờ mong muốn (so với chỉ 4% ở ρ*=0,85); nếu nới ρ* = 1,00 thì khi cầu tăng +30% thời gian chờ tăng gấp 4 lần lên 2,55 phút. Do đó 0,80–0,85 là vùng tối ưu.',
      },
      {
        tag: 'Section 5.5 & 5.6 · Workforce Training & Night-Slot Social Risk',
        qEn: 'What social risk to truck drivers did your simulation uncover in Section 5.6, and how much training does Table 34 budget?',
        qVi: 'Mô phỏng đã phát hiện rủi ro xã hội nào đối với sức khỏe tài xế ở Mục 5.6, và kế hoạch đào tạo nhân sự ở Bảng 34 được thiết kế ra sao?',
        aEn: 'In S2 (TAS only), tight quotas pushed 27% of trucks an average of 3.6 hours into early-morning or late-evening slots — creating fatigue and working-hour risks for drivers. Combining PCS + TAS cuts displaced trucks to 4% (~1h shift) and shrinks waits >30 min from 37% → 0%, supplemented by a cap on night slots. Table 34 redeploys the ~17 min/container freed clerical work via targeted training: Gate clerks (16h), Forwarder staff (8h), Dispatchers (8h + 1h driver video/on-site help), Terminal planners (24h), and Terminal IT (40h + cloud/API security certification).',
        aVi: 'Ở kịch bản S2 (chỉ có TAS), hạn ngạch hẹp đẩy 27% xe lệch 3,6 tiếng sang sáng sớm hoặc tối muộn, gây mệt mỏi và rủi ro an toàn cho tài xế. Kết hợp PCS + TAS giảm tỷ lệ dời lịch xuống chỉ còn 4% (~1h) và xóa cảnh chờ >30 phút từ 37% về 0%, đồng thời đặt trần slot ban đêm để bảo vệ giờ nghỉ tài xế. Bảng 34 bố trí đào tạo bài bản: Nhân viên cổng (16h), Chứng từ Forwarder (8h), Điều độ & tài xế (8h + video 1h), Kế hoạch cảng (24h) và CNTT cảng (40h kèm chứng chỉ bảo mật Cloud/API).',
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Page Masthead */}
      <section className="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-5 sm:p-6 border border-slate-800 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 font-semibold">
                {t(
                  'Final Report Section 5 (CLO4 · 20%) + Individual Q&A Prep (60% Final Score)',
                  'Chương 5 Báo cáo Cuối kỳ (CLO4 · 20%) + Luyện Vấn đáp Cá nhân (60% Điểm Cuối kỳ)'
                )}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-mono">
                {t('36-Month Plan · 10 Risks · Laws 91 & 116/2025 · 45 Refs', 'Lộ trình 36 Tháng · 10 Rủi ro · Luật 91 & 116/2025 · 45 Nguồn APA')}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              {t(
                '36-Month Roadmap, 10-Risk Register, Governance & Table 1 Individual Viva Drill',
                'Lộ trình 36 Tháng, Sổ Đăng ký 10 Rủi ro, Quản trị CLO4 & Luyện Vấn đáp Theo Bảng 1'
              )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl">
              {t(
                'Aligned 1:1 with Group 12’s Final Report Tables 1, 31–37, Figures 13–14, Appendices A–B, and all 45 APA 7 references.',
                'Đồng bộ chính xác 1:1 với Bảng phân công Bảng 1, các Bảng 31–37, Hình 13–14, Phụ lục A–B và trọn bộ 45 tài liệu tham khảo APA 7 của Báo cáo Cuối kỳ.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
            <a
              href="/Group12_Final_Model.xlsx"
              download="Group12_Final_Model.xlsx"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-sm transition"
            >
              <Download className="w-3.5 h-3.5" />
              {t('Workbook (.xlsx)', 'Tải Excel (.xlsx)')}
            </a>
            <a
              href="#section-qa-drill"
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-sm transition"
            >
              {t('Jump to 60% Viva Drill', 'Vào Luyện Vấn đáp 60%')}
            </a>
          </div>
        </div>
      </section>

      {/* Section 5.1: 36-Month 4-Phase Implementation Roadmap (Table 31 & Figure 13) */}
      <section id="section-roadmap" className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Map className="w-5 h-5 text-sky-600" />
              {t(
                'Section 5.1 — 36-Month 4-Phase Implementation Roadmap (Table 31 & Figure 13)',
                'Mục 5.1 — Lộ trình Triển khai 4 Giai đoạn trong 36 Tháng (Bảng 31 & Hình 13)'
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {t(
                'Responsible: Trần Hà Anh (23070526) · Ordered per sensitivity analysis: PCS shortens gate time BEFORE mandatory TAS enforcement',
                'Phụ trách: Trần Hà Anh (23070526) · Sắp xếp theo kết quả phân tích độ nhạy: triển khai PCS rút ngắn giờ cổng TRƯỚC KHI bắt buộc đặt lịch TAS'
              )}
            </p>
          </div>
          <span className="text-xs font-mono bg-sky-50 text-sky-800 border border-sky-200 px-2.5 py-1 rounded-lg">
            M0 → M6 → M15 → M27 → M36
          </span>
        </div>

        {/* Visual Milestone Timeline Bar (Figure 13) */}
        <div className="rounded-xl bg-slate-900 text-white p-4 space-y-3">
          <div className="flex justify-between text-[11px] font-mono text-sky-300">
            <span>M0 (Approval)</span>
            <span>M6: Go / no-go</span>
            <span>M15: Pilot review</span>
            <span>M27: Full roll-out</span>
            <span>M36: 3-mo KPI review</span>
          </div>
          <div className="grid grid-cols-12 gap-1 h-3 rounded-full overflow-hidden bg-slate-800">
            <div className="col-span-2 bg-sky-500 rounded-l-full" title="Phase 0: M0–M6" />
            <div className="col-span-3 bg-indigo-500" title="Phase 1: M6–M15" />
            <div className="col-span-4 bg-emerald-500" title="Phase 2: M15–M27" />
            <div className="col-span-3 bg-amber-500 rounded-r-full" title="Phase 3: M27–M36" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-300">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 shrink-0" />
              <span>0 Mobilise (M0–M6)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 shrink-0" />
              <span>1 Pilot (M6–M15)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 shrink-0" />
              <span>2 Scale (M15–M27)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 shrink-0" />
              <span>3 Optimise (M27–M36)</span>
            </div>
          </div>
        </div>

        {/* 4 Phase Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {roadmapPhases.map((p, idx) => (
            <div
              key={p.months}
              className="rounded-xl bg-slate-50/70 border border-slate-200 p-4 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                      idx === 0
                        ? 'bg-sky-100 text-sky-900'
                        : idx === 1
                        ? 'bg-indigo-100 text-indigo-900'
                        : idx === 2
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {p.months}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">{p.milestone}</span>
                </div>
                <h4 className="font-bold text-slate-900 text-sm">
                  {lang === 'vi' ? p.phaseVi : p.phase}
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
                  {(lang === 'vi' ? p.scopeVi : p.scopeEn).map((item, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2.5 border-t border-slate-200/80 text-xs">
                <span className="font-bold text-emerald-800 block mb-0.5">
                  {t('Exit Criterion (Go / No-Go):', 'Tiêu chí Nghiệm thu Chuyển pha:')}
                </span>
                <span className="text-slate-700 font-medium">
                  {t(p.exitEn, p.exitVi)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 5.2: 10-Risk Register (Table 32) & 5x5 Risk Map (Figure 14) */}
      <section
        id="section-risks"
        className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              {t(
                'Section 5.2 — 10-Risk Register (Table 32) & 5×5 Pre-Mitigation Risk Map (Figure 14)',
                'Mục 5.2 — Sổ Đăng ký 10 Rủi ro (Bảng 32) & Bản đồ Rủi ro 5×5 Trước Giảm thiểu (Hình 14)'
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {t(
                'Responsible: Trần Hà Anh (23070526) · Highest threats are SME adoption (R1 = 16) and Gate cyber-attack (R6 = 15). Cost overrun is omitted due to huge break-even margin.',
                'Phụ trách: Trần Hà Anh (23070526) · Hai rủi ro cao nhất là Tỷ lệ chấp nhận của doanh nghiệp nhỏ (R1 = 16) và Tấn công mạng vào cổng (R6 = 15).'
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Exact Figure 14: Impact (rows 5..1) vs Likelihood (cols 1..5) */}
          <div className="xl:col-span-6 space-y-2">
            <div className="text-xs font-semibold text-slate-600 flex justify-between">
              <span>{t('Rows: Impact I (5 severe → 1 minor)', 'Hàng: Tác động I (5 nghiêm trọng → 1 nhẹ)')}</span>
              <span>{t('Cols: Likelihood L (1 rare → 5 almost certain)', 'Cột: Khả năng L (1 hiếm → 5 rất cao)')}</span>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[360px] space-y-1.5">
                {[5, 4, 3, 2, 1].map((imp) => (
                  <div key={imp} className="grid grid-cols-6 gap-1.5 items-stretch">
                    <div className="flex items-center justify-center rounded-lg bg-slate-100 border border-slate-200 text-xs font-mono font-bold text-slate-700 py-2">
                      I={imp}
                    </div>
                    {[1, 2, 3, 4, 5].map((like) => {
                      const score = like * imp;
                      const cellRisks = FINAL_RISK_REGISTER.filter(
                        (r) => r.likelihood === like && r.impact === imp
                      );
                      return (
                        <div
                          key={`${imp}-${like}`}
                          className={`rounded-lg border p-1.5 min-h-[54px] flex flex-col justify-between ${getHeatmapCellStyle(
                            score
                          )}`}
                        >
                          <div className="text-[10px] font-mono opacity-60 text-right">
                            {score}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {cellRisks.map((r) => (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => setSelectedRiskId(r.id)}
                                className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-bold transition cursor-pointer ${
                                  selectedRiskId === r.id
                                    ? 'bg-slate-900 text-white ring-2 ring-sky-400'
                                    : 'bg-white/95 text-slate-900 border border-slate-300 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                {r.id}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}

                <div className="grid grid-cols-6 gap-1.5 text-center text-xs font-mono font-bold text-slate-600 pt-0.5">
                  <div>I \ L</div>
                  <div className="bg-slate-100 rounded py-1 border border-slate-200">L=1</div>
                  <div className="bg-slate-100 rounded py-1 border border-slate-200">L=2</div>
                  <div className="bg-slate-100 rounded py-1 border border-slate-200">L=3</div>
                  <div className="bg-slate-100 rounded py-1 border border-slate-200">L=4</div>
                  <div className="bg-slate-100 rounded py-1 border border-slate-200">L=5</div>
                </div>
              </div>
            </div>
          </div>

          {/* Selected Risk Detail Card */}
          <div className="xl:col-span-6 rounded-2xl bg-slate-900 text-slate-100 border border-slate-800 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="px-3 py-1 rounded-lg bg-rose-600 text-white font-mono text-sm font-bold">
                  {selectedRisk.id}
                </span>
                <div>
                  <h4 className="font-bold text-white text-sm sm:text-base">
                    {t(selectedRisk.riskEn, selectedRisk.riskVi)}
                  </h4>
                  <div className="text-xs font-mono text-amber-300 mt-0.5">
                    L = {selectedRisk.likelihood} × I = {selectedRisk.impact} → Score ={' '}
                    {selectedRisk.score} / 25
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3 text-xs leading-relaxed">
              <div>
                <span className="font-bold text-emerald-300 block mb-0.5">
                  {t('Mitigation & Control Strategy:', 'Biện pháp Giảm thiểu & Kiểm soát:')}
                </span>
                <p className="text-slate-200">
                  {t(selectedRisk.mitigationEn, selectedRisk.mitigationVi)}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                <div className="rounded-lg bg-slate-800/80 p-2.5">
                  <div className="text-[10px] uppercase text-slate-400">
                    {t('Risk Owner', 'Chủ sở hữu Rủi ro')}
                  </div>
                  <div className="font-semibold text-sky-300 mt-0.5">
                    {t(selectedRisk.ownerEn, selectedRisk.ownerVi)}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-800/80 p-2.5">
                  <div className="text-[10px] uppercase text-slate-400">
                    {t('Early Warning Trigger', 'Ngưỡng Cảnh báo Kích hoạt')}
                  </div>
                  <div className="font-mono font-semibold text-amber-300 mt-0.5">
                    {t(selectedRisk.triggerEn, selectedRisk.triggerVi)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full Table 32 */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <th className="py-2.5 px-3 font-semibold">ID</th>
                <th className="py-2.5 px-3 font-semibold">{t('Risk and Cause', 'Rủi ro và Nguyên nhân')}</th>
                <th className="py-2.5 px-2 text-center font-semibold">L</th>
                <th className="py-2.5 px-2 text-center font-semibold">I</th>
                <th className="py-2.5 px-2.5 text-center font-semibold">{t('Score', 'Điểm')}</th>
                <th className="py-2.5 px-3 font-semibold">{t('Mitigation (Owner)', 'Giảm thiểu (Đơn vị chủ trì)')}</th>
                <th className="py-2.5 px-3 font-semibold">{t('Trigger', 'Ngưỡng kích hoạt')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {FINAL_RISK_REGISTER.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setSelectedRiskId(r.id)}
                  className={`cursor-pointer transition ${
                    selectedRiskId === r.id ? 'bg-sky-50/90' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{r.id}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{t(r.riskEn, r.riskVi)}</td>
                  <td className="py-2.5 px-2 text-center font-mono">{r.likelihood}</td>
                  <td className="py-2.5 px-2 text-center font-mono">{r.impact}</td>
                  <td className="py-2.5 px-2.5 text-center font-mono font-bold text-rose-700">{r.score}</td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {t(r.mitigationEn, r.mitigationVi)}{' '}
                    <span className="text-sky-700 font-medium">
                      ({t(r.ownerEn, r.ownerVi)})
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-700">{t(r.triggerEn, r.triggerVi)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sections 5.3–5.7: Privacy (Table 33), Security, Workforce (Table 34), Sustainability (Table 35), Limitations */}
      <section id="section-clo4" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 5.3 Data Privacy (Table 33) */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <Eye className="w-4 h-4 text-indigo-600" />
              {t(
                '5.3 Data Privacy & Law 91/2025/QH15 (Table 33 — Lưu Bảo Châu)',
                '5.3 Quyền Riêng tư & Luật BVDLCN 91/2025/QH15 (Bảng 33 — Lưu Bảo Châu)'
              )}
            </h4>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {t(
              'In force since 1 January 2026 [29]: bans buying/selling personal data, enforces consent/access/deletion rights, and pairs with primary storage in Viet Nam (AWS Hanoi Local Zone [3]). Business data follow sender-ownership [36].',
              'Có hiệu lực từ 01/01/2026 [29]: nghiêm cấm mua bán dữ liệu cá nhân, đảm bảo quyền đồng ý/chỉnh sửa/xóa và lưu trữ chính tại Việt Nam (AWS Hanoi Local Zone [3]).'
            )}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th className="py-2 px-2.5">{t('Personal Data', 'Dữ liệu cá nhân')}</th>
                  <th className="py-2 px-2.5">{t('Collected At', 'Điểm thu thập')}</th>
                  <th className="py-2 px-2.5">{t('Controls Applied', 'Biện pháp kiểm soát')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2 px-2.5 font-semibold">{t('Driver name, ID, phone', 'Tên, CCCD, SĐT tài xế')}</td>
                  <td className="py-2 px-2.5">{t('App; delegation', 'App; ủy quyền')}</td>
                  <td className="py-2 px-2.5">{t('Consent; ID stored masked; deleted 12m after last visit', 'Đồng ý; che mờ CCCD; xóa sau 12 tháng')}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-semibold">{t('Plate, box–truck link, times', 'Biển số, ghép xe–cont')}</td>
                  <td className="py-2 px-2.5">{t('Gate OCR; bookings', 'OCR cổng; đặt slot')}</td>
                  <td className="py-2 px-2.5">{t('RBAC; KPIs computed on aggregated data only', 'RBAC; báo cáo KPI chỉ dùng số tổng hợp')}</td>
                </tr>
                <tr className="bg-amber-50/60">
                  <td className="py-2 px-2.5 font-bold text-amber-950">{t('Face images (Autogate)', 'Ảnh khuôn mặt Autogate')}</td>
                  <td className="py-2 px-2.5">Gate C camera</td>
                  <td className="py-2 px-2.5 font-semibold text-amber-950">{t('Processed strictly at the edge; NEVER sent to PCS; shortest retention', 'Xử lý tại biên ở cổng; KHÔNG gửi lên PCS; lưu ngắn nhất')}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-semibold">{t('Location or ETA (opt.)', 'Vị trí / ETA (tùy chọn)')}</td>
                  <td className="py-2 px-2.5">Trucker app</td>
                  <td className="py-2 px-2.5">{t('Opt-in; coarse ETA only; no continuous GPS tracking', 'Tự nguyện; chỉ gửi ETA ước lượng, không theo dõi liên tục')}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-semibold">{t('Member staff accounts', 'Tài khoản nhân viên')}</td>
                  <td className="py-2 px-2.5">Cloud PCS</td>
                  <td className="py-2 px-2.5">{t('Multi-factor login (MFA); immutable audit log', 'Đăng nhập đa nhân tố (MFA); nhật ký kiểm toán')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* 5.4 Security & Resilience */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
          <h4 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
            <Lock className="w-4 h-4 text-sky-600" />
            {t(
              '5.4 Security, Law 116/2025/QH15 & Resilience (Lưu Bảo Châu)',
              '5.4 An ninh mạng, Luật 116/2025/QH15 & Chống chịu Sự cố (Lưu Bảo Châu)'
            )}
          </h4>
          <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
            <li>
              • <strong>{t('Shared Responsibility & OWASP API Top 10 [9, 11]:', 'Trách nhiệm chia sẻ & OWASP API Top 10:')}</strong>{' '}
              {t(
                'Object-level tenant_id check on every API call so one forwarder can never read another’s containers; OAuth 2.0/OIDC + MFA for staff + mutual TLS (mTLS) for TOS/bank/VASSCM links.',
                'Kiểm tra tenant_id mức đối tượng trên mọi lệnh gọi API để ngăn đọc chéo container; dùng OAuth 2.0/OIDC + MFA và mTLS cho kết nối hệ thống.'
              )}
            </li>
            <li>
              • <strong>{t('Data & Backup Controls:', 'Bảo vệ dữ liệu & Sao lưu bất biến:')}</strong>{' '}
              {t(
                'Encryption in transit and at rest, separate keys for personal data, WAF + rate limits, annual pen-test, and versioned immutable backups (since live replication also copies ransomware corruption [11]).',
                'Mã hóa đường truyền & lưu trữ, khóa riêng cho dữ liệu cá nhân, WAF + giới hạn tần suất, kiểm thử xâm nhập hàng năm và bản sao lưu bất biến nhiều phiên bản.'
              )}
            </li>
            <li>
              • <strong>{t('Maritime Cyber Incidents & Legal Mandate:', 'Bài học Sự cố Cảng biển & Luật An ninh mạng:')}</strong>{' '}
              {t(
                'NotPetya cost Maersk US$200–300M (2017) [9], and unauthorised access halted DP World Australia landside gates for 3 days in Nov 2023 [8]. Vietnam’s Cybersecurity Law 116/2025/QH15 (in force 1 July 2026 [28]) mandates the 15% security CAPEX share [6] plus 4h offline gate cache & quarterly fallback drills.',
                'NotPetya gây thiệt hại 200–300 triệu USD cho Maersk [9]; tấn công mạng làm tê liệt cổng cảng DP World Úc 3 ngày tháng 11/2023 [8]. Luật An ninh mạng 116/2025/QH15 (hiệu lực 1/7/2026 [28]) quy định tối thiểu 15% vốn đầu tư cho an ninh mạng [6].'
              )}
            </li>
          </ul>
        </div>

        {/* 5.5 Workforce Changes & Training (Table 34) */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
          <h4 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-600" />
            {t(
              '5.5 Workforce Redeployment & Training Plan (Table 34 — Thanh Tuyền)',
              '5.5 Chuyển đổi Công việc & Kế hoạch Đào tạo (Bảng 34 — Thanh Tuyền)'
            )}
          </h4>
          <p className="text-xs text-slate-600">
            {t(
              'Frees ~17 min/container of clerical work (23.6 → 7.0 min), redeployed to exception handling, help desk & data-quality checks (funded inside Table 26 onboarding budget):',
              'Giải phóng ~17 phút/container thao tác giấy tờ (23,6 → 7,0 phút), điều chuyển sang bàn ngoại lệ, hỗ trợ & kiểm tra chất lượng dữ liệu:'
            )}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th className="py-2 px-2.5">{t('Group', 'Nhóm nhân sự')}</th>
                  <th className="py-2 px-2.5">{t('Role Shift & New Skills', 'Thay đổi & Kỹ năng mới')}</th>
                  <th className="py-2 px-2.5 text-right">{t('Training', 'Đào tạo')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2 px-2.5 font-semibold">{t('Gate clerks', 'Nhân viên cổng')}</td>
                  <td className="py-2 px-2.5">{t('Exception handling, data quality, help desk', 'Xử lý ngoại lệ tại quầy, kiểm tra dữ liệu, trợ giúp')}</td>
                  <td className="py-2 px-2.5 text-right font-mono font-bold">16 h</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-semibold">{t('Forwarder staff', 'Nhân viên chứng từ')}</td>
                  <td className="py-2 px-2.5">{t('Single entry, online payment, delegation', 'Nhập 1 lần, thanh toán online, ủy quyền')}</td>
                  <td className="py-2 px-2.5 text-right font-mono font-bold">8 h</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-semibold">{t('Dispatchers & drivers', 'Điều độ & tài xế')}</td>
                  <td className="py-2 px-2.5">{t('Slot booking, QR pass, on-time arrival', 'Đặt slot, dùng mã QR, đi đúng khung giờ')}</td>
                  <td className="py-2 px-2.5 text-right font-mono font-bold">8 h + 1 h video</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-semibold">{t('Terminal planners', 'Kế hoạch bãi/cổng')}</td>
                  <td className="py-2 px-2.5">{t('Data analysis, quota rules & pre-marshalling', 'Phân tích dữ liệu, điều chỉnh hạn ngạch & đảo bãi')}</td>
                  <td className="py-2 px-2.5 text-right font-mono font-bold">24 h</td>
                </tr>
                <tr>
                  <td className="py-2 px-2.5 font-semibold">{t('Terminal IT', 'CNTT cảng (SNP IT)')}</td>
                  <td className="py-2 px-2.5">{t('Cloud operations, API security, incident response', 'Vận hành Cloud, bảo mật API, ứng cứu sự cố')}</td>
                  <td className="py-2 px-2.5 text-right font-mono font-bold">40 h + cert</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* 5.6 Sustainability (Table 35) & 5.7 Limitations */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
          <h4 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
            <Leaf className="w-4 h-4 text-emerald-600" />
            {t(
              '5.6 Sustainability (Table 35 — Tuyền) & 5.7 Limitations (Hà Anh)',
              '5.6 Bền vững Toàn Cảng (Bảng 35 — Tuyền) & 5.7 Giới hạn Nghiên cứu (Hà Anh)'
            )}
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5">
              <div className="text-[10px] uppercase text-emerald-800 font-bold">CO₂ & Diesel</div>
              <div className="font-mono font-bold text-emerald-950 mt-0.5">−19,200 t CO₂/yr</div>
              <div className="text-[11px] text-emerald-800">−7.2M L diesel (−3.21 kg/visit)</div>
            </div>
            <div className="rounded-lg bg-sky-50 border border-sky-200 p-2.5">
              <div className="text-[10px] uppercase text-sky-800 font-bold">{t('Drivers >30m Wait', 'Tài xế chờ >30p')}</div>
              <div className="font-mono font-bold text-sky-950 mt-0.5">37% → 0%</div>
              <div className="text-[11px] text-sky-800">{t('Cap night slots for safety', 'Giới hạn slot đêm bảo vệ tài xế')}</div>
            </div>
            <div className="rounded-lg bg-indigo-50 border border-indigo-200 p-2.5 col-span-2 sm:col-span-1">
              <div className="text-[10px] uppercase text-indigo-800 font-bold">{t('Paper & Truckers', 'Giấy tờ & Nhà xe')}</div>
              <div className="font-mono font-bold text-indigo-950 mt-0.5">~90% paperless</div>
              <div className="text-[11px] text-indigo-800">~482 bn VND/yr to truckers</div>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 text-xs text-slate-700 space-y-1">
            <div className="font-bold text-amber-950 flex items-center gap-1.5">
              <AlertOctagon className="w-3.5 h-3.5 text-amber-600" />
              {t('Section 5.7 Explicit Model Limitations & Cloud Energy Note:', 'Mục 5.7 Các Giới hạn Mô hình & Lưu ý Năng lượng Cloud:')}
            </div>
            <p className="leading-relaxed">
              {t(
                'Arrival profile, s, Tyard, error rates & pass share φ are calibrated assumptions prior to Phase 0 measurement; one 6-lane cluster represents the terminal without road/yard network feedback or re-queuing of rejected trucks; pre-marshalling yard gains are excluded from base Tyard = 30 min; cloud hosting’s own energy gain is treated as open to be measured [2, 10]; and costs come from work packages (Appendix A: 300 PM base) rather than vendor quotes.',
                'Biểu đồ xe đến, s, Tyard, tỷ lệ lỗi và φ là giả định hiệu chuẩn chờ đo đạc ở Pha 0; mô phỏng 1 cụm cổng đại diện chưa xét tương tác mạng đường bộ/bãi và chưa tính xe bị từ chối quay lại hàng đợi; lợi ích đảo bãi trước chưa trừ vào Tyard = 30 phút; hiệu quả năng lượng tự thân của Cloud để mở cần đo kiểm [2, 10]; chi phí ước lượng từ 300 ngày công tháng (Phụ lục A) thay vì báo giá thương mại.'
              )}
            </p>
          </div>
        </div>
      </section>

      {/* AI Transparence (Table 36) & Appendix A/B Summary + Searchable 45 APA References */}
      <section className="rounded-2xl bg-slate-50 border border-slate-300 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm sm:text-base">
            <FileCheck2 className="w-5 h-5 text-sky-600" />
            {t(
              'AI Transparence (Table 36 — Lưu Bảo Châu) & Reproducibility (Appendices A–B)',
              'Tuyên bố Minh bạch AI (Bảng 36 — Lưu Bảo Châu) & Khả năng Tái lập Mô hình (Phụ lục A–B)'
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowReferences((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-sky-400" />
            {showReferences
              ? t('Hide 45 APA References', 'Ẩn 45 Tài liệu APA')
              : t('Browse All 45 APA References [1]–[45]', 'Xem Trọn bộ 45 Tài liệu Tham khảo [1]–[45]')}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left bg-white rounded-xl border border-slate-200 overflow-hidden">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <th className="py-2 px-3">{t('Task (Table 36)', 'Hạng mục (Bảng 36)')}</th>
                <th className="py-2 px-3">{t('How AI (Claude) & Free Tools Were Used', 'Cách sử dụng AI (Claude) & Công cụ miễn phí')}</th>
                <th className="py-2 px-3">{t('Human Responsibility & Verification', 'Trách nhiệm Kiểm chứng của Thành viên')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="py-2 px-3 font-semibold">{t('Drafting & editing', 'Soạn thảo & biên tập')}</td>
                <td className="py-2 px-3">{t('Drafted English text from mid-term report, lecture slides & sources; edited layout', 'Hỗ trợ diễn đạt Tiếng Anh từ báo cáo giữa kỳ, bài giảng & tài liệu gốc')}</td>
                <td className="py-2 px-3">{t('Members revise wording and verify every claim against its cited source', 'Thành viên biên tập lại và đối chiếu từng nhận định với tài liệu gốc')}</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-semibold">{t('Source search', 'Tìm kiếm nguồn')}</td>
                <td className="py-2 px-3">{t('Web searches for public papers, reports, Viet Nam laws & news with DOI/URL', 'Tìm kiếm bài báo khoa học, báo cáo, luật Việt Nam & tin tức công khai có DOI/URL')}</td>
                <td className="py-2 px-3">{t('Members open every link/DOI and confirm all 45 cited facts', 'Mở kiểm tra trực tiếp từng nguồn trong 45 tài liệu tham khảo')}</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-semibold">{t('Models & code', 'Mô hình & mã nguồn')}</td>
                <td className="py-2 px-3">{t('Wrote Python standard-library DES (gate_model.py, seed 12), fluid model & Group12_Final_Model.xlsx', 'Hỗ trợ viết mã mô phỏng Python (gate_model.py), mô hình dòng chảy & công thức Excel')}</td>
                <td className="py-2 px-3">{t('Owners of Sections 4.1–4.7 re-run scripts and verify every number (Table 20)', 'Phụ trách Mục 4.1–4.7 chạy lại độc lập và kiểm tra chéo từng con số')}</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-semibold">{t('Diagrams & assumptions', 'Sơ đồ & giả định')}</td>
                <td className="py-2 px-3">{t('Drew Figures 3–14 with Python/draw.io; proposed unmeasured parameter assumptions', 'Vẽ Hình 3–14 bằng Python/draw.io; gợi ý khoảng giả định cho biến chưa đo được')}</td>
                <td className="py-2 px-3">{t('Group labels every assumption with its basis and defends it in Q&A', 'Nhóm gắn nhãn rõ cơ sở từng giả định và chịu trách nhiệm giải trình khi vấn đáp')}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {showReferences && (
          <div className="rounded-xl bg-slate-900 text-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-sky-300">
                {t(
                  `Official 45 APA 7 References (Showing ${filteredRefs.length} of 45)`,
                  `Danh mục 45 Tài liệu Tham khảo APA 7 Chính thức (Hiển thị ${filteredRefs.length}/45)`
                )}
              </span>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={refQuery}
                  onChange={(e) => setRefQuery(e.target.value)}
                  placeholder={t('Filter by author, law, [12]...', 'Tìm tác giả, luật, số [12]...')}
                  className="w-full pl-8 pr-3 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white placeholder-slate-400"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-[11px] max-h-72 overflow-y-auto pr-1">
              {filteredRefs.map((r) => (
                <div key={r.num} className="text-slate-300 leading-snug">
                  <span className="font-mono font-bold text-sky-400">[{r.num}]</span> {r.text}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Individual Q&A 5-Minute Viva Drill Mode (Mapped 1:1 to Official Final Report Table 1) */}
      <section
        id="section-qa-drill"
        className="rounded-2xl bg-white border-2 border-indigo-200 shadow-md overflow-hidden"
      >
        <div className="bg-indigo-950 text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-indigo-300 font-semibold">
              <GraduationCap className="w-4 h-4" />
              {t(
                'Rubric B2 Viva Prep · Mapped 1:1 to Final Report Table 1 Authorship · 60% of Final Grade',
                'Luyện Vấn đáp Rubric B2 · Khớp 1:1 Bảng Phân công Tác giả (Bảng 1) · 60% Điểm Cuối kỳ'
              )}
            </div>
            <h3 className="text-base sm:text-lg font-bold">
              {t(
                '5-Minute Individual Q&A Live Calculation & Condition-Change Sandbox',
                'Phòng Luyện Vấn đáp Cá nhân 5 Phút & Tính Nóng Khi Giảng viên Đổi Điều kiện'
              )}
            </h3>
          </div>
        </div>

        {/* 3 Member Tabs with Exact Final Report Table 1 Sections */}
        <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'ha_anh' as MemberTabId,
                name: 'Trần Hà Anh',
                studentId: '23070526',
                parts: 'Summary (Table 3), 1.1–1.2, 3.2, 4.3, 4.5, 4.7, 5.1–5.2, 5.7, App. A',
                focusEn:
                  'BPMN (As-is/To-be), Weighted KPI 3–4 (Eqs. 10–12), 5-KPI Summary, 10-Yr CBA & Break-Even (Eqs. 14–16), 36m Roadmap, 10 Risks & 300 PM Work Packages',
                focusVi:
                  'BPMN Hiện trạng/Đề xuất, KPI 3–4 gia quyền (PT 10–12), Tổng hợp 5 KPI, CBA 10 năm & Hòa vốn (PT 14–16), Lộ trình 36 tháng, 10 Rủi ro & Phụ lục A (300 PM)',
              },
              {
                id: 'bao_chau' as MemberTabId,
                name: 'Lưu Bảo Châu',
                studentId: '23070252',
                parts: '1.3–1.4, 2.1, 3.1, 3.4, 4.4, 4.8–4.9, 5.3–5.4, AI, 45 References',
                focusEn:
                  'Flow Matrix & Eq. (1), Cloud PCS Evidence, 5-Layer Viet Nam Hybrid SaaS & RTO/RPO (Oct 2025 AWS), Fig 6 & 8 Integrations, KPI 5 (Eq. 13), EDI Table 29, 2027–2031 Trends, Laws 91 & 116/2025',
                focusVi:
                  'Ma trận luồng & PT (1), Kiến trúc SaaS 5 tầng tại VN & RTO/RPO (sự cố AWS 10/2025), 8 điểm tích hợp, KPI 5 (PT 13), Bảng 29 so sánh EDI, Xu hướng 2027–2031, Luật 91 & 116/2025',
              },
              {
                id: 'thanh_tuyen' as MemberTabId,
                name: 'Tống Thị Thanh Tuyền',
                studentId: '23070002',
                parts: '2.2–2.3, 3.3, 4.1–4.2, 4.6, 5.5–5.6, App. B',
                focusEn:
                  'TAS Rules & Virginia/LA-LB Evidence, 15-Msg Sequence & Quota qt=153, Fluid (Eqs. 2–4) vs 200d DES (Eqs. 5–7, Table 20), KPI 1–2 (27% vs 4% moved), Sensitivity (+30% demand, c, ρ*, s), Workforce & Sustainability',
                focusVi:
                  'Quy tắc TAS & dẫn chứng Virginia/LA-LB, Chuỗi 15 bản tin & hạn ngạch qt=153, Kiểm chứng Fluid vs DES 200 ngày (Bảng 20), KPI 1–2 (27% vs 4% dời lịch), Độ nhạy (+30% cầu, c, ρ*, s), Nhân sự & Bền vững',
              },
            ] as const
          ).map((m) => {
            const active = activeMember === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setActiveMember(m.id)}
                className={`text-left rounded-xl p-3.5 border-2 transition cursor-pointer ${
                  active
                    ? 'bg-white border-indigo-600 shadow-md ring-2 ring-indigo-500/20'
                    : 'bg-white/80 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 text-sm">{m.name}</span>
                  <code className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold">
                    {m.studentId}
                  </code>
                </div>
                <div className="text-[11px] font-mono text-indigo-700 font-semibold mt-1">
                  {m.parts}
                </div>
                <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                  {t(m.focusEn, m.focusVi)}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Member Sandbox & Viva Cards */}
        <div className="p-5 sm:p-6 space-y-6">
          {/* MEMBER 1: TRẦN HÀ ANH */}
          {activeMember === 'ha_anh' && (
            <div className="space-y-5">
              <div className="rounded-xl bg-indigo-50/60 border border-indigo-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-indigo-950 text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    {t(
                      'Live Examiner Drill — Trần Hà Anh: Weighted Eqs. (10)–(12) & CBA Break-Even Eq. (16)',
                      'Tính Nóng Khi Đổi Đề — Trần Hà Anh: PT Gia quyền (10)–(12) & Điểm Hòa Vốn PT (16)'
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setHaAnhDrill({
                          phi: 0.9,
                          ev: 0.01,
                          em: 0.08,
                          neAsIs: 4,
                          nePcs: 1,
                          te: 3.0,
                          trAsIs: 10.0,
                          trPcs: 2.0,
                          tx: 20.0,
                          wagePerHour: 50000,
                          paperCost: 2000,
                          capexBn: 32.4706,
                          opexBn: 10.54,
                          discountRate: 0.1,
                          customFeeOverride: null,
                        })
                      }
                      className="px-2.5 py-1 rounded bg-white border border-slate-300 hover:bg-slate-100 font-medium cursor-pointer"
                    >
                      {t('Base To-Be (φ=90%, fp=2,937)', 'Chuẩn To-Be (φ=90%, fp=2.937)')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setHaAnhDrill((p) => ({
                          ...p,
                          phi: 0.75,
                          customFeeOverride: null,
                        }))
                      }
                      className="px-2.5 py-1 rounded bg-white border border-indigo-300 hover:bg-indigo-100 font-medium cursor-pointer"
                    >
                      {t('Table 25: φ = 75% (10,870 ₫)', 'Bảng 25: φ = 75% (10.870 ₫)')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setHaAnhDrill((p) => ({
                          ...p,
                          phi: 0.9,
                          ev: 0.03,
                          customFeeOverride: null,
                        }))
                      }
                      className="px-2.5 py-1 rounded bg-white border border-indigo-300 hover:bg-indigo-100 font-medium cursor-pointer"
                    >
                      {t('Table 25: ev = 3% (FTR 96.5%)', 'Bảng 25: ev = 3% (FTR 96,5%)')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setHaAnhDrill((p) => ({
                          ...p,
                          phi: 0.9,
                          ev: 0.01,
                          customFeeOverride: 11667.84,
                        }))
                      }
                      className="px-2.5 py-1 rounded bg-amber-600 text-white font-medium cursor-pointer"
                    >
                      {t('Portbase Fee €0.40 = 11,668 ₫', 'Phí Portbase €0,40 = 11.668 ₫')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
                  <label>
                    <span className="block text-slate-600 mb-1">Pass share φ</span>
                    <input
                      type="number"
                      min={0}
                      max={1}
                      step={0.05}
                      value={haAnhDrill.phi}
                      onChange={(e) =>
                        setHaAnhDrill((p) => ({ ...p, phi: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">Pass error ev</span>
                    <input
                      type="number"
                      min={0}
                      max={0.2}
                      step={0.005}
                      value={haAnhDrill.ev}
                      onChange={(e) =>
                        setHaAnhDrill((p) => ({ ...p, ev: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">Clerical w (₫/h)</span>
                    <input
                      type="number"
                      step={5000}
                      value={haAnhDrill.wagePerHour}
                      onChange={(e) =>
                        setHaAnhDrill((p) => ({
                          ...p,
                          wagePerHour: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">CAPEX I0 (bn)</span>
                    <input
                      type="number"
                      step={2}
                      value={haAnhDrill.capexBn}
                      onChange={(e) =>
                        setHaAnhDrill((p) => ({
                          ...p,
                          capexBn: Number(e.target.value),
                          customFeeOverride: null,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">OPEX O (bn/yr)</span>
                    <input
                      type="number"
                      step={1}
                      value={haAnhDrill.opexBn}
                      onChange={(e) =>
                        setHaAnhDrill((p) => ({
                          ...p,
                          opexBn: Number(e.target.value),
                          customFeeOverride: null,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">Discount r</span>
                    <input
                      type="number"
                      min={0.02}
                      max={0.25}
                      step={0.01}
                      value={haAnhDrill.discountRate}
                      onChange={(e) =>
                        setHaAnhDrill((p) => ({
                          ...p,
                          discountRate: Number(e.target.value),
                          customFeeOverride: null,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                </div>

                <div className="rounded-lg bg-white border border-indigo-100 px-3 py-2 text-xs font-mono text-indigo-950 flex flex-wrap justify-between gap-2">
                  <span>
                    Eq. (16) Cost-recovery fee fp ={' '}
                    <strong>{Math.round(haAnhCalc.fpUsed).toLocaleString()} VND</strong> (φ·fp ={' '}
                    {Math.round(haAnhCalc.weightedFeeVnd).toLocaleString()} VND)
                  </span>
                  <span>
                    Break-even Δt* = <strong>{haAnhCalc.breakEvenIdleMin.toFixed(2)} min idle</strong>{' '}
                    or <strong>{Math.round(haAnhCalc.breakEvenClericalVnd).toLocaleString()} VND</strong> (
                    {haAnhCalc.breakEvenClericalMin.toFixed(2)}m clerical)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <FormulaCard
                  eqNumber="Eq. (10)–(11) · KPI 3"
                  titleEn="Weighted First-Time-Right Gate Rate (FTR)"
                  titleVi="Tỷ lệ Chứng từ Đạt Ngay Lần đầu Có Trọng số φ (FTR)"
                  ownerName="Trần Hà Anh (23070526)"
                  symbolicFormula="px = φ·ev + (1 − φ)·em  ;   FTR = (1 − px) × 100%"
                  asIsStep="φ = 0 => px = 8.0% => FTR = 92.0%"
                  currentStep={`px = ${haAnhDrill.phi.toFixed(2)}×${(haAnhDrill.ev * 100).toFixed(
                    1
                  )}% + ${(1 - haAnhDrill.phi).toFixed(2)}×${(haAnhDrill.em * 100).toFixed(
                    1
                  )}% = ${(haAnhCalc.px * 100).toFixed(2)}% => FTR = ${haAnhCalc.ftrPct.toFixed(
                    2
                  )}%`}
                  asIsValue="92.0%"
                  currentValue={`${haAnhCalc.ftrPct.toFixed(1)}%`}
                  improved={haAnhCalc.ftrPct >= 92}
                  accent="indigo"
                />

                <FormulaCard
                  eqNumber="Eq. (12) · KPI 4"
                  titleEn="Weighted Administrative & Platform Cost (Cadmin)"
                  titleVi="Chi phí Hành chính & Phí Nền tảng Bình quân (Cadmin)"
                  ownerName="Trần Hà Anh (23070526)"
                  symbolicFormula="Cadmin = (n̄e·te + t̄r + px·tx)·(w/60) + (1−φ)·cp + φ·fp"
                  asIsStep="23.6m × (50,000/60) + 2,000 + 0 = 21,667 VND"
                  currentStep={`${haAnhCalc.clericalMin.toFixed(2)}m × (${haAnhDrill.wagePerHour.toLocaleString()}/60) + ${Math.round(
                    haAnhCalc.paperRemVnd
                  ).toLocaleString()} + ${Math.round(
                    haAnhCalc.weightedFeeVnd
                  ).toLocaleString()} = ${Math.round(haAnhCalc.cadmin).toLocaleString()} VND`}
                  asIsValue="21,667 VND"
                  currentValue={`${Math.round(haAnhCalc.cadmin).toLocaleString()} VND`}
                  improved={haAnhCalc.cadmin <= 21667}
                  accent="indigo"
                />
              </div>
            </div>
          )}

          {/* MEMBER 2: LƯU BẢO CHÂU */}
          {activeMember === 'bao_chau' && (
            <div className="space-y-5">
              <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sky-950 text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-sky-600" />
                    {t(
                      'Live Examiner Drill — Lưu Bảo Châu: Eq. (1) Channels & Eq. (13) KPI 5 Idling CO₂',
                      'Tính Nóng Khi Đổi Đề — Lưu Bảo Châu: PT (1) Kênh Kết nối & PT (13) Phát thải CO₂'
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setBaoChauDrill((p) => ({
                          ...p,
                          orgsN: 6,
                          wBarMin: 23.4776,
                          tidleYardMin: 12.0,
                        }))
                      }
                      className="px-2.5 py-1 rounded bg-white border border-slate-300 hover:bg-slate-100 font-medium cursor-pointer"
                    >
                      {t('S0 As-Is (W̄=23.5m → 4.91 kg)', 'S0 As-Is (W̄=23,5p → 4,91 kg)')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBaoChauDrill((p) => ({
                          ...p,
                          orgsN: 20,
                          wBarMin: 0.6691,
                          tidleYardMin: 12.0,
                        }))
                      }
                      className="px-2.5 py-1 rounded bg-white border border-sky-300 hover:bg-sky-100 font-medium cursor-pointer"
                    >
                      {t('S1 PCS Only (W̄=0.67m → 1.75 kg)', 'S1 Chỉ PCS (W̄=0,67p → 1,75 kg)')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBaoChauDrill((p) => ({
                          ...p,
                          orgsN: 20,
                          wBarMin: 1.1516,
                          tidleYardMin: 12.0,
                        }))
                      }
                      className="px-2.5 py-1 rounded bg-white border border-sky-300 hover:bg-sky-100 font-medium cursor-pointer"
                    >
                      {t('S2 TAS Only (W̄=1.15m → 1.82 kg)', 'S2 Chỉ TAS (W̄=1,15p → 1,82 kg)')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBaoChauDrill((p) => ({
                          ...p,
                          orgsN: 6000,
                          wBarMin: 0.3124,
                          tidleYardMin: 12.0,
                        }))
                      }
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium cursor-pointer"
                    >
                      {t('S3 To-Be (W̄=0.31m → 1.70 kg) & Portbase n=6000', 'S3 To-Be (1,70 kg) & Portbase n=6000')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <label>
                    <span className="block text-slate-600 mb-1">Parties n</span>
                    <input
                      type="number"
                      min={2}
                      max={10000}
                      value={baoChauDrill.orgsN}
                      onChange={(e) =>
                        setBaoChauDrill((p) => ({ ...p, orgsN: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">Gate Wait W̄ (m)</span>
                    <input
                      type="number"
                      min={0}
                      max={150}
                      step={0.1}
                      value={baoChauDrill.wBarMin}
                      onChange={(e) =>
                        setBaoChauDrill((p) => ({ ...p, wBarMin: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">Tidle,yard (m)</span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={baoChauDrill.tidleYardMin}
                      onChange={(e) =>
                        setBaoChauDrill((p) => ({
                          ...p,
                          tidleYardMin: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">Fuel f (L/h)</span>
                    <input
                      type="number"
                      step={0.1}
                      value={baoChauDrill.fuelRate}
                      onChange={(e) =>
                        setBaoChauDrill((p) => ({
                          ...p,
                          fuelRate: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">EF (kg/L)</span>
                    <input
                      type="number"
                      step={0.02}
                      value={baoChauDrill.co2Factor}
                      onChange={(e) =>
                        setBaoChauDrill((p) => ({
                          ...p,
                          co2Factor: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                    />
                  </label>
                </div>

                <div className="rounded-lg bg-white border border-sky-100 px-3 py-2 text-xs font-mono text-sky-950 flex flex-wrap justify-between gap-2">
                  <span>
                    Whole-terminal saved vs S0:{' '}
                    <strong>{Math.round(baoChauCalc.annualTonnesSaved).toLocaleString()} t CO₂/yr</strong> ·{' '}
                    <strong>{(baoChauCalc.annualDieselLitresSaved / 1_000_000).toFixed(2)}M L diesel/yr</strong>
                  </span>
                  <span>
                    Table 29 Doc Cost: <strong>129.7 bn VND</strong> (EDI/email) →{' '}
                    <strong>52.1 bn VND</strong> (PCS+TAS)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <FormulaCard
                  eqNumber="Eq. (1) · Table 6"
                  titleEn="Bilateral vs. Shared Platform Channel Scaling"
                  titleVi="Số Kênh Kết nối Song phương vs. Nền tảng Dùng chung"
                  ownerName="Lưu Bảo Châu (23070252)"
                  symbolicFormula="K_bilateral = n·(n − 1) / 2   vs.   K_platform = n"
                  asIsStep="n = 6 groups => 15 bilateral vs 6 platform (190 vs 20 at n=20)"
                  currentStep={`n = ${baoChauCalc.ch.n.toLocaleString()} => ${baoChauCalc.ch.bilateral.toLocaleString()} bilateral vs ${baoChauCalc.ch.platform.toLocaleString()} platform`}
                  asIsValue="15 vs 6"
                  currentValue={`${baoChauCalc.ch.bilateral.toLocaleString()} vs ${baoChauCalc.ch.platform.toLocaleString()}`}
                  improved={true}
                  accent="sky"
                />

                <FormulaCard
                  eqNumber="Eq. (13) · KPI 5"
                  titleEn="Idling CO₂ Emissions per Truck Visit (Eidle)"
                  titleVi="Lượng Phát thải CO₂ Xe Nổ máy Chờ mỗi Lượt (Eidle)"
                  ownerName="Lưu Bảo Châu (23070252)"
                  symbolicFormula="Eidle = ((W̄ + Tidle,yard) / 60) × f × EF"
                  asIsStep="S0 DES: ((23.48 + 12.0)/60) × 3.1 × 2.68 = 4.91 kg CO₂ (7.7 t/d)"
                  currentStep={`((${baoChauDrill.wBarMin.toFixed(2)} + ${baoChauDrill.tidleYardMin.toFixed(
                    1
                  )})/60) × ${baoChauDrill.fuelRate.toFixed(2)} × ${baoChauDrill.co2Factor.toFixed(
                    2
                  )} = ${baoChauCalc.eidle.toFixed(2)} kg CO₂ (${baoChauCalc.clusterDailyTonnes.toFixed(
                    1
                  )} t/d)`}
                  asIsValue="4.91 kg CO₂"
                  currentValue={`${baoChauCalc.eidle.toFixed(2)} kg CO₂`}
                  improved={baoChauCalc.eidle <= baoChauCalc.asIsEidle}
                  accent="emerald"
                />
              </div>
            </div>
          )}

          {/* MEMBER 3: TỐNG THỊ THANH TUYỀN */}
          {activeMember === 'thanh_tuyen' && (
            <div className="space-y-5">
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-emerald-950 text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    {t(
                      'Live Examiner Drill — Tống Thị Thanh Tuyền: Eqs. (2)–(9), Quota qt & Table 25 Sensitivity',
                      'Tính Nóng Khi Đổi Đề — Tống Thị Thanh Tuyền: PT (2)–(9), Hạn ngạch qt & Độ nhạy Bảng 25'
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setTuyenFluidParams({ ...AS_IS_PARAMS, s: 3.0 });
                        setTuyenRhoStar(0.85);
                        setTuyenDesWait(23.4776);
                        setInspectedSlotIdx(7);
                      }}
                      className="px-2.5 py-1 rounded bg-white border border-slate-300 hover:bg-slate-100 font-medium cursor-pointer"
                    >
                      {t('S0 As-Is (s=3.0, DES W̄=23.5m)', 'S0 As-Is (s=3,0; DES W̄=23,5p)')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTuyenFluidParams({ ...AS_IS_PARAMS, s: 2.0 });
                        setTuyenRhoStar(0.85);
                        setTuyenDesWait(0.3124);
                        setInspectedSlotIdx(4);
                      }}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium cursor-pointer"
                    >
                      {t('S3 To-Be (s=2.0, qt=153, W̄=0.31m)', 'S3 To-Be (s=2,0; qt=153; W̄=0,31p)')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTuyenFluidParams({ ...AS_IS_PARAMS, N: 2041, s: 2.0 });
                        setTuyenRhoStar(0.85);
                        setTuyenDesWait(0.5775);
                        setInspectedSlotIdx(4);
                      }}
                      className="px-2.5 py-1 rounded bg-white border border-emerald-300 hover:bg-emerald-100 font-medium cursor-pointer"
                    >
                      {t('Demand +30% (N=2,041 → S3 W̄=0.58m)', 'Cầu +30% (N=2.041 → S3 W̄=0,58p)')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTuyenFluidParams({ ...AS_IS_PARAMS, s: 2.0, Tyard: 25.0 });
                        setTuyenRhoStar(0.85);
                        setTuyenDesWait(0.3124);
                        setInspectedSlotIdx(4);
                      }}
                      className="px-2.5 py-1 rounded bg-white border border-sky-300 hover:bg-sky-100 font-medium cursor-pointer"
                    >
                      {t('Table 25: Pre-marshalling Tyard −5m (TTT 29.3m)', 'Bảng 25: Đảo bãi Tyard −5p (TTT 29,3p)')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
                  <label>
                    <span className="block text-slate-600 mb-1">Cluster N</span>
                    <input
                      type="number"
                      step={10}
                      value={tuyenFluidParams.N}
                      onChange={(e) =>
                        setTuyenFluidParams((p) => ({ ...p, N: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">Lanes L</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={tuyenFluidParams.L}
                      onChange={(e) =>
                        setTuyenFluidParams((p) => ({ ...p, L: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">Service s (m)</span>
                    <input
                      type="number"
                      step={0.25}
                      min={0.5}
                      max={6}
                      value={tuyenFluidParams.s}
                      onChange={(e) =>
                        setTuyenFluidParams((p) => ({ ...p, s: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">Quota share ρ*</span>
                    <input
                      type="number"
                      step={0.05}
                      min={0.5}
                      max={1.0}
                      value={tuyenRhoStar}
                      onChange={(e) => setTuyenRhoStar(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">DES W̄ (min)</span>
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      value={tuyenDesWait}
                      onChange={(e) => setTuyenDesWait(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                  <label>
                    <span className="block text-slate-600 mb-1">Fluid Slot t</span>
                    <select
                      value={inspectedSlotIdx}
                      onChange={(e) => setInspectedSlotIdx(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    >
                      {SLOT_LABELS.map((lbl, idx) => (
                        <option key={lbl} value={idx}>
                          t={idx + 1}: {lbl}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Single-Slot Fluid Verification + Quota Rule Box */}
                <div className="rounded-lg bg-slate-900 text-slate-100 p-3 font-mono text-xs space-y-1">
                  <div className="text-sky-300 font-sans font-bold">
                    {t(
                      `Fluid Check (Eqs. 2–4) for Slot t=${inspectedSlot.slotNumber} (${inspectedSlot.label}) & Quota Rule Eq. (6):`,
                      `Kiểm tra Dòng chảy (PT 2–4) Khung giờ t=${inspectedSlot.slotNumber} (${inspectedSlot.label}) & Hạn ngạch PT (6):`
                    )}
                  </div>
                  <div>
                    • μ = 60×{tuyenFluidParams.L}/{tuyenFluidParams.s} ={' '}
                    <strong>{tuyenFluidCalc.mu.toFixed(1)}/h</strong> ; Eq. (6) Quota qt = ⌊
                    {tuyenRhoStar.toFixed(2)} × {tuyenFluidCalc.mu.toFixed(1)}⌋ ={' '}
                    <strong className="text-emerald-300">{tuyenQuotaQt} trucks/slot</strong>
                  </div>
                  <div>
                    • Fluid At = {inspectedSlot.arrivals.toFixed(1)} ; Qt−1 ={' '}
                    {inspectedSlot.queueStart.toFixed(1)} → Qt ={' '}
                    <strong className="text-amber-300">{inspectedSlot.queueEnd.toFixed(1)}</strong> ; Q̄t ={' '}
                    {inspectedSlot.meanQueue.toFixed(2)} → wt ={' '}
                    <strong>{inspectedSlot.waitMin.toFixed(2)} min</strong> (Fluid Day W̄ ={' '}
                    {tuyenFluidCalc.meanWaitWBar.toFixed(2)}m)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <FormulaCard
                  eqNumber="Eq. (8) · KPI 1"
                  titleEn="Truck Turnaround Time (TTT — 200-Day DES)"
                  titleVi="Thời gian Quay vòng Xe Đầu kéo (TTT — DES 200 Ngày)"
                  ownerName="Tống Thị Thanh Tuyền (23070002)"
                  symbolicFormula="TTT = W̄ + s + Tyard + Tout   (min / truck)"
                  asIsStep="S0 DES: 23.48 + 3.0 + 30.0 + 2.0 = 58.5 min"
                  currentStep={`${tuyenDesWait.toFixed(2)} + ${tuyenFluidParams.s.toFixed(
                    2
                  )} + ${tuyenFluidParams.Tyard.toFixed(1)} + ${tuyenFluidParams.Tout.toFixed(
                    1
                  )} = ${tuyenDesTtt.toFixed(2)} min`}
                  asIsValue="58.5 min"
                  currentValue={`${tuyenDesTtt.toFixed(1)} min`}
                  improved={tuyenDesTtt <= 58.5}
                  accent="sky"
                />

                <FormulaCard
                  eqNumber="Eq. (6) & (9) · Quota & KPI 2"
                  titleEn="Slot Quota qt & Maximum Gate Queue (Qmax)"
                  titleVi="Hạn ngạch Đặt lịch qt & Hàng đợi Cổng Cực đại (Qmax)"
                  ownerName="Tống Thị Thanh Tuyền (23070002)"
                  symbolicFormula="qt = ⌊ρ* · μ⌋  ;   Qmax = max_{t=1..16} Qt"
                  asIsStep="S0 DES: no slots (μ=120/h) => Qmax = 121 trucks (95th-pct: 158)"
                  currentStep={`μ = ${tuyenFluidCalc.mu.toFixed(0)}/h => qt = ${tuyenQuotaQt}/slot (Fluid Qmax = ${tuyenFluidCalc.kpi2_qmax.toFixed(
                    1
                  )}; S3 DES Qmax = 4.5, 95th: 10)`}
                  asIsValue="121 trucks"
                  currentValue={`qt = ${tuyenQuotaQt}/h · S3 Qmax 4.5`}
                  improved={true}
                  accent="emerald"
                />
              </div>
            </div>
          )}

          {/* Viva Defense Flashcards */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-indigo-600" />
                {t(
                  'High-Probability Examiner Viva Questions for This Member’s Table 1 Parts',
                  'Câu hỏi Vấn đáp Trọng tâm Đúng Phần Phụ trách trên Bảng 1 của Thành viên Này'
                )}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setHaAnhDrill({
                    phi: 0.9,
                    ev: 0.01,
                    em: 0.08,
                    neAsIs: 4,
                    nePcs: 1,
                    te: 3.0,
                    trAsIs: 10.0,
                    trPcs: 2.0,
                    tx: 20.0,
                    wagePerHour: 50000,
                    paperCost: 2000,
                    capexBn: 32.4706,
                    opexBn: 10.54,
                    discountRate: 0.1,
                    customFeeOverride: null,
                  });
                  setBaoChauDrill({
                    orgsN: 6,
                    wBarMin: 0.3124,
                    tidleYardMin: 12.0,
                    fuelRate: 3.1,
                    co2Factor: 2.68,
                    clusterVisitsPerDay: 1570,
                    terminalVisitsPerDay: 16400,
                  });
                  setTuyenFluidParams({ ...AS_IS_PARAMS });
                  setTuyenRhoStar(0.85);
                  setTuyenDesWait(0.3124);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t('Reset Drills', 'Đặt lại')}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {vivaFlashcards[activeMember].map((card, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2"
                >
                  <span className="inline-block text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200">
                    Q{idx + 1} · {card.tag}
                  </span>
                  <div className="font-bold text-slate-900 text-xs sm:text-sm leading-snug">
                    {t(card.qEn, card.qVi)}
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed pt-1.5 border-t border-slate-200/80">
                    {t(card.aEn, card.aVi)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
