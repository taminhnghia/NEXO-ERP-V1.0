import {
  COMPANY_DEMO_ACCOUNTS,
  findCompanyAccountByIdentifier,
  findCompanyAccountByRoleId,
  type CompanyAccountRoleSpec,
} from '../data/erpCompanyOrgMatrix';
import type { ErpRolePermissionMatrix, ErpSubModuleId, ErpSuiteState } from '../types/erpTypes';
import { getActiveMemberUser } from './memberAuth';

const STORAGE_KEY = 'nexo_erp_demo_role_id_v1';
const listeners = new Set<() => void>();

export function getActiveDemoRoleId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function setActiveDemoRoleId(roleId: string | null): void {
  if (typeof window !== 'undefined') {
    try {
      if (roleId) {
        window.sessionStorage.setItem(STORAGE_KEY, roleId);
      } else {
        window.sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
  listeners.forEach((fn) => fn());
}

export function subscribeDemoRoleChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export interface EffectiveErpRbac {
  roleId: string;
  roleName: string;
  departmentName: string;
  isDemoImpersonating: boolean;
  accountSpec?: CompanyAccountRoleSpec;
  canViewCostAndMargin: boolean;
  canApproveOrders: boolean;
  canClosePeriod: boolean;
  canExportExcel: boolean;
  canManagePricing: boolean;
  canRecallLots: boolean;
  canOverrideGuardrail: boolean;
  canIssueVatInvoice: boolean;
  approvalLimitVnd: number;
  allowedBranchScope: string;
  allowedModules: ErpSubModuleId[] | ['ALL'];
}

export function resolveEffectiveErpRbac(
  state: ErpSuiteState | null | undefined,
  baseIsManager: boolean
): EffectiveErpRbac {
  const demoRoleId = getActiveDemoRoleId();
  const activeUser = getActiveMemberUser();

  // 1. If a manager/admin explicitly picked a Demo Role to simulate, use that role
  let resolvedRoleId: string | null = baseIsManager ? demoRoleId : null;
  let isDemoImpersonating = Boolean(baseIsManager && demoRoleId);

  // 2. Otherwise check if the logged-in member matches one of the 34 company accounts
  if (!resolvedRoleId && activeUser) {
    const matched =
      findCompanyAccountByIdentifier(activeUser.email) ||
      findCompanyAccountByIdentifier(activeUser.username);
    if (matched) {
      resolvedRoleId = matched.roleId;
    }
  }

  // 3. Fallback: CEO/Admin full access for manager, or Sales Executive baseline for generic member
  const fallbackSpec =
    findCompanyAccountByRoleId(resolvedRoleId) ||
    (baseIsManager ? COMPANY_DEMO_ACCOUNTS[0] : findCompanyAccountByRoleId('sales_executive')!);

  // 4. Overlay live state.rolePermissions edits so toggling checkboxes in RBAC Matrix takes effect immediately!
  const liveMatrix: ErpRolePermissionMatrix | undefined = (state?.rolePermissions || []).find(
    (r) => r.roleId === fallbackSpec.roleId
  );

  return {
    roleId: fallbackSpec.roleId,
    roleName: liveMatrix?.roleName || fallbackSpec.titleVi,
    departmentName: liveMatrix?.departmentName || fallbackSpec.departmentName,
    isDemoImpersonating,
    accountSpec: fallbackSpec,
    canViewCostAndMargin: liveMatrix ? liveMatrix.canViewCostAndMargin : fallbackSpec.canViewCostAndMargin,
    canApproveOrders: liveMatrix ? liveMatrix.canApproveOrders : fallbackSpec.canApproveOrders,
    canClosePeriod: liveMatrix ? liveMatrix.canClosePeriod : fallbackSpec.canClosePeriod,
    canExportExcel: liveMatrix ? liveMatrix.canExportExcel : fallbackSpec.canExportExcel,
    canManagePricing: liveMatrix ? liveMatrix.canManagePricing : fallbackSpec.canManagePricing,
    canRecallLots: liveMatrix ? liveMatrix.canRecallLots : fallbackSpec.canRecallLots,
    canOverrideGuardrail: liveMatrix ? liveMatrix.canOverrideGuardrail : fallbackSpec.canOverrideGuardrail,
    canIssueVatInvoice: liveMatrix?.canIssueVatInvoice ?? fallbackSpec.canIssueVatInvoice,
    approvalLimitVnd: liveMatrix?.approvalLimitVnd ?? fallbackSpec.approvalLimitVnd,
    allowedBranchScope: liveMatrix?.allowedBranchScope || fallbackSpec.allowedBranchScope,
    allowedModules: liveMatrix?.allowedModules || fallbackSpec.allowedModules,
  };
}

/**
 * Everyday company-wide modules available to EVERY employee regardless of department
 * (Leave/HRM self-service, Internal Chat & Video, Approvals, e-Sign, Knowledge & LMS,
 * Events & Surveys, Shared Docs/Sheets, Shift Planning & Referrals, Timesheet).
 */
export const UNIVERSAL_EMPLOYEE_MODULES: ErpSubModuleId[] = [
  'hrm_suite',
  'discuss',
  'approvals',
  'esign',
  'knowledge_lms',
  'events_surveys',
  'docs_sheets_esg',
  'planning_referrals',
  'timesheet_budget',
];

export function isUniversalEmployeeModule(moduleId: ErpSubModuleId): boolean {
  return UNIVERSAL_EMPLOYEE_MODULES.includes(moduleId);
}

export function isModuleAllowedForRbac(rbac: EffectiveErpRbac, moduleId: ErpSubModuleId): boolean {
  if (UNIVERSAL_EMPLOYEE_MODULES.includes(moduleId)) return true;
  if (!rbac.allowedModules || rbac.allowedModules.length === 0) return true;
  if ((rbac.allowedModules as string[]).includes('ALL')) return true;
  return (rbac.allowedModules as ErpSubModuleId[]).includes(moduleId);
}
