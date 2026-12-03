import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import FormulaCard from '../components/FormulaCard';
import {
  PageHeader,
  SubTabs,
  CollapsibleSection,
} from '../components/UiPrimitives';
import {
  AS_IS_PARAMS,
  SLOT_LABELS,
  type BaselineParams,
} from '../../shared/baselineData';
import {
  evaluateGateAndKpis,
  computeChannelCounts,
} from '../../shared/queueModel';

type PageTab = 'roadmap' | 'governance' | 'viva' | 'references';
type MemberTabId = 'ha_anh' | 'bao_chau' | 'thanh_tuyen';

interface FinalRiskItem {
  id: string;
  riskEn: string;
  riskVi: string;
  likelihood: number;
  impact: number;
  score: number;
  mitigationEn: string;
  mitigationVi: string;
  ownerEn: string;
  ownerVi: string;
  triggerEn: string;
  triggerVi: string;
}

const FINAL_RISK_REGISTER: FinalRiskItem[] = [
  { id: 'R1', riskEn: 'Small forwarders & truckers do not adopt', riskVi: 'Forwarder và nhà xe nhỏ không tham gia', likelihood: 4, impact: 4, score: 16, mitigationEn: 'Free Vietnamese web/app, help desk, association onboarding, 0 VND trucker booking fee.', mitigationVi: 'Web/App Tiếng Việt miễn phí, bàn trợ giúp, phối hợp hiệp hội, 0đ phí đặt slot.', ownerEn: 'Platform operator', ownerVi: 'Đơn vị vận hành', triggerEn: '< 70% visits with pass at M15', triggerVi: '< 70% lượt có QR ở M15' },
  { id: 'R2', riskEn: 'Lines, agents, or customs reluctant to share data', riskVi: 'Hãng tàu, đại lý hoặc hải quan ngại chia sẻ dữ liệu', likelihood: 3, impact: 4, score: 12, mitigationEn: 'Neutral governance, sender owns data, RBAC views, start with existing exchanged fields.', mitigationVi: 'Quản trị trung lập, bên gửi làm chủ dữ liệu, phân quyền RBAC.', ownerEn: 'Steering committee', ownerVi: 'Ban chỉ đạo', triggerEn: '< 8 of top 10 lines at M15', triggerVi: '< 8/10 hãng tàu ở M15' },
  { id: 'R3', riskEn: 'Low slot compliance or no-shows', riskVi: 'Tuân thủ giờ hẹn thấp hoặc bỏ slot', likelihood: 3, impact: 4, score: 12, mitigationEn: 'Mandatory after pilot, dedicated lanes, no-show caps, free swaps until T−4h.', mitigationVi: 'Bắt buộc sau thí điểm, làn ưu tiên, trừ hạn ngạch khi bỏ slot, đổi miễn phí trước T−4h.', ownerEn: 'Terminal (SNP)', ownerVi: 'Cảng SNP', triggerEn: 'Compliance < 80% for 2 weeks', triggerVi: 'Tuân thủ < 80% trong 2 tuần' },
  { id: 'R4', riskEn: 'Wrong quota causes idle gate or shifted trucks', riskVi: 'Đặt hạn ngạch sai gây lãng phí làn hoặc dời xe quá xa', likelihood: 3, impact: 3, score: 9, mitigationEn: 'Start at 0.80–0.85 μ (153/h), review monthly from KPI data, keep walk-in buffer.', mitigationVi: 'Khởi đầu 0,80–0,85 μ (153/h), rà soát hàng tháng theo KPI.', ownerEn: 'Terminal planning', ownerVi: 'Kế hoạch cảng', triggerEn: 'W̄ > 5m or > 15% moved', triggerVi: 'Chờ > 5p hoặc > 15% dời lịch' },
  { id: 'R5', riskEn: 'TOS adaptor (TOPX/TOPOVN) late or unstable', riskVi: 'Bộ kết nối TOS chậm tiến độ hoặc không ổn định', likelihood: 3, impact: 4, score: 12, mitigationEn: 'Async message queue, staged rollout, manual pick-up list export fallback.', mitigationVi: 'Hàng đợi tin nhắn bất đồng bộ, tích hợp từng bước, dự phòng xuất tay.', ownerEn: 'Terminal IT', ownerVi: 'CNTT Cảng', triggerEn: 'Adaptor not certified at M12', triggerVi: 'Chưa nghiệm thu ở M12' },
  { id: 'R6', riskEn: 'Cyber-attack stops gate or leaks data', riskVi: 'Tấn công mạng làm dừng cổng hoặc rò rỉ dữ liệu', likelihood: 3, impact: 5, score: 15, mitigationEn: 'OWASP API checks, MFA, segmentation, immutable backups, drills, 15% security budget.', mitigationVi: 'OWASP API, MFA, phân vùng mạng, sao lưu bất biến, 15% vốn an ninh.', ownerEn: 'Security officer', ownerVi: 'GĐ An toàn TT', triggerEn: 'Incident or failed pen-test', triggerVi: 'Sự cố hoặc trượt pen-test' },
  { id: 'R7', riskEn: 'Cloud region or network outage', riskVi: 'Sập vùng đám mây hoặc đứt mạng', likelihood: 2, impact: 5, score: 10, mitigationEn: 'Active/active 2 zones + 2nd-site warm standby DR + 4h local gate edge cache.', mitigationVi: 'Active/active 2 vùng + DR địa điểm thứ hai + đệm cổng offline 4h.', ownerEn: 'Platform operator', ownerVi: 'Đơn vị vận hành', triggerEn: 'Availability < 99.9%', triggerVi: 'Sẵn sàng < 99,9%' },
  { id: 'R8', riskEn: 'Breach of Personal Data Law 91/2025/QH15', riskVi: 'Vi phạm Luật Bảo vệ DLCN 91/2025/QH15', likelihood: 3, impact: 4, score: 12, mitigationEn: 'DPIA pre-pilot, consent, masked IDs (12m purge), in-country DB, edge-only face images.', mitigationVi: 'DPIA, đồng ý, che mờ CCCD (xóa 12 tháng), lưu tại VN, ảnh khuôn mặt giữ tại biên.', ownerEn: 'Data protection officer', ownerVi: 'Cán bộ DPO', triggerEn: 'Complaint or audit finding', triggerVi: 'Khiếu nại hoặc lỗi kiểm toán' },
  { id: 'R9', riskEn: 'Cloud SaaS vendor lock-in or fee hikes', riskVi: 'Khóa nhà cung cấp (lock-in) hoặc tăng phí', likelihood: 3, impact: 3, score: 9, mitigationEn: 'Open standards (UN/EDIFACT, DCSA), full data export & exit clauses, inflation caps.', mitigationVi: 'Chuẩn mở (EDIFACT, DCSA), điều khoản xuất dữ liệu & trần tăng giá.', ownerEn: 'Procurement', ownerVi: 'Mua sắm', triggerEn: 'Fee rise above inflation', triggerVi: 'Tăng phí vượt lạm phát' },
  { id: 'R10', riskEn: 'Staff resistance & job-loss anxiety', riskVi: 'Nhân sự lo ngại mất việc và ngại thay đổi', likelihood: 3, impact: 3, score: 9, mitigationEn: 'Redeploy freed ~17m/box clerical time to exception/help desk; 8–40h training.', mitigationVi: 'Điều chuyển sang xử lý ngoại lệ & trợ giúp; đào tạo 8–40 giờ.', ownerEn: 'HR', ownerVi: 'Nhân sự (HR)', triggerEn: 'Low training attendance', triggerVi: 'Tham gia đào tạo thấp' },
];

