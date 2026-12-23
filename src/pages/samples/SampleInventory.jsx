import React,{useRef,useState} from 'react';
import SelectInput from '../../components/SelectInput';
import DatePicker from '../../components/DatePicker';
import ConfirmModal from '../../components/modals/ConfirmModal';
import PermissionGate from '../../components/PermissionGate';
import useThemeStore from '../../stores/useThemeStore';
import useToastStore from '../../stores/useToastStore';
import {usePermissions} from '../../permissions/usePermissions';
import {currentAccessEpoch,isCurrentAccess} from '../../permissions/accessEpoch';
import sampleService from '../../services/sampleService';
import {sampleDate,sampleError} from './Samples';
import '../../components/numbering/ChangeDocumentNumber.css';

const conditions=[{value:'good',label:'Good — restore to stock'},{value:'damaged',label:'Damaged — quarantine'},{value:'broken',label:'Broken — quarantine'}];
const events={issue:'Issued',historical_issue:'Historical custody registered',return:'Return recorded',release:'Released from quarantine',reverse_issue:'Issue reversed',sale:'Converted to sale',reverse_sale:'Sale reversed — custody restored',write_off:'Outstanding written off',giveaway:'Permanent giveaway',quarantine_write_off:'Quarantine written off'};
const today=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`;};
const count=v=>Number(v||0).toLocaleString('en-NG',{maximumFractionDigits:2});
const releasable=item=>Math.max(0,Math.round((Number(item.returned_damaged||0)-Number(item.released||0)-Number(item.damaged_written_off||0))*100)/100);
export default function SampleInventory({record,onUpdated}){
 const {theme}=useThemeStore(),{showToast}=useToastStore(),{can}=usePermissions();
 const [action,setAction]=useState(''),[mode,setMode]=useState('normal'),[date,setDate]=useState(today),[reason,setReason]=useState(''),[contact,setContact]=useState(''),[lines,setLines]=useState({}),[confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const busy=useRef(false),epoch=useRef(currentAccessEpoch());
 const active=['issued','partially_returned','partially_resolved'].includes(record.status),draft=record.status==='draft';
 const history=record.inventory_events||[],historical=history.some(e=>e.event_type==='historical_issue');
 const items=record.items||[],eligible=items.filter(i=>action==='release'?releasable(i)>0:Number(i.outstanding)>0);
 const hasQuarantine=items.some(i=>Number(i.quarantined)>0),hasRelease=items.some(i=>releasable(i)>0);
 const open=(a)=>{setAction(a);setMode('normal');setDate(a==='issue'?record.issue_date:today());setReason('');setContact(a==='issue'?record.contact_name||'':'');setLines({});setConfirmed(false);setError('');};
 const close=()=>{if(!busy.current)setAction('');};
 const setLine=(id,patch)=>setLines(old=>({...old,[id]:{quantity:'',condition:'good',...old[id],...patch}}));
 const selected=eligible.filter(i=>Number(lines[i.id]?.quantity)>0).map(i=>({sample_item_id:i.id,quantity:lines[i.id].quantity,condition:lines[i.id].condition}));
 const invalidLine=eligible.some(i=>{const q=lines[i.id]?.quantity;if(q==null||q==='')return false;return !/^\d{1,8}(?:\.\d{1,2})?$/.test(q)||Number(q)<0||Number(q)>(action==='release'?releasable(i):Number(i.outstanding));});
 const requireReason=action==='reverse'||action==='release'||(action==='issue'&&mode==='historical');
 const issueInvalid=action==='issue'&&(record.issue_date>today()||(mode==='normal'&&record.issue_date!==today()));
 const disabled=!date||date>today()||issueInvalid||(requireReason&&!reason.trim())||((action==='return'||action==='release')&&(!selected.length||invalidLine))||((action==='reverse'||(action==='issue'&&mode==='historical'))&&!confirmed);
 const submit=async()=>{if(busy.current||disabled||!isCurrentAccess(epoch.current))return;busy.current=true;setSaving(true);setError('');try{const {data}=await sampleService.inventory(record.id,action,{revision:record.revision,mode,event_date:date,reason,contact_name:contact,confirmed,items:selected});if(isCurrentAccess(epoch.current)){setAction('');showToast('Sample inventory updated.','success');onUpdated(data.data);}}catch(e){if(isCurrentAccess(epoch.current))setError(sampleError(e)+' Reload the sample if its status has changed.');}finally{busy.current=false;setSaving(false);}};
 const title={issue:'Issue samples',return:'Record sample return',release:'Release inspected samples',reverse:'Reverse sample issue'}[action];
 const message={issue:mode==='historical'?'Register items already held by this client. No stock will be deducted.':'Confirm the products are being handed over. Available stock will be deducted once.',return:'Only good-condition items will return to available stock. Damaged or broken items remain unavailable.',release:'Release only inspected, repairable items that are now fit for sale.',reverse:historical?'Correct an erroneous historical custody entry. No stock will be added.':'Confirm all issued products have physically returned in good condition. This will restore the original deduction.'}[action];
 return <div className="qf-card"><h3 className="qf-card-title"><i className="fas fa-box-open"/> Inventory &amp; Returns</h3>
 {draft?<p className="smp-note">No stock is deducted until the sample is issued. Check the planned issue date before proceeding.</p>:<>
 <div className="qf-summary">{[['Outstanding with client','outstanding'],['Returned good','returned_good'],['Quarantined','quarantined'],['Released to stock','released'],['Sold','sold']].map(([label,key])=><div key={key} className="qf-sum-row"><span>{label}</span><strong>{count(items.reduce((n,i)=>n+Number(i[key]||0),0))}</strong></div>)}</div>
 <div className="smp-inventory-lines">{items.map(i=><div key={i.id} className="smp-line"><strong>{i.description} — {i.sku}</strong><div className="smp-inventory-counts"><small>Issued: {record.status==='cancelled'?'0':count(i.quantity)}</small><small>Outstanding: {count(i.outstanding)}</small><small>Good returns: {count(i.returned_good)}</small><small>Quarantined: {count(i.quarantined)}</small><small>Available now: {i.available_stock==null?'—':count(i.available_stock)}</small></div></div>)}</div>
 {hasQuarantine&&<p className="smp-note">Damaged and broken returns are not available for sale. Damaged and broken items may be resolved through authorized write-off.</p>}
 </>}
 <div className="smp-action-row">
 {draft&&<PermissionGate permission="samples.issue"><button type="button" className="qt-btn-primary" onClick={()=>open('issue')}><i className="fas fa-box-open"/> Issue Samples</button></PermissionGate>}
 {active&&<PermissionGate permission="samples.return"><button type="button" className="qt-btn-primary" onClick={()=>open('return')}><i className="fas fa-arrow-rotate-left"/> Record Return</button></PermissionGate>}
 {hasRelease&&<PermissionGate permission="samples.release_quarantine"><button type="button" className="qt-empty-btn" onClick={()=>open('release')}><i className="fas fa-check"/> Release to Stock</button></PermissionGate>}
 {record.status==='issued'&&history.length===1&&<PermissionGate permission="samples.reverse"><button type="button" className="qt-empty-btn" onClick={()=>open('reverse')}><i className="fas fa-undo"/> Reverse Issue</button></PermissionGate>}
 </div>
 {!!history.length&&<><h3 className="qf-card-title smp-history-title"><i className="fas fa-clock-rotate-left"/> Inventory History</h3>{history.map(e=><div className="smp-line" key={e.id}><div className="smp-line-heading"><strong>{events[e.event_type]||e.event_type}</strong><small>{sampleDate(e.event_date)}</small></div><small>{e.actor_name||`User #${e.actor_id}`}{e.contact_name?` · ${e.contact_name}`:''}</small>{e.reason&&<p className="smp-note">{e.reason}</p>}{e.items.map(i=><div key={i.id} className="qf-sum-row"><span>{i.description} · {count(i.quantity)}{i.condition_code?` (${i.condition_code})`:''}</span><strong>{Number(i.available_delta)>0?'+':''}{count(i.available_delta)} stock</strong></div>)}</div>)}</>}
 <ConfirmModal open={Boolean(action)} size="wide" variant={action==='reverse'?'danger':'primary'} title={title||''} message={message} confirmText={title||'Confirm'} loading={saving} confirmDisabled={disabled} onClose={close} onConfirm={submit} extraContent={<div className="smp-modal-fields">
 {action==='issue'&&<><SelectInput label="Inventory handling" value={mode} onChange={v=>{setMode(v);setConfirmed(false);}} options={[{value:'normal',label:'Deduct stock on issue'},...(can('samples.historical_issue')?[{value:'historical',label:'Historical sample — no new deduction'}]:[])]} disabled={saving}/><p className="smp-note">Issue date: {sampleDate(record.issue_date)}. {issueInvalid?'Edit the draft issue date before normal issuance, or select historical custody if eligible.':''}</p></>}
 {action!=='issue'&&<DatePicker label="Transaction date" value={date} onChange={setDate} minDate={history[0]?.event_date||record.issue_date} maxDate={today()} disabled={saving} required/>}
 {['return','release'].includes(action)&&eligible.map(i=><div key={i.id} className="smp-line"><strong>{i.description}</strong><small className="smp-external">{count(action==='release'?releasable(i):i.outstanding)} {action==='release'?'eligible for release':'outstanding'}</small><div className="qf-grid-2"><div className="qf-field"><label className="qf-label" htmlFor={`sample-event-${i.id}`}>Quantity</label><input id={`sample-event-${i.id}`} className={`qf-input theme-${theme}`} type="number" step="0.01" min="0" max={action==='release'?releasable(i):i.outstanding} value={lines[i.id]?.quantity||''} onChange={e=>setLine(i.id,{quantity:e.target.value})} disabled={saving}/></div>{action==='return'&&<SelectInput label="Condition" value={lines[i.id]?.condition||'good'} options={conditions} onChange={v=>setLine(i.id,{condition:v})} disabled={saving}/>}</div></div>)}
 {['issue','return'].includes(action)&&<div className="qf-field"><label className="qf-label" htmlFor="sample-event-contact">{action==='issue'?'Received by':'Returned by'}</label><input id="sample-event-contact" className={`qf-input theme-${theme}`} value={contact} onChange={e=>setContact(e.target.value)} maxLength={150} disabled={saving}/></div>}
 <div className="qf-field"><label className="qf-label" htmlFor="sample-event-reason">{requireReason?'Reason *':'Notes (optional)'}</label><textarea id="sample-event-reason" className={`qf-input qf-textarea theme-${theme}`} value={reason} onChange={e=>setReason(e.target.value)} maxLength={2000} disabled={saving}/></div>
 {(action==='reverse'||(action==='issue'&&mode==='historical'))&&<label className="dn-flex-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={saving}/><span>{action==='reverse'?(historical?'I confirm the historical custody record was erroneous.':'I confirm all items physically returned in good condition.'):'I confirm the current available stock already excludes these items.'}</span></label>}
 {error&&<p className="qf-error" role="alert">{error}</p>}
 </div>}/></div>;
}
