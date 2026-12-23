import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useThemeStore from '../../stores/useThemeStore';
import '../../pages/clients/ClientModals.css';
import '../BrandCheckbox.css';
import './HistoricalDetails.css';

// Match the app's slide-over shell, not the native dialog top layer:
// DatePicker renders its calendar into document.body above the drawer.
export default function HistoricalDrawer({ title, subtitle, wide, saving, onClose, onSubmit, error, submitLabel, children }) {
  const { theme } = useThemeStore();
  const titleId = useId();
  const panel = useRef(null);
  const [active, setActive] = useState(false);
  const closeRef = useRef(onClose);
  const busyRef = useRef(saving);
  closeRef.current = onClose;
  busyRef.current = saving;
  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => { setActive(true); panel.current?.focus({ preventScroll: true }); });
    const keydown = e => {
      const calendar = document.querySelector('.dp-panel');
      if (e.key === 'Tab') {
        const selector = 'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [href], [tabindex]:not([tabindex="-1"])';
        const controls = [panel.current, calendar].filter(Boolean).flatMap(el => [...el.querySelectorAll(selector)])
          .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
        const index = controls.indexOf(document.activeElement);
        if (controls.length && (index < 0 || (e.shiftKey ? index === 0 : index === controls.length - 1))) {
          e.preventDefault(); controls[e.shiftKey ? controls.length - 1 : 0].focus();
        }
        return;
      }
      if (e.key !== 'Escape' || busyRef.current) return;
      // Let the existing controls close their own popup first.
      if (calendar || panel.current?.querySelector('.si-trigger.is-open')) return;
      e.preventDefault(); closeRef.current();
    };
    document.addEventListener('keydown', keydown, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', keydown, true);
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div className={`so-backdrop ${active ? 'so-visible' : ''}`} onClick={e => { if (e.target === e.currentTarget && !saving) onClose(); }}>
      <section ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={`so-panel hist-drawer ${wide ? 'hist-drawer-wide' : 'hist-drawer-payment'} theme-${theme} ${active ? 'so-panel-in' : 'so-panel-out'}`}>
        <header className="so-header"><div><h3 className="so-title" id={titleId}>{title}</h3><p className="so-subtitle">{subtitle}</p></div>
          <button type="button" className="so-close" disabled={saving} onClick={onClose} aria-label="Close"><i className="fas fa-xmark" /></button></header>
        <form className="hist-drawer-form" onSubmit={onSubmit}>
          <div className="so-body hist-drawer-body">{children}</div>
          <footer className="hist-drawer-footer">{error && <p className="cf-error" role="alert"><i className="fas fa-circle-exclamation" /> {error}</p>}
            <div className="cf-actions"><button className="cf-btn cf-cancel" type="button" disabled={saving} onClick={onClose}>Cancel</button>
              <button className="cf-btn cf-submit" type="submit" disabled={saving}>{saving ? 'Saving…' : submitLabel}</button></div></footer>
        </form>
      </section>
    </div>, document.body);
}
