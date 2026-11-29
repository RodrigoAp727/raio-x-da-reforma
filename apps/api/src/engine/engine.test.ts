import { describe, expect, it } from 'vitest';
import {
  computeMonth,
  defaultParamsFor,
  documentKind,
  impactLevel,
  isValidCnpj,
  isValidCpf,
  legacyTaxes,
  projectYears,
  resolveParams,
  suggestReduction,
  suggestSector,
  sumInputs,
  type ClientProfile,
  type MonthInput,
  type YearParams,
} from './index';

const month = (over: Partial<MonthInput> = {}): MonthInput => ({
  revenue: 10_000, pjPurchases: 0, therapistTransfers: 0, payroll: 0, otherExpenses: 0, simplesDas: 0, ...over,
});
const profile = (over: Partial<ClientProfile> = {}): ClientProfile => ({
  regime: 'PRESUMIDO', sector: 'SERVICOS', reductionPct: 0, issRate: 5, b2bSharePct: 0, ...over,
});
const p = (year: number): YearParams => defaultParamsFor(year);

describe('sistema atual (legado)', () => {
  it('Presumido: PIS/Cofins 3,65% + ISS sobre o faturamento', () => {
    const b = legacyTaxes(profile(), month());
    expect(b.pisCofins).toBeCloseTo(365);
    expect(b.iss).toBeCloseTo(500);
  });

  it('Real: 9,25% com crédito sobre as compras de PJ', () => {
    const b = legacyTaxes(profile({ regime: 'REAL' }), month({ pjPurchases: 4_000 }));
    expect(b.pisCofins).toBeCloseTo(555); // (10.000 − 4.000) × 9,25%
  });

  it('Simples e MEI: vale o DAS informado', () => {
    expect(legacyTaxes(profile({ regime: 'SIMPLES' }), month({ simplesDas: 600 })).das).toBe(600);
    expect(legacyTaxes(profile({ regime: 'MEI' }), month({ simplesDas: 76.9 })).das).toBe(76.9);
  });
});

describe('transição', () => {
  it('2026 é ano de teste: paga o mesmo que no sistema atual', () => {
    const r = computeMonth(profile(), month(), p(2026));
    expect(r.taxPaid).toBe(r.taxLegacy);
    expect(r.flags).toContain('ANO_TESTE');
  });

  it('2027: PIS/Cofins somem e entra a CBS; o ISS continua inteiro', () => {
    const r = computeMonth(profile(), month(), p(2027));
    expect(r.breakdown.pisCofins).toBe(0);
    expect(r.breakdown.iss).toBe(500);
    expect(r.breakdown.cbs).toBeCloseTo(870); // 8,7%
    expect(r.breakdown.ibs).toBeCloseTo(10); // 0,1%
  });

  it('2033: ISS extinto e IBS integral', () => {
    const r = computeMonth(profile(), month(), p(2033));
    expect(r.breakdown.iss).toBe(0);
    expect(r.taxPaid).toBeCloseTo(2_650); // 26,5%
  });

  it('saúde com 60% de redução e créditos de compras e repasses', () => {
    const r = computeMonth(
      profile({ reductionPct: 60 }),
      month({ revenue: 100_000, pjPurchases: 10_000, therapistTransfers: 20_000 }),
      p(2033),
    );
    // débito 100.000 × 26,5% × 40% = 10.600; créditos 10.000 × 26,5% + 20.000 × 26,5% × 40% = 4.770
    expect(r.breakdown.credits).toBeCloseTo(4_770);
    expect(r.taxPaid).toBeCloseTo(5_830);
  });

  it('crédito maior que o débito não gera imposto negativo e fica acumulado', () => {
    const r = computeMonth(profile({ reductionPct: 60 }), month({ revenue: 1_000, pjPurchases: 5_000 }), p(2033));
    expect(r.taxPaid).toBe(0);
    expect(r.breakdown.creditCarry).toBeGreaterThan(0);
  });

  it('o Simples continua no DAS e alerta quando mais da metade é venda para empresas', () => {
    const r = computeMonth(profile({ regime: 'SIMPLES', b2bSharePct: 70 }), month({ simplesDas: 600 }), p(2033));
    expect(r.taxPaid).toBe(600);
    expect(r.difference).toBe(0);
    expect(r.flags).toContain('SIMPLES_B2B_ALTO');
  });

  it('PF abaixo de R$ 40,5 mil/ano é nanoempreendedor: sem CBS/IBS', () => {
    const r = computeMonth(profile({ regime: 'PF', reductionPct: 60 }), month({ revenue: 3_000 }), p(2033), { annualRevenue: 36_000 });
    expect(r.breakdown.cbs + r.breakdown.ibs).toBe(0);
    expect(r.flags).toContain('PF_NANOEMPREENDEDOR');
  });

  it('PF acima do limite passa a pagar CBS/IBS', () => {
    const r = computeMonth(profile({ regime: 'PF', reductionPct: 60 }), month({ revenue: 6_000 }), p(2033), { annualRevenue: 72_000 });
    expect(r.breakdown.cbs + r.breakdown.ibs).toBeCloseTo(6_000 * 0.265 * 0.4);
    expect(r.flags).toContain('PF_ACIMA_LIMITE_NANO');
  });

  it('setor com regime próprio não é calculado', () => {
    const r = computeMonth(profile({ sector: 'COOPERATIVA' }), month(), p(2033));
    expect(r.status).toBe('A_CONFIRMAR');
    expect(r.impact).toBeNull();
  });
});