const ALL_45_REFERENCES: Array<{ num: number; text: string }> = [
  { num: 1, text: 'Abdelmagid, A. M., Gheith, M. S., & Eltawil, A. B. (2022). A comprehensive review of the truck appointment scheduling models. Transport Reviews, 42(1), 102–126.' },
  { num: 2, text: 'Amazon Web Services. (n.d.). Scaling critical infrastructure while reducing resource consumption using AWS with Portbase [Case study].' },
  { num: 3, text: 'Amazon Web Services. (2026, June 19). General availability of a new AWS Local Zone in Hanoi, Vietnam.' },
  { num: 4, text: 'Caldeirinha, V., et al. (2020). The impact of port community systems (PCS) characteristics on performance. Research in Transportation Economics, 80.' },
  { num: 5, text: 'Carlan, V., Sys, C., & Vanelslander, T. (2016). How port community systems can contribute to port competitiveness. RTBM, 19, 51–64.' },
  { num: 6, text: 'Châu Anh. (2026, July 1). Luật An ninh mạng 2025: 15% investment requirement. Thị trường Tài chính Tiền tệ.' },
  { num: 7, text: 'Digital Container Shipping Association. (2023). DCSA member carriers commit to 100% eBL by 2030.' },
  { num: 8, text: 'DP World Australia. (2023, Nov 28). Update on cybersecurity incident [3-day landside stoppage].' },
  { num: 9, text: 'Giap, V.-T. (2026a). Lecture 5: Role of web applications in logistics. INS3229, VNU-IS.' },
  { num: 10, text: 'Giap, V.-T. (2026b). Lecture 8: Role of cloud computing in logistics & SCM. INS3229, VNU-IS.' },
  { num: 11, text: 'Giap, V.-T. (2026c). Lecture 9: Cloud under the hood (RTO/RPO, Oct 19–20, 2025 AWS outage). INS3229, VNU-IS.' },
  { num: 12, text: 'Giuliano, G., & O’Brien, T. (2007). Terminal gate appointment system at LA/LB. Transp. Res. Part D, 12(7), 460–473.' },
  { num: 13, text: 'Gracia, M. D., Mar-Ortiz, J., & Vargas, M. (2025). Truck appointment scheduling: A review. Mathematics, 13(3), 503.' },
  { num: 14, text: 'Heilig, L., & Voß, S. (2017). Information systems in seaports. Information Technology and Management, 18(3), 179–201.' },
  { num: 15, text: 'High-Level Commission on Carbon Prices. (2017). Report on Carbon Prices [US$40–100/tCO₂]. World Bank.' },
  { num: 16, text: 'Hoàng Liêm, & Quang Quý. (2025, July 11). Xây dựng trung tâm cảng biển thông minh [ePort 2012, TOPOVN 2015, e-DO 2019, OCR May 2024]. Nhân Dân.' },
  { num: 17, text: 'Huynh, N., & Walton, C. M. (2008). Robust scheduling of truck arrivals at marine terminals. J. Transp. Eng., 134(8), 347–353.' },
  { num: 18, text: 'IDOM. (2023). Smart and sustainable ports: Tools for implementing PCS (IDB-TN-02754).' },
  { num: 19, text: 'IPCC. (2006). 2006 IPCC guidelines for national greenhouse gas inventories [EF = 2.68 kg CO₂/L].' },
  { num: 20, text: 'ITviec. (n.d.). Báo cáo lương IT 2025–2026 [Median back-end salary 37.8M VND/month].' },
  { num: 21, text: 'JobOKO. (n.d.). Tài xế container tại TP.HCM [16–35M VND/month, base 25M].' },
  { num: 22, text: 'Lange, A.-K., et al. (2020). Defining the quota of truck appointment systems. HICL Vol. 30, 211–246.' },
  { num: 23, text: 'Lange, A.-K., Nellen, N., & Jahn, C. (2022). Truck appointment systems: Improvements & limits. HICL Vol. 33, 615–655.' },
  { num: 24, text: 'Le Thu, & Ha Thanh. (2022). Urgently reducing congestion at Cat Lai port [16,400 trucks/day, 2–3h waits]. Vietnam Customs News.' },
  { num: 25, text: 'Lim, H. (2003). Exhaust emissions from idling heavy duty diesel trucks (SAE 2003-01-0288) [f = 3.1 L/h].' },
  { num: 26, text: 'Moros-Daza, A., Amaya-Mier, R., & Paternina-Arboleda, C. (2020). Port community systems: Literature review. Transp. Res. Part A, 133, 27–46.' },
  { num: 27, text: 'Nadi, A., et al. (2022). Advisory-based time slot management system at container gates. TRR, 2676(10), 656–669.' },
  { num: 28, text: 'National Assembly of Viet Nam. (2025a). Luật An ninh mạng số 116/2025/QH15 (in force 1 July 2026).' },
  { num: 29, text: 'National Assembly of Viet Nam. (2025b). Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (in force 1 Jan 2026).' },
  { num: 30, text: 'Nguyễn Huyền. (2024, March 13). Tân Cảng Sài Gòn hành trình 35 năm [e-DO 2020]. Thị trường Tài chính Tiền tệ.' },
  { num: 31, text: 'Pagano, A. M., & Liotine, M. (2020). Technology in supply chain management and logistics. Elsevier.' },
  { num: 32, text: 'Phan, M.-H., & Kim, K. H. (2016). Collaborative truck scheduling and appointments. Transp. Res. Part B, 86, 37–50.' },
  { num: 33, text: 'Tuổi Trẻ. (2025, Dec 24). Phương án làm đường liên cảng Cát Lái – Phú Hữu rộng 60m (hoàn thành cuối 2028).' },
  { num: 34, text: 'Portbase. (n.d.). Hinterland Container Notification: Costs [€0.40/container + €11.36/month].' },
  { num: 35, text: 'Prime Minister of Viet Nam. (2025). Quyết định số 232/QĐ-TTg [Vietnam Carbon Market pilot 2025–2028, official 2029].' },
  { num: 36, text: 'Sahu, S. P., Saragiotis, P., & Ollivier, P. (Eds.). (2023). Port community systems: Lessons from global experience. World Bank & IAPH.' },
  { num: 37, text: 'Saigon Newport Corporation. (n.d.). Our history [TOPX TOS since 2008].' },
  { num: 38, text: 'Toka, A., et al. (2013). Cloud computing in supply chain management: An overview. IGI Global.' },
  { num: 39, text: 'Tiền Phong. (2026, July 24). TPHCM xoay trục gần 100 cảng biển thế nào? [HCMC port relocation study].' },
  { num: 40, text: 'Văn Khoa. (2026, Nov 12). Cập nhật giá xăng dầu [Diesel 0.05S = 26,820 VND/L]. Báo Lâm Đồng.' },
  { num: 41, text: 'Viet Nam News. (2018, Aug 27). HCM City launches automated seaport customs management [VASSCM since 2018].' },
  { num: 42, text: 'Virginia Port Authority. (2023). TRS 2.0 final report [Gate time 6 → ≤3 min; compliance 96–100%]. FHWA.' },
  { num: 43, text: 'Webgia. (2026, Nov 16). Tỷ giá ngoại tệ Vietcombank [USD 25,910 VND; EUR 29,169.6 VND].' },
  { num: 44, text: 'World Bank. (2023, Nov 1). Port community systems: Driving trade [Portbase €245M/yr; Dubai 42.47M docs removed].' },
  { num: 45, text: 'Zhao, W., & Goodchild, A. V. (2013). Using TAS to improve yard efficiency. Maritime Economics & Logistics, 15(1), 101–119.' },
];

