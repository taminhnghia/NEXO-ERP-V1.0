import React, { lazy, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Globe,
  Home,
  Layers,
  Loader2,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  QrCode,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import flagshipHeroImg from '../assets/images/nexo_flagship_hero_1797142264709.jpg';
import type { PreviewSuiteKey } from './KovaSuiteLivePreview';
import { LandingTrustStrip } from './LandingGrowthUpgradeSections';
import {
  LazyMountSection,
  RevealBlock,
  ScrollProgressRail,
} from './ui/LazyRevealSection';
import { NexoBrandMark } from './ui/NexoBrandMark';
import {
  TrialSandboxProvisioningModal,
  type TrialSandboxProvisioningInfo,
} from './TrialSandboxProvisioningModal';

const LazyKovaSuiteLivePreview = lazy(() =>
  import('./KovaSuiteLivePreview').then((m) => ({ default: m.KovaSuiteLivePreview }))
);
const LazyNexoTier1ShowcaseSection = lazy(() =>
  import('./NexoTier1ShowcaseSection').then((m) => ({ default: m.NexoTier1ShowcaseSection }))
);
const LazyLandingGrowthUpgradeSections = lazy(() =>
  import('./LandingGrowthUpgradeSections').then((m) => ({ default: m.LandingGrowthUpgradeSections }))
);
import type { Language, ThemeMode } from '../types';
import {
  CASE_STUDIES_EN,
  FAQ_ITEMS_EN,
  PRICING_TIERS_EN,
  formatLandingVnd,
} from '../data/landingShowcaseContent';

export interface KovaProductLandingPageProps {
  isAuthenticated: boolean;
  lang?: Language;
  theme?: ThemeMode;
  onChangeLang?: (next: Language) => void;
  onToggleTheme?: () => void;
  onOpenLogin: () => void;
  onOpenWiki?: () => void;
  onOpenLegal?: (tab: 'terms' | 'privacy' | 'sla') => void;
  onBackToApp?: () => void;
}

type PlanId = 'starter' | 'growth' | 'enterprise';
type BillingCycle = 'monthly' | 'annual';

const PILLAR_ITEMS: Array<{
  id: PreviewSuiteKey;
  code: string;
  labelVi: string;
  labelEn: string;
  summaryVi: string;
  summaryEn: string;
  highlightsVi: string[];
  highlightsEn: string[];
}> = [
  {
    id: 'erpEnterprise',
    code: '01',
    labelVi: 'ERP 360° & Tier-1 Pro',
    labelEn: '360° ERP & Tier-1 Pro',
    summaryVi:
      'Kiểm soát chéo 8 đầu mối, 3-Way Match mua hàng, khóa ngân sách, khấu hao TSCĐ, No-Code Studio, Xưởng OEE & Open API.',
    summaryEn:
      '8-point cross-audit, 3-Way Match procurement, budget guards, No-Code rules, shop-floor OEE, and Open REST APIs.',
    highlightsVi: ['3-Way Match PO ↔ GRN ↔ VAT', 'Ngân sách phòng ban & Tỷ giá FX', 'No-Code Rules & Custom Fields'],
    highlightsEn: ['3-Way Match PO ↔ GRN ↔ VAT', 'Hard-Block Budgets & FX Reval', 'No-Code Rules & Custom Fields'],
  },
  {
    id: 'posSupply',
    code: '02',
    labelVi: 'POS Chuỗi, F&B & Kho 3PL',
    labelEn: 'Chain POS, F&B & 3PL WMS',
    summaryVi:
      'POS bán lẻ Endless Aisle, F&B đa trạm KDS + khóa món 86’d + Kiosk + Chốt ca Mù, kết nối thẳng kho 3PL đa chủ hàng & Wave FEFO.',
    summaryEn:
      'Endless Aisle retail POS, F&B Multi-Station KDS + 86’d + Kiosk + Blind Cash Count synced to multi-owner 3PL WMS & FEFO waves.',
    highlightsVi: ['Đa trạm KDS, 86’d & Self-Order Kiosk', 'Kho 3PL Đa chủ hàng & Cước lưu kho', 'Wave Picking FEFO & Days of Cover'],
    highlightsEn: ['Multi-Station KDS, 86’d & Kiosk', 'Multi-Owner 3PL Stock & Billing', 'FEFO Wave Picking & Days of Cover'],
  },
  {
    id: 'dms',
    code: '03',
    labelVi: 'DMS Thị trường & B2B Sỉ',
    labelEn: 'Field DMS & B2B Dealers',
    summaryVi:
      'Quản trị tuyến viếng thăm GPS, chụp ảnh trưng bày, cổng đại lý tự đặt sỉ 24/7 theo bảng giá bậc thang & kiểm soát hạn mức nợ.',
    summaryEn:
      'GPS field routes, shelf execution audit, 24/7 B2B dealer self-ordering with tiered rebates, and live credit limits.',
    highlightsVi: ['Check-in GPS & Tuyến T2–T7', 'Cổng Đặt sỉ B2B 24/7', 'Tự tính Rebate & Hoa hồng thực thu'],
    highlightsEn: ['GPS Store Check-In & Routes', '24/7 B2B Wholesale Portal', 'Automated Rebates & Commissions'],
  },
  {
    id: 'financeTax',
    code: '04',
    labelVi: 'Tài chính TT200 & HĐĐT',
    labelEn: 'TT200 Finance & e-Invoice',
    summaryVi:
      'Hạch toán kép chuẩn TT200, phát hành hóa đơn điện tử Nghị định 123, đối soát VietQR & sàn Shopee/TikTok/COD tự động về P&L.',
    summaryEn:
      'Statutory TT200 ledger, Decree 123 VAT e-invoicing, and automated VietQR + Shopee/TikTok/COD settlement into branch P&L.',
    highlightsVi: ['Sổ cái TT200 & Khóa kỳ kế toán', 'HĐĐT Nghị định 123 & VietQR', 'P&L chi tiết từng chi nhánh & sàn'],
    highlightsEn: ['TT200 Ledger & Period Locks', 'Decree 123 VAT & VietQR', 'Branch & Marketplace Net P&L'],
  },
  {
    id: 'crm',
    code: '05',
    labelVi: 'CRM Bán hàng & Chăm sóc',
    labelEn: 'Omnichannel Sales CRM',
    summaryVi:
      'Chia lead tự động, quản trị phễu cơ hội, báo giá ký số online, kịch bản chăm sóc Zalo/Email và phân tích ROI quảng cáo.',
    summaryEn:
      'Automated lead routing, deal pipeline, digital quote e-signing, retention automation, and campaign ROI tracking.',
    highlightsVi: ['Chống trùng số & Chia lead tự động', 'Báo giá Online & Ký tay SHA-256', 'Tự động hóa chăm sóc & CSAT'],
    highlightsEn: ['Zero-Duplicate Lead Routing', 'Online Quotes & SHA-256 e-Sign', 'Automated Retention & CSAT'],
  },
  {
    id: 'workspace',
    code: '06',
    labelVi: 'Nội bộ HRM, OKR & Ca làm',
    labelEn: 'Internal HRM, OKRs & Shifts',
    summaryVi:
      'Chấm công ca làm việc chống trùng lịch, bảng lương gắn KPI/hoa hồng, OKR phòng ban, duyệt nghỉ phép và kho tài liệu Wiki.',
    summaryEn:
      'Conflict-free shift planning, KPI-linked payroll, departmental OKRs, leave approvals, and internal Wiki & LMS.',
    highlightsVi: ['Xếp ca đa chi nhánh & QR chấm công', 'KPI/OKR & Bảng lương minh bạch', 'Thảo luận nội bộ & Họp Video'],
    highlightsEn: ['Multi-Branch Shifts & QR Attendance', 'Transparent KPI Payroll & OKRs', 'Internal Chat & Video Meetings'],
  },
  {
    id: 'servicePortals',
    code: '07',
    labelVi: 'Dịch vụ, Dự án & 10 Cổng',
    labelEn: 'Services, Projects & Portals',
    summaryVi:
      'Hợp đồng thu phí định kỳ (MRR), lãi lỗ & chấm công theo dự án, bảo trì thiết bị định kỳ và 10 cổng khách hàng tự phục vụ.',
    summaryEn:
      'Recurring B2B subscription billing, project profitability & timesheets, preventive maintenance, and 10 self-service portals.',
    highlightsVi: ['Hợp đồng định kỳ Tháng/Quý/Năm', 'Lãi lỗ & Giờ công từng Dự án', '10 Cổng trực tuyến thương hiệu riêng'],
    highlightsEn: ['Recurring Contract Billing', 'Live Project P&L & Timesheets', '10 Branded Client Portals'],
  },
];

const PRICING_TIERS_VI = [
  {
    id: 'starter' as PlanId,
    name: 'NEXO Starter',
    badge: 'Khởi đầu chuẩn hóa',
    tagline: 'Dành cho cửa hàng, đội sales & doanh nghiệp tăng trưởng đến 10 nhân sự.',
    monthlyPriceVnd: 1_990_000,
    annualMonthlyPriceVnd: 1_590_000,
    userRange: 'Bao gồm 10 tài khoản · 1–2 chi nhánh',
    highlighted: false,
    cta: 'Dùng thử Starter 14 ngày',
    features: [
      'CRM Bán hàng, Báo giá Online & Chăm sóc khách hàng',
      'POS Bán lẻ / F&B cơ bản & Kho hàng theo lô HSD',
      'Sổ quỹ Thu chi, Công nợ AR/AP & VietQR tự động',
      '5 Cổng khách hàng trực tuyến & Ứng dụng PWA',
      'Sao lưu dữ liệu tự động hằng ngày trên nexoerp.asia',
    ],
  },
  {
    id: 'growth' as PlanId,
    name: 'NEXO Growth',
    badge: 'Phổ biến nhất',
    tagline: 'Dành cho chuỗi bán lẻ, F&B đa chi nhánh, nhà phân phối DMS & kho vận chuyên sâu.',
    monthlyPriceVnd: 4_990_000,
    annualMonthlyPriceVnd: 3_990_000,
    userRange: 'Bao gồm 35 tài khoản · Tối đa 10 chi nhánh',
    highlighted: true,
    cta: 'Dùng thử Growth 14 ngày',
    features: [
      'Toàn bộ NEXO Starter + POS Chuỗi Pro (KDS, 86’d, Kiosk, Chốt ca Mù)',
      'Kho WMS theo Ô kệ Bin, Wave Picking FEFO & Days of Cover',
      'Field DMS Tuyến GPS & Cổng Đặt sỉ B2B 24/7',
      'Sổ cái TT200, HĐĐT Nghị định 123 & P&L theo Chi nhánh',
      'Đối soát Sàn Shopee/TikTok/COD, 3-Way Match & Ngân sách phòng ban',
      'Triển khai chuẩn 14 ngày & Đào tạo theo vai trò',
    ],
  },
  {
    id: 'enterprise' as PlanId,
    name: 'NEXO Enterprise',
    badge: 'Dedicated · On-Premise',
    tagline: 'Dành cho chuỗi lớn, kho 3PL đa chủ hàng, nhà máy MRP II & tập đoàn đa pháp nhân.',
    monthlyPriceVnd: 11_900_000,
    annualMonthlyPriceVnd: 9_500_000,
    userRange: 'Không giới hạn chi nhánh · Hạ tầng riêng',
    highlighted: false,
    cta: 'Tư vấn Kiến trúc Enterprise',
    features: [
      'Toàn bộ NEXO Growth + Trọn bộ 6 phân hệ Tier-1 ERP Pro',
      'Kho 3PL Đa chủ hàng + Tự động xuất cước lưu kho cuối tháng',
      'No-Code Workflow Studio, Custom Fields & Open REST API / Webhooks',
      'Sản xuất MRP II, Màn hình Xưởng OEE & Hợp đồng Định kỳ MRR',
      'Cụm Dedicated Private Cloud hoặc On-Premise · SLA 99,95%',
      'Kỹ sư giải pháp & Kế toán triển khai đồng hành riêng',
    ],
  },
];

const CASE_STUDIES_VI = [
  {
    company: 'Chuỗi F&B & Cà phê Phố Mới (14 cơ sở)',
    metric: '-82% sai lệch nguyên liệu',
    quote:
      'Từ ngày chuyển sang NEXO với Đa trạm KDS, khóa món 86’d đồng bộ và Chốt ca Mù, giờ cao điểm không còn rối đơn và thất thoát quầy gần như về 0.',
    author: 'Giám đốc Vận hành · TP.HCM',
  },
  {
    company: 'TNHH Phân phối FMCG & Kho 3PL Nam Việt',
    metric: 'Chốt sổ tháng trong 1 buổi',
    quote:
      'Kho 3PL tách biệt tồn từng chủ hàng, nhặt Wave FEFO bằng mã vạch và 3-Way Match hóa đơn giúp kế toán tiết kiệm 4 ngày ghép Excel mỗi cuối tháng.',
    author: 'Kế toán trưởng · Bình Dương',
  },
  {
    company: 'Hệ thống Bán lẻ Thời trang & Phụ kiện V-Line',
    metric: '+28% đơn giữ chân tại quầy',
    quote:
      'Nhờ Endless Aisle nhìn tồn Size/Màu toàn chuỗi và tự đối soát Shopee/TikTok về chung P&L, chủ chuỗi thấy rõ lãi ròng từng cửa hàng ngay trong ngày.',
    author: 'Nhà sáng lập · Hà Nội',
  },
];

const FAQ_ITEMS_VI = [
  {
    q: 'NEXO có nhiều phân hệ Tier-1 như vậy thì nhân viên mới có bị rối không?',
    a: 'Không. NEXO ẩn/hiện phân hệ theo đúng vai trò công việc (Thu ngân, Thủ kho, Sales DMS, Kế toán, Quản lý). Mỗi nhân viên chỉ nhìn thấy đúng màn hình việc hằng ngày của mình và làm quen trong 30 phút.',
  },
  {
    q: 'Thời gian chuyển đổi từ Excel hoặc phần mềm bán hàng cũ sang NEXO mất bao lâu?',
    a: 'Với cửa hàng và đội ngũ dưới 20 nhân sự, bạn có thể chạy thật trong 3–5 ngày. Với chuỗi đa chi nhánh, đại lý DMS hoặc kho 3PL, lộ trình chuẩn 14 ngày của NEXO bao gồm nạp dữ liệu đầu kỳ, đối chiếu sổ cái và đào tạo trực tiếp.',
  },
  {
    q: 'Mạng chập chờn tại cửa hàng hoặc đi thị trường thì NEXO có dùng được không?',
    a: 'Có. NEXO hỗ trợ cài đặt PWA ngoại tuyến (Offline-First) cho quầy POS và tuyến DMS; đơn hàng lưu tạm an toàn trên thiết bị và tự động đồng bộ lên máy chủ nexoerp.asia ngay khi có kết nối.',
  },
  {
    q: 'Doanh nghiệp lớn có thể chạy NEXO trên máy chủ riêng và nối API với hệ thống khác không?',
    a: 'Hoàn toàn được. Gói NEXO Enterprise hỗ trợ Dedicated Private Cloud hoặc On-Premise tại trung tâm dữ liệu của doanh nghiệp, đi kèm Open REST API Keys và Webhooks thời gian thực.',
  },
];

export const KovaProductLandingPage: React.FC<KovaProductLandingPageProps> = ({
  isAuthenticated,
  lang,
  theme,
  onChangeLang,
  onToggleTheme,
  onOpenLogin,
  onOpenWiki,
  onOpenLegal,
  onBackToApp,
}) => {
  const [internalLang, setInternalLang] = useState<Language>(() => {
    if (lang) return lang;
    try {
      const saved = window.localStorage.getItem('kova_lang');
      return saved === 'en' ? 'en' : 'vi';
    } catch {
      return 'vi';
    }
  });
  const [internalTheme, setInternalTheme] = useState<ThemeMode>(() => {
    if (theme) return theme;
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    return 'light';
  });
  const activeTheme: ThemeMode = theme ?? internalTheme;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', activeTheme === 'dark');
  }, [activeTheme]);

  const handleToggleLandingTheme = () => {
    const next: ThemeMode = activeTheme === 'dark' ? 'light' : 'dark';
    setInternalTheme(next);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark');
    }
    onToggleTheme?.();
  };

  const activeLang: Language = lang ?? internalLang;
  const isEn = activeLang === 'en';
  const formatPrice = (amount: number) => formatLandingVnd(amount, activeLang);

  const handleSwitchLang = (next: Language) => {
    setInternalLang(next);
    try {
      window.localStorage.setItem('kova_lang', next);
    } catch {
      // ignore
    }
    onChangeLang?.(next);
  };

  const [activeSuite, setActiveSuite] = useState<PreviewSuiteKey>('erpEnterprise');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [teamSize, setTeamSize] = useState<number>(25);
  const [openFaqIndex, setOpenFaqIndex] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeMobileNav, setActiveMobileNav] = useState<'home' | 'features' | 'trial' | 'pricing'>('home');

  // Hero 1-Tap Email Trial
  const [heroEmail, setHeroEmail] = useState('');
  const [heroSubmitting, setHeroSubmitting] = useState(false);
  const [heroError, setHeroError] = useState('');

  // Bottom Trial Studio
  const [email, setEmail] = useState('');
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('growth');
  const [selectedDeployment, setSelectedDeployment] = useState<'saas' | 'tailored'>('saas');
  const [needs, setNeeds] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [provisioningInfo, setProvisioningInfo] = useState<TrialSandboxProvisioningInfo | null>(null);

  const pricingTiers = isEn ? PRICING_TIERS_EN : PRICING_TIERS_VI;
  const caseStudies = isEn ? CASE_STUDIES_EN : CASE_STUDIES_VI;
  const faqItems = isEn ? FAQ_ITEMS_EN : FAQ_ITEMS_VI;

  const activePillar = useMemo(
    () => PILLAR_ITEMS.find((p) => p.id === activeSuite) ?? PILLAR_ITEMS[0],
    [activeSuite]
  );

  const estimator = useMemo(() => {
    const recommendedPlan: PlanId =
      teamSize <= 10 ? 'starter' : teamSize <= 35 ? 'growth' : 'enterprise';
    const tier = pricingTiers.find((t) => t.id === recommendedPlan) ?? pricingTiers[1];
    const monthlyTotal =
      billingCycle === 'annual' ? tier.annualMonthlyPriceVnd : tier.monthlyPriceVnd;
    const perUser = Math.round(monthlyTotal / Math.max(1, teamSize));
    const stitchedCost = Math.max(3_200_000, teamSize * 240_000);
    const savings = Math.max(1_100_000, stitchedCost - monthlyTotal);
    return { recommendedPlan, tierName: tier.name, monthlyTotal, perUser, savings };
  }, [teamSize, billingCycle, pricingTiers]);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectPlan = (planId: PlanId, deployment?: 'saas' | 'tailored') => {
    setSelectedPlan(planId);
    if (deployment) setSelectedDeployment(deployment);
    scrollToSection('dang-ky');
  };

  const handleHeroOneTapTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    setHeroError('');
    const trimmed = heroEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setHeroError(
        isEn ? 'Please enter a valid work email.' : 'Vui lòng nhập địa chỉ email hợp lệ.'
      );
      return;
    }
    setHeroSubmitting(true);
    try {
      const res = await fetch('/api/public/trial-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmed,
          planId: selectedPlan,
          billingCycle,
          teamSize,
          deploymentModel: selectedDeployment,
          sourceLang: activeLang,
          sourceChannel: 'hero_1tap',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setHeroError(data.error || (isEn ? 'Could not activate trial.' : 'Không thể kích hoạt lúc này.'));
        return;
      }
      const code = data.request?.code || 'NX-TRIAL-1001';
      setEmail(trimmed);
      setHeroEmail('');
      setProvisioningInfo({
        code,
        email: trimmed,
        planId: selectedPlan,
        deploymentModel: selectedDeployment,
        alreadyRegistered: Boolean(data.alreadyRegistered),
      });
    } catch {
      setHeroError(isEn ? 'Connection interrupted.' : 'Kết nối máy chủ bị gián đoạn.');
    } finally {
      setHeroSubmitting(false);
    }
  };

  const handleSubmitTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setSubmitError(
        isEn ? 'Please enter a valid work email.' : 'Vui lòng nhập email doanh nghiệp hợp lệ.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/trial-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          fullName: fullName.trim(),
          phone: phone.trim(),
          companyName: companyName.trim(),
          teamSize,
          planId: selectedPlan,
          billingCycle,
          deploymentModel: selectedDeployment,
          needs: needs.trim(),
          sourceLang: activeLang,
          sourceChannel: showOptionalDetails ? 'landing_1tap_plus' : 'landing_1tap',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || (isEn ? 'Could not submit request.' : 'Không thể gửi đăng ký.'));
        return;
      }
      setProvisioningInfo({
        code: data.request?.code || 'NX-TRIAL-1001',
        email: trimmedEmail,
        planId: selectedPlan,
        deploymentModel: selectedDeployment,
        alreadyRegistered: Boolean(data.alreadyRegistered),
      });
    } catch {
      setSubmitError(isEn ? 'Network error. Please retry.' : 'Lỗi kết nối máy chủ.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      id="top"
      className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased selection:bg-blue-600 selection:text-white"
    >
      {/* STICKY ADAPTIVE LIGHT / DARK GLASS HEADER */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-[#060B14]/92 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800/80 text-slate-900 dark:text-white transition-colors">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('top');
            }}
            className="shrink-0"
          >
            <NexoBrandMark size="md" tone="auto" />
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-semibold text-slate-600 dark:text-slate-300">
            {[
              ['crm-dms', isEn ? 'Auto CRM & DMS' : 'CRM & DMS Tự động'],
              ['tier1-erp', isEn ? 'Tier-1 & Frontier AI' : 'Tier-1 & Frontier AI'],
              ['he-sinh-thai', isEn ? '7 Pillars' : '7 Trụ cột'],
              ['kien-truc-nganh', isEn ? 'Industries' : 'Ngành hàng'],
              ['bang-gia', isEn ? 'Pricing' : 'Bảng giá'],
              ['hoi-dap', isEn ? 'FAQ' : 'Hỏi đáp'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollToSection(id)}
                className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-white transition-colors cursor-pointer"
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {/* Light / Dark Mode Switcher */}
            <button
              type="button"
              onClick={handleToggleLandingTheme}
              title={activeTheme === 'dark' ? (isEn ? 'Switch to Light Mode' : 'Chuyển chế độ Sáng') : (isEn ? 'Switch to Dark Mode' : 'Chuyển chế độ Tối')}
              aria-label={activeTheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 hover:bg-slate-200/80 dark:hover:bg-slate-800 text-slate-700 dark:text-amber-300 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
            >
              {activeTheme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
              <span className="hidden xl:inline text-[11px] text-slate-700 dark:text-slate-200">
                {activeTheme === 'dark' ? (isEn ? 'Light' : 'Sáng') : (isEn ? 'Dark' : 'Tối')}
              </span>
            </button>

            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
              {(['vi', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleSwitchLang(code)}
                  className={`px-2 py-1 rounded-md font-bold uppercase cursor-pointer transition-colors ${
                    activeLang === code
                      ? 'bg-slate-900 dark:bg-slate-700 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={isAuthenticated && onBackToApp ? onBackToApp : onOpenLogin}
              className="hidden sm:inline-flex h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-500 text-xs font-semibold text-slate-800 dark:text-slate-200 items-center cursor-pointer transition-colors"
            >
              {isAuthenticated
                ? isEn
                  ? 'Open Workspace'
                  : 'Vào hệ thống'
                : isEn
                ? 'Sign In'
                : 'Đăng nhập'}
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('dang-ky')}
              className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <span>{isEn ? 'Free 14-Day Trial' : 'Dùng thử 14 ngày'}</span>
              <ArrowRight className="w-3.5 h-3.5 hidden sm:inline" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={isEn ? 'Open navigation menu' : 'Mở menu điều hướng'}
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 active:scale-95 transition-transform cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 top-16 z-50 flex flex-col">
            <div
              className="fixed inset-0 top-16 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={isEn ? 'Mobile navigation menu' : 'Menu điều hướng di động'}
              className="relative z-10 max-h-[calc(100dvh-4rem)] flex flex-col bg-white dark:bg-[#060B14] border-b border-slate-200 dark:border-slate-800 rounded-b-3xl shadow-2xl overflow-hidden pb-safe"
            >
              <nav className="flex-1 overflow-y-auto px-4 py-3 divide-y divide-slate-100 dark:divide-slate-800/80">
                {[
                  {
                    id: 'crm-dms',
                    label: isEn ? 'Automated CRM & DMS' : 'CRM & DMS Tự động',
                    desc: isEn ? 'Omnichannel leads, field sales & check-in' : 'Bán hàng đa kênh, tuyến thị trường & chăm sóc',
                  },
                  {
                    id: 'tier1-erp',
                    label: isEn ? 'Tier-1 & Frontier AI' : '6 Chuẩn Tier-1 & Frontier AI',
                    desc: isEn ? '3-Way Match, AI Copilot, Process Mining' : 'Đối chiếu 3 chiều, AI điều hành & kiểm soát',
                  },
                  {
                    id: 'he-sinh-thai',
                    label: isEn ? '7 Pillars of NEXO' : '7 Trụ cột NEXO',
                    desc: isEn ? 'POS, WMS, Finance, HRM & Chain Ops' : 'POS, Kho WMS, Kế toán, Nhân sự & Chuỗi',
                  },
                  {
                    id: 'kien-truc-nganh',
                    label: isEn ? 'Industry Blueprints' : 'Bản thiết kế Ngành',
                    desc: isEn ? 'Retail, F&B, FMCG distribution & 3PL' : 'Bán lẻ, F&B, Phân phối FMCG & Kho 3PL',
                  },
                  {
                    id: 'bang-gia',
                    label: isEn ? 'Pricing & ROI Calculator' : 'Bảng giá & Ước tính ROI',
                    desc: isEn ? 'Transparent plans by team size' : 'Gói triển khai theo quy mô đội ngũ',
                  },
                  {
                    id: 'hoi-dap',
                    label: isEn ? 'FAQ' : 'Hỏi đáp triển khai',
                    desc: isEn ? 'Onboarding timeline, offline PWA & API' : 'Lộ trình 14 ngày, POS ngoại tuyến & API',
                  },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollToSection(item.id)}
                    className="w-full min-h-[54px] flex items-center justify-between gap-3 py-2.5 text-left active:bg-slate-50 dark:active:bg-slate-900 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.label}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" />
                  </button>
                ))}

                {onOpenWiki && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenWiki();
                    }}
                    className="w-full min-h-[54px] flex items-center justify-between gap-3 py-2.5 text-left active:bg-slate-50 dark:active:bg-slate-900 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-indigo-700 dark:text-indigo-300 truncate">
                        {isEn ? 'NEXO Wiki & User Guide' : 'Wiki HDSD & Tài liệu'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {isEn ? 'Step-by-step operations manual' : 'Hướng dẫn chi tiết theo từng phân hệ'}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 text-indigo-500" />
                  </button>
                )}
              </nav>

              {/* Sticky Bottom Actions inside Landing Mobile Menu */}
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 space-y-2.5 shrink-0">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      if (isAuthenticated && onBackToApp) onBackToApp();
                      else onOpenLogin();
                    }}
                    className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    {isAuthenticated
                      ? isEn
                        ? 'Open Workspace'
                        : 'Vào hệ thống'
                      : isEn
                        ? 'Sign In'
                        : 'Đăng nhập'}
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('dang-ky')}
                    className="min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-500 px-3 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>{isEn ? 'Free 14-Day Trial' : 'Dùng thử 14 ngày'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>
      <ScrollProgressRail />

      <main>
        {/* SECTION 1: FLAGSHIP ADAPTIVE HERO (LIGHT & DARK MODE) */}
        <section className="relative bg-gradient-to-b from-slate-50 via-white to-slate-100/70 dark:from-[#060B14] dark:via-[#060B14] dark:to-[#060B14] text-slate-950 dark:text-white overflow-hidden border-b border-slate-200 dark:border-slate-800/80 transition-colors">
          {/* Subtle Architectural Grid + Restrained Ambient Glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.45] dark:opacity-[0.16] [background-image:linear-gradient(to_right,#cbd5e1_1px,transparent_1px),linear-gradient(to_bottom,#cbd5e1_1px,transparent_1px)] dark:[background-image:linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] [background-size:72px_72px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-40 right-0 w-[620px] h-[420px] rounded-full bg-blue-500/12 dark:bg-blue-600/18 blur-[120px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 w-[460px] h-[320px] rounded-full bg-emerald-500/10 blur-[120px]"
          />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-20 lg:pt-20 lg:pb-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left 6 cols: Editorial Positioning + 1-Tap Trial Bar */}
              <div className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 text-xs font-mono-num font-bold uppercase tracking-[0.16em] text-indigo-600 dark:text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                  <span>NEXO CRM · DMS · ERP FRONTIER · NEXOERP.ASIA</span>
                </div>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight text-slate-950 dark:text-white leading-[1.06] [text-wrap:balance]">
                  {isEn
                    ? 'Automated CRM, Field DMS, Chain POS & Enterprise ERP on one operating core.'
                    : 'CRM Đa kênh Tự động, DMS Thị trường, POS Chuỗi & ERP Hợp nhất.'}
                </h1>

                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  {isEn
                    ? 'Capture Zalo/FB/IG leads with automated follow-up playbooks, run Mon–Sat GPS field DMS & B2B portals, plus Retail/F&B POS Pro, 3PL WMS, TT200 Finance & NEXO Frontier AI 2026+.'
                    : 'Tự động hóa tìm kiếm & chăm sóc khách đa kênh (Zalo/FB/IG), tuyến DMS GPS T2–T7 & đặt sỉ B2B, kết nối liền mạch POS Chuỗi, Kho 3PL FEFO, Kế toán TT200 & 7 hệ thống Frontier AI 2026+.'}
                </p>

                {/* 1-Tap Instant Sandbox Email Form */}
                <form
                  onSubmit={handleHeroOneTapTrial}
                  className="max-w-lg space-y-2.5 pt-1"
                >
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        required
                        value={heroEmail}
                        onChange={(e) => setHeroEmail(e.target.value)}
                        placeholder={
                          isEn
                            ? 'Enter your work email for 14-day sandbox...'
                            : 'Nhập email công việc để dựng bản dùng thử 14 ngày...'
                        }
                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 shadow-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={heroSubmitting}
                      className="h-12 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors shadow-lg shadow-blue-600/20"
                    >
                      {heroSubmitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <span>{isEn ? 'Launch Free Trial' : 'Mở bản dùng thử'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                  {heroError && <div className="text-xs text-rose-500 dark:text-rose-400 font-medium">{heroError}</div>}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      {isEn ? 'No credit card required' : 'Không cần thẻ tín dụng'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      {isEn ? 'Pre-loaded sample data' : 'Kèm bộ dữ liệu mẫu thực tế'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      {isEn ? 'Cloud or Private Server' : 'Cloud hoặc Server riêng'}
                    </span>
                  </div>
                </form>
              </div>

              {/* Right 6 cols: Bespoke Flagship Hero Product Visual */}
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                className="lg:col-span-6"
              >
                <div className="rounded-2xl border border-slate-800 bg-[#0B1220] p-2 shadow-2xl shadow-slate-900/25 dark:shadow-black/60 transition-transform duration-500 hover:-translate-y-1">
                  <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800/90 text-[11px] font-mono-num text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                      <span className="ml-2 text-slate-300 font-semibold">nexoerp.asia · Executive Command</span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      LIVE SYNC
                    </span>
                  </div>
                  <div className="overflow-hidden rounded-xl mt-2 bg-[#060B14]">
                    <img
                      src={flagshipHeroImg}
                      decoding="async"
                      fetchPriority="high"
                      alt={
                        isEn
                          ? 'NEXO Enterprise Suite Executive Command Center'
                          : 'Trung tâm Điều hành Doanh nghiệp NEXO Enterprise Suite'
                      }
                      className="w-full h-auto object-cover block"
                    />
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Crisp Architectural Proof Bar */}
            <div className="mt-14 pt-10 border-t border-slate-200 dark:border-slate-800/90 grid grid-cols-2 lg:grid-cols-4 gap-8">
              {(isEn
                ? [
                    ['Auto CRM & DMS', 'Zalo/FB/IG capture, voice-to-order, automated playbooks & GPS routes'],
                    ['44+ Modules', '7 core pillars + 6 Tier-1 ERP controls + 7 Frontier 2026+ AI systems'],
                    ['14 Days', 'Structured data migration, ledger verification & role-based rollout'],
                    ['99.95% SLA', 'Multi-region APAC cloud, dedicated clusters or full on-premise'],
                  ]
                : [
                    ['CRM & DMS Tự động', 'Gom khách Zalo/FB/IG, giọng nói tạo đơn, kịch bản chăm sóc & tuyến GPS'],
                    ['44+ Phân hệ', '7 trụ cột lõi + 6 chuẩn Tier-1 ERP + 7 hệ thống Frontier AI 2026+'],
                    ['14 Ngày', 'Lộ trình nạp dữ liệu đầu kỳ, kiểm chứng sổ cái & đào tạo theo vai trò'],
                    ['99,95% SLA', 'Hạ tầng Cloud Châu Á, Cụm máy chủ riêng hoặc On-Premise nội bộ'],
                  ]
              ).map(([metric, desc]) => (
                <div key={metric} className="space-y-1.5">
                  <div className="font-display font-mono-num tabular-nums text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white">
                    {metric}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* TRUST & STANDARDS STRIP */}
        <LandingTrustStrip lang={activeLang} />

        {/* SECTION 1.5: LAZY-LOADED AUTOMATED OMNI-CHANNEL CRM & FIELD DMS SPOTLIGHT */}
        <LazyMountSection id="crm-dms" tone="light" minHeight={480}>
          <section className="py-16 lg:py-24 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="max-w-3xl space-y-2.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>
                      {isEn
                        ? 'AUTOMATED OMNI-CHANNEL CRM & FIELD DMS'
                        : 'CRM ĐA KÊNH TỰ ĐỘNG & DMS THỊ TRƯỜNG'}
                    </span>
                  </div>
                  <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                    {isEn
                      ? 'Close more deals automatically from social inbox to field distribution.'
                      : 'Tự động tìm khách, bám đuổi kịch bản, đi tuyến GPS và chốt đơn không rơi rớt.'}
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                    {isEn
                      ? 'Every sales rep, field distributor, and B2B dealer works on one live pipeline connected directly to inventory, VietQR billing, and accounting.'
                      : 'Toàn bộ đội Sales đa kênh, nhân viên thị trường DMS và đại lý B2B vận hành chung một phễu dữ liệu sống — tự động đồng bộ tồn kho, gạch nợ VietQR và tính hoa hồng thực thu.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSuite('dms');
                    scrollToSection('he-sinh-thai');
                  }}
                  className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-2 cursor-pointer shrink-0 self-start lg:self-end transition-colors"
                >
                  <span>{isEn ? 'Preview Live DMS & CRM' : 'Xem mô phỏng CRM & DMS'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {(isEn
                  ? [
                      {
                        icon: Mic,
                        tag: 'AUTOMATED CRM',
                        title: 'Omni-Channel Capture, Voice-to-Order & Playbooks',
                        desc: 'Collect leads from Zalo, Facebook, Instagram & card scans; dictate orders by voice; trigger timed follow-up & upsell sequences automatically.',
                        bullets: [
                          'Auto-lead scoring & SLA overdue alerts',
                          'AI voice reminder & quick order dictation',
                          'Automated follow-up & upsell script builder',
                        ],
                      },
                      {
                        icon: MapPin,
                        tag: 'AUTOMATED FIELD DMS',
                        title: 'Mon–Sat GPS Routes, Shelf Audit & B2B 24/7 Portal',
                        desc: 'Track field sales check-ins with GPS photos, audit shelf display compliance, and let wholesale dealers self-order 24/7 with tiered pricing.',
                        bullets: [
                          'GPS store check-in & shelf photo audit',
                          'Automatic credit-limit lock & overdue alert',
                          'Auto tiered Rebates & paid-revenue commission',
                        ],
                      },
                      {
                        icon: QrCode,
                        tag: 'INSTANT CHECKOUT & PORTALS',
                        title: 'Dynamic VietQR, NFC e-Cards & Online Approvals',
                        desc: 'Generate per-order VietQR codes that auto-reconcile payments, share digital NFC business cards, online quotes, e-contracts & CSAT surveys.',
                        bullets: [
                          'Dynamic VietQR & international payment links',
                          'Online quote & e-contract SHA-256 signing',
                          '10 branded self-service portals for clients',
                        ],
                      },
                    ]
                  : [
                      {
                        icon: Mic,
                        tag: 'CRM TỰ ĐỘNG ĐA KÊNH',
                        title: 'Gom khách Zalo/FB/IG, Đọc giọng nói & Kịch bản Bám đuổi',
                        desc: 'Thu thập khách hàng từ đa kênh mạng xã hội, quét danh thiếp/SĐT tức thì, ra lệnh giọng nói tạo đơn và tự động chạy chuỗi chăm sóc Upsell theo lịch.',
                        bullets: [
                          'Chấm điểm khách nóng (Lead Scoring) & cảnh báo trễ SLA',
                          'Đọc giọng nói tạo đơn & nhắc lịch hẹn tự động',
                          'Chuỗi kịch bản chăm sóc & upsell bám đuổi tự động',
                        ],
                      },
                      {
                        icon: MapPin,
                        tag: 'DMS THỊ TRƯỜNG TỰ ĐỘNG',
                        title: 'Tuyến GPS T2–T7, Ảnh Trưng bày & Cổng Đại lý Sỉ 24/7',
                        desc: 'Giám sát nhân viên thị trường check-in GPS, chụp ảnh trưng bày kệ hàng theo điểm bán và mở cổng đặt sỉ B2B riêng cho đại lý đặt hàng mọi lúc.',
                        bullets: [
                          'Lộ trình tuyến T2–T7, check-in GPS & chụp ảnh kệ hàng',
                          'Khóa hạn mức công nợ tự động khi đại lý vượt trần',
                          'Tự tính chiết khấu Rebate bậc thang & hoa hồng thực thu',
                        ],
                      },
                      {
                        icon: QrCode,
                        tag: 'CHỐT ĐƠN & THANH TOÁN TỰ ĐỘNG',
                        title: 'VietQR Động Gạch nợ, Danh thiếp NFC & Ký duyệt Online',
                        desc: 'Tự sinh mã chuyển khoản VietQR theo từng đơn hàng, chia sẻ danh thiếp điện tử NFC, gửi báo giá/hợp đồng ký trực tuyến và khảo sát CSAT tự động.',
                        bullets: [
                          'Mã VietQR động từng đơn & khớp tiền về tự động',
                          'Báo giá, hợp đồng điện tử ký online chuẩn SHA-256',
                          '10 cổng khách hàng tự phục vụ mang thương hiệu riêng',
                        ],
                      },
                    ]
                ).map((card, idx) => {
                  const Icon = card.icon;
                  return (
                    <RevealBlock key={card.tag} delay={idx * 0.08} className="flex">
                      <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-6 flex flex-col justify-between space-y-5 transition-transform duration-300 hover:-translate-y-1">
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-num text-[11px] font-bold tracking-wider text-indigo-600 dark:text-emerald-400">
                              {card.tag}
                            </span>
                            <span className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/70 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                              <Icon className="w-4 h-4" />
                            </span>
                          </div>
                          <div className="space-y-2">
                            <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                              {card.title}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                              {card.desc}
                            </p>
                          </div>
                          <ul className="space-y-2 pt-1">
                            {card.bullets.map((b) => (
                              <li key={b} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </RevealBlock>
                  );
                })}
              </div>
            </div>
          </section>
        </LazyMountSection>

        {/* SECTION 2: LAZY-LOADED 6 TIER-1 ENTERPRISE + 7 FRONTIER 2026+ + 10 PORTALS */}
        <LazyMountSection id="tier1-erp" tone="dark" minHeight={680}>
          <LazyNexoTier1ShowcaseSection
            lang={activeLang}
            onStartTrial={() => scrollToSection('dang-ky')}
          />
        </LazyMountSection>

        {/* SECTION 3: LAZY-LOADED INTERACTIVE 7-PILLAR LIVE WORKSPACE EXPLORER */}
        <LazyMountSection id="he-sinh-thai" tone="light" minHeight={560}>
          <section className="py-16 lg:py-24 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <RevealBlock className="max-w-3xl space-y-2.5">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                  <Layers className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Interactive 7-Pillar Platform Preview' : 'Khám phá Trực quan 7 Trụ cột NEXO'}</span>
                </div>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                  {isEn
                    ? 'Inspect real live-modeled NEXO workspaces before you sign up.'
                    : 'Xem trước giao diện điều hành thực tế từng phân hệ trước khi bắt đầu.'}
                </h2>
              </RevealBlock>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left 4 cols: Crisp Pillar Selector Rail */}
                <div className="lg:col-span-4 space-y-2">
                  {PILLAR_ITEMS.map((pillar) => {
                    const active = pillar.id === activeSuite;
                    return (
                      <button
                        key={pillar.id}
                        type="button"
                        onClick={() => setActiveSuite(pillar.id)}
                        className={`w-full text-left rounded-xl border p-3.5 transition-all duration-200 cursor-pointer ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-indigo-500 dark:bg-indigo-600 shadow-md'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:translate-x-0.5'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold">
                            {isEn ? pillar.labelEn : pillar.labelVi}
                          </span>
                          <span
                            className={`font-mono-num text-[11px] font-bold ${
                              active ? 'text-emerald-400 dark:text-indigo-200' : 'text-slate-400'
                            }`}
                          >
                            {pillar.code}
                          </span>
                        </div>
                        {active && (
                          <p className="mt-1.5 text-xs text-slate-300 dark:text-indigo-100 leading-relaxed">
                            {isEn ? pillar.summaryEn : pillar.summaryVi}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Right 8 cols: Framed Live Preview with smooth crossfade */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-2 sm:p-3 shadow-xl">
                    <div className="flex items-center justify-between px-3 py-2 text-[11px] font-mono-num text-slate-400 border-b border-slate-800 mb-2">
                      <span>
                        nexoerp.asia / {isEn ? activePillar.labelEn : activePillar.labelVi}
                      </span>
                      <span className="text-emerald-400 font-bold">INTERACTIVE PREVIEW</span>
                    </div>
                    <motion.div
                      key={activeSuite}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className="rounded-xl overflow-hidden bg-white dark:bg-slate-900"
                    >
                      <LazyKovaSuiteLivePreview suite={activeSuite} lang={activeLang} />
                    </motion.div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(isEn ? activePillar.highlightsEn : activePillar.highlightsVi).map((h) => (
                      <div
                        key={h}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{h}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </LazyMountSection>

        {/* SECTION 4: LAZY-LOADED INDUSTRY BLUEPRINTS, NEXO COMMAND CENTER, 14-DAY ROLLOUT & INFRASTRUCTURE */}
        <LazyMountSection id="kien-truc-nganh" tone="light" minHeight={640}>
          <LazyLandingGrowthUpgradeSections
            lang={activeLang}
            onSelectPlanAndScroll={handleSelectPlan}
            onTrialProvisioned={(info) => setProvisioningInfo(info)}
          />
        </LazyMountSection>

        {/* SECTION 5: LAZY-REVEALED EXECUTIVE ROI ESTIMATOR & PRICING STUDIO */}
        <LazyMountSection id="bang-gia" tone="light" minHeight={580}>
          <section className="py-16 lg:py-24 bg-slate-50/80 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="max-w-2xl space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                    {isEn ? 'Transparent All-Inclusive Pricing' : 'Bảng giá Minh bạch · Không phí ẩn'}
                  </div>
                  <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                    {isEn
                      ? 'Replace 5 disconnected subscriptions with one predictable NEXO plan.'
                      : 'Thay thế 5 phần mềm rời rạc bằng một gói NEXO trọn gói rõ ràng.'}
                  </h2>
                </div>

                <div className="inline-flex p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs self-start lg:self-end">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-4 py-2 rounded-lg font-bold cursor-pointer transition-colors ${
                      billingCycle === 'monthly'
                        ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {isEn ? 'Monthly' : 'Thanh toán Tháng'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('annual')}
                    className={`px-4 py-2 rounded-lg font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                      billingCycle === 'annual'
                        ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span>{isEn ? 'Annual' : 'Thanh toán Năm'}</span>
                    <span className="text-emerald-400 font-mono-num">-20%</span>
                  </button>
                </div>
              </div>

              {/* Interactive Team-Size ROI Strip */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-6 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                      <Users className="w-4 h-4 text-indigo-600" />
                      {isEn ? 'Your team size' : 'Quy mô nhân sự sử dụng hệ thống'}
                    </span>
                    <span className="font-mono-num text-indigo-600 dark:text-indigo-400 text-sm">
                      {teamSize} {isEn ? 'users' : 'người dùng'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    step={5}
                    value={teamSize}
                    onChange={(e) => setTeamSize(Number(e.target.value))}
                    aria-label="Team size"
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                  <div className="flex justify-between font-mono-num text-[11px] text-slate-400">
                    <span>5</span>
                    <span>25</span>
                    <span>50</span>
                    <span>100+</span>
                  </div>
                </div>

                <div className="lg:col-span-6 grid grid-cols-3 gap-3 lg:border-l lg:border-slate-200 dark:lg:border-slate-800 lg:pl-6 text-xs">
                  <div>
                    <div className="text-slate-500">{isEn ? 'Recommended' : 'Gói tối ưu'}</div>
                    <div className="font-display font-extrabold text-slate-900 dark:text-white text-sm sm:text-base mt-0.5">
                      {estimator.tierName}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">{isEn ? 'Cost / user' : 'Bình quân / người'}</div>
                    <div className="font-display font-mono-num font-extrabold text-indigo-600 dark:text-indigo-400 text-sm sm:text-base mt-0.5">
                      {formatPrice(estimator.perUser)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">{isEn ? 'Est. savings/mo' : 'Tiết kiệm / tháng'}</div>
                    <div className="font-display font-mono-num font-extrabold text-emerald-600 dark:text-emerald-400 text-sm sm:text-base mt-0.5">
                      ~{formatPrice(estimator.savings)}
                    </div>
                  </div>
                </div>
              </div>

              {/* 3 Editorial Pricing Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                {pricingTiers.map((tier, idx) => {
                  const price =
                    billingCycle === 'annual' ? tier.annualMonthlyPriceVnd : tier.monthlyPriceVnd;
                  const isDark = tier.highlighted;
                  return (
                    <RevealBlock key={tier.id} delay={idx * 0.08} className="flex">
                      <div
                        className={`w-full rounded-2xl border p-6 sm:p-7 flex flex-col justify-between space-y-6 transition-transform duration-300 hover:-translate-y-1 ${
                          isDark
                            ? 'border-slate-900 bg-[#060B14] text-white shadow-2xl'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        }`}
                      >
                        <div className="space-y-5">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display text-xl font-extrabold">{tier.name}</h3>
                            <span
                              className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                                isDark
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {'badge' in tier
                                ? tier.badge
                                : tier.highlighted
                                ? 'Most Popular'
                                : tier.id === 'enterprise'
                                ? 'Dedicated'
                                : 'Core Cloud'}
                            </span>
                          </div>

                          <p className={`text-xs sm:text-sm leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600 dark:text-slate-400'}`}>
                            {tier.tagline}
                          </p>

                          <div className="pt-2 border-t border-slate-200/20">
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-display font-mono-num tabular-nums text-3xl sm:text-4xl font-extrabold">
                                {formatPrice(price)}
                              </span>
                              <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                /{isEn ? 'month' : 'tháng'}
                              </span>
                            </div>
                            <div className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              {'userRange' in tier ? tier.userRange : `${tier.userLimit} · ${tier.branchLimit}`}
                            </div>
                          </div>

                          <ul className="space-y-2.5 pt-1">
                            {tier.features.map((feat) => (
                              <li key={feat} className="flex items-start gap-2.5 text-xs sm:text-sm">
                                <Check
                                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                                    isDark ? 'text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'
                                  }`}
                                />
                                <span className={isDark ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300'}>
                                  {feat}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleSelectPlan(
                              tier.id as PlanId,
                              tier.id === 'enterprise' ? 'tailored' : 'saas'
                            )
                          }
                          className={`w-full h-11 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                            isDark
                              ? 'bg-blue-600 hover:bg-blue-500 text-white'
                              : 'bg-slate-900 dark:bg-slate-800 hover:opacity-90 text-white'
                          }`}
                        >
                          <span>{'cta' in tier ? tier.cta : tier.ctaLabel}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </RevealBlock>
                  );
                })}
              </div>
            </div>
          </section>
        </LazyMountSection>

        {/* SECTION 6: LAZY-REVEALED CUSTOMER OUTCOMES & EXECUTIVE FAQ */}
        <LazyMountSection id="hoi-dap" tone="light" minHeight={520}>
          <section className="py-16 lg:py-24 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
              {/* Case Studies */}
              <div className="space-y-6">
                <div className="max-w-2xl space-y-2">
                  <div className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                    {isEn ? 'Proven Operational Impact' : 'Hiệu quả Thực tế từ Doanh nghiệp'}
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    {isEn
                      ? 'Measurable discipline across stores, warehouses, and finance.'
                      : 'Kết quả đo lường rõ ràng từ cửa hàng, kho vận đến kế toán.'}
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {caseStudies.map((cs, idx) => (
                    <RevealBlock key={idx} delay={idx * 0.07} className="flex">
                      <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-6 flex flex-col justify-between space-y-4 transition-transform duration-300 hover:-translate-y-1">
                        <div className="space-y-3">
                          <div className="font-display font-mono-num text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
                            {cs.metric}
                          </div>
                          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            “{'quote' in cs ? cs.quote : cs.summary}”
                          </p>
                        </div>
                        <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 text-xs">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {'company' in cs ? cs.company : cs.segment}
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {'author' in cs ? cs.author : `${cs.person} — ${cs.role}`}
                          </div>
                        </div>
                      </div>
                    </RevealBlock>
                  ))}
                </div>
              </div>

              {/* Concise FAQ */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-4 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                    FAQ
                  </div>
                  <h3 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                    {isEn ? 'Common implementation questions' : 'Câu hỏi thường gặp khi triển khai'}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {isEn
                      ? 'Need an architectural briefing for your IT or finance team? Reach us directly at sales@nexoerp.asia.'
                      : 'Cần tài liệu kiến trúc cho đội IT hoặc Kế toán trưởng? Liên hệ trực tiếp sales@nexoerp.asia.'}
                  </p>
                </div>

                <div className="lg:col-span-8 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
                  {faqItems.map((item, idx) => {
                    const isOpen = openFaqIndex === idx;
                    return (
                      <div key={item.q} className="py-4">
                        <button
                          type="button"
                          onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                          className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                        >
                          <span className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                            {item.q}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                              isOpen ? 'rotate-180 text-indigo-600' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <motion.p
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.22 }}
                            className="mt-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed pr-6"
                          >
                            {item.a}
                          </motion.p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </LazyMountSection>

        {/* SECTION 7: OBSIDIAN CLOSING TRIAL STUDIO */}
        <section id="dang-ky" className="py-16 lg:py-24 bg-[#060B14] text-white">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl border border-slate-800 bg-slate-900/75 p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-mono-num font-bold uppercase tracking-[0.16em] text-emerald-400">
                  <ShieldCheck className="w-4 h-4" />
                  <span>NEXOERP.ASIA · 14-DAY SANDBOX</span>
                </div>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                  {isEn
                    ? 'Launch your NEXO trial workspace in 30 seconds.'
                    : 'Mở không gian dùng thử NEXO đầy đủ dữ liệu mẫu sau 30 giây.'}
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  {isEn
                    ? 'Enter your work email to receive an isolated 14-day workspace with sample POS, 3PL WMS, Field DMS, and Tier-1 ERP modules activated.'
                    : 'Chỉ cần nhập email công việc — hệ thống tự dựng không gian dùng thử 14 ngày kèm đầy đủ dữ liệu mẫu POS, Kho 3PL, DMS và 6 phân hệ Tier-1 ERP.'}
                </p>
              </div>

              <form onSubmit={handleSubmitTrial} className="lg:col-span-6 space-y-3">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedDeployment('saas')}
                    className={`h-9 rounded-lg border font-bold cursor-pointer ${
                      selectedDeployment === 'saas'
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-slate-700 text-slate-400'
                    }`}
                  >
                    NEXO Cloud
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDeployment('tailored')}
                    className={`h-9 rounded-lg border font-bold cursor-pointer ${
                      selectedDeployment === 'tailored'
                        ? 'border-emerald-500 bg-emerald-600/20 text-white'
                        : 'border-slate-700 text-slate-400'
                    }`}
                  >
                    Dedicated / On-Prem
                  </button>
                </div>

                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      isEn ? 'Work email (e.g. ceo@company.com)' : 'Email công việc (VD: ceo@congty.vn)'
                    }
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-700 bg-slate-950 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowOptionalDetails((v) => !v)}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  {showOptionalDetails
                    ? isEn
                      ? '− Hide optional company details'
                      : '− Ẩn thông tin bổ sung'
                    : isEn
                    ? '+ Add company name, phone or custom notes (optional)'
                    : '+ Bổ sung tên công ty, SĐT hoặc yêu cầu riêng (không bắt buộc)'}
                </button>

                {showOptionalDetails && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={isEn ? 'Full name' : 'Họ và tên'}
                      className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
                    />
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={isEn ? 'Phone / Zalo' : 'Số điện thoại / Zalo'}
                      className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-white"
                    />
                    <input
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder={isEn ? 'Company name' : 'Tên doanh nghiệp / chuỗi'}
                      className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-white sm:col-span-2"
                    />
                    <input
                      value={needs}
                      onChange={(e) => setNeeds(e.target.value)}
                      placeholder={
                        isEn ? 'Specific modules or integrations needed' : 'Phân hệ hoặc tích hợp ưu tiên'
                      }
                      className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-white sm:col-span-2"
                    />
                  </div>
                )}

                {submitError && <div className="text-xs text-rose-400">{submitError}</div>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>
                        {isEn
                          ? `Provision ${selectedPlan.toUpperCase()} 14-Day Trial`
                          : `Khởi tạo Bản dùng thử ${selectedPlan.toUpperCase()} 14 ngày`}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* MINIMAL ENTERPRISE FOOTER */}
      <footer className="bg-[#04070E] text-slate-400 border-t border-slate-900 pt-10 pb-24 lg:pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
          <NexoBrandMark size="sm" tone="dark" />

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            {onOpenWiki && (
              <button type="button" onClick={onOpenWiki} className="hover:text-white cursor-pointer">
                {isEn ? 'Docs (Wiki)' : 'Tài liệu (Wiki)'}
              </button>
            )}
            {onOpenLegal && (
              <>
                <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-white cursor-pointer">
                  {isEn ? 'Terms' : 'Điều khoản'}
                </button>
                <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-white cursor-pointer">
                  {isEn ? 'Privacy' : 'Bảo mật'}
                </button>
                <button type="button" onClick={() => onOpenLegal('sla')} className="hover:text-white cursor-pointer">
                  SLA 99.95%
                </button>
              </>
            )}
            <a href="mailto:sales@nexoerp.asia" className="hover:text-white font-mono-num">
              sales@nexoerp.asia
            </a>
            <button
              type="button"
              onClick={() => handleSwitchLang(isEn ? 'vi' : 'en')}
              className="text-blue-400 hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              {isEn ? 'Tiếng Việt' : 'English'}
            </button>
            <span className="text-slate-500">© 2026 NEXO · nexoerp.asia</span>
          </div>
        </div>
      </footer>

      {/* NEXO SIGNATURE FLOATING-ORB MOBILE BOTTOM NAVIGATION BAR */}
      <nav
        aria-label={isEn ? 'Mobile navigation bar' : 'Thanh điều hướng di động NEXO'}
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 shadow-[0_-6px_24px_-6px_rgba(15,23,42,0.12)] dark:shadow-[0_-6px_24px_-6px_rgba(0,0,0,0.45)]"
      >
        <div className="grid grid-cols-5 h-[62px] items-end pb-1.5 px-1">
          <button
            type="button"
            onClick={() => {
              setActiveMobileNav('home');
              setMobileMenuOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`relative flex flex-col items-center justify-end gap-1 h-full pt-2 min-h-[48px] text-[11px] transition-colors active:scale-95 cursor-pointer ${
              activeMobileNav === 'home'
                ? 'text-indigo-700 dark:text-indigo-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400 font-medium'
            }`}
          >
            {activeMobileNav === 'home' && (
              <span className="absolute top-0 w-7 h-[3px] rounded-full bg-indigo-600 dark:bg-indigo-400" />
            )}
            <Home className="w-[21px] h-[21px] stroke-[1.9]" />
            <span className="truncate max-w-[68px] leading-none">
              {isEn ? 'Home' : 'Trang chủ'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveMobileNav('features');
              scrollToSection('he-sinh-thai');
            }}
            className={`relative flex flex-col items-center justify-end gap-1 h-full pt-2 min-h-[48px] text-[11px] transition-colors active:scale-95 cursor-pointer ${
              activeMobileNav === 'features'
                ? 'text-indigo-700 dark:text-indigo-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400 font-medium'
            }`}
          >
            {activeMobileNav === 'features' && (
              <span className="absolute top-0 w-7 h-[3px] rounded-full bg-indigo-600 dark:bg-indigo-400" />
            )}
            <Layers className="w-[21px] h-[21px] stroke-[1.9]" />
            <span className="truncate max-w-[68px] leading-none">
              {isEn ? 'Modules' : 'Phân hệ'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveMobileNav('trial');
              scrollToSection('dang-ky');
            }}
            aria-label={isEn ? 'Free 14-day trial' : 'Dùng thử miễn phí 14 ngày'}
            className="relative flex flex-col items-center justify-end h-full min-h-[48px] active:scale-95 transition-transform cursor-pointer"
          >
            <span className="relative -mt-6 mb-1 flex h-[50px] w-[50px] items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 via-blue-600 to-indigo-700 text-white ring-[3px] ring-white dark:ring-slate-900 shadow-[0_8px_20px_-4px_rgba(79,70,229,0.5)]">
              <Sparkles className="w-[22px] h-[22px] stroke-[2]" />
            </span>
            <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 leading-none truncate max-w-[70px]">
              {isEn ? 'Free Trial' : 'Dùng thử'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveMobileNav('pricing');
              scrollToSection('bang-gia');
            }}
            className={`relative flex flex-col items-center justify-end gap-1 h-full pt-2 min-h-[48px] text-[11px] transition-colors active:scale-95 cursor-pointer ${
              activeMobileNav === 'pricing'
                ? 'text-indigo-700 dark:text-indigo-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400 font-medium'
            }`}
          >
            {activeMobileNav === 'pricing' && (
              <span className="absolute top-0 w-7 h-[3px] rounded-full bg-indigo-600 dark:bg-indigo-400" />
            )}
            <CreditCard className="w-[21px] h-[21px] stroke-[1.9]" />
            <span className="truncate max-w-[68px] leading-none">
              {isEn ? 'Pricing' : 'Bảng giá'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              if (isAuthenticated && onBackToApp) onBackToApp();
              else onOpenLogin();
            }}
            className="relative flex flex-col items-center justify-end gap-1 h-full pt-2 min-h-[48px] text-[11px] font-medium text-slate-500 dark:text-slate-400 active:scale-95 transition-transform cursor-pointer"
          >
            <User className="w-[21px] h-[21px] stroke-[1.9]" />
            <span className="truncate max-w-[68px] leading-none">
              {isAuthenticated
                ? isEn
                  ? 'Workspace'
                  : 'Hệ thống'
                : isEn
                  ? 'Account'
                  : 'Tài khoản'}
            </span>
          </button>
        </div>
      </nav>

      <TrialSandboxProvisioningModal
        info={provisioningInfo}
        lang={activeLang}
        isAuthenticated={isAuthenticated}
        onClose={() => setProvisioningInfo(null)}
        onEnterWorkspace={() => {
          if (isAuthenticated && onBackToApp) {
            onBackToApp();
          } else {
            onOpenLogin();
          }
        }}
      />
    </div>
  );
};

export default KovaProductLandingPage;
