import { usePermissions } from '../../permissions/usePermissions';
// pages/users/UserModal.jsx
import React, { useState, useEffect, useRef, useId } from 'react';
import { createPortal } from 'react-dom';
import useThemeStore from '../../stores/useThemeStore';
import useUserStore from '../../stores/useUserStore';
import userService from '../../services/userService';
import PermissionMatrix from './PermissionMatrix';

const ROLE_OPTS = [
  { value: 'super_admin', label: 'Super Admin', icon: 'fa-crown', desc: 'Full access template.' },
  { value: 'admin', label: 'Admin', icon: 'fa-shield-halved', desc: 'Daily operations template.' },
  { value: 'sales', label: 'Sales', icon: 'fa-handshake', desc: 'Clients and sales template.' },
  { value: 'accounting', label: 'Accounting', icon: 'fa-calculator', desc: 'Payments and reports template.' },
];

const UserModal = ({ open, editId = null, page = false, onClose, onSuccess }) => {
  const { theme } = useThemeStore();
  const { createUser, editUser } = useUserStore();
  const isEdit = editId !== null;
  const fieldId = useId();
  const { can } = usePermissions();
  const canAssign = can('users.assign_permissions');

  const [mounted, setMounted] = useState(false);
  const [active, setActive]   = useState(false);
  const timer = useRef(null);

  const [form, setFormState] = useState({ name: '', email: '', password: '', role: 'sales', is_active: 1 });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);
  const errorRef = useRef(null);
  const [options, setOptions] = useState(null);
  const [permissionError, setPermissionError] = useState('');
  const [retry, setRetry] = useState(0);
  const [permissionSource, setPermissionSource] = useState('role_template');
  const [selectedPermissions, setSelectedPermissions] = useState([]);
  const targetId = editId;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setOptions(null);
    setPermissionError('');
    setPermissionSource('role_template');
    setSelectedPermissions([]);
    userService.getPermissionOptions(targetId).then(({ data }) => {
      if (cancelled) return;
      const result = data.data;
      const target = result.target;
      if (isEdit && (!target || String(target.id) !== String(targetId))) {
        throw new Error('Unable to load the requested user.');
      }
      if (target) {
        setFormState((current) => ({ ...current, name: target.name, email: target.email, role: target.role, is_active: Number(target.is_active) }));
        setPermissionSource(target.permission_state.source);
        setSelectedPermissions(target.permission_state.permissions);
      } else {
        const grantable = new Set(result.assignable_permissions || []);
        const eligible = ROLE_OPTS.filter(r => result.templates[r.value].every(key => grantable.has(key)));
        const role = eligible.find(r => r.value === 'sales')?.value || eligible[0]?.value || 'sales';
        const defaults = result.templates[role];
        setFormState(current => ({ ...current, role }));
        setSelectedPermissions(defaults.filter(key => grantable.has(key)));
        if (canAssign && !defaults.every(key => grantable.has(key))) setPermissionSource('custom');
      }
      setOptions(result);
    }).catch((error) => {
      if (!cancelled) setPermissionError(error.response?.data?.message || 'Unable to load user permissions. Please try again.');
    });
    return () => { cancelled = true; };
  }, [open, targetId, retry, canAssign, isEdit]);

  useEffect(() => {
    if (!open || !options || page) return;
    const focusTimer = setTimeout(() => nameRef.current?.focus(), 120);
    return () => clearTimeout(focusTimer);
  }, [open, options, page]);

  useEffect(() => {
    if (errors._global) errorRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [errors._global]);

  const templateAllowed = role => Boolean(options?.templates[role]?.every(key => options.assignable_permissions.includes(key)));
  const resetDefaults = role => {
    const defaults = options.templates[role];
    const grantable = defaults.filter(key => options.assignable_permissions.includes(key));
    setSelectedPermissions(grantable);
    setPermissionSource(grantable.length === defaults.length ? 'role_template' : 'custom');
  };
  const changeRole = (role) => {
    if (isEdit && !canAssign) return;
    if (!canAssign && !templateAllowed(role)) return;
    set('role', role);
    if (permissionSource === 'role_template') resetDefaults(role);
  };
  const permissionPayload = () => !canAssign ? {} : permissionSource === 'custom'
    ? { permission_source: 'custom', permissions: selectedPermissions }
    : { permission_source: 'role_template' };

  useEffect(() => {
    if (open) {
      clearTimeout(timer.current);
      setFormState({ name: '', email: '', password: '', role: 'sales', is_active: 1 });
      setErrors({});
      setShowPassword(false);
      if (page) return;
      setMounted(true);
      requestAnimationFrame(() => requestAnimationFrame(() => setActive(true)));

    } else {
      setActive(false);
    }
  }, [open, page, targetId]);

  useEffect(() => {
    if (mounted && !active) {
      timer.current = setTimeout(() => setMounted(false), 300);
      return () => clearTimeout(timer.current);
    }
  }, [active, mounted]);

  useEffect(() => {
    if (!open || page) return;
    const h = (e) => { if (e.key === 'Escape' && !saving) onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [open, saving, page, onClose]);

  const set = (key, val) => {
    setFormState((f) => ({ ...f, [key]: val }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: '' }));
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim())  e.name = 'Name is required.';
    if (form.name.trim().length < 2) e.name = 'Name must be at least 2 characters.';
    if (!form.email.trim()) e.email = 'Email is required.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Invalid email format.';
    if (!isEdit || form.password) {
      if (!isEdit && !form.password) e.password = 'Password is required.';
      if (form.password && form.password.length < 12) e.password = 'Password must be at least 12 characters.';
      const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((rx) => rx.test(form.password)).length;
      if (form.password && form.password.length < 16 && classes < 3) e.password = 'Use at least 3 character types, or a 16+ character passphrase.';
    }
    if (!form.role) e.role = 'Please select a role.';
    return e;
  };

  const handleSubmit = async () => {
    if (!options || saving || !can(isEdit ? 'users.update' : 'users.create')) return;
    if (!isEdit && !canAssign && !templateAllowed(form.role)) { setErrors({ _global: 'No eligible role template. Ask an administrator with the relevant permissions to create this account.' }); return; }
    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      if (page) nameRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setSaving(true);
    try {
      if (isEdit) {
        const payload = { id: options.target.id, expected_permission_revision: options.target.permission_revision, name: form.name, email: form.email, role: form.role, is_active: Number(form.is_active), ...permissionPayload() };
        if (form.password) payload.password = form.password;
        const res = await editUser(payload);
        onSuccess(res.message || 'User updated successfully.');
      } else {
        const res = await createUser({ name: form.name, email: form.email, password: form.password, role: form.role, is_active: Number(form.is_active), ...permissionPayload() });
        onSuccess(res.message || 'User created successfully.');
      }
      onClose();
    } catch (err) {
      setErrors({ _global: err.response?.data?.message || 'Something went wrong.' });
    } finally { setSaving(false); }
  };

  if (!page && !mounted) return null;

  const body = (
        <div className={page ? "um-page-body" : "so-body um-body"}>
          {errors._global && (
            <div className="um-global-error" role="alert" ref={errorRef}><i className="fas fa-circle-exclamation" /> {errors._global}</div>
          )}

          {page && permissionError && <div className="um-perm-load-error" role="alert"><span>{permissionError}</span><button type="button" onClick={() => setRetry(n => n + 1)}>Retry</button></div>}
          {page && !options && !permissionError && <div className="um-perm-empty um-page-loading" role="status"><i className="fas fa-spinner fa-spin" /> Loading user details…</div>}
          {(!page || options) && <>
          <div className="um-account-layout">
            <section className="um-form-section um-account-section" aria-label="Account details">
              {page && <div className="um-section-title"><span className="um-section-icon"><i className="fas fa-user" /></span><div><h3>Account details</h3><p>Manage the user's identity and sign-in credentials.</p></div></div>}
          {/* Name */}
          <div className="um-field">
            <label className="um-label" htmlFor={`${fieldId}-name`}>Full Name <span className="um-req">*</span></label>
            <input
              ref={nameRef}
              id={`${fieldId}-name`}
              disabled={!options || saving}
              className={`um-input theme-${theme} ${errors.name ? 'has-error' : ''}`}
              placeholder="e.g. Adebayo Johnson"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
            />
            {errors.name && <span className="um-error"><i className="fas fa-circle-exclamation" /> {errors.name}</span>}
          </div>

          {/* Email */}
          <div className="um-field">
            <label className="um-label" htmlFor={`${fieldId}-email`}>Email Address <span className="um-req">*</span></label>
            <input
              type="email"
              id={`${fieldId}-email`}
              disabled={!options || saving}
              className={`um-input theme-${theme} ${errors.email ? 'has-error' : ''}`}
              placeholder="user@otelexng.com"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
            />
            {errors.email && <span className="um-error"><i className="fas fa-circle-exclamation" /> {errors.email}</span>}
          </div>

          {/* Password */}
          <div className="um-field">
            <label className="um-label" htmlFor={`${fieldId}-password`}>
              Password {isEdit && <span className="um-hint">Leave blank to keep current</span>}
              {!isEdit && <span className="um-req">*</span>}
            </label>
            <div className="um-password-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                id={`${fieldId}-password`}
                disabled={!options || saving}
                className={`um-input theme-${theme} ${errors.password ? 'has-error' : ''}`}
                placeholder={isEdit ? 'Enter new password to change...' : 'Min. 12 chars; strong passphrase recommended'}
                value={form.password}
                onChange={(e) => set('password', e.target.value)}
              />
              <button type="button" className="um-toggle-pw" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((v) => !v)}>
                <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
              </button>
            </div>
            {errors.password && <span className="um-error"><i className="fas fa-circle-exclamation" /> {errors.password}</span>}
            {!isEdit && (
              <p className="um-pw-hint">Use at least 12 characters and 3 character types, or a passphrase of 16+ characters.</p>
            )}
          </div>

            </section>
            <section className="um-form-section um-role-section" aria-label="Role and account status">
              {page && <div className="um-section-title"><span className="um-section-icon"><i className="fas fa-user-shield" /></span><div><h3>Role &amp; account status</h3><p>Choose a starting template and manage account access.</p></div></div>}
          {/* Role */}
          <div className="um-field">
            <label className="um-label">Role <span className="um-req">*</span></label>
            <div className="um-role-grid">
              {ROLE_OPTS.map((r) => (
                <button
                  key={r.value} type="button" aria-pressed={form.role === r.value}
                  className={`um-role-btn theme-${theme} ${form.role === r.value ? 'is-active' : ''}`}
                  onClick={() => changeRole(r.value)}
                  disabled={!options || saving || (isEdit && !canAssign) || (!canAssign && !templateAllowed(r.value))}
                >
                  <span className="um-role-icon"><i className={`fas ${r.icon}`} /></span>
                  {form.role === r.value && <i className="fas fa-circle-check um-role-selected" aria-hidden="true" />}
                  <strong>{r.label}</strong>
                  <span>{r.desc}</span>
                </button>
              ))}
            </div>
            {errors.role && <span className="um-error"><i className="fas fa-circle-exclamation" /> {errors.role}</span>}
          </div>

          <p className="um-perm-role-hint">Roles provide starting permissions. Custom selections stay unchanged when the role changes.</p>
          {/* Status toggle */}
          <div className="um-field">
            <label className="um-label">Account Status</label>
            <div className="um-status-toggle">
              <button
                type="button" role="switch" aria-checked={Boolean(form.is_active)} aria-label="Account active"
                className={`um-status-btn ${form.is_active ? 'is-active' : ''} theme-${theme}`}
                onClick={() => set('is_active', form.is_active ? 0 : 1)}
                disabled={!options || saving || (isEdit && !can(form.is_active ? 'users.deactivate' : 'users.activate'))}
              >
                <div className="um-status-track">
                  <div className="um-status-thumb" />
                </div>
                <span>{form.is_active ? 'Active — user can log in' : 'Inactive — user cannot log in'}</span>
              </button>
            </div>
          </div>
            </section>
          </div>
          <section className="um-form-section um-access-section" aria-label="Permission assignment">
          <div className="um-perm-rollout"><i className="fas fa-circle-info" /> <span>Permissions determine business access. You may only assign permissions you hold; role defaults that exceed your grants are limited to your assignable permissions as a custom selection.</span></div>
          {permissionError ? (
            <div className="um-perm-load-error" role="alert"><span>{permissionError}</span><button type="button" onClick={() => setRetry((n) => n + 1)}>Retry</button></div>
          ) : !options ? (
            <p className="um-perm-empty" role="status"><i className="fas fa-spinner fa-spin" /> Loading permissions…</p>
          ) : (
            canAssign ? <PermissionMatrix catalogue={options.catalogue.filter(entry => options.assignable_permissions.includes(entry.permission_key))} selected={selectedPermissions} source={permissionSource}
              theme={theme} disabled={saving}
              onChange={(keys) => { setPermissionSource('custom'); setSelectedPermissions(keys); }}
              onReset={() => resetDefaults(form.role)} /> : <p className="um-perm-role-hint">You can manage account details, but cannot assign custom permissions or change an existing account’s role.</p>
          )}

          </section>
          </>}
        </div>
  );
  const actions = (
        <div className="um-footer">
          <button className="um-btn um-cancel" onClick={onClose} disabled={saving} type="button">Cancel</button>
          <button className="um-btn um-submit" onClick={handleSubmit} disabled={saving || !options || !can(isEdit ? 'users.update' : 'users.create')} type="button">
            {saving
              ? <><span className="um-spinner" /> {isEdit ? 'Saving...' : 'Creating...'}</>
              : <><i className={`fas ${isEdit ? 'fa-floppy-disk' : 'fa-user-plus'}`} /> {isEdit ? 'Save Changes' : 'Create User'}</>
            }
          </button>
        </div>
  );

  if (page) return (
    <div className={`um-editor-page theme-${theme}`}>
      <div className="um-page-intro">
        <div className="um-page-identity">
          <span className="um-page-avatar" aria-hidden="true"><i className="fas fa-user-pen" /></span>
          <div><h2>{options ? `Editing ${options.target.name}` : 'Edit user account'}</h2><p>{options ? options.target.email : 'Manage account details and granular permissions.'}</p></div>
        </div>
        <button type="button" className="um-back-btn" onClick={onClose} disabled={saving}><i className="fas fa-arrow-left" /> Back</button>
      </div>
      {body}
      {actions}
    </div>
  );

  return createPortal(
    <div className={`so-backdrop ${active ? 'so-visible' : ''}`} onClick={() => !saving && onClose()}>
      <div className={`so-panel um-panel theme-${theme} ${active ? 'so-panel-in' : 'so-panel-out'}`} onClick={(e) => e.stopPropagation()}>
        <div className="so-header">
          <div><h3 className="so-title">New User</h3><p className="so-subtitle">Create a new system user account.</p></div>
          <button className="so-close" onClick={onClose} disabled={saving} type="button" aria-label="Close"><i className="fas fa-xmark" /></button>
        </div>
        {body}
        {actions}
      </div>
    </div>,
    document.body
  );
};

export default UserModal;
