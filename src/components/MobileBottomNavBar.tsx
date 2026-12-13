import React from 'react';
import {
  Crown,
  Home,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  Scale,
  ShoppingBag,
  ShoppingCart,
  Users,
  Warehouse,
} from 'lucide-react';
import type { ErpSubModuleId } from '../types/erpTypes';
import type { WorkspaceNavTarget } from './erp/erpInterlinkConfig';

interface MobileBottomNavBarProps {
  activeTab: string;
  erpSubModule: ErpSubModuleId;
  lang: 'vi' | 'en';
  mobileMenuOpen: boolean;
  erpInterlinkSheetOpen: boolean;
  onSelectWorkspaceTab: (tab: WorkspaceNavTarget) => void;
  onSelectErpSubModule: (sub: ErpSubModuleId) => void;
  onOpenMobileMenu: () => void;
  onOpenErpInterlinkSheet: () => void;
}

const GOVERNANCE_ERP_IDS: ErpSubModuleId[] = [
  'enterprise_suite',
  'nexo_tier1_suite',
  'nexo_frontier_suite',
  'nexo_apex_suite',
  'nexo_horizon_suite',
  'approvals',
  'power_governance',
  'esign',
  'planning_referrals',
  'studio',
];

const SALES_WMS_ERP_IDS: ErpSubModuleId[] = [
  'sales_fmcg',
  'warehouse_wms',
  'retail_loyalty',
  'chain_ops',
  'store_ops',
  'dms_franchise',
  'pos_restaurant',
  'procurement_rfq',
  'mrp_qc',
];

const FINANCE_ERP_IDS: ErpSubModuleId[] = [
  'accounting_gl',
  'cash_treasury',
  'chain_finance',
  'omnichannel_tax',
  'timesheet_budget',
];

