import React, { createContext, useContext, useEffect } from 'react';
import type { Language } from '../types';
import type { ErpSubModuleId } from '../types/erpTypes';
import { translateErpTextToEnglish } from './erpEnDictionary';

export interface ErpLangContextValue {
  lang: Language;
  setLang: (next: Language) => void;
  isEn: boolean;
  tr: (vi: string, en: string) => string;
}

const ErpLangContext = createContext<ErpLangContextValue>({
  lang: 'vi',
  setLang: () => {},
  isEn: false,
  tr: (vi) => vi,
});

export const ErpLangProvider: React.FC<{
  lang: Language;
  onChangeLang: (next: Language) => void;
  children: React.ReactNode;
}> = ({ lang, onChangeLang, children }) => {
  const isEn = lang === 'en';
  const tr = (vi: string, en: string) => (isEn ? en : vi);
  return (
    <ErpLangContext.Provider value={{ lang, setLang: onChangeLang, isEn, tr }}>
      {children}
    </ErpLangContext.Provider>
  );
};

export function useErpLang(): ErpLangContextValue {
  return useContext(ErpLangContext);
}

/**
 * Compact VI / EN segmented toggle designed for ERP Home, Desktop Top Bar, and Mobile Header.
 */
export const ErpLangSwitcher: React.FC<{
  lang: Language;
  onChange: (next: Language) => void;
  compact?: boolean;
}> = ({ lang, onChange, compact = false }) => {
  if (compact) {
    return (
      <button
        type="button"
        onClick={() => onChange(lang === 'vi' ? 'en' : 'vi')}
        title={lang === 'vi' ? 'Switch ERP language to English' : 'Chuyển ngôn ngữ ERP sang Tiếng Việt'}
        aria-label={lang === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
        data-no-translate="true"
        className="inline-flex h-10 min-w-[44px] items-center justify-center rounded-xl border border-slate-200/90 bg-white px-2.5 font-mono text-xs font-bold tracking-wide text-slate-800 hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
      >
        {lang === 'vi' ? 'VI' : 'EN'}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={lang === 'vi' ? 'Chọn ngôn ngữ ERP' : 'Select ERP language'}
      data-no-translate="true"
      className="inline-flex h-8.5 items-center rounded-lg border border-slate-200/90 bg-slate-100/90 p-0.5 shrink-0 dark:border-slate-700 dark:bg-slate-800"
    >
      <button
        type="button"
        onClick={() => onChange('vi')}
        className={`inline-flex h-7 items-center justify-center rounded-md px-2 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
          lang === 'vi'
            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        }`}
      >
        VI
      </button>
      <button
        type="button"
        onClick={() => onChange('en')}
        className={`inline-flex h-7 items-center justify-center rounded-md px-2 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
          lang === 'en'
            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        }`}
      >
        EN
      </button>
    </div>
  );
};

export const ERP_GROUP_EN: Record<
  'governance' | 'core' | 'industry' | 'collab',
  { label: string; shortLabel: string }
> = {
  governance: { label: 'Governance & Approvals', shortLabel: 'Governance' },
  core: { label: 'Sales, WMS & Finance', shortLabel: 'Core FMCG' },
  industry: { label: 'Operations & Industry', shortLabel: 'Operations' },
  collab: { label: 'Collaboration & Digital', shortLabel: 'Collab' },
};

export const ERP_MODULE_EN: Record<
  ErpSubModuleId,
  {
    label: string;
    shortLabel: string;
    subtitle: string;
    categoryLabel: string;
    quickCreateLabel: string;
  }
> = {
  enterprise_suite: {
    label: '360° Control, Forecast & Enterprise',
    shortLabel: '360° Control',
    subtitle: 'Cross-module control, 90-day What-If forecast, live flowcharts, P&L consolidation, Rebates & RBAC',
    categoryLabel: 'Executive',
    quickCreateLabel: 'Add Control Note',
  },
  nexo_tier1_suite: {
    label: 'NEXO Tier-1 ERP (3-Way, Budget, No-Code, OEE, E-com & API)',
    shortLabel: 'Tier-1 ERP Pro',
    subtitle: '6 Enterprise suites: 3-Way Match/RFQ/OTIF, Budget/Assets/FX, No-Code Studio, OEE Shopfloor, E-com & API',
    categoryLabel: 'Enterprise',
    quickCreateLabel: 'New Tier-1 Record',
  },
  nexo_frontier_suite: {
    label: 'NEXO Frontier 2026+ (AI Copilot, Process Mining, ESG & Fraud Shield)',
    shortLabel: 'Frontier AI 2026+',
    subtitle: 'AI Action Copilot & OCR, O2C/P2P Process Mining, Multi-entity Consolidation, Heat-map, ESG Passport & Fraud Shield',
    categoryLabel: 'AI Executive',
    quickCreateLabel: 'Run AI Action',
  },
  nexo_apex_suite: {
    label: 'NEXO Apex 2027+ (Voice Agent, Dynamic Pricing, Vision/IoT & Sandbox)',
    shortLabel: 'Apex AI 2027+',
    subtitle: 'Voice Multi-Agent War Room, FEFO Dynamic Pricing, DMS Shelf Vision & Predictive IoT, EDI/ASN & Zero-Trust Sandbox',
    categoryLabel: 'AI Executive',
    quickCreateLabel: 'Launch Apex Flow',
  },
  nexo_horizon_suite: {
    label: 'NEXO Horizon 2028+ (Auto Franchise, AI VRP Fleet, Reverse Auction & Investor)',
    shortLabel: 'Horizon 2028+',
    subtitle: 'Automated Franchise Revenue Share & VietQR, AI Fleet VRP Routing, Vendor Reverse Auction & Live Investor Portal',
    categoryLabel: 'Enterprise',
    quickCreateLabel: 'Open Horizon Action',
  },
  approvals: {
    label: 'Multi-Level Approvals & Revisions',
    shortLabel: 'Approvals',
    subtitle: '1–3 tier approval workflows by limit, inline revision loops & digital signature audit trail',
    categoryLabel: 'Governance',
    quickCreateLabel: 'New Approval',
  },
  power_governance: {
    label: 'Excel Import, Offline POS & Period Lock',
    shortLabel: 'Period Lock & Excel',
    subtitle: 'Validated bulk Excel import, Offline POS queue, Branch permissions & Accounting period close',
    categoryLabel: 'Governance',
    quickCreateLabel: 'Import / Lock Period',
  },
  esign: {
    label: 'Electronic Signatures (eSign)',
    shortLabel: 'eSign',
    subtitle: 'Touch/mouse digital signing with SHA-256 tamper-proof verification certificates',
    categoryLabel: 'Governance',
    quickCreateLabel: 'New eSign Doc',
  },
  planning_referrals: {
    label: 'Shift Planning & Referrals',
    shortLabel: 'Shifts',
    subtitle: 'Conflict-free shift scheduling, publishing & employee referral rewards',
    categoryLabel: 'HR & Shifts',
    quickCreateLabel: 'New Shift Plan',
  },
  studio: {
    label: 'NEXO Studio',
    shortLabel: 'Studio',
    subtitle: 'Build custom no-code business forms & internal workflows for your team',
    categoryLabel: 'Digital',
    quickCreateLabel: 'New Studio App',
  },
  connect_upgrade: {
    label: 'Connect Hub & Automation (E-Invoice, VietQR, Carriers, Realtime)',
    shortLabel: 'Connect Hub',
    subtitle: 'Live E-Invoice Gateways, VietQR Bank Webhook, GHN/GHTK/VTP Shipping, Auto-PO, FMCG Promos, Realtime WS/Cloud & Proactive Alerts',
    categoryLabel: 'Enterprise',
    quickCreateLabel: 'Open Connect Hub',
  },
  sales_fmcg: {
    label: 'FMCG Sales & Sales Orders (SO)',
    shortLabel: 'Sales (SO)',
    subtitle: 'Quotations, Tiered Price Lists, Sales Orders, Partial Delivery/Backorder, Credit Notes & Commissions',
    categoryLabel: 'Sales',
    quickCreateLabel: 'New Sales Order',
  },
  warehouse_wms: {
    label: 'Warehouse WMS, FEFO & Stock Ledger',
    shortLabel: 'Inventory WMS',
    subtitle: 'PO Inbound / SO FEFO Outbound, Bins/Zones, Multi-UOM, Wave Picking, Lot Traceability & Stock Aging',
    categoryLabel: 'Warehouse',
    quickCreateLabel: 'New Stock Move',
  },
  cash_treasury: {
    label: 'Cash Vaults, Receipts & Remittance',
    shortLabel: 'Cash & Treasury',
    subtitle: 'Retail/F&B branch cash vaults, AR 131 / AP 331 receipts & payments, shift close & HQ remittance',
    categoryLabel: 'Finance',
    quickCreateLabel: 'New Cash Voucher',
  },
  chain_ops: {
    label: 'Kitchen KDS, Recipes (BoM) & Transfers',
    shortLabel: 'F&B Chain',
    subtitle: 'Live Kitchen Display (KDS), BoM Food Cost %, Central Kitchen ↔ Branch transfers & wastage',
    categoryLabel: 'F&B Ops',
    quickCreateLabel: 'New Transfer',
  },
  retail_loyalty: {
    label: 'Retail POS, Loyalty & Promotions',
    shortLabel: 'Retail POS',
    subtitle: 'Barcode POS checkout, Exchanges/Returns, Loyalty points, Gift cards (3387) & Happy Hour rules',
    categoryLabel: 'Retail',
    quickCreateLabel: 'New POS Sale',
  },
  chain_finance: {
    label: 'Branch P&L, Fixed Assets & Min/Max',
    shortLabel: 'Branch P&L',
    subtitle: 'Per-branch P&L, Min/Max auto-replenishment, Fixed Asset depreciation (211/214) & settlement',
    categoryLabel: 'Finance',
    quickCreateLabel: 'New Finance Entry',
  },
  store_ops: {
    label: 'Stocktake, Barcode Labels & Shift SOP',
    shortLabel: 'Stocktake & SOP',
    subtitle: 'Barcode/QR cycle counts (1381/3381), SKU/expiry/cup label printing & Food Safety SOP checklists',
    categoryLabel: 'Store Ops',
    quickCreateLabel: 'New Stocktake',
  },
  omnichannel_tax: {
    label: 'Table QR, Delivery Apps & VAT e-Invoice',
    shortLabel: 'Omni & VAT',
    subtitle: 'Table QR ordering to KDS, Grab/Shopee/Be aggregation & VAT e-Invoices (1331/3331)',
    categoryLabel: 'Omnichannel',
    quickCreateLabel: 'New VAT Invoice',
  },
  dms_franchise: {
    label: 'FMCG Sales Routes (DMS) & Franchise',
    shortLabel: 'DMS & Dealers',
    subtitle: 'Mon–Sat sales routes check-in to SO, Dealer credit locks, Royalty fees & Volume Rebates',
    categoryLabel: 'Distribution',
    quickCreateLabel: 'New Route Visit',
  },
  accounting_gl: {
    label: 'Accounting & AR/AP (131/331)',
    shortLabel: 'Accounting',
    subtitle: 'General Ledger, AR/AP Aging & Offsetting, Batch Payments, Prepaids (242), Advances (141) & Closing (911)',
    categoryLabel: 'Finance',
    quickCreateLabel: 'New Journal Entry',
  },
  procurement_rfq: {
    label: 'Purchasing (RFQ & PO)',
    shortLabel: 'Purchasing',
    subtitle: 'Purchase Requests, Vendor Price Contracts, 3-Way Match RFQ/PO, Returns, Landed Cost & OTIF Scorecard',
    categoryLabel: 'Supply Chain',
    quickCreateLabel: 'New Purchase PO',
  },
  mrp_qc: {
    label: 'Manufacturing (MRP) & QC',
    shortLabel: 'Manufacturing',
    subtitle: 'Bills of Materials (BoM), auto-costed work orders & Quality Control inspections',
    categoryLabel: 'Production',
    quickCreateLabel: 'New Work Order',
  },
  hrm_suite: {
    label: 'Time Off & Human Resources (HRM)',
    shortLabel: 'Time Off & HR',
    subtitle: 'Leave requests, 34-employee directory, interactive Org Chart, labor contracts & 360° appraisals',
    categoryLabel: 'People',
    quickCreateLabel: 'New Leave Request',
  },
  maintenance: {
    label: 'Equipment Maintenance',
    shortLabel: 'Maintenance',
    subtitle: 'Asset registry, preventive/corrective Kanban tickets & equipment status sync',
    categoryLabel: 'Operations',
    quickCreateLabel: 'New Ticket',
  },
  pos_restaurant: {
    label: 'Restaurant / F&B POS',
    shortLabel: 'F&B POS',
    subtitle: 'Floor plan & tables, kitchen order tickets, split/merge tables & checkout',
    categoryLabel: 'F&B',
    quickCreateLabel: 'New Table Order',
  },
  rental: {
    label: 'Equipment Rental',
    shortLabel: 'Rental',
    subtitle: 'Conflict-free rental booking calendar, security deposits & handover tracking',
    categoryLabel: 'Operations',
    quickCreateLabel: 'New Rental Order',
  },
  fleet: {
    label: 'Fleet Management',
    shortLabel: 'Fleet',
    subtitle: 'Vehicles, inspection/insurance expiry alerts & fuel cost tracking',
    categoryLabel: 'Logistics',
    quickCreateLabel: 'Log Fleet Trip',
  },
  timesheet_budget: {
    label: 'Timesheets & Budgets',
    shortLabel: 'Timesheets',
    subtitle: 'Billable project hours tracking & departmental budget overrun alerts',
    categoryLabel: 'Projects',
    quickCreateLabel: 'Log Timesheet',
  },
  discuss: {
    label: 'Discuss & Video Meetings',
    shortLabel: 'Discuss',
    subtitle: 'Department channels, voice calls & live video meetings with screen sharing',
    categoryLabel: 'Collab',
    quickCreateLabel: 'New Message',
  },
  docs_sheets_esg: {
    label: 'Documents, Spreadsheets & ESG',
    shortLabel: 'Documents',
    subtitle: 'Document folders, live Excel spreadsheets & ESG sustainability metrics',
    categoryLabel: 'Collab',
    quickCreateLabel: 'New Document',
  },
  knowledge_lms: {
    label: 'Knowledge SOP & eLearning (LMS)',
    shortLabel: 'Knowledge & LMS',
    subtitle: 'Internal SOP wiki & interactive eLearning courses with quizzes',
    categoryLabel: 'Learning',
    quickCreateLabel: 'New SOP Article',
  },
  events_surveys: {
    label: 'Events & Surveys',
    shortLabel: 'Events & Surveys',
    subtitle: 'Guest lists, 1-tap QR ticket check-in & survey analytics',
    categoryLabel: 'Engagement',
    quickCreateLabel: 'New Event',
  },
};

export const ERP_FLOW_EN: Record<string, { title: string; steps: Partial<Record<ErpSubModuleId, string>> }> = {
  o2c: {
    title: 'Order-to-Cash Flow (O2C)',
    steps: {
      sales_fmcg: 'Sales SO',
      warehouse_wms: 'WMS Stock',
      omnichannel_tax: 'VAT e-Invoice',
      accounting_gl: 'AR 131',
      cash_treasury: 'Cash & Receipts',
    },
  },
  p2p: {
    title: 'Procure-to-Pay Flow (P2P)',
    steps: {
      procurement_rfq: 'Purchase PO',
      approvals: 'Approvals',
      warehouse_wms: 'WMS Inbound',
      accounting_gl: 'AP 331',
      cash_treasury: 'Vendor Pay',
    },
  },
  retail_chain: {
    title: 'Retail Chain & F&B Flow',
    steps: {
      retail_loyalty: 'POS & Loyalty',
      chain_ops: 'KDS & BoM',
      store_ops: 'Stocktake & SOP',
      cash_treasury: 'Shift Close',
      chain_finance: 'Branch P&L',
    },
  },
  manufacturing: {
    title: 'Manufacturing, Maintenance & Assets Flow',
    steps: {
      procurement_rfq: 'Material PO',
      warehouse_wms: 'Issue Raw Mat',
      mrp_qc: 'MRP & QC',
      maintenance: 'Maintenance',
      accounting_gl: 'Costing GL',
    },
  },
  governance_ai: {
    title: 'Governance, Control & AI Executive Flow',
    steps: {
      enterprise_suite: '360° Control',
      nexo_tier1_suite: 'Tier-1 ERP',
      nexo_frontier_suite: 'Frontier AI',
      nexo_apex_suite: 'Apex 2027+',
      nexo_horizon_suite: 'Horizon 2028+',
    },
  },
  people_collab: {
    title: 'HR, Operations & Collaboration Flow',
    steps: {
      hrm_suite: 'HRM',
      planning_referrals: 'Shift Plan',
      timesheet_budget: 'Timesheet',
      discuss: 'Discuss',
      knowledge_lms: 'SOP Training',
    },
  },
};

export const WORKSPACE_TAB_EN: Record<string, { label: string; subtitle: string }> = {
  dashboard: { label: 'NEXO Overview', subtitle: 'Executive KPIs & revenue' },
  pos: { label: 'Counter POS', subtitle: 'Checkout & receipts' },
  orders: { label: 'Orders, Delivery & e-Invoice', subtitle: 'Order & COD tracking' },
  leads: { label: 'Customers & CRM', subtitle: 'CRM profiles & segments' },
  inbox: { label: 'Omnichannel Inbox', subtitle: 'Zalo, Facebook & support' },
  inventory: { label: 'Multi-Branch Inventory', subtitle: 'Stock & SKU barcodes' },
  operations: { label: 'Team, OKR & Operations', subtitle: 'Team KPIs & attendance' },
  reports: { label: 'Reports & Export', subtitle: 'Financials & Excel export' },
  settings: { label: 'Settings & Cloud Backup', subtitle: 'Google Drive & RBAC' },
  tasks: { label: 'Tasks & Calendar', subtitle: 'Schedules & reminders' },
  automation: { label: 'Automation', subtitle: 'Workflow rules & webhooks' },
  campaigns: { label: 'Campaigns', subtitle: 'Promotions & outreach' },
};

// =========================================================================
// SCOPED INNER-ERP BILINGUAL TRANSLATOR (VI -> EN)
// Uses 3-layer exact + multi-word phrase + boundary-safe word engine
// =========================================================================

const VIETNAMESE_CHAR_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;

export function translateErpStringToEn(input: string): string {
  return translateErpTextToEnglish(input);
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'SVG', 'NOSCRIPT']);

/**
 * Non-destructive scoped DOM translator for inner ERP panels.
 * Translates visible Vietnamese text nodes, input/textarea placeholders, titles & aria-labels
 * to English when lang === 'en' and restores exact originals from WeakMaps on 'vi'.
 */
export function useErpDomTranslator(
  containerRef: React.RefObject<HTMLElement | null>,
  lang: Language,
  trigger?: unknown
) {
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const textOriginals = new WeakMap<Text, { vi: string; en: string }>();
    const attrOriginals = new WeakMap<
      HTMLElement,
      { placeholder?: string; title?: string; ariaLabel?: string }
    >();

    const shouldSkipElement = (el: HTMLElement | null): boolean => {
      let cur: HTMLElement | null = el;
      while (cur && cur !== root) {
        if (
          SKIP_TAGS.has(cur.tagName) ||
          cur.dataset?.noTranslate === 'true' ||
          cur.isContentEditable
        ) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const translateTree = () => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const textNode = node as Text;
        const parent = textNode.parentElement;
        if (parent && parent.tagName !== 'TEXTAREA' && !shouldSkipElement(parent)) {
          const curVal = textNode.nodeValue || '';
          if (curVal.trim()) {
            const saved = textOriginals.get(textNode);
            if (!saved || (curVal !== saved.en && curVal !== saved.vi)) {
              if (VIETNAMESE_CHAR_REGEX.test(curVal)) {
                const translated = translateErpStringToEn(curVal);
                if (translated !== curVal) {
                  textOriginals.set(textNode, { vi: curVal, en: translated });
                  textNode.nodeValue = translated;
                }
              }
            } else if (curVal === saved.vi && saved.en !== saved.vi) {
              textNode.nodeValue = saved.en;
            }
          }
        }
        node = walker.nextNode();
      }

      const attrEls = root.querySelectorAll<HTMLElement>(
        'input[placeholder], textarea[placeholder], [title], [aria-label]'
      );
      attrEls.forEach((el) => {
        if (shouldSkipElement(el)) return;
        const saved = attrOriginals.get(el) || {};
        let touched = false;

        const ph = el.getAttribute('placeholder');
        if (ph && VIETNAMESE_CHAR_REGEX.test(ph)) {
          const translatedPh = translateErpStringToEn(ph);
          if (translatedPh !== ph) {
            if (saved.placeholder === undefined) saved.placeholder = ph;
            el.setAttribute('placeholder', translatedPh);
            touched = true;
          }
        }

        const ti = el.getAttribute('title');
        if (ti && VIETNAMESE_CHAR_REGEX.test(ti)) {
          const translatedTi = translateErpStringToEn(ti);
          if (translatedTi !== ti) {
            if (saved.title === undefined) saved.title = ti;
            el.setAttribute('title', translatedTi);
            touched = true;
          }
        }

        const al = el.getAttribute('aria-label');
        if (al && VIETNAMESE_CHAR_REGEX.test(al)) {
          const translatedAl = translateErpStringToEn(al);
          if (translatedAl !== al) {
            if (saved.ariaLabel === undefined) saved.ariaLabel = al;
            el.setAttribute('aria-label', translatedAl);
            touched = true;
          }
        }

        if (touched) {
          attrOriginals.set(el, saved);
        }
      });
    };

    const restoreTree = () => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const textNode = node as Text;
        const saved = textOriginals.get(textNode);
        if (saved && textNode.nodeValue === saved.en) {
          textNode.nodeValue = saved.vi;
        }
        node = walker.nextNode();
      }

      const attrEls = root.querySelectorAll<HTMLElement>(
        'input[placeholder], textarea[placeholder], [title], [aria-label]'
      );
      attrEls.forEach((el) => {
        const saved = attrOriginals.get(el);
        if (!saved) return;
        if (saved.placeholder !== undefined) el.setAttribute('placeholder', saved.placeholder);
        if (saved.title !== undefined) el.setAttribute('title', saved.title);
        if (saved.ariaLabel !== undefined) el.setAttribute('aria-label', saved.ariaLabel);
      });
    };

    if (lang !== 'en') {
      return;
    }

    let rafId = 0;
    const scheduleTranslate = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        translateTree();
      });
    };

    translateTree();
    // Second pass after initial async paint/React layout settles
    const settleTimer = window.setTimeout(translateTree, 180);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList' && m.addedNodes.length > 0) {
          scheduleTranslate();
          return;
        }
        if (m.type === 'characterData') {
          const t = m.target as Text;
          const saved = textOriginals.get(t);
          if (!saved || t.nodeValue !== saved.en) {
            scheduleTranslate();
            return;
          }
        }
        if (m.type === 'attributes') {
          const target = m.target as HTMLElement;
          const attrName = m.attributeName;
          if (attrName) {
            const val = target.getAttribute(attrName);
            if (val && VIETNAMESE_CHAR_REGEX.test(val)) {
              scheduleTranslate();
              return;
            }
          }
        }
      }
    });

    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['placeholder', 'title', 'aria-label'],
    });

    return () => {
      observer.disconnect();
      window.clearTimeout(settleTimer);
      if (rafId) cancelAnimationFrame(rafId);
      restoreTree();
    };
  }, [containerRef, lang, trigger]);
}