describe('reajuste de preço e impacto', () => {
  it('o reajuste sugerido devolve o mesmo resultado do sistema antigo', () => {
    const perfil = profile({ reductionPct: 0 });
    const base = month({ revenue: 50_000, pjPurchases: 8_000, payroll: 10_000 });
    const r = computeMonth(perfil, base, p(2033));
    const reajustado = computeMonth(perfil, { ...base, revenue: base.revenue * (1 + r.priceAdjustmentPct! / 100) }, p(2033));
    const resultadoAntigo = base.revenue - r.taxLegacy;
    const resultadoNovo = base.revenue * (1 + r.priceAdjustmentPct! / 100) - reajustado.taxPaid;
    // O percentual sai arredondado em 2 casas: aceita diferença de até 0,01% do faturamento.
    expect(Math.abs(resultadoNovo - resultadoAntigo)).toBeLessThan(base.revenue * 0.0001 * 2);
  });

  it('agência sem redução tem impacto alto; clínica de saúde com redução fica moderada', () => {
    expect(computeMonth(profile(), month(), p(2033)).impact).toBe('ALTO');
    const clinica = computeMonth(profile({ reductionPct: 60 }), month(), p(2033));
    expect(['BAIXO', 'ATENCAO']).toContain(clinica.impact);
  });

  it('níveis de impacto pelos pontos percentuais do faturamento', () => {
    expect(impactLevel(-0.5)).toBe('FAVORAVEL');
    expect(impactLevel(0)).toBe('BAIXO'); // sem mudança
    expect(impactLevel(0.8)).toBe('BAIXO');
    expect(impactLevel(2.5)).toBe('ATENCAO');
    expect(impactLevel(4)).toBe('ALTO');
  });

  it('o que sobrou = faturamento − impostos − despesas', () => {
    const r = computeMonth(profile(), month({ payroll: 2_000, otherExpenses: 1_000 }), p(2026));
    expect(r.leftover).toBeCloseTo(10_000 - 865 - 3_000);
  });
});

describe('projeção e parâmetros', () => {
  it('projeta 2026 a 2033 e o ISS cai 10% ao ano a partir de 2029', () => {
    const anos = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033].map(p);
    const proj = projectYears(profile(), sumInputs(Array(12).fill(month())), anos);
    expect(proj.map((a) => a.year)).toEqual([2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033]);
    expect(proj[0].taxPaid).toBeCloseTo(proj[0].taxLegacy);
    expect(proj[7].taxPaid).toBeGreaterThan(proj[1].taxPaid);
  });

  it('usa a versão vigente mais recente dos parâmetros', () => {
    const versoes = [
      { ...p(2027), cbsRate: 0.09, validFrom: new Date('2026-01-01') },
      { ...p(2027), cbsRate: 0.085, validFrom: new Date('2026-06-01') },
      { ...p(2027), cbsRate: 0.1, validFrom: new Date('2027-01-01') },
    ];
    expect(resolveParams(versoes, 2027, new Date('2026-07-10')).cbsRate).toBe(0.085);
    expect(resolveParams(versoes, 2027, new Date('2025-12-01')).cbsRate).toBeCloseTo(0.087);
  });
});

describe('documentos e sugestões por CNAE', () => {
  it('valida CPF e CNPJ pelo dígito verificador', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('529.982.247-26')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
    expect(isValidCnpj('11.222.333/0001-82')).toBe(false);
  });

  it('aceita o CNPJ alfanumérico do exemplo oficial da Receita', () => {
    expect(isValidCnpj('12.ABC.345/01DE-35')).toBe(true);
    expect(isValidCnpj('12.ABC.345/01DE-36')).toBe(false);
  });

  it('identifica o tipo de documento', () => {
    expect(documentKind('52998224725')).toBe('CPF');
    expect(documentKind('11222333000181')).toBe('CNPJ');
    expect(documentKind('123')).toBeNull();
  });

  it('sugere redução e setor pelo CNAE', () => {
    expect(suggestReduction('8650-0/03')).toBe(60); // psicologia
    expect(suggestReduction('8513-9/00')).toBe(60); // ensino
    expect(suggestReduction('6911-7/01')).toBe(30); // advocacia
    expect(suggestReduction('7311-4/00')).toBe(0); // publicidade
    expect(suggestSector('6550-2/00')).toBe('OPERADORA_SAUDE');
    expect(suggestSector('4930-2/02')).toBe('TRANSPORTE');
    expect(suggestSector('8650-0/03')).toBe('SERVICOS');
  });
});
