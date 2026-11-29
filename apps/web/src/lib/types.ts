export type Role = 'ADMIN' | 'ACCOUNTANT' | 'CLIENT';
export type Impact = 'FAVORAVEL' | 'BAIXO' | 'ATENCAO' | 'ALTO' | 'A_CONFIRMAR' | 'SEM_DADOS';

export interface Office {
  id?: string;
  name: string;
  whatsapp: string | null;
  primaryColor: string;
  logoUrl: string | null;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  client: { id: string; name: string; isClinic: boolean } | null;
  office: Office;
}

export interface Breakdown {
  pisCofins: number; iss: number; cbs: number; ibs: number; das: number; credits: number; creditCarry: number;
}

export interface MonthResult {
  status: 'CALCULADO' | 'A_CONFIRMAR';
  year: number;
  taxPaid: number;
  taxLegacy: number;
  difference: number;
  priceAdjustmentPct: number | null;
  leftover: number;
  effectiveRatePct: number;
  impact: Exclude<Impact, 'A_CONFIRMAR' | 'SEM_DADOS'> | null;
  breakdown: Breakdown;
  legacyBreakdown: Breakdown;
  flags: string[];
}

export interface MonthRow {
  month: string; revenue: number; expenses: number; taxPaid: number; taxLegacy: number; leftover: number; result: MonthResult;
}

export interface ProjectionYear {
  year: number; revenue: number; taxLegacy: number; taxPaid: number; difference: number;
  effectiveRatePct: number; priceAdjustmentPct: number | null; impact: string | null;
}

export interface Alert { level: 'info' | 'atencao' | 'alto'; code: string; title: string; message: string }

export interface PayerRow {
  payerName: string; isPrivate: boolean; revenue: number; hasTaxRevisionClause: boolean;
  adjustment2027Pct: number | null; adjustment2033Pct: number | null; alert: boolean;
}

export interface ClientDashboard {
  client: {
    id: string; name: string; document: string; regime: string; sector: string; profession: string | null;
    cnae: string | null; reductionPct: number; issRate: number; b2bSharePct: number; isClinic: boolean;
  };
  currentMonth: string | null;
  months: MonthRow[];
  current: MonthRow | null;
  annual: {
    year: number; months: number; revenue: number; taxPaid: number; taxLegacy: number; leftover: number;
    previous: { revenue: number; taxPaid: number; leftover: number } | null;
  } | null;
  projection: ProjectionYear[];
  fullReform: MonthResult | null;
  fullReformAnnualDifference: number;
  fullReformDifferencePct: number;
  impact: Impact;
  payers: PayerRow[];
  alerts: Alert[];
  office: Office;
  disclaimer: string;
}

export interface ClientListItem {
  id: string; name: string; document: string; regime: string; profession: string | null; sector: string;
  reductionPct: string; isClinic: boolean; assignedTo: { id: string; name: string } | null;
  login: { email: string } | null; _count: { entries: number };
}

export interface OfficeDashboard {
  month: string;
  totals: {
    clients: number; withEntry: number; revenueMonth: number; taxMonth: number; taxYear: number;
    legacyYear: number; fullReformAnnualDifference: number;
  };
  impactCounts: Record<Impact, number>;
  heatmap: HeatCell[];
  ranking: HeatCell[];
  pending: { clientId: string; clientName: string; type: string; message: string }[];
  filters: { professions: string[]; team: { id: string; name: string }[] };
  disclaimer: string;
}

export interface HeatCell {
  id: string; name: string; regime: string; profession: string | null; impact: Impact;
  differencePct: number; annualDifference: number; priceAdjustmentPct: number | null; assignedTo: string | null;
}

export interface Entry {
  id: string; month: string; revenue: string; pjPurchases: string; therapistTransfers: string; payroll: string;
  otherExpenses: string; simplesDas: string;
  payers: { payerName: string; isPrivate: boolean; revenue: string; hasTaxRevisionClause: boolean }[];
}

export interface YearParams {
  year: number; cbsRate: number; ibsRate: number; issFactor: number; pisCofinsActive: boolean; testYear: boolean;
}
