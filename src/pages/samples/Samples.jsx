import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import NavBar from '../../components/NavBar';
import Header from '../../components/Header';
import PageNav from '../../components/PageNav';
import SelectInput from '../../components/SelectInput';
import DatePicker from '../../components/DatePicker';
import PermissionGate from '../../components/PermissionGate';
import useThemeStore from '../../stores/useThemeStore';
import sampleService from '../../services/sampleService';
import '../quotations/Quotations.css';
import './Samples.css';

const defaults = { search:'', status:'', from:'', to:'', sortBy:'created_at', sortOrder:'DESC', page:1, limit:10 };
const statusMap={draft:['Draft','qs-draft','fa-pen'],issued:['Issued','qs-sent','fa-box-open'],partially_returned:['Partially returned','qs-expired','fa-clock'],partially_resolved:['Partially resolved','qs-expired','fa-clock'],converted:['Converted to sale','qs-accepted','fa-file-invoice'],closed:['Closed','qs-accepted','fa-check'],returned:['Returned','qs-accepted','fa-check'],cancelled:['Cancelled','qs-rejected','fa-ban'],reversed:['Reversed','qs-rejected','fa-undo']};
const statuses=[{value:'',label:'All Statuses'},{value:'outstanding',label:'Outstanding'},{value:'overdue',label:'Overdue'},...Object.entries(statusMap).map(([value,[label,,icon]])=>({value,label,icon}))];
export const sampleDate = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}) : '—';
export const sampleError = e => e.response?.data?.message || e.message || 'Unable to load sample records.';
export const SampleBadge = ({status,overdue=false}) => {const [label,style,icon]=statusMap[status]||[status,'qs-draft','fa-box'];return <div className="smp-status"><span className={`qs-badge ${style}`}><i className={`fas ${icon}`} /> {label}</span>{Boolean(Number(overdue))&&<span className="qs-badge qs-rejected"><i className="fas fa-clock"/> Overdue</span>}</div>;};
export default function Samples(){
  const {theme}=useThemeStore(); const navigate=useNavigate(); const [query,setQuery]=useSearchParams();
  const [nav,setNav]=useState(false),[filters,setFilters]=useState(()=>({...defaults,client_id:query.get('client_id')||'',status:query.get('status')||''})),[search,setSearch]=useState(''),[result,setResult]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
  const setFilter=(key,value)=>setFilters(old=>({...old,[key]:value,page:key==='page'?value:1}));
  useEffect(()=>{document.title='Otelex | Samples';},[]);
  useEffect(()=>{let active=true;setLoading(true);setError('');sampleService.list(filters).then(({data})=>{if(!active)return;if(filters.page>data.meta.total_pages){setFilter('page',data.meta.total_pages);return;}setResult(data);}).catch(e=>{if(active){setError(sampleError(e));setResult(null);}}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[filters,retry]);
  useEffect(()=>{setFilters(f=>({...f,client_id:query.get('client_id')||'',status:query.get('status')||'',page:1}));},[query]);
  const rows=result?.data||[],meta=result?.meta,stats=result?.stats;
  const submitSearch=e=>{e.preventDefault();setFilter('search',search.trim());};
  const cards=[['total','Total','fa-box-open','#1a56db','#1e3a8a'],['draft','Drafts','fa-pen','#64748b','#475569'],['outstanding','Outstanding','fa-box-open','#1a56db','#1e3a8a'],['overdue','Overdue','fa-clock','#dc2626','#b91c1c'],['returned','Returned','fa-check','#059669','#047857'],['cancelled','Cancelled','fa-ban','#64748b','#475569']];
  return <div className={`main-container theme-${theme}`}><Header nav={nav} setNav={setNav}/><NavBar nav={nav} setNav={setNav}/><div className="page-content">
    <PageNav pageTitle="Samples" links={[{label:'Dashboard',to:'/'},{label:'Samples',active:true}]}/>
    {filters.client_id&&<div className="qf-hint">Showing samples for the selected client. Clear Filters to see all accessible samples.</div>}
    <div className="qt-stats-grid smp-stats">{cards.map(([key,label,icon,a,b])=><button type="button" key={key} className="qt-stat-card smp-stat" onClick={()=>setFilter('status',key==='total'?'':key)}><div className="qt-stat-icon" style={{background:`linear-gradient(135deg, ${a}, ${b})`}}><i className={`fas ${icon}`}/></div><div className="qt-stat-body"><p className="qt-stat-label">{label}</p><h3 className="qt-stat-value">{stats?.[key]??'—'}</h3></div></button>)}</div>
    <div className={`qt-wrapper theme-${theme}`}>
      <div className="qt-toolbar"><div className="qt-toolbar-left">
        <form className="qt-search-wrap" onSubmit={submitSearch}><i className="fas fa-magnifying-glass qt-search-icon"/><input className={`qt-search theme-${theme}`} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search sample #, client…" aria-label="Search samples"/><button type="submit" className="qt-search-go" aria-label="Search"><i className="fas fa-arrow-right"/></button></form>
        <SelectInput options={statuses} value={filters.status} onChange={v=>setFilter('status',v||'')} className="qt-filter-sel" clearable/>
        <DatePicker value={filters.from} onChange={v=>setFilter('from',v)} placeholder="From date" maxDate={filters.to||undefined}/><DatePicker value={filters.to} onChange={v=>setFilter('to',v)} placeholder="To date" minDate={filters.from||undefined}/>
      </div><div className="qt-toolbar-right">
        <SelectInput options={[{value:'created_at',label:'Date Added'},{value:'issue_date',label:'Issue Date'},{value:'expected_return_date',label:'Return Date'},{value:'sample_number',label:'Sample Number'}]} value={filters.sortBy} onChange={v=>setFilter('sortBy',v)} className="qt-filter-sel"/>
        <SelectInput options={[10,20,50,100].map(value=>({value,label:`${value} / page`}))} value={filters.limit} onChange={v=>setFilter('limit',Number(v))} className="qt-filter-sel"/>
        <button type="button" className="qt-empty-btn" onClick={()=>{setSearch('');setQuery({});setFilters({...defaults});}}>Clear Filters</button>
        <PermissionGate permission={['samples.create','clients.view','products.view']}><button className="qt-btn-primary" type="button" onClick={()=>navigate('/samples/new')}><i className="fas fa-plus"/> New Sample</button></PermissionGate>
      </div></div>
      <div className="qt-table-wrap"><table className="qt-table"><thead><tr><th className="qt-th">Sample #</th><th className="qt-th">Client</th><th className="qt-th sortable" onClick={()=>setFilters(f=>({...f,sortBy:'issue_date',sortOrder:f.sortBy==='issue_date'&&f.sortOrder==='DESC'?'ASC':'DESC',page:1}))}>Issue Date <i className="fas fa-sort qt-sort-icon"/></th><th className="qt-th">Return Date</th><th className="qt-th">Quantity</th><th className="qt-th">Status</th><th className="qt-th qt-th-actions">Actions</th></tr></thead><tbody>
      {loading?Array.from({length:5},(_,i)=><tr className="qt-skel-row" key={i}>{Array.from({length:7},(_,j)=><td key={j}><div className="qt-skel-cell"/></td>)}</tr>):error||!rows.length?<tr><td colSpan={7}><div className={`qt-empty theme-${theme}`}><div className={`qt-empty-icon ${error?'error-icon':''}`}><i className={`fas ${error?'fa-triangle-exclamation':'fa-box-open'}`}/></div><h4>{error?'Failed to Load Samples':'No Samples Found'}</h4><p>{error||'No samples match your filters.'}</p>{error&&<button className="qt-empty-btn primary" onClick={()=>setRetry(x=>x+1)}>Retry</button>}</div></td></tr>:rows.map(r=><tr className="qt-row" key={r.id}><td><div className="qt-num-cell"><button className="qt-num-link" onClick={()=>navigate(`/samples/${r.id}`)}>{r.sample_number}{r.external_document_number!==r.sample_number&&<small className="smp-external">Ext: {r.external_document_number}</small>}</button></div></td><td><span className="qt-client">{r.client_name}</span></td><td className="qt-date">{sampleDate(r.issue_date)}</td><td className="qt-date">{sampleDate(r.expected_return_date)}</td><td>{Number(r.quantity).toLocaleString('en-NG')}{!['draft','cancelled'].includes(r.status)&&<small className="smp-external">{Number(r.outstanding_quantity).toLocaleString('en-NG')} outstanding</small>}</td><td><SampleBadge status={r.status} overdue={r.overdue}/></td><td><div className="qt-row-actions"><button className="qt-action-btn view" title="View" onClick={()=>navigate(`/samples/${r.id}`)}><i className="fas fa-eye"/></button>{r.status==='draft'&&<PermissionGate permission={['samples.update','clients.view','products.view']}><button className="qt-action-btn edit" title="Edit" onClick={()=>navigate(`/samples/${r.id}/edit`)}><i className="fas fa-pen"/></button></PermissionGate>}</div></td></tr>)}
      </tbody></table></div>
      {meta&&!error&&<div className={`qt-pagination theme-${theme}`}><span className="qt-pag-info">{meta.total?`Showing ${(meta.page-1)*meta.limit+1}–${Math.min(meta.page*meta.limit,meta.total)} of ${meta.total} samples`:'0 samples'}</span><div className="qt-pag-controls"><button className="qt-pag-btn" disabled={loading||meta.page<=1} onClick={()=>setFilter('page',meta.page-1)}><i className="fas fa-chevron-left"/></button><button className="qt-pag-btn is-active" disabled>{meta.page}</button><button className="qt-pag-btn" disabled={loading||meta.page>=meta.total_pages} onClick={()=>setFilter('page',meta.page+1)}><i className="fas fa-chevron-right"/></button></div></div>}
    </div></div></div>;
}
