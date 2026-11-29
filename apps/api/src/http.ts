import type { ErrorRequestHandler, Request } from 'express';
import { ZodError, type ZodTypeAny, type z } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export const notFound = (what = 'Registro'): HttpError => new HttpError(404, `${what} não encontrado`);

/** Valida e tipa uma parte da requisição com zod. */
export function parse<S extends ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  return schema.parse(data);
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, details: err.details });
    return;
  }
  if ((err as { code?: string }).code === 'P2002') {
    res.status(409).json({ error: 'Já existe um registro com esses dados' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Erro interno' });
};

export const monthParam = (req: Request, name = 'month'): Date => {
  const raw = String(req.params[name] ?? req.query[name] ?? '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) throw new HttpError(400, 'Mês deve estar no formato AAAA-MM');
  return new Date(`${raw}-01T00:00:00Z`);
};

export const monthKey = (d: Date): string => d.toISOString().slice(0, 7);