export default function RoadmapQaPage(): React.ReactElement {
  const { lang, t } = useLanguage();

  const [activeTab, setActiveTab] = useState<PageTab>('roadmap');
  const [selectedRiskId, setSelectedRiskId] = useState<string>('R1');
  const [refQuery, setRefQuery] = useState<string>('');
  const [activeMember, setActiveMember] = useState<MemberTabId>('ha_anh');
  const [openCards, setOpenCards] = useState<Record<string, boolean>>({});

  // Member 1: Trần Hà Anh
  const [haAnhDrill, setHaAnhDrill] = useState({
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
    customFeeOverride: null as number | null,
  });

  // Member 2: Lưu Bảo Châu
  const [baoChauDrill, setBaoChauDrill] = useState({
    orgsN: 6,
    wBarMin: 0.3124,
    tidleYardMin: 12.0,
    fuelRate: 3.1,
    co2Factor: 2.68,
    clusterVisitsPerDay: 1570,
    terminalVisitsPerDay: 16400,
  });

  // Member 3: Tống Thị Thanh Tuyền
  const [tuyenFluidParams, setTuyenFluidParams] = useState<BaselineParams>({ ...AS_IS_PARAMS });
  const [tuyenRhoStar, setTuyenRhoStar] = useState<number>(0.85);
  const [tuyenDesWait, setTuyenDesWait] = useState<number>(0.3124);
  const [inspectedSlotIdx, setInspectedSlotIdx] = useState<number>(7);

  const selectedRisk = useMemo(
    () => FINAL_RISK_REGISTER.find((r) => r.id === selectedRiskId) ?? FINAL_RISK_REGISTER[0],
    [selectedRiskId]
  );

  const filteredRefs = useMemo(() => {
    const q = refQuery.trim().toLowerCase();
    if (!q) return ALL_45_REFERENCES;
    return ALL_45_REFERENCES.filter((r) => String(r.num) === q || r.text.toLowerCase().includes(q));
  }, [refQuery]);

  const haAnhCalc = useMemo(() => {
    const { phi, ev, em, neAsIs, nePcs, te, trAsIs, trPcs, tx, wagePerHour, paperCost, capexBn, opexBn, discountRate, customFeeOverride } = haAnhDrill;
    const px = phi * ev + (1 - phi) * em;
    const ftrPct = (1 - px) * 100;
    const neBar = phi * nePcs + (1 - phi) * neAsIs;
    const trBar = phi * trPcs + (1 - phi) * trAsIs;
    const clericalMin = neBar * te + trBar + px * tx;
    const labourVnd = clericalMin * (wagePerHour / 60);
    const paperRemVnd = (1 - phi) * paperCost;
    const V = 16400 * 365;
    const r = Math.max(0.001, discountRate);
    const crf = r / (1 - Math.pow(1 + r, -10));
    const annualisedCostBn = capexBn * crf + opexBn;
    const fpDerived = phi > 0 ? (annualisedCostBn * 1e9) / (phi * V) : 0;
    const fpUsed = customFeeOverride !== null ? customFeeOverride : fpDerived;
    const weightedFeeVnd = phi * fpUsed;
    const cadmin = labourVnd + paperRemVnd + weightedFeeVnd;
    const vd = 25_000_000 / 208;
    const breakEvenIdleMin = (annualisedCostBn * 1e9) / ((V * (vd + 3.1 * 26_820)) / 60);
    return { px, ftrPct, clericalMin, labourVnd, paperRemVnd, fpUsed, weightedFeeVnd, cadmin, breakEvenIdleMin };
  }, [haAnhDrill]);

  const baoChauCalc = useMemo(() => {
    const ch = computeChannelCounts(baoChauDrill.orgsN);
    const tidle = baoChauDrill.wBarMin + baoChauDrill.tidleYardMin;
    const eidle = (tidle / 60) * baoChauDrill.fuelRate * baoChauDrill.co2Factor;
    const asIsEidle = ((23.4776 + 12.0) / 60) * 3.1 * 2.68;
    const annualTonnesSaved = ((asIsEidle - eidle) * baoChauDrill.terminalVisitsPerDay * 365) / 1000;
    return { ch, eidle, asIsEidle, annualTonnesSaved };
  }, [baoChauDrill]);

  const tuyenFluidCalc = useMemo(() => evaluateGateAndKpis(tuyenFluidParams), [tuyenFluidParams]);
  const inspectedSlot = tuyenFluidCalc.slots[inspectedSlotIdx] ?? tuyenFluidCalc.slots[0];
  const tuyenQuotaQt = Math.floor(tuyenRhoStar * tuyenFluidCalc.mu);
  const tuyenDesTtt = tuyenDesWait + tuyenFluidParams.s + tuyenFluidParams.Tyard + tuyenFluidParams.Tout;

  const roadmapPhases = [
    {
      phaseEn: 'Phase 0 · Mobilise',
      phaseVi: 'GĐ 0 · Chuẩn bị',
      months: 'M0–M6',
      milestone: 'M6: Go / no-go',
      scopeEn: [
        'Form multi-party steering committee & sign data-sharing agreement.',
        'Measure field baseline (s, Tyard, gate FTR logs).',
        'Select Viet Nam cloud host, complete Privacy Impact Assessment (DPIA).',
      ],
      scopeVi: [
        'Thành lập Ban chỉ đạo liên ngành & ký thỏa thuận chia sẻ dữ liệu.',
        'Đo đạc tham số thực địa (s, Tyard, nhật ký lỗi cổng FTR).',
        'Chọn hạ tầng Cloud tại Việt Nam & hoàn tất đánh giá quyền riêng tư (DPIA).',
      ],
      exitEn: 'Agreement signed, baseline measured, budget approved.',
      exitVi: 'Ký thỏa thuận, đo xong hiện trạng & duyệt ngân sách.',
    },
    {
      phaseEn: 'Phase 1 · Pilot',
      phaseVi: 'GĐ 1 · Thí điểm',
      months: 'M6–M15',
      milestone: 'M15: Review',
      scopeEn: [
        'Launch PCS core (e-D/O, bank callback, VASSCM lock) for imports.',
        'Connect TOPX adaptor & install QR readers + 4h edge cache at 1 gate cluster.',
        'Onboard top 10 shipping lines, 100 forwarders & advisory TAS lane.',
      ],
      scopeVi: [
        'Chạy lõi PCS (e-D/O, callback ngân hàng, khóa VASSCM) cho hàng nhập.',
        'Kết nối TOPX, lắp đầu đọc QR + đệm biên 4h tại 1 cụm cổng thí điểm.',
        'Kết nối 10 hãng tàu, 100 forwarder & mở làn TAS khuyến nghị.',
      ],
      exitEn: '≥ 8/10 lines live, FTR ≥ 97%, pilot gate wait ≤ 5 min.',
      exitVi: '≥ 8/10 hãng tàu kết nối, FTR ≥ 97%, chờ cổng ≤ 5 phút.',
    },
    {
      phaseEn: 'Phase 2 · Scale',
      phaseVi: 'GĐ 2 · Mở rộng',
      months: 'M15–M27',
      milestone: 'M27: Full roll-out',
      scopeEn: [
        'Make TAS mandatory across all clusters with dedicated reservation lanes.',
        'Expand trucker onboarding to ≥ 90% visits (free web/app, 0 VND fee).',
        'Activate 2nd-site warm DR & quarterly offline-gate drills.',
      ],
      scopeVi: [
        'Áp dụng TAS bắt buộc toàn cảng kèm làn ưu tiên cho xe đặt lịch.',
        'Đưa tỷ lệ nhà xe dùng QR pass lên ≥ 90% (Web/App miễn phí).',
        'Kích hoạt trạm DR thứ hai & diễn tập cổng ngoại tuyến hàng quý.',
      ],
      exitEn: 'Compliance ≥ 85%, Qmax ≤ 10, TTT ≤ 40m, Cadmin ≤ 10k ₫.',
      exitVi: 'Tuân thủ ≥ 85%, Qmax ≤ 10, TTT ≤ 40p, Cadmin ≤ 10.000 ₫.',
    },
    {
      phaseEn: 'Phase 3 · Optimise',
      phaseVi: 'GĐ 3 · Tối ưu',
      months: 'M27–M36',
      milestone: 'M36: Audit',
      scopeEn: [
        'Publish aggregated community KPI dashboard.',
        'Connect API to Port Authority & National Maritime Single Window.',
        'Run formal post-implementation KPI & carbon reporting audit.',
      ],
      scopeVi: [
        'Công bố bảng KPI cộng đồng (chỉ số tổng hợp ẩn danh).',
        'Kết nối API với Cảng vụ & Cơ chế Một cửa Hàng hải Quốc gia.',
        'Kiểm toán hậu triển khai cả 5 KPI & báo cáo phát thải các-bon.',
      ],
      exitEn: 'All 5 KPI targets sustained for 3 consecutive months.',
      exitVi: 'Đạt trọn vẹn 5 KPI trong 3 tháng liên tiếp.',
    },
  ];

  const vivaFlashcards: Record<
    MemberTabId,
    Array<{ tag: string; qEn: string; qVi: string; aEn: string; aVi: string }>
  > = {
    ha_anh: [
      {
        tag: 'Mid-Term → Final',
        qEn: 'Why did As-Is TTT rise from 54.6m to 58.5m while FTR (92%) and Cadmin (21,667 ₫) stayed unchanged?',
        qVi: 'Vì sao TTT hiện trạng tăng từ 54,6p lên 58,5p còn FTR (92%) và Cadmin (21.667 ₫) giữ nguyên?',
        aEn: 'All 5 KPI definitions stay unchanged. The fluid queue (W̄ = 19.6m) is kept as a logic check, while final KPIs use 200-day DES: random Poisson arrivals and Gamma service (CV 0.5) add +3.9m peak bunching delay (W̄: 19.6 → 23.5m), raising TTT to 58.5m and Qmax to 121. Document KPIs do not depend on gate queuing.',
        aVi: 'Cả 5 định nghĩa KPI giữ nguyên. Mô hình dòng chảy (19,6p) giữ làm chuẩn kiểm chứng, còn kết quả chính lấy từ DES 200 ngày: dao động ngẫu nhiên làm tăng +3,9p chờ cao điểm (23,5p) kéo TTT lên 58,5p và Qmax lên 121. KPI chứng từ không phụ thuộc hàng đợi cổng.',
      },
      {
        tag: 'Weighted KPI 3 & 4',
        qEn: 'Derive FTR = 98.3% and Cadmin = 8,710 ₫ by hand, and show what happens at Portbase’s €0.40 fee.',
        qVi: 'Tính tay FTR = 98,3% và Cadmin = 8.710 ₫, và điều gì xảy ra nếu thu phí bằng Portbase (€0,40)?',
        aEn: 'With φ=90%, ev=1%, em=8%: px = 0.9×1% + 0.1×8% = 1.7% → FTR = 98.3%. Weighted entries ne = 1.3 (3.9m), check tr = 2.8m, exceptions = 0.34m → 7.04m labour (5,867 ₫) + paper (200 ₫) + fee 0.9×2,937 (2,644 ₫) = 8,710 ₫ (−59.8%). At Portbase’s 11,668 ₫ fee, Cadmin jumps to 16,568 ₫ (−23.5% only).',
        aVi: 'Với φ=90%, ev=1%, em=8%: px = 1,7% → FTR = 98,3%. Thời gian xử lý = 7,04 phút (5.867 ₫) + giấy (200 ₫) + phí 0,9×2.937 (2.644 ₫) = 8.710 ₫ (−59,8%). Nếu thu bằng Portbase (11.668 ₫) thì Cadmin tăng lên 16.568 ₫ (chỉ giảm 23,5%).',
      },
      {
        tag: '10-Yr CBA & Governance',
        qEn: 'Why is the project insensitive to cost overruns, yet PCS projects still stall despite BCR = 31.1×?',
        qVi: 'Vì sao dự án ít nhạy với đội vốn nhưng nhiều dự án PCS vẫn khó triển khai dù BCR = 31,1×?',
        aEn: 'Annualised cost is 15.82 bn VND/yr vs 575.3 bn/yr benefits — break-even needs only 0.78 min saved idling per truck (Pessimistic BCR still 4.5×). Projects stall due to an incentive split: 84% of benefits (482 bn/yr) accrue to truckers while the terminal/platform bears CAPEX — so co-funding and a low ~2,937 ₫ fee are essential.',
        aVi: 'Chi phí quy đổi chỉ 15,82 tỷ/năm so với 575,3 tỷ lợi ích — chỉ cần giảm 0,78 phút chờ là hòa vốn (Bi quan BCR vẫn 4,5×). Tuy nhiên 84% lợi ích thuộc về nhà xe còn cảng/nền tảng chịu vốn đầu tư, nên cần đồng tài trợ và giữ phí thấp.',
      },
      {
        tag: 'Sequencing & Limits',
        qEn: 'Why deploy PCS in Phase 1 before mandatory TAS in Phase 2, and what are key model limits?',
        qVi: 'Vì sao chạy PCS ở GĐ 1 trước khi bắt buộc TAS ở GĐ 2, và giới hạn mô hình là gì?',
        aEn: 'Enforcing TAS at manual speed (s=3.0m, S2) shifts 27% of trucks by 3.6h and fails at +30% demand; deploying PCS first (s=2.0m) cuts shifts to 4%. Key limits: baseline s and Tyard await Phase 0 field timing; single cluster omits road network; pre-marshalling yard gains excluded from Tyard=30m.',
        aVi: 'Bắt buộc TAS khi cổng còn chậm (s=3,0p) buộc dời 27% xe lệch 3,6h; triển khai PCS trước (s=2,0p) giảm tỷ lệ dời xuống chỉ 4%. Giới hạn: tham số chờ đo thực địa ở Pha 0; chưa xét mạng đường ngoài cảng và chưa cộng lợi ích đảo bãi vào Tyard=30p.',
      },
    ],
    bao_chau: [
      {
        tag: '5-Layer Cloud & DR',
        qEn: 'Why is multi-AZ inside one cloud region not enough for Cat Lai’s disaster recovery?',
        qVi: 'Vì sao chỉ chạy 2 vùng (Zone A/B) trong một khu vực Cloud vẫn chưa đủ an toàn cho Cát Lái?',
        aEn: 'The Oct 19–20, 2025 AWS regional endpoint outage showed multi-AZ inside one region can fail together. Figure 3 pairs Viet Nam in-country Zone A + Zone B with a second-location warm-standby DR site (RTO ≤ 1h) plus a 4-hour local Gate Edge Cache (RTO ≤ 5 min, RPO ≈ 0).',
        aVi: 'Sự cố AWS ngày 19–20/10/2025 chứng minh 2 zone trong cùng một vùng vẫn có thể sập chung. Do đó thiết kế bổ sung trạm DR ở địa điểm thứ hai (RTO ≤ 1h) và Bộ đệm biên tại cổng chạy ngoại tuyến 4h (RTO ≤ 5p).',
      },
      {
        tag: 'KPI 5 CO₂ & Carbon',
        qEn: 'How does CO₂ drop from 4.91 to 1.70 kg/visit, and why exclude carbon value from NPV?',
        qVi: 'Vì sao CO₂ giảm từ 4,91 xuống 1,70 kg/lượt và tại sao không cộng giá trị các-bon vào NPV?',
        aEn: 'Eidle = ((W̄ + 12)/60) × 3.1 × 2.68. Gate wait drops from 23.48m → 0.31m while 12m yard idling stays unchanged, cutting emissions −65.3% (19,201 t CO₂ & 7.2M L diesel/yr). Since Vietnam’s carbon market launches officially in 2029 (Decision 232), the 19.9–49.7 bn shadow value is kept outside cash NPV.',
        aVi: 'Chờ cổng giảm từ 23,48p còn 0,31p (giữ nguyên 12p chờ cẩu bãi) giúp giảm 65,3% phát thải (19.201 tấn CO₂/năm). Do sàn các-bon VN vận hành chính thức từ 2029 nên giá trị bóng 19,9–49,7 tỷ được tách riêng khỏi NPV.',
      },
      {
        tag: 'Table 29: PCS vs EDI',
        qEn: 'Which 3 criteria does Bilateral EDI/Email win honestly, and why does Cloud PCS still win overall?',
        qVi: 'EDI/Email thực sự thắng ở 3 tiêu chí nào, và vì sao tổng thể Cloud PCS vẫn vượt trội?',
        aEn: 'EDI/Email wins on: (1) near-zero up-front CAPEX vs 32.5 bn VND; (2) no single point of failure; (3) bilateral partner control with zero platform governance. Cloud PCS wins all 7 operational criteria: O(n) channels, SME reach, real-time webhooks, 98.3% FTR, gate queues (4.5 vs 121), and document costs (52.1 vs 129.7 bn VND/yr).',
        aVi: 'EDI/Email thắng về: (1) vốn ban đầu gần bằng 0; (2) không có điểm lỗi tập trung; (3) tự chủ song phương. Cloud PCS thắng tuyệt đối cả 7 tiêu chí vận hành: số kênh O(n), hỗ trợ nhà xe nhỏ, webhook tức thời, FTR 98,3%, hàng đợi cổng và chi phí chứng từ.',
      },
      {
        tag: 'Laws 91 & 116/2025',
        qEn: 'How are Gate C facial images and tenant APIs protected under Vietnam’s 2025–2026 laws?',
        qVi: 'Ảnh khuôn mặt tại Autogate Cổng C và API đa thuê bao được bảo vệ ra sao theo luật 2025–2026?',
        aEn: 'Under PDP Law 91/2025, Gate C Autogate face images are processed strictly at the gate edge and never uploaded to Cloud PCS; driver IDs are masked and purged after 12 months. Under Cybersecurity Law 116/2025, 15% of CAPEX funds security: OWASP object-level tenant_id checks, MFA, mTLS, and immutable backups.',
        aVi: 'Theo Luật BVDLCN 91/2025, ảnh khuôn mặt chỉ xử lý tại biên ở cổng, tuyệt đối không đẩy lên Cloud; CCCD che mờ và xóa sau 12 tháng. Luật An ninh mạng 116/2025: dành 15% vốn cho bảo mật, kiểm tra tenant_id mức đối tượng, MFA, mTLS và sao lưu bất biến.',
      },
    ],
    thanh_tuyen: [
      {
        tag: '3-Step Verification',
        qEn: 'How did you verify that the Python DES code has no bugs before trusting its 200-day results?',
        qVi: 'Bạn kiểm chứng mã mô phỏng DES bằng 3 bước nào trước khi tin dùng kết quả 200 ngày?',
        aEn: '(1) Deterministic mode (randomness off, s=3.0m): DES gives W̄ = 19.47m & Qmax = 111 vs Fluid 19.57m & 111 (−0.5%); (2) 200 random days (seed 12): W̄ = 23.5 ± 1.0m (CI ≈ ±4%); (3) Low-demand check (−20% volume, s=2.0m): W̄ = 0.14m ≈ 0 as queueing theory predicts.',
        aVi: '(1) Chế độ tất định: DES cho 19,47p & Qmax 111 so với Fluid 19,57p & 111 (lệch −0,5%); (2) 200 ngày ngẫu nhiên (seed 12): 23,5 ± 1,0p; (3) Kiểm tra dưới tải (−20% cầu): 0,14p ≈ 0 đúng lý thuyết.',
      },
      {
        tag: 'Why Both PCS & TAS?',
        qEn: 'If S1 (PCS only) already achieves 0.67 min wait today, why add TAS at all?',
        qVi: 'Nếu S1 (chỉ PCS) đã giảm chờ còn 0,67 phút ở hiện tại, tại sao vẫn cần thêm TAS?',
        aEn: 'At base volume, μ=180/h sits barely above the 172.7/h peak — fragile! At +30% demand, PCS-only wait jumps 12× to 8.2m (Qmax 133), while PCS+TAS stays at 0.58m (Qmax 8). If QR speed reaches only s=2.5m instead of 2.0m, PCS-only rises to 6.3m vs 0.6m with TAS. TAS is capacity insurance.',
        aVi: 'Năng lực 180 xe/h chỉ nhỉnh hơn đỉnh 172,7 xe/h một chút nên rất mong manh: khi cầu tăng +30%, S1 vọt lên 8,2p (Qmax 133) còn S3 chỉ 0,58p; nếu s chỉ giảm về 2,5p, S1 tăng lên 6,3p còn S3 chỉ 0,6p. TAS chính là lớp bảo hiểm công suất.',
      },
      {
        tag: 'Quota Trade-Off ρ*',
        qEn: 'How is qt = 153 computed, and what changes if ρ* moves to 0.65 or 1.00?',
        qVi: 'Hạn ngạch qt = 153 tính thế nào, và điều gì đổi khi ρ* về 0,65 hoặc lên 1,00?',
        aEn: 'Eq. (6): qt = ⌊0.85 × 180⌋ = 153 trucks/slot. Tightening ρ* to 0.65 (117/h) cuts wait to 0.12m but displaces 18% of trucks (vs 4% at 0.85). Loosening to 1.00 moves 0.3% today, but wait jumps to 2.55m at +30% demand. 0.80–0.85 is the balanced sweet spot.',
        aVi: 'PT (6): qt = ⌊0,85 × 180⌋ = 153 xe/slot. Siết ρ* = 0,65 buộc dời 18% số xe (so với 4%); nới ρ* = 1,00 khiến thời gian chờ tăng lên 2,55p khi cầu tăng +30%. Vùng 0,80–0,85 cân bằng tốt nhất.',
      },
      {
        tag: 'Workforce & Social Risk',
        qEn: 'What driver risk did S2 expose, and how is workforce training structured?',
        qVi: 'Kịch bản S2 bộc lộ rủi ro xã hội nào cho tài xế, và kế hoạch đào tạo bố trí ra sao?',
        aEn: 'S2 (TAS only) pushed 27% of trucks by 3.6h into early-morning/night slots, risking driver fatigue. Combining PCS+TAS cuts shifts to 4% (~1h) and waits >30m from 37% → 0%, plus night-slot caps. Freed clerical time (~17m/box) is redeployed with 8–40h role-based training (Table 34).',
        aVi: 'S2 đẩy 27% xe lệch 3,6h sang sáng sớm/đêm muộn gây mệt mỏi tài xế. S3 giảm dời lịch xuống 4% (~1h), xóa chờ >30p từ 37% về 0% và đặt trần slot đêm. Nhân sự dôi dư được đào tạo 8–40h để chuyển sang xử lý ngoại lệ & hỗ trợ.',
      },
    ],
  };

  const getHeatmapStyle = (score: number) => {
    if (score >= 15) return 'bg-rose-50 border-rose-300';
    if (score >= 10) return 'bg-amber-50 border-amber-300';
    return 'bg-slate-50 border-slate-200';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Implementation Roadmap & Viva Q&A', 'Lộ trình Triển khai & Luyện Vấn đáp')}
        subtitle={t(
          '36-month rollout plan, 10-risk register, legal governance, and interactive examiner Q&A practice.',
          'Kế hoạch 36 tháng, sổ 10 rủi ro, quản trị pháp lý và phòng luyện câu hỏi vấn đáp trực tiếp.'
        )}
        actions={
          <>
            <button
              type="button"
              onClick={() => setActiveTab('viva')}
              className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition cursor-pointer"
            >
              {t('Open Viva Q&A', 'Vào Luyện Vấn đáp')}
            </button>
            <a
              href="/Group12_Final_Model.xlsx"
              download="Group12_Final_Model.xlsx"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel</span>
            </a>
          </>
        }
      />

      <SubTabs<PageTab>
        activeId={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'roadmap', label: t('36-Month Roadmap', 'Lộ trình 36 Tháng') },
          { id: 'governance', label: t('Risks & Governance', 'Rủi ro & Quản trị'), badge: 10 },
          { id: 'viva', label: t('Viva Q&A Drill', 'Luyện Vấn đáp') },
          { id: 'references', label: t('AI & References', 'Minh bạch AI & Tài liệu'), badge: 45 },
        ]}
      />

      {/* TAB 1: 36-MONTH ROADMAP */}
      {activeTab === 'roadmap' && (
        <div className="space-y-5">
          {/* Clean Light Timeline Bar */}
          <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-3">
            <div className="flex flex-wrap justify-between gap-2 text-xs font-mono text-slate-500">
              <span>{t('M0 · Start', 'M0 · Khởi động')}</span>
              <span>{t('M6 · Go/No-Go', 'M6 · Chốt phạm vi')}</span>
              <span>{t('M15 · Pilot Gate', 'M15 · Nghiệm thu Thí điểm')}</span>
              <span>{t('M27 · Full Scale', 'M27 · Toàn cảng')}</span>
              <span>{t('M36 · 3-Mo Audit', 'M36 · Kiểm toán KPI')}</span>
            </div>
            <div className="grid grid-cols-12 gap-1 h-2.5 rounded-full overflow-hidden bg-slate-100">
              <div className="col-span-2 bg-sky-500 rounded-l-full" />
              <div className="col-span-3 bg-sky-700" />
              <div className="col-span-4 bg-emerald-500" />
              <div className="col-span-3 bg-amber-500 rounded-r-full" />
            </div>
            <p className="text-xs text-slate-500">
              {t(
                'Sequencing rule: Deploy PCS first (Phase 1) to cut gate time to 2.0 min BEFORE enforcing mandatory TAS slots (Phase 2).',
                'Nguyên tắc thứ tự: Triển khai PCS ở Giai đoạn 1 để hạ giờ cổng về 2,0 phút TRƯỚC KHI áp đặt TAS bắt buộc ở Giai đoạn 2.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {roadmapPhases.map((p) => (
              <div
                key={p.months}
                className="rounded-xl bg-white border border-slate-200/90 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-mono text-xs font-bold">
                      {p.months}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">{p.milestone}</span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {lang === 'vi' ? p.phaseVi : p.phaseEn}
                  </h4>
                  <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                    {(lang === 'vi' ? p.scopeVi : p.scopeEn).map((item, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-slate-100 text-xs">
                  <div className="font-semibold text-emerald-700 mb-0.5">
                    {t('Exit Gate:', 'Tiêu chí chuyển pha:')}
                  </div>
                  <div className="text-slate-600">{t(p.exitEn, p.exitVi)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: RISKS & GOVERNANCE */}
      {activeTab === 'governance' && (
        <div className="space-y-5">
          {/* Interactive 5x5 Risk Map + Inspector */}
          <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {t('5×5 Risk Map — Click Any Risk ID (R1–R10)', 'Bản đồ 10 Rủi ro 5×5 — Bấm vào Mã Rủi ro (R1–R10)')}
              </h3>
              <p className="text-xs text-slate-500">
                {t('Top priorities: SME adoption (R1 = 16) and Gate cyber-attack (R6 = 15).', 'Ưu tiên cao nhất: Doanh nghiệp nhỏ không tham gia (R1 = 16) và Tấn công mạng (R6 = 15).')}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 overflow-x-auto">
                <div className="min-w-[320px] space-y-1.5">
                  {[5, 4, 3, 2, 1].map((imp) => (
                    <div key={imp} className="grid grid-cols-6 gap-1.5">
                      <div className="flex items-center justify-center rounded-md bg-slate-50 border border-slate-200 text-[11px] font-mono font-semibold text-slate-500">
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
                            className={`rounded-md border p-1.5 min-h-[46px] flex flex-wrap items-center gap-1 ${getHeatmapStyle(score)}`}
                          >
                            {cellRisks.map((r) => (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => setSelectedRiskId(r.id)}
                                className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-bold transition cursor-pointer ${
                                  selectedRiskId === r.id
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                {r.id}
                              </button>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                  <div className="grid grid-cols-6 gap-1.5 text-center text-[11px] font-mono text-slate-500 pt-0.5">
                    <div>I\L</div>
                    {[1, 2, 3, 4, 5].map((l) => (
                      <div key={l}>L={l}</div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 rounded-xl bg-slate-50 border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded font-mono text-xs font-bold ${
                      selectedRisk.score >= 15
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {selectedRisk.id} · {t('Score', 'Điểm')} {selectedRisk.score}/25 (L={selectedRisk.likelihood}, I={selectedRisk.impact})
                  </span>
                </div>
                <h4 className="font-bold text-slate-900 text-sm">
                  {t(selectedRisk.riskEn, selectedRisk.riskVi)}
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  <strong className="text-slate-900">{t('Mitigation:', 'Giảm thiểu:')} </strong>
                  {t(selectedRisk.mitigationEn, selectedRisk.mitigationVi)}
                </p>
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 text-xs">
                  <div>
                    <div className="text-slate-400 text-[11px]">{t('Owner', 'Chủ trì')}</div>
                    <div className="font-semibold text-slate-800">{t(selectedRisk.ownerEn, selectedRisk.ownerVi)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[11px]">{t('Trigger', 'Ngưỡng cảnh báo')}</div>
                    <div className="font-mono font-medium text-amber-800">{t(selectedRisk.triggerEn, selectedRisk.triggerVi)}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <CollapsibleSection
            title={t('Full 10-Risk Register Table', 'Xem Đầy đủ Bảng 10 Rủi ro')}
            badge="Table 32"
          >
            <div className="overflow-x-auto pt-1">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2 px-3">ID</th>
                    <th className="py-2 px-3">{t('Risk', 'Rủi ro')}</th>
                    <th className="py-2 px-2 text-center">L×I</th>
                    <th className="py-2 px-3">{t('Mitigation', 'Biện pháp')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {FINAL_RISK_REGISTER.map((r) => (
                    <tr key={r.id} onClick={() => setSelectedRiskId(r.id)} className="hover:bg-slate-50 cursor-pointer">
                      <td className="py-2 px-3 font-mono font-bold">{r.id}</td>
                      <td className="py-2 px-3 font-medium text-slate-900">{t(r.riskEn, r.riskVi)}</td>
                      <td className="py-2 px-2 text-center font-mono font-bold text-rose-700">{r.score}</td>
                      <td className="py-2 px-3 text-slate-600">{t(r.mitigationEn, r.mitigationVi)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CollapsibleSection>

          {/* Clean Collapsible Governance Pillars */}
          <CollapsibleSection
            title={t('Data Privacy (Law 91/2025) & Cybersecurity (Law 116/2025)', 'Bảo vệ Dữ liệu (Luật 91/2025) & An ninh mạng (Luật 116/2025)')}
            subtitle={t('Edge-only Gate C biometrics, 12-month ID purge, 15% security CAPEX, OWASP tenant_id checks.', 'Ảnh khuôn mặt giữ tại biên cổng, xóa CCCD sau 12 tháng, 15% ngân sách an ninh.')}
            badge="Table 33"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 text-xs text-slate-600">
              <div className="space-y-2">
                <div className="font-semibold text-slate-900">
                  {t('Personal Data Controls (Law 91/2025)', 'Kiểm soát Dữ liệu Cá nhân (Luật 91/2025)')}
                </div>
                <ul className="space-y-1.5 list-disc pl-4">
                  <li><strong>{t('Autogate Face Images:', 'Ảnh khuôn mặt Autogate:')}</strong> {t('Processed strictly at the gate edge — NEVER sent to Cloud PCS.', 'Xử lý tại biên ở cổng — KHÔNG gửi lên Cloud PCS.')}</li>
                  <li><strong>{t('Driver IDs & Phones:', 'CCCD & SĐT tài xế:')}</strong> {t('Explicit consent, masked storage, auto-deleted 12 months after last visit.', 'Xin đồng ý, lưu dạng che mờ, tự xóa sau 12 tháng.')}</li>
                  <li><strong>{t('Residency:', 'Chủ quyền dữ liệu:')}</strong> {t('Primary DB hosted inside Viet Nam (AWS Hanoi Local Zone).', 'CSDL chính đặt tại Việt Nam (AWS Hanoi Local Zone).')}</li>
                </ul>
              </div>
              <div className="space-y-2">
                <div className="font-semibold text-slate-900">
                  {t('Security & Resilience (Law 116/2025)', 'An ninh & Chống chịu (Luật 116/2025)')}
                </div>
                <ul className="space-y-1.5 list-disc pl-4">
                  <li><strong>{t('OWASP API & Tenant Guard:', 'OWASP API & Cô lập thuê bao:')}</strong> {t('Object-level tenant_id check on every call, OAuth 2.0 + MFA, mTLS.', 'Kiểm tra tenant_id mọi lệnh gọi, OAuth 2.0 + MFA, mTLS.')}</li>
                  <li><strong>{t('15% Security Budget:', '15% Vốn An ninh mạng:')}</strong> {t('WAF, annual pen-tests, versioned immutable backups.', 'WAF, kiểm thử xâm nhập hàng năm, sao lưu bất biến.')}</li>
                  <li><strong>{t('Offline Continuity:', 'Dự phòng Ngoại tuyến:')}</strong> {t('4h local gate cache + quarterly fallback drills.', 'Bộ đệm cổng 4 giờ + diễn tập ngoại tuyến hàng quý.')}</li>
                </ul>
              </div>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title={t('Workforce Training, Sustainability & Study Limitations', 'Đào tạo Nhân sự, Bền vững & Giới hạn Nghiên cứu')}
            subtitle={t('8–40h role training, −19,200 t CO₂/yr, 37% → 0% >30m waits, and 5 explicit model limits.', 'Đào tạo 8–40 giờ, giảm 19.200 tấn CO₂/năm, xóa chờ >30p và 5 giới hạn mô hình.')}
            badge="Tables 34–35"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 text-xs">
              <div className="space-y-2">
                <div className="font-semibold text-slate-900">{t('Role-Based Training (Table 34)', 'Kế hoạch Đào tạo (Bảng 34)')}</div>
                <div className="space-y-1 text-slate-600">
                  <div className="flex justify-between"><span>{t('Gate clerks (exception & help desk)', 'Nhân viên cổng (ngoại lệ & hỗ trợ)')}</span><strong className="font-mono">16 h</strong></div>
                  <div className="flex justify-between"><span>{t('Forwarder document staff', 'Nhân viên chứng từ Forwarder')}</span><strong className="font-mono">8 h</strong></div>
                  <div className="flex justify-between"><span>{t('Dispatchers & truck drivers', 'Điều vận & tài xế')}</span><strong className="font-mono">8 h + 1 h video</strong></div>
                  <div className="flex justify-between"><span>{t('Terminal planners', 'Kế hoạch khai thác bãi')}</span><strong className="font-mono">24 h</strong></div>
                  <div className="flex justify-between"><span>{t('Terminal IT (Cloud & API security)', 'CNTT cảng (Cloud & bảo mật)')}</span><strong className="font-mono">40 h + cert</strong></div>
                </div>
              </div>
              <div className="space-y-2 text-slate-600">
                <div className="font-semibold text-slate-900">{t('Explicit Model Limitations (Sec. 5.7)', 'Giới hạn Mô hình (Mục 5.7)')}</div>
                <p className="leading-relaxed">
                  {t(
                    'Baseline s, Tyard, and φ are calibrated prior to Phase 0 field measurement; single 6-lane cluster omits external road networks and re-queuing of rejected trucks; yard pre-marshalling upside is excluded from base Tyard = 30 min; costs use 300 PM work-package estimates rather than vendor quotes.',
                    'Tham số s, Tyard, φ cần đo đạc thực địa ở Pha 0; mô phỏng 1 cụm cổng chưa nối mạng đường bộ bên ngoài; lợi ích đảo bãi trước chưa trừ vào Tyard = 30 phút; chi phí dự toán từ 300 PM thay vì báo giá thầu.'
                  )}
                </p>
              </div>
            </div>
          </CollapsibleSection>
        </div>
      )}

      {/* TAB 3: VIVA Q&A DRILL */}
      {activeTab === 'viva' && (
        <div className="space-y-5">
          {/* Clean 3-Member Selector */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                {
                  id: 'ha_anh' as MemberTabId,
                  name: 'Trần Hà Anh',
                  sid: '23070526',
                  roleEn: 'BPMN, KPI 3–4, 10-Yr CBA, Roadmap & Risks',
                  roleVi: 'BPMN, KPI 3–4, CBA 10 năm, Lộ trình & Rủi ro',
                },
                {
                  id: 'bao_chau' as MemberTabId,
                  name: 'Lưu Bảo Châu',
                  sid: '23070252',
                  roleEn: 'Flows, 5-Layer Cloud, KPI 5 CO₂, EDI vs PCS, Laws',
                  roleVi: 'Luồng tin, Cloud 5 tầng, KPI 5 CO₂, Bảng 29, Luật',
                },
                {
                  id: 'thanh_tuyen' as MemberTabId,
                  name: 'Tống Thị Thanh Tuyền',
                  sid: '23070002',
                  roleEn: 'TAS Rules, Fluid vs DES Queue, KPI 1–2 & Sensitivity',
                  roleVi: 'Quy tắc TAS, Hàng đợi DES, KPI 1–2 & Độ nhạy',
                },
              ] as const
            ).map((m) => {
              const active = activeMember === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveMember(m.id)}
                  className={`text-left rounded-xl p-4 border transition cursor-pointer ${
                    active
                      ? 'bg-sky-50/70 border-sky-500 ring-1 ring-sky-500'
                      : 'bg-white border-slate-200/90 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 text-sm">{m.name}</span>
                    <span className="text-xs font-mono text-slate-500">{m.sid}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{t(m.roleEn, m.roleVi)}</p>
                </button>
              );
            })}
          </div>

          {/* Interactive Live Calculator for Active Member */}
          <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {t('Live Condition-Change Calculator', 'Tính Nóng Khi Giảng viên Đổi Điều kiện')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setHaAnhDrill({
                    phi: 0.9, ev: 0.01, em: 0.08, neAsIs: 4, nePcs: 1, te: 3.0, trAsIs: 10.0, trPcs: 2.0, tx: 20.0,
                    wagePerHour: 50000, paperCost: 2000, capexBn: 32.4706, opexBn: 10.54, discountRate: 0.1, customFeeOverride: null,
                  });
                  setBaoChauDrill({ orgsN: 6, wBarMin: 0.3124, tidleYardMin: 12.0, fuelRate: 3.1, co2Factor: 2.68, clusterVisitsPerDay: 1570, terminalVisitsPerDay: 16400 });
                  setTuyenFluidParams({ ...AS_IS_PARAMS });
                  setTuyenRhoStar(0.85);
                  setTuyenDesWait(0.3124);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t('Reset', 'Đặt lại')}
              </button>
            </div>

            {activeMember === 'ha_anh' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <button type="button" onClick={() => setHaAnhDrill((p) => ({ ...p, phi: 0.9, ev: 0.01, customFeeOverride: null }))} className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 cursor-pointer">Base (φ=90%)</button>
                  <button type="button" onClick={() => setHaAnhDrill((p) => ({ ...p, phi: 0.75, customFeeOverride: null }))} className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 cursor-pointer">φ = 75%</button>
                  <button type="button" onClick={() => setHaAnhDrill((p) => ({ ...p, phi: 0.9, ev: 0.03, customFeeOverride: null }))} className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 cursor-pointer">ev = 3%</button>
                  <button type="button" onClick={() => setHaAnhDrill((p) => ({ ...p, phi: 0.9, ev: 0.01, customFeeOverride: 11667.84 }))} className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 hover:bg-amber-100 cursor-pointer">Portbase €0.40</button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
                  <label><span className="text-slate-500 block mb-1">{t('QR Share φ', 'Tỷ lệ QR φ')}</span><input type="number" step={0.05} min={0} max={1} value={haAnhDrill.phi} onChange={(e) => setHaAnhDrill((p) => ({ ...p, phi: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('Error ev', 'Lỗi QR ev')}</span><input type="number" step={0.005} min={0} max={0.2} value={haAnhDrill.ev} onChange={(e) => setHaAnhDrill((p) => ({ ...p, ev: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('Wage (₫/h)', 'Lương (₫/h)')}</span><input type="number" step={5000} value={haAnhDrill.wagePerHour} onChange={(e) => setHaAnhDrill((p) => ({ ...p, wagePerHour: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('CAPEX (bn)', 'CAPEX (tỷ)')}</span><input type="number" step={2} value={haAnhDrill.capexBn} onChange={(e) => setHaAnhDrill((p) => ({ ...p, capexBn: Number(e.target.value), customFeeOverride: null }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('OPEX (bn)', 'OPEX (tỷ)')}</span><input type="number" step={1} value={haAnhDrill.opexBn} onChange={(e) => setHaAnhDrill((p) => ({ ...p, opexBn: Number(e.target.value), customFeeOverride: null }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('Discount r', 'Chiết khấu r')}</span><input type="number" step={0.01} min={0.02} max={0.25} value={haAnhDrill.discountRate} onChange={(e) => setHaAnhDrill((p) => ({ ...p, discountRate: Number(e.target.value), customFeeOverride: null }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  <FormulaCard
                    eqNumber="Eq. (10)–(11)"
                    titleEn="Weighted FTR"
                    titleVi="Tỷ lệ Đạt lần đầu (FTR)"
                    symbolicFormula="px = φ·ev + (1−φ)·em ; FTR = (1 − px) × 100%"
                    asIsStep="φ=0 => px=8% => FTR 92.0%"
                    currentStep={`px = ${(haAnhCalc.px * 100).toFixed(2)}% => FTR = ${haAnhCalc.ftrPct.toFixed(1)}%`}
                    asIsValue="92.0%"
                    currentValue={`${haAnhCalc.ftrPct.toFixed(1)}%`}
                  />
                  <FormulaCard
                    eqNumber="Eq. (12) & (16)"
                    titleEn="Admin Cost Cadmin & Break-Even Δt*"
                    titleVi="Chi phí Cadmin & Ngưỡng Hòa vốn Δt*"
                    symbolicFormula="Cadmin = Clerical + (1−φ)cp + φ·fp"
                    asIsStep="21,667 ₫ (no platform fee)"
                    currentStep={`${Math.round(haAnhCalc.labourVnd)} + ${Math.round(haAnhCalc.paperRemVnd)} + ${Math.round(haAnhCalc.weightedFeeVnd)} = ${Math.round(haAnhCalc.cadmin).toLocaleString()} ₫ · Δt* = ${haAnhCalc.breakEvenIdleMin.toFixed(2)}m`}
                    asIsValue="21,667 ₫"
                    currentValue={`${Math.round(haAnhCalc.cadmin).toLocaleString()} ₫`}
                  />
                </div>
              </div>
            )}

            {activeMember === 'bao_chau' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <button type="button" onClick={() => setBaoChauDrill((p) => ({ ...p, orgsN: 6, wBarMin: 23.4776 }))} className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 cursor-pointer">S0 As-Is (n=6)</button>
                  <button type="button" onClick={() => setBaoChauDrill((p) => ({ ...p, orgsN: 20, wBarMin: 0.6691 }))} className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 cursor-pointer">S1 PCS (n=20)</button>
                  <button type="button" onClick={() => setBaoChauDrill((p) => ({ ...p, orgsN: 6000, wBarMin: 0.3124 }))} className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer">S3 To-Be (n=6000)</button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  <label><span className="text-slate-500 block mb-1">{t('Parties n', 'Số bên n')}</span><input type="number" min={2} max={10000} value={baoChauDrill.orgsN} onChange={(e) => setBaoChauDrill((p) => ({ ...p, orgsN: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('Wait W̄ (m)', 'Chờ W̄ (p)')}</span><input type="number" step={0.1} min={0} value={baoChauDrill.wBarMin} onChange={(e) => setBaoChauDrill((p) => ({ ...p, wBarMin: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('Yard idle (m)', 'Chờ bãi (p)')}</span><input type="number" value={baoChauDrill.tidleYardMin} onChange={(e) => setBaoChauDrill((p) => ({ ...p, tidleYardMin: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('Fuel (L/h)', 'Dầu (L/h)')}</span><input type="number" step={0.1} value={baoChauDrill.fuelRate} onChange={(e) => setBaoChauDrill((p) => ({ ...p, fuelRate: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('EF (kg/L)', 'Hệ số EF')}</span><input type="number" step={0.02} value={baoChauDrill.co2Factor} onChange={(e) => setBaoChauDrill((p) => ({ ...p, co2Factor: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  <FormulaCard
                    eqNumber="Eq. (1)"
                    titleEn="Channel Complexity"
                    titleVi="Độ phức tạp Kênh Kết nối"
                    symbolicFormula="K_bilateral = n(n−1)/2 vs. K_platform = n"
                    asIsStep="n=6 => 15 vs 6"
                    currentStep={`n=${baoChauCalc.ch.n.toLocaleString()} => ${baoChauCalc.ch.bilateral.toLocaleString()} vs ${baoChauCalc.ch.platform.toLocaleString()}`}
                    asIsValue="15 vs 6"
                    currentValue={`${baoChauCalc.ch.bilateral.toLocaleString()} vs ${baoChauCalc.ch.platform.toLocaleString()}`}
                  />
                  <FormulaCard
                    eqNumber="Eq. (13)"
                    titleEn="Idling CO₂ per Visit"
                    titleVi="Phát thải CO₂ mỗi Lượt"
                    symbolicFormula="Eidle = ((W̄ + Tidle,yard)/60) × f × EF"
                    asIsStep="S0: 4.91 kg CO₂/visit"
                    currentStep={`${baoChauCalc.eidle.toFixed(2)} kg CO₂ (saves ${Math.round(baoChauCalc.annualTonnesSaved).toLocaleString()} t/yr)`}
                    asIsValue="4.91 kg"
                    currentValue={`${baoChauCalc.eidle.toFixed(2)} kg`}
                  />
                </div>
              </div>
            )}

            {activeMember === 'thanh_tuyen' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <button type="button" onClick={() => { setTuyenFluidParams({ ...AS_IS_PARAMS, s: 3.0 }); setTuyenRhoStar(0.85); setTuyenDesWait(23.4776); }} className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 cursor-pointer">S0 As-Is</button>
                  <button type="button" onClick={() => { setTuyenFluidParams({ ...AS_IS_PARAMS, s: 2.0 }); setTuyenRhoStar(0.85); setTuyenDesWait(0.3124); }} className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer">S3 To-Be</button>
                  <button type="button" onClick={() => { setTuyenFluidParams({ ...AS_IS_PARAMS, N: 2041, s: 2.0 }); setTuyenRhoStar(0.85); setTuyenDesWait(0.5775); }} className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 cursor-pointer">+30% Demand</button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
                  <label><span className="text-slate-500 block mb-1">{t('Trucks N', 'Số xe N')}</span><input type="number" step={10} value={tuyenFluidParams.N} onChange={(e) => setTuyenFluidParams((p) => ({ ...p, N: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('Lanes L', 'Số làn L')}</span><input type="number" min={1} max={12} value={tuyenFluidParams.L} onChange={(e) => setTuyenFluidParams((p) => ({ ...p, L: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('Service s (m)', 'Phục vụ s (p)')}</span><input type="number" step={0.25} min={0.5} value={tuyenFluidParams.s} onChange={(e) => setTuyenFluidParams((p) => ({ ...p, s: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('Quota ρ*', 'Hạn ngạch ρ*')}</span><input type="number" step={0.05} min={0.5} max={1.0} value={tuyenRhoStar} onChange={(e) => setTuyenRhoStar(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label><span className="text-slate-500 block mb-1">{t('DES Wait W̄', 'Chờ DES W̄')}</span><input type="number" step={0.1} min={0} value={tuyenDesWait} onChange={(e) => setTuyenDesWait(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" /></label>
                  <label>
                    <span className="text-slate-500 block mb-1">{t('Slot t', 'Khung giờ t')}</span>
                    <select value={inspectedSlotIdx} onChange={(e) => setInspectedSlotIdx(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono bg-white">
                      {SLOT_LABELS.map((lbl, idx) => <option key={lbl} value={idx}>{lbl.slice(0, 5)}</option>)}
                    </select>
                  </label>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2 font-mono text-xs text-slate-700">
                  Slot {inspectedSlot.label}: μ={tuyenFluidCalc.mu.toFixed(0)}/h · qt={tuyenQuotaQt}/h · Qt={inspectedSlot.queueEnd.toFixed(1)} · wt={inspectedSlot.waitMin.toFixed(2)}m
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  <FormulaCard
                    eqNumber="Eq. (8)"
                    titleEn="Turnaround Time (TTT)"
                    titleVi="Thời gian Quay vòng (TTT)"
                    symbolicFormula="TTT = W̄ + s + Tyard + Tout"
                    asIsStep="S0: 23.48 + 3.0 + 30.0 + 2.0 = 58.5m"
                    currentStep={`${tuyenDesWait.toFixed(2)} + ${tuyenFluidParams.s.toFixed(2)} + ${tuyenFluidParams.Tyard} + ${tuyenFluidParams.Tout} = ${tuyenDesTtt.toFixed(1)}m`}
                    asIsValue="58.5m"
                    currentValue={`${tuyenDesTtt.toFixed(1)}m`}
                  />
                  <FormulaCard
                    eqNumber="Eq. (6) & (9)"
                    titleEn="Slot Quota & Peak Queue"
                    titleVi="Hạn ngạch & Hàng đợi Cực đại"
                    symbolicFormula="qt = ⌊ρ*·μ⌋ ; Qmax = max Qt"
                    asIsStep="S0: no slots, Qmax = 121"
                    currentStep={`qt = ${tuyenQuotaQt}/h · Fluid Qmax = ${tuyenFluidCalc.kpi2_qmax.toFixed(1)}`}
                    asIsValue="121"
                    currentValue={`qt=${tuyenQuotaQt}/h`}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Accordion Viva Flashcards */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('Practice Questions (Click to Reveal Answer)', 'Câu hỏi Vấn đáp (Bấm để xem Đáp án)')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  const cards = vivaFlashcards[activeMember];
                  const allOpen = cards.every((_, idx) => openCards[`${activeMember}-${idx}`]);
                  const next: Record<string, boolean> = { ...openCards };
                  cards.forEach((_, idx) => {
                    next[`${activeMember}-${idx}`] = !allOpen;
                  });
                  setOpenCards(next);
                }}
                className="text-xs font-medium text-sky-700 hover:underline cursor-pointer"
              >
                {t('Toggle All Answers', 'Mở / Đóng Tất cả')}
              </button>
            </div>

            {vivaFlashcards[activeMember].map((card, idx) => {
              const key = `${activeMember}-${idx}`;
              const isOpen = Boolean(openCards[key]);
              return (
                <div key={key} className="rounded-xl bg-white border border-slate-200/90 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenCards((p) => ({ ...p, [key]: !p[key] }))}
                    className="w-full px-5 py-3.5 text-left flex items-start justify-between gap-3 hover:bg-slate-50/70 transition cursor-pointer"
                  >
                    <div className="space-y-1">
                      <span className="inline-block text-[11px] font-mono font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded">
                        Q{idx + 1} · {card.tag}
                      </span>
                      <div className="text-sm font-semibold text-slate-900 leading-snug">
                        {t(card.qEn, card.qVi)}
                      </div>
                    </div>
                    <span className="text-slate-400 mt-1 shrink-0">
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-2 border-t border-slate-100 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t(card.aEn, card.aVi)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: AI TRANSPARENCY & 45 REFERENCES */}
      {activeTab === 'references' && (
        <div className="space-y-5">
          <div className="rounded-xl bg-white border border-slate-200/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-bold text-slate-900">
              {t('AI Transparency Statement (Table 36)', 'Tuyên bố Minh bạch AI (Bảng 36)')}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2.5 px-4">{t('Task', 'Hạng mục')}</th>
                    <th className="py-2.5 px-4">{t('AI & Tools Used', 'Sử dụng AI & Công cụ')}</th>
                    <th className="py-2.5 px-4">{t('Human Verification', 'Kiểm chứng của Nhóm')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-600">
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{t('Drafting & editing', 'Soạn thảo')}</td>
                    <td className="py-2.5 px-4">{t('Drafted English structure from report & lecture slides', 'Hỗ trợ diễn đạt Tiếng Anh từ báo cáo & bài giảng')}</td>
                    <td className="py-2.5 px-4">{t('Members edited wording & checked every claim', 'Thành viên biên tập & đối chiếu từng nhận định')}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{t('Source search', 'Tìm nguồn')}</td>
                    <td className="py-2.5 px-4">{t('Located public papers, Viet Nam laws & news URLs', 'Tìm bài báo, văn bản luật & nguồn công khai')}</td>
                    <td className="py-2.5 px-4">{t('Opened and verified all 45 cited references', 'Mở kiểm chứng trực tiếp trọn bộ 45 tài liệu')}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{t('Models & code', 'Mô hình & mã')}</td>
                    <td className="py-2.5 px-4">{t('Python DES (gate_model.py, seed 12) & Excel formulas', 'Mã mô phỏng Python (seed 12) & công thức Excel')}</td>
                    <td className="py-2.5 px-4">{t('Re-ran scripts & checked deterministic match (−0.5%)', 'Chạy lại độc lập & kiểm chứng khớp −0,5%')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl bg-white border border-slate-200/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">
                {t(`References (${filteredRefs.length} of 45)`, `Tài liệu Tham khảo (${filteredRefs.length}/45)`)}
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={refQuery}
                  onChange={(e) => setRefQuery(e.target.value)}
                  placeholder={t('Filter by author, law, [12]...', 'Tìm tác giả, luật, số [12]...')}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-xs max-h-96 overflow-y-auto pr-1">
              {filteredRefs.map((r) => (
                <div key={r.num} className="text-slate-600 leading-relaxed">
                  <span className="font-mono font-bold text-sky-700">[{r.num}]</span> {r.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
