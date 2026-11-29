const brlFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brlShort = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

export const brl = (v: number | null | undefined): string => brlFormatter.format(v ?? 0);
export const brl0 = (v: number | null | undefined): string => brlShort.format(v ?? 0);

/** Valor compacto para eixos de gráfico: R$ 12 mil, R$ 1,2 mi. */
export function brlCompact(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (abs >= 1_000) return `R$ ${(v / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`;
  return brl0(v);
}

export const pct = (v: number | null | undefined, digits = 1): string =>
  v == null ? '–' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: 0 })}%`;

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "2026-11" → "nov/26" */
export const monthShort = (key: string): string => `${MESES[Number(key.slice(5, 7)) - 1]}/${key.slice(2, 4)}`;
/** "2026-11" → "novembro de 2026" */
export const monthLong = (key: string): string => `${MESES_LONGOS[Number(key.slice(5, 7)) - 1]} de ${key.slice(0, 4)}`;

export function formatDocument(doc: string): string {
  if (doc.length === 11) return doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (doc.length === 14) return doc.replace(/(\w{2})(\w{3})(\w{3})(\w{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return doc;
}

/** Converte "1.234,56" ou "1234.56" em número. */
export function parseMoney(v: string): number {
  const s = v.replace(/[R$\s]/g, '');
  if (!s) return 0;
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) ? n : 0;
}

export const REGIME_LABEL: Record<string, string> = {
  PF: 'Pessoa física',
  MEI: 'MEI',
  SIMPLES: 'Simples Nacional',
  PRESUMIDO: 'Lucro Presumido',
  REAL: 'Lucro Real',
};

export const SECTOR_LABEL: Record<string, string> = {
  SERVICOS: 'Serviços',
  FINANCEIRO: 'Financeiro',
  IMOBILIARIO: 'Imobiliário',
  OPERADORA_SAUDE: 'Operadora de saúde',
  COOPERATIVA: 'Cooperativa',
  TRANSPORTE: 'Transporte',
  COMERCIO_INDUSTRIA: 'Comércio/indústria',
};
