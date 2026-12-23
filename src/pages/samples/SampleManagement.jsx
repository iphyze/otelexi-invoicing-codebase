import React,{useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import ConfirmModal from '../../components/modals/ConfirmModal';
import sampleService from '../../services/sampleService';
import useThemeStore from '../../stores/useThemeStore';
import useToastStore from '../../stores/useToastStore';
import {usePermissions} from '../../permissions/usePermissions';
import {currentAccessEpoch,isCurrentAccess} from '../../permissions/accessEpoch';
import '../quotations/QuotationForm.css';
import '../quotations/Quotations.css';
import '../settings/CompanySettings.css';
import '../../components/numbering/Numbering.css';
import '../../components/BrandCheckbox.css';
const err=e=>e.response?.data?.message||e.message;
const fmt=n=>Number(n||0).toLocaleString('en-NG',{maximumFractionDigits:2});
const cash=n=>Number(n||0).toLocaleString('en-NG',{style:'currency',currency:'NGN'});
function useResource(load,dependencies){const [data,setData]=useState(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);useEffect(()=>{let live=true;const epoch=currentAccessEpoch();setData(null);setError('');load().then(r=>{if(live&&isCurrentAccess(epoch))setData(r.data.data);}).catch(e=>{if(live&&isCurrentAccess(epoch))setError(err(e));});return()=>{live=false;};},[...dependencies,retry]);return {data,setData,error,reload:()=>setRetry(v=>v+1)};}
function Failure({error,reload}){return error?<div role="alert"><p>{error}</p><button type="button" className="dn-button" onClick={reload}>Retry</button></div>:<p>Loading sample information…</p>;}
const sampleOverviewMetrics = [
  { key: 'outstanding_records', label: 'Outstanding records', icon: 'fa-box-open', tone: 'blue' },
  { key: 'outstanding_units', label: 'Units with clients', icon: 'fa-boxes-stacked', tone: 'indigo' },
  { key: 'outstanding_value', label: 'Outstanding sample value', icon: 'fa-wallet', tone: 'teal', currency: true },
  { key: 'due_soon', label: 'Due within 7 days', icon: 'fa-calendar-days', tone: 'amber' },
  { key: 'overdue_records', label: 'Overdue records', icon: 'fa-clock', tone: 'red', overdue: true },
  { key: 'sold_units', label: 'Units converted to sales', icon: 'fa-arrow-right-arrow-left', tone: 'green' },
];

export function SampleOverview({ clientId = null, variant = 'standard' }) {
  const { theme } = useThemeStore();
  const navigate = useNavigate();
  const { data, error, reload } = useResource(
    () => sampleService.summary(clientId ? { client_id: clientId } : {}),
    [clientId]
  );
  const target = clientId ? `/samples?client_id=${clientId}` : '/samples';
  const overdueTarget = `${target}${clientId ? '&' : '?'}status=overdue`;

  // Keep the existing Client Samples panel untouched; the dashboard uses its
  // own compact KPI presentation matching the other dashboard cards.
  if (variant !== 'dashboard') {
    return (
      <section className={`qf-card theme-${theme}`}>
        <h3 className="qf-card-title">
          <i className="fas fa-box-open" /> {clientId ? 'Client Samples' : 'Samples Overview'}
        </h3>
        {!data ? <Failure error={error} reload={reload} /> : <>
          <div className="qf-grid-2">
            {sampleOverviewMetrics.map((metric) => (
              <div key={metric.key} className="qf-field">
                <span className="qf-label">{metric.label}</span>
                <strong>{metric.currency ? cash(data[metric.key]) : fmt(data[metric.key])}</strong>
              </div>
            ))}
          </div>
          <p className="dn-muted">Sample values are indicative, not revenue or receivables.</p>
          <div className="dn-toolbar">
            <button type="button" className="dn-button" onClick={() => navigate(target)}>View samples</button>
            <button type="button" className="dn-button" onClick={() => navigate(overdueTarget)}>Overdue samples</button>
          </div>
        </>}
      </section>
    );
  }

  return (
    <section className={`db-samples-overview theme-${theme}`} aria-label="Samples overview" aria-busy={!data && !error}>
      <div className="db-samples-header">
        <div className="db-samples-heading">
          <span className="db-samples-heading-icon"><i className="fas fa-box-open" /></span>
          <div>
            <h2>Samples Overview</h2>
            <p>Track issued items, upcoming returns and sample conversions.</p>
          </div>
        </div>
        <div className="db-samples-actions">
          <button type="button" className="db-samples-action" onClick={() => navigate(overdueTarget)}>
            <i className="fas fa-clock" /> Overdue samples
          </button>
          <button type="button" className="db-samples-action db-samples-action-primary" onClick={() => navigate(target)}>
            View samples <i className="fas fa-arrow-right" />
          </button>
        </div>
      </div>

      {error ? (
        <div className="db-samples-feedback" role="alert">
          <i className="fas fa-circle-exclamation" />
          <span>Unable to load sample statistics. {error}</span>
          <button type="button" className="db-samples-action" onClick={reload}>Retry</button>
        </div>
      ) : (
        <div className="db-samples-metrics">
          {sampleOverviewMetrics.map((metric, index) => (
            <button
              key={metric.key}
              type="button"
              className={`db-samples-metric db-samples-metric-${metric.tone}`}
              onClick={() => navigate(metric.overdue ? overdueTarget : target)}
              aria-label={`View ${metric.label.toLowerCase()}`}
              style={{ '--sample-card-delay': `${index * 45}ms` }}
            >
              <span className="db-samples-metric-head">
                <span className="db-samples-metric-icon"><i className={`fas ${metric.icon}`} /></span>
                <i className="fas fa-arrow-up-right db-samples-metric-arrow" aria-hidden="true" />
              </span>
              <span className="db-samples-metric-label">{metric.label}</span>
              <strong className="db-samples-metric-value">
                {!data ? <span className="db-samples-skeleton" aria-label="Loading" /> :
                  (metric.currency ? cash(data[metric.key]) : fmt(data[metric.key]))}
              </strong>
            </button>
          ))}
        </div>
      )}
      <p className="db-samples-footnote">
        <i className="fas fa-circle-info" aria-hidden="true" />
        Sample values are indicative; they are not revenue or receivables.
      </p>
    </section>
  );
}

export function SampleSettings(){const {theme}=useThemeStore(),{can}=usePermissions(),{showToast}=useToastStore();const {data,setData,error,reload}=useResource(sampleService.settings,[]);const [saving,setSaving]=useState(false);const writable=can('company_settings.update');const set=(k,v)=>setData(d=>({...d,[k]:v}));const save=async()=>{if(saving||!writable)return;setSaving(true);try{const r=await sampleService.saveSettings(data);setData(r.data.data);showToast('Sample settings saved.','success');}catch(e){showToast(err(e),'error');}finally{setSaving(false);}};return <section className={`set-section theme-${theme}`}><div className="set-section-header"><div className="set-section-icon"><i className="fas fa-box-open"/></div><h3 className="set-section-title">Sample Settings</h3></div><div className="set-section-body">{!data?<Failure error={error} reload={reload}/>:<><div className="set-grid-2">{[['return_days','Default return period (days)',1,365],['reminder_before_days','Reminder before due date (days)',0,30],['reminder_repeat_days','Overdue reminder interval (days)',1,90]].map(([k,label,min,max])=><div className="set-field" key={k}><label className="set-label" htmlFor={`smp-${k}`}>{label}</label><input id={`smp-${k}`} className={`set-input theme-${theme}`} type="number" min={min} max={max} step="1" value={data[k]} disabled={!writable||saving} onChange={e=>set(k,e.target.value)}/></div>)}</div>{[['reminder_enabled','Enable scheduled customer reminders'],['portal_enabled','Show converted sample lines on linked invoice portal']].map(([k,label])=><label className="set-field" key={k}><span className="set-label"><input type="checkbox" className="brand-checkbox-input" checked={Number(data[k])===1} disabled={!writable||saving} onChange={e=>set(k,e.target.checked?1:0)}/> {label}</span></label>)}<div className="set-field"><label className="set-label" htmlFor="smp-terms">Default sample issue terms</label><textarea id="smp-terms" className={`set-input theme-${theme}`} rows={5} maxLength={4000} value={data.terms} disabled={!writable||saving} onChange={e=>set('terms',e.target.value)}/></div><p className="dn-muted">Terms apply to newly created samples. Reminders use the existing scheduled document checks. Enable only after verifying the recipient and schedule.</p>{writable&&<button type="button" className="set-save-btn" disabled={saving} onClick={save}>{saving?'Saving…':'Save Sample Settings'}</button>}</>}</div></section>;}
export function SampleNumbering({clientId,year}){const {can}=usePermissions(),{showToast}=useToastStore();const {data,error,reload}=useResource(()=>sampleService.numbering({client_id:clientId,year}),[clientId,year]);const [next,setNext]=useState(''),[reason,setReason]=useState(''),[saving,setSaving]=useState(false);useEffect(()=>{setNext('');setReason('');},[clientId,year]);const save=async()=>{if(saving)return;setSaving(true);try{await sampleService.saveNumbering({client_id:clientId,year,next,reason});showToast('Sample sequence updated.','success');setNext('');setReason('');reload();}catch(e){showToast(err(e),'error');}finally{setSaving(false);}};return <section className="dn-card"><h2>Sample numbering</h2>{!data?<Failure error={error} reload={reload}/>:<><p>Next automatic sample number: <strong>{data.next_number}</strong></p><p className="dn-muted">Independent annual sequence; the cursor can move in either direction. Previously assigned references are skipped.</p>{can('document_numbering.advance_sequence')&&<><div className="dn-toolbar"><label className="dn-field">Next sequence<input type="number" min="1" max="2147483647" value={next} onChange={e=>setNext(e.target.value)} disabled={saving}/></label><label className="dn-field">Reason<input value={reason} maxLength={1000} onChange={e=>setReason(e.target.value)} disabled={saving}/></label><button type="button" className="dn-button primary" disabled={saving||!next||!reason.trim()} onClick={save}>Save sample sequence</button></div></>}</>}</section>;}
export function SampleReminders({record}){const {showToast}=useToastStore();const {data,error,reload}=useResource(()=>sampleService.reminders(record.id),[record.id,record.revision]);const [saving,setSaving]=useState(false),[confirm,setConfirm]=useState(false);const active=['issued','partially_returned','partially_resolved'].includes(record.status);const action=async pause=>{if(saving)return;setSaving(true);try{const r=pause===null?await sampleService.sendReminder(record.id):await sampleService.pauseReminders(record.id,pause);showToast(r.data.data.message||'Reminder preference updated.',r.data.data.status==='failed'?'error':'success');setConfirm(false);reload();}catch(e){showToast(err(e),'error');}finally{setSaving(false);}};return <div className="qf-card"><h3 className="qf-card-title"><i className="fas fa-bell"/> Return Reminders</h3>{!data?<Failure error={error} reload={reload}/>:<><p className="dn-muted">Scheduled reminders: {Number(data.paused)?'Paused for this sample':'Allowed when enabled in Company Settings'}</p>{active&&<div className="dn-toolbar"><button className="dn-button" disabled={saving} onClick={()=>setConfirm(true)}>Send Reminder</button><button className="dn-button" disabled={saving} onClick={()=>action(Number(data.paused)?0:1)}>{Number(data.paused)?'Resume':'Pause'} automatic reminders</button></div>}{data.history.length?<div className="qt-table-wrap"><table className="qt-table"><thead><tr><th>Date</th><th>Recipient</th><th>Stage</th><th>Status</th></tr></thead><tbody>{data.history.map(h=><tr key={h.id}><td>{h.created_at}</td><td>{h.recipient_email}</td><td>{h.stage}</td><td>{h.delivery_status}</td></tr>)}</tbody></table></div>:<p>No reminder attempts yet.</p>}</>}<ConfirmModal open={confirm} onClose={()=>setConfirm(false)} onConfirm={()=>action(null)} title="Send sample reminder?" message="The outstanding quantities will be emailed to the registered client email address." confirmText="Send Reminder" variant="primary" loading={saving}/></div>;}
