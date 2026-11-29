export type Regime = 'PF' | 'MEI' | 'SIMPLES' | 'PRESUMIDO' | 'REAL';

export type Sector =
  | 'SERVICOS'
  | 'FINANCEIRO'
  | 'IMOBILIARIO'
  | 'OPERADORA_SAUDE'
  | 'COOPERATIVA'
  | 'TRANSPORTE'
  | 'COMERCIO_INDUSTRIA';

export type ImpactLevel = 'FAVORAVEL' | 'BAIXO' | 'ATENCAO' | 'ALTO';

export interface ClientProfile {
  regime: Regime;
  sector: Sector;
  /** Redução da CBS/IBS em % (60, 30 ou 0). */
  reductionPct: number;
  /** ISS do município em %. */
  issRate: number;
  /** Parcela do faturamento vendida para empresas, em %. */
  b2bSharePct: number;
}

export interface MonthInput {
  revenue: number;
  /** Compras de pessoa jurídica que geram crédito. */
  pjPurchases: number;
  /** Repasses a terapeutas PJ (serviços de saúde, crédito pela alíquota reduzida). */
  therapistTransfers: number;
  /** Folha de pagamento: não gera crédito. */
  payroll: number;
  otherExpenses: number;
  /** DAS do Simples ou do MEI, informado. */
  simplesDas: number;
}

/** Parâmetros de um ano do cronograma de transição. Alíquotas em fração (0,088 = 8,8%). */
export interface YearParams {
  year: number;
  cbsRate: number;
  ibsRate: number;
  /** Fração do ISS ainda cobrada (1 = integral, 0 = extinto). */
  issFactor: number;
  pisCofinsActive: boolean;
  /** 2026: CBS/IBS destacados, mas compensados (sem custo efetivo). */
  testYear: boolean;
}

export interface EngineSettings {
  /** Limite anual do nanoempreendedor (PF não contribuinte). */
  nanoLimit: number;
  /** Redução aplicada ao crédito dos repasses a terapeutas (saúde). */
  healthReductionPct: number;
  pisCofinsPresumido: number;
  pisCofinsReal: number;
  /** Limites, em pontos percentuais do faturamento, para o nível de impacto. */
  impactLowMax: number;
  impactAttentionMax: number;
}

export interface TaxBreakdown {
  pisCofins: number;
  iss: number;
  cbs: number;
  ibs: number;
  das: number;
  /** Créditos de CBS/IBS usados no mês. */
  credits: number;
  /** Crédito que sobrou para os meses seguintes. */
  creditCarry: number;
}

export type Flag =
  | 'SETOR_REGIME_PROPRIO'
  | 'PF_NANOEMPREENDEDOR'
  | 'PF_ACIMA_LIMITE_NANO'
  | 'SIMPLES_B2B_ALTO'
  | 'ANO_TESTE';

export interface MonthResult {
  status: 'CALCULADO' | 'A_CONFIRMAR';
  year: number;
  /** Imposto devido no ano dos parâmetros (o que o cliente paga). */
  taxPaid: number;
  /** Mesmo faturamento no sistema antigo (PIS/Cofins + ISS ou DAS). */
  taxLegacy: number;
  /** taxPaid − taxLegacy. */
  difference: number;
  /** Reajuste de preço para manter o mesmo resultado do sistema antigo, em %. */
  priceAdjustmentPct: number | null;
  /** Faturamento − impostos − despesas. */
  leftover: number;
  /** Imposto pago / faturamento, em %. */
  effectiveRatePct: number;
  impact: ImpactLevel | null;
  breakdown: TaxBreakdown;
  legacyBreakdown: TaxBreakdown;
  flags: Flag[];
}
