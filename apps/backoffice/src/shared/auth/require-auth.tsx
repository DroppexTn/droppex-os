import { Navigate, Outlet, useLocation } from 'react-router';
import { safeRedirect } from './redirect';
import { useSession } from './session-store';

/** Espace connecté : sans session, retour à la connexion avec l'adresse demandée. */
export function RequireAuth() {
  const status = useSession((state) => state.status);
  const location = useLocation();
  if (status !== 'authenticated') {
    const redirect = `${location.pathname}${location.search}`;
    const query = redirect === '/' ? '' : `?redirect=${encodeURIComponent(redirect)}`;
    return <Navigate to={`/login${query}`} replace />;
  }
  return <Outlet />;
}

/** Écrans de connexion : une session ouverte renvoie vers l'application. */
export function RequireAnonymous() {
  const status = useSession((state) => state.status);
  const location = useLocation();
  if (status === 'authenticated') {
    const redirect = new URLSearchParams(location.search).get('redirect');
    return <Navigate to={safeRedirect(redirect)} replace />;
  }
  return <Outlet />;
}
