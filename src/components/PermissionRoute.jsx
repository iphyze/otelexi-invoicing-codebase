import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import useAuthStore from '../stores/useAuthStore';
import useThemeStore from '../stores/useThemeStore';
import { usePermissions, usePermissionStore } from '../permissions/usePermissions';
import { routePermissions } from '../permissions/access';
import SessionLoader from './SessionLoader';

export default function PermissionRoute({ path, children }) {
  const user = useAuthStore(state => state.user);
  const theme = useThemeStore(state => state.theme);
  const { ready, can } = usePermissions();
  const { status, error, accountId, refresh, contentVersion } = usePermissionStore();
  if (!routePermissions[path]) return <Navigate to="/profile" replace />;
  if (!ready) {
    if (status !== 'error' || accountId !== String(user?.id)) return <SessionLoader />;
    if (path === '/profile') return children; // personal account recovery remains reachable
    return <div className={`main-container theme-${theme}`}><div className="page-content" role="alert" style={{padding: '2rem'}}>
      <h2>Permissions unavailable</h2><p>{error}</p><button type="button" onClick={() => refresh(user.id)}>Retry</button> <Link to="/profile">My Profile</Link>
    </div></div>;
  }
  if (!can(routePermissions[path])) {
    if (path === '/') return <Navigate to="/profile" replace />;
    return <div className={`main-container theme-${theme}`}><div className="page-content" role="alert" style={{padding: '2rem'}}>
      <h2>Access denied</h2><p>You do not have the required permissions for this page.</p><Link to="/profile">Return to My Profile</Link>
    </div></div>;
  }
  return <React.Fragment key={`${accountId}:${contentVersion}`}>{children}</React.Fragment>;
}
