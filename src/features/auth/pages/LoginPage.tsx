import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useApp } from '../../../app/providers/useApp';
import { BrandMark } from '../../../shared/components/BrandMark';
import {
  clearLoginAttempts,
  formatSafeAuthError,
  getLoginLockoutRemainingSeconds,
  recordLoginFailure,
} from '../lib/localAuthSecurity';

/**
 * Partner authentication view enforcing credential verification, password masking, and attempt throttling.
 */
export function LoginPage() {
  const location = useLocation();
  const { mode, session, isAuthReady, publicMeta, signInWithPassword, signInLocalPartner } =
    useApp();

  const [email, setEmail] = useState('');
  const [selectedSlug, setSelectedSlug] = useState('nahuel');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(() => getLoginLockoutRemainingSeconds());

  useEffect(() => {
    if (lockoutSeconds <= 0) return;

    const timer = window.setInterval(() => {
      setLockoutSeconds(getLoginLockoutRemainingSeconds());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [lockoutSeconds]);

  const redirectTo =
    typeof (location.state as { from?: unknown } | null)?.from === 'string'
      ? (location.state as { from: string }).from
      : '/admin';

  if (isAuthReady && session) {
    return <Navigate to={redirectTo} replace />;
  }

  const effectiveSlug = publicMeta.sellers.some((seller) => seller.sellerSlug === selectedSlug)
    ? selectedSlug
    : (publicMeta.sellers[0]?.sellerSlug ?? 'nahuel');

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    const activeLockout = getLoginLockoutRemainingSeconds();
    if (activeLockout > 0) {
      setLockoutSeconds(activeLockout);
      setErrorMessage(`Por seguridad, esperá ${activeLockout}s antes de volver a intentar.`);
      return;
    }

    if (password.trim().length === 0) {
      setErrorMessage('Ingresá tu clave de acceso.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'supabase') {
        await signInWithPassword(email.trim().toLowerCase(), password);
      } else {
        await signInLocalPartner(effectiveSlug, password);
      }
      clearLoginAttempts();
      setLockoutSeconds(0);
    } catch (error) {
      const failure = recordLoginFailure();
      if (failure.lockoutSeconds > 0) {
        setLockoutSeconds(failure.lockoutSeconds);
        setErrorMessage(
          `Demasiados intentos fallidos. Ingreso bloqueado durante ${failure.lockoutSeconds}s.`,
        );
      } else {
        setErrorMessage(
          `${formatSafeAuthError(error)} (Intentos restantes: ${failure.attemptsRemaining})`,
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const isLocked = lockoutSeconds > 0;

  return (
    <div className="min-h-dvh flex flex-col justify-center bg-surface px-4 py-8 text-ink">
      <div className="mx-auto w-full max-w-md space-y-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Volver al catálogo
        </Link>

        <section className="rounded-2xl border border-line bg-card p-6 space-y-5 shadow-sm">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <BrandMark
                logoUrl={publicMeta.settings.brandLogoUrl}
                businessName={publicMeta.settings.businessName}
                sizeClass="h-10 w-10"
              />
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  mode === 'supabase'
                    ? 'bg-ok-soft text-ok'
                    : 'bg-surface border border-line text-muted'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {mode === 'supabase' ? 'Acceso protegido' : 'Acceso local'}
              </span>
            </div>
            <h1 className="text-xl font-bold tracking-tight pt-1">Ingreso privado</h1>
            <p className="text-xs text-muted">
              {publicMeta.settings.businessName} · Área restringida para socios autorizados.
            </p>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {errorMessage}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'supabase' ? (
              <div className="space-y-1">
                <label htmlFor="login-email" className="block text-xs font-semibold">
                  Correo electrónico
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  disabled={isLocked || isSubmitting}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="socio@grama.app"
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand disabled:opacity-60"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label htmlFor="login-partner" className="block text-xs font-semibold">
                  Socio
                </label>
                <select
                  id="login-partner"
                  disabled={isLocked || isSubmitting}
                  value={effectiveSlug}
                  onChange={(e) => setSelectedSlug(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand disabled:opacity-60"
                >
                  {publicMeta.sellers.map((seller) => (
                    <option key={seller.id} value={seller.sellerSlug}>
                      {seller.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="login-password" className="block text-xs font-semibold">
                {mode === 'supabase' ? 'Contraseña' : 'Clave de acceso'}
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  disabled={isLocked || isSubmitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-line bg-surface py-2.5 pl-3 pr-11 text-sm outline-none focus:border-brand disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-ink cursor-pointer"
                  aria-label={showPassword ? 'Ocultar clave' : 'Ver clave'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || isLocked}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink transition hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              {isLocked
                ? `Bloqueado (${lockoutSeconds}s)`
                : isSubmitting
                  ? 'Verificando...'
                  : 'Ingresar al panel'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
