import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AlertList, ImpactBadge } from './components/ui';
import { brl, formatDocument, monthLong, monthShort, parseMoney, pct } from './lib/format';

describe('formatação brasileira', () => {
  it('formata reais e percentuais', () => {
    expect(brl(1234.5).replace(/\s/g, ' ')).toBe('R$ 1.234,50');
    expect(pct(12.345)).toBe('12,3%');
    expect(pct(null)).toBe('–');
  });

  it('lê valores digitados no padrão brasileiro', () => {
    expect(parseMoney('1.234,56')).toBe(1234.56);
    expect(parseMoney('R$ 80.000,00')).toBe(80000);
    expect(parseMoney('1500.5')).toBe(1500.5);
    expect(parseMoney('')).toBe(0);
  });

  it('formata meses e documentos', () => {
    expect(monthShort('2026-11')).toBe('nov/26');
    expect(monthLong('2027-01')).toBe('janeiro de 2027');
    expect(formatDocument('52998224725')).toBe('529.982.247-25');
    expect(formatDocument('11222333000181')).toBe('11.222.333/0001-81');
  });
});

describe('componentes', () => {
  it('mostra o nível de impacto em português', () => {
    render(<ImpactBadge impact="ATENCAO" />);
    expect(screen.getByText('Atenção')).toBeInTheDocument();
  });

  it('lista os alertas com título e mensagem', () => {
    render(<AlertList alerts={[{ level: 'alto', code: 'X', title: 'Contratos sem cláusula', message: 'Renegocie antes de 2027.' }]} />);
    expect(screen.getByText(/Contratos sem cláusula/)).toBeInTheDocument();
    expect(screen.getByText('Renegocie antes de 2027.')).toBeInTheDocument();
  });
});
