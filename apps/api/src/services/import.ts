import ExcelJS from 'exceljs';
import { parse as parseCsv } from 'csv-parse/sync';
import { z } from 'zod';
import { documentKind, onlyDocumentChars, suggestReduction, suggestSector } from '../engine';

/** Colunas aceitas na planilha (cabeçalho sem acento e sem diferença de maiúsculas). */
const HEADERS = ['nome', 'cpf/cnpj', 'regime', 'cnae', 'faturamento', 'compras', 'b2b', 'reducao'] as const;

const REGIMES: Record<string, 'PF' | 'MEI' | 'SIMPLES' | 'PRESUMIDO' | 'REAL'> = {
  'pf': 'PF', 'pessoa fisica': 'PF', 'autonomo': 'PF',
  'mei': 'MEI',
  'simples': 'SIMPLES', 'simples nacional': 'SIMPLES',
  'presumido': 'PRESUMIDO', 'lucro presumido': 'PRESUMIDO',
  'real': 'REAL', 'lucro real': 'REAL',
};

const normalize = (v: unknown): string =>
  String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/** Aceita "1.234,56", "1234.56" e números. */
export function parseBrNumber(v: unknown): number {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').replace(/[R$\s%]/g, '');
  if (!s) return 0;
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(normalized);
  if (Number.isNaN(n)) throw new Error(`número inválido: "${v}"`);
  return n;
}

export const importRowSchema = z.object({
  name: z.string().min(2, 'nome obrigatório'),
  document: z.string(),
  regime: z.enum(['PF', 'MEI', 'SIMPLES', 'PRESUMIDO', 'REAL']),
  cnae: z.string().optional(),
  monthlyRevenue: z.number().min(0),
  monthlyPurchases: z.number().min(0),
  b2bSharePct: z.number().min(0).max(100),
  reductionPct: z.number().min(0).max(100),
});
export type ImportRow = z.infer<typeof importRowSchema> & { sector: ReturnType<typeof suggestSector> };

export interface ImportResult {
  valid: ImportRow[];
  errors: { line: number; message: string }[];
}

async function readRows(buffer: Buffer, filename: string): Promise<Record<string, unknown>[]> {
  if (filename.toLowerCase().endsWith('.csv')) {
    const text = buffer.toString('utf8').replace(/^﻿/, '');
    const delimiter = (text.split('\n')[0].match(/;/g)?.length ?? 0) > 0 ? ';' : ',';
    return parseCsv(text, { columns: true, skip_empty_lines: true, delimiter, trim: true });
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = wb.worksheets[0];
  if (!sheet) return [];
  const headers: string[] = [];
  sheet.getRow(1).eachCell((cell, col) => (headers[col] = String(cell.text)));
  const rows: Record<string, unknown>[] = [];
  sheet.eachRow((row, n) => {
    if (n === 1) return;
    const obj: Record<string, unknown> = {};
    row.eachCell((cell, col) => (obj[headers[col]] = cell.value instanceof Object && 'result' in cell.value ? cell.value.result : cell.value));
    if (Object.values(obj).some((v) => String(v ?? '').trim())) rows.push(obj);
  });
  return rows;
}

export async function parseClientSheet(buffer: Buffer, filename: string): Promise<ImportResult> {
  const raw = await readRows(buffer, filename);
  const result: ImportResult = { valid: [], errors: [] };
  if (raw.length && !HEADERS.every((h) => Object.keys(raw[0]).some((k) => normalize(k) === h))) {
    result.errors.push({ line: 1, message: `Cabeçalho esperado: ${HEADERS.join(', ')}` });
    return result;
  }
  raw.forEach((row, i) => {
    const line = i + 2;
    const get = (h: (typeof HEADERS)[number]): unknown => row[Object.keys(row).find((k) => normalize(k) === h) ?? ''];
    try {
      const document = onlyDocumentChars(String(get('cpf/cnpj') ?? ''));
      if (!documentKind(document)) throw new Error('CPF/CNPJ inválido');
      const regime = REGIMES[normalize(get('regime'))];
      if (!regime) throw new Error(`regime desconhecido: "${get('regime')}"`);
      const cnae = String(get('cnae') ?? '').trim() || undefined;
      const reducaoInformada = String(get('reducao') ?? '').trim();
      const parsed = importRowSchema.parse({
        name: String(get('nome') ?? '').trim(),
        document,
        regime,
        cnae,
        monthlyRevenue: parseBrNumber(get('faturamento')),
        monthlyPurchases: parseBrNumber(get('compras')),
        b2bSharePct: parseBrNumber(get('b2b')),
        reductionPct: reducaoInformada ? parseBrNumber(reducaoInformada) : suggestReduction(cnae),
      });
      result.valid.push({ ...parsed, sector: suggestSector(cnae) });
    } catch (e) {
      const message = e instanceof z.ZodError ? e.issues.map((x) => x.message).join('; ') : (e as Error).message;
      result.errors.push({ line, message });
    }
  });
  return result;
}
