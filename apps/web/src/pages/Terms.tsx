import { Link } from 'react-router-dom';

export function Terms() {
  return (
    <div className="mx-auto max-w-2xl p-6">
      <Link to="/" className="text-sm text-brand">← Voltar</Link>
      <h1 className="mt-4 text-2xl font-extrabold">Termos de uso</h1>
      <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
        <p>
          O Raio-X da Reforma apresenta <strong>estimativas</strong> de impostos com base nas regras da Reforma Tributária
          (EC 132/2023 e LC 214/2025) e em alíquotas de referência que ainda podem mudar. As estimativas
          <strong> não substituem a análise do contador</strong> responsável.
        </p>
        <p>
          Os dados informados são usados apenas para calcular as estimativas e ficam restritos ao seu escritório de
          contabilidade. Cada cliente vê somente os próprios dados. As alterações feitas pela equipe do escritório
          ficam registradas.
        </p>
        <p>
          Em conformidade com a LGPD, você pode pedir ao seu escritório a correção ou a exclusão dos seus dados.
        </p>
      </div>
    </div>
  );
}
