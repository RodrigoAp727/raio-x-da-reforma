import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

const DEMO = [
  { email: 'admin@exemplo.com', label: 'Admin do escritório' },
  { email: 'contador@exemplo.com', label: 'Contador' },
  { email: 'ana@exemplo.com', label: 'Cliente: psicóloga' },
  { email: 'clinica@exemplo.com', label: 'Cliente: clínica TEA' },
];

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      const user = await login(email, password);
      navigate(user.role === 'CLIENT' ? '/app' : '/escritorio', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-50 via-white to-slate-100 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <img src="/icon.svg" alt="" className="h-11 w-11" />
          <div>
            <div className="text-xl font-extrabold tracking-tight">Raio-X da Reforma</div>
            <div className="text-sm text-slate-500">Seus impostos na Reforma Tributária</div>
          </div>
        </div>

        <form onSubmit={submit} className="card space-y-4" noValidate>
          <div>
            <label className="label" htmlFor="email">E-mail</label>
            <input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="senha">Senha</label>
            <input id="senha" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
          <button className="btn-primary w-full" disabled={sending || !email || !password} type="submit">
            {sending ? 'Entrando…' : 'Entrar'}
          </button>
        </form>

        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white/70 p-4 text-sm">
          <div className="mb-2 font-semibold text-slate-700">Contas de demonstração · senha <code>Senha@123</code></div>
          <div className="grid grid-cols-1 gap-1.5">
            {DEMO.map((d) => (
              <button
                key={d.email}
                type="button"
                className="flex justify-between rounded-lg px-2 py-1 text-left hover:bg-slate-100"
                onClick={() => {
                  setEmail(d.email);
                  setPassword('Senha@123');
                }}
              >
                <span>{d.label}</span>
                <span className="text-slate-400">{d.email}</span>
              </button>
            ))}
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">
          Ao entrar você concorda com os <Link className="underline" to="/termos">termos de uso</Link>.
        </p>
      </div>
    </div>
  );
}