export const MobileBottomNavBar: React.FC<MobileBottomNavBarProps> = ({
  activeTab,
  erpSubModule,
  lang,
  mobileMenuOpen,
  erpInterlinkSheetOpen,
  onSelectWorkspaceTab,
  onSelectErpSubModule,
  onOpenMobileMenu,
  onOpenErpInterlinkSheet,
}) => {
  const isInErp = activeTab === 'erp';

  if (isInErp) {
    const isGovActive = GOVERNANCE_ERP_IDS.includes(erpSubModule);
    const isSalesWmsActive = SALES_WMS_ERP_IDS.includes(erpSubModule);
    const isFinanceActive = FINANCE_ERP_IDS.includes(erpSubModule);
    const isOtherErpActive = !isGovActive && !isSalesWmsActive && !isFinanceActive;

    return (
      <nav
        aria-label={lang === 'vi' ? 'Thanh điều hướng ERP di động' : 'Mobile ERP Navigation'}
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800"
      >
        <div className="grid grid-cols-5 h-14">
          {/* 1. Home / Back to Workspace */}
          <button
            type="button"
            onClick={() => onSelectWorkspaceTab('dashboard')}
            className="relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[10px] font-medium text-slate-500 dark:text-slate-400 active:scale-95 transition-transform cursor-pointer"
          >
            <Home className="w-5 h-5" />
            <span className="truncate max-w-[66px] tracking-tight">
              {lang === 'vi' ? 'Trang chủ' : 'Home'}
            </span>
          </button>

          {/* 2. Control 360 & AI Governance */}
          <button
            type="button"
            onClick={() => onSelectErpSubModule('enterprise_suite')}
            className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[10px] font-medium transition-colors active:scale-95 cursor-pointer ${
              isGovActive
                ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isGovActive && (
              <span className="absolute top-0 inset-x-1/4 h-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
            )}
            <Crown className="w-5 h-5" />
            <span className="truncate max-w-[66px] tracking-tight">360° ERP</span>
          </button>

          {/* 3. Sales & Warehouse (toggles Sales SO <-> Warehouse WMS) */}
          <button
            type="button"
            onClick={() =>
              onSelectErpSubModule(
                erpSubModule === 'sales_fmcg' ? 'warehouse_wms' : 'sales_fmcg'
              )
            }
            className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[10px] font-medium transition-colors active:scale-95 cursor-pointer ${
              isSalesWmsActive
                ? 'text-blue-600 dark:text-blue-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isSalesWmsActive && (
              <span className="absolute top-0 inset-x-1/4 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400" />
            )}
            {erpSubModule === 'warehouse_wms' ? (
              <Warehouse className="w-5 h-5" />
            ) : (
              <ShoppingCart className="w-5 h-5" />
            )}
            <span className="truncate max-w-[66px] tracking-tight">
              {erpSubModule === 'warehouse_wms'
                ? lang === 'vi'
                  ? 'Kho WMS'
                  : 'WMS'
                : lang === 'vi'
                  ? 'Bán & Kho'
                  : 'Sales'}
            </span>
          </button>

          {/* 4. Accounting & Cash Treasury */}
          <button
            type="button"
            onClick={() =>
              onSelectErpSubModule(
                erpSubModule === 'accounting_gl' ? 'cash_treasury' : 'accounting_gl'
              )
            }
            className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[10px] font-medium transition-colors active:scale-95 cursor-pointer ${
              isFinanceActive
                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {isFinanceActive && (
              <span className="absolute top-0 inset-x-1/4 h-0.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            )}
            <Scale className="w-5 h-5" />
            <span className="truncate max-w-[66px] tracking-tight">
              {lang === 'vi' ? 'Kế toán' : 'Finance'}
            </span>
          </button>

          {/* 5. Interlinks & All ERP Modules Bottom Sheet */}
          <button
            type="button"
            onClick={onOpenErpInterlinkSheet}
            className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[10px] font-medium transition-colors active:scale-95 cursor-pointer ${
              erpInterlinkSheetOpen || isOtherErpActive
                ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {(erpInterlinkSheetOpen || isOtherErpActive) && (
              <span className="absolute top-0 inset-x-1/4 h-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
            )}
            <Link2 className="w-5 h-5" />
            <span className="truncate max-w-[66px] tracking-tight">
              {lang === 'vi' ? 'Liên kết' : 'Links'}
            </span>
          </button>
        </div>
      </nav>
    );
  }

  // Standard Workspace Mobile Bottom Nav (with direct 1-tap ERP anchor)
  const workspaceSlots: Array<{
    id: WorkspaceNavTarget;
    shortVi: string;
    shortEn: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', shortVi: 'Tổng quan', shortEn: 'Home', icon: LayoutDashboard },
    { id: 'leads', shortVi: 'Khách hàng', shortEn: 'Leads', icon: Users },
    { id: 'orders', shortVi: 'Đơn hàng', shortEn: 'Orders', icon: ShoppingBag },
    { id: 'erp', shortVi: 'Trung tâm ERP', shortEn: 'ERP', icon: Crown },
  ];

  const inMore = !['dashboard', 'leads', 'orders', 'erp'].includes(activeTab);

  return (
    <nav
      aria-label={lang === 'vi' ? 'Thanh điều hướng di động' : 'Mobile Navigation'}
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800"
    >
      <div className="grid grid-cols-5 h-14">
        {workspaceSlots.map((slot) => {
          const Icon = slot.icon;
          const active = activeTab === slot.id;
          return (
            <button
              key={slot.id}
              type="button"
              onClick={() => onSelectWorkspaceTab(slot.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[10px] font-medium transition-colors active:scale-95 cursor-pointer ${
                active
                  ? slot.id === 'erp'
                    ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                    : 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {active && (
                <span
                  className={`absolute top-0 inset-x-1/4 h-0.5 rounded-full ${
                    slot.id === 'erp'
                      ? 'bg-indigo-600 dark:bg-indigo-400'
                      : 'bg-blue-600 dark:bg-blue-400'
                  }`}
                />
              )}
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[66px] tracking-tight">
                {lang === 'vi' ? slot.shortVi : slot.shortEn}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMobileMenu}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[10px] font-medium transition-colors active:scale-95 cursor-pointer ${
            inMore || mobileMenuOpen
              ? 'text-blue-600 dark:text-blue-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {inMore && (
            <span className="absolute top-0 inset-x-1/4 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400" />
          )}
          <LayoutGrid className="w-5 h-5" />
          <span className="truncate max-w-[66px] tracking-tight">
            {lang === 'vi' ? 'Thêm' : 'More'}
          </span>
        </button>
      </div>
    </nav>
  );
};
