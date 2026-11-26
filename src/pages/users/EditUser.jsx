import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import NavBar from '../../components/NavBar';
import Header from '../../components/Header';
import PageNav from '../../components/PageNav';
import useThemeStore from '../../stores/useThemeStore';
import useToastStore from '../../stores/useToastStore';
import { usePermissions } from '../../permissions/usePermissions';
import UserModal from './UserModal';
import './Users.css';

export default function EditUser() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { theme } = useThemeStore();
  const { showToast } = useToastStore();
  const { can } = usePermissions();
  const [nav, setNav] = useState(false);
  const returnPath = can('users.view') ? '/settings/users' : '/profile';
  const close = useCallback(() => navigate(returnPath, { replace: true }), [navigate, returnPath]);
  useEffect(() => {
    document.title = 'Otelex | Edit User';
    window.scrollTo(0, 0);
  }, [id]);

  return (
    <div className={`main-container theme-${theme}`}>
      <Header setNav={setNav} nav={nav} />
      <NavBar setNav={setNav} nav={nav} />
      <main className="page-content um-edit-content">
        <PageNav pageTitle="Edit User" links={[
          { label: 'Dashboard', to: '/' },
          ...(can('users.view') ? [{ label: 'User Management', to: '/settings/users' }] : []),
          { label: 'Edit User', active: true },
        ]} />
        {/^\d+$/.test(id || '') && Number.isSafeInteger(Number(id)) && Number(id) > 0 ? (
          <UserModal key={id} page open editId={String(Number(id))} onClose={close} onSuccess={msg => showToast(msg, 'success')} />
        ) : (
          <div className={`um-editor-page theme-${theme}`}>
            <div className="um-perm-load-error" role="alert">Invalid user ID. <button type="button" onClick={close}>Go back</button></div>
          </div>
        )}
      </main>
    </div>
  );
}
