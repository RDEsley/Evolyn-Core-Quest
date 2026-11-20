import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { EmailVerificationGate, useEmailStatus } from '@/components/auth/EmailVerification';
import { readAuthFromState, resolvePostAuthPath } from '@/lib/auth-redirect';

export function ProtectedRoute() {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();
  const emailStatus = useEmailStatus(isAuthenticated ? user?.id : undefined);

  if (loading) {
    return null;
  }

  if (!isAuthenticated) {
    // Cold start e deep links deslogados → /welcome (não abrir LoginSheet).
    // /login e /register ficam só em rotas públicas explícitas.
    return <Navigate to="/welcome" state={{ from: location }} replace />;
  }

  // Contas novas só entram depois de confirmar o email; contas antigas recebem apenas o aviso no perfil.
  if (user && emailStatus?.required && !emailStatus.verified) {
    return <EmailVerificationGate email={user.email} />;
  }

  if (user && !user.onboarding_completed && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  if (user?.onboarding_completed && location.pathname === '/onboarding') {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return null;
  }

  if (isAuthenticated) {
    const target = resolvePostAuthPath(
      readAuthFromState(location.state),
      Boolean(user?.onboarding_completed),
    );
    return <Navigate to={target} replace />;
  }

  return <Outlet />;
}
