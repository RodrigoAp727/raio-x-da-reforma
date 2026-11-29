import type { Sector } from './types';

export const onlyDocumentChars = (v: string): string => v.toUpperCase().replace(/[^0-9A-Z]/g, '');

export function isValidCpf(value: string): boolean {
  const cpf = value.replace(/\D/g, '');
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const dv = (len: number): number => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(cpf[9]) && dv(10) === Number(cpf[10]);
}

/**
 * CNPJ numérico ou alfanumérico (IN RFB 2.229/2024): os 12 primeiros caracteres
 * podem ser letras; cada caractere vale seu código ASCII − 48 no cálculo.
 */
export function isValidCnpj(value: string): boolean {
  const cnpj = onlyDocumentChars(value);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
  const dv = (base: string): number => {
    let sum = 0;
    let weight = 2;
    for (let i = base.length - 1; i >= 0; i--) {
      sum += (base.charCodeAt(i) - 48) * weight;
      weight = weight === 9 ? 2 : weight + 1;
    }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = dv(cnpj.slice(0, 12));
  const d2 = dv(cnpj.slice(0, 12) + d1);
  return d1 === Number(cnpj[12]) && d2 === Number(cnpj[13]);
}

export function documentKind(value: string): 'CPF' | 'CNPJ' | null {
  const clean = onlyDocumentChars(value);
  if (clean.length === 11 && isValidCpf(clean)) return 'CPF';
  if (clean.length === 14 && isValidCnpj(clean)) return 'CNPJ';
  return null;
}

/** Redução sugerida pela divisão do CNAE: 85 educação e 86 saúde = 60%; 69 e 71 = 30%. */
export function suggestReduction(cnae?: string | null): number {
  const division = (cnae ?? '').replace(/\D/g, '').slice(0, 2);
  if (division === '85' || division === '86') return 60;
  if (division === '69' || division === '71') return 30;
  return 0;
}

/** Setor sugerido pelo CNAE; setores com regime próprio ficam "a confirmar". */
export function suggestSector(cnae?: string | null): Sector {
  const digits = (cnae ?? '').replace(/\D/g, '');
  const division = Number(digits.slice(0, 2));
  if (digits.startsWith('6550')) return 'OPERADORA_SAUDE';
  if (division >= 64 && division <= 66) return 'FINANCEIRO';
  if (division === 68 || digits.startsWith('4110')) return 'IMOBILIARIO';
  if (division >= 49 && division <= 51) return 'TRANSPORTE';
  if ((division >= 1 && division <= 33) || (division >= 45 && division <= 47)) return 'COMERCIO_INDUSTRIA';
  return 'SERVICOS';
}
