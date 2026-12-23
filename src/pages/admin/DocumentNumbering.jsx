import {SampleNumbering} from '../samples/SampleManagement';
import React,{useEffect,useState} from 'react';
import Header from '../../components/Header';
import NavBar from '../../components/NavBar';
import PageNav from '../../components/PageNav';
import useThemeStore from '../../stores/useThemeStore';
import useToastStore from '../../stores/useToastStore';
import {usePermissions} from '../../permissions/usePermissions';
import NumberingEditor,{useNumberingEditor,numberingError} from '../../components/numbering/NumberingEditor';
import {buildNumberingPayload} from '../../components/numbering/numberingModel';
import service from '../../services/documentNumberingService';

const company={id:0,company_name:'Company default'};
function Pagination({page,more,setPage,disabled=false}) {
  return <div className="dn-toolbar"><button type="button" className="dn-button" disabled={disabled||page<=1} onClick={()=>setPage(page-1)}>Previous</button><span className="dn-muted">Page {page}</span><button type="button" className="dn-button" disabled={disabled||!more} onClick={()=>setPage(page+1)}>Next</button></div>;
}
function History({clientId,revision}) {
  const [feed,setFeed]=useState('allocations'),[page,setPage]=useState(1),[data,setData]=useState(null),[error,setError]=useState('');
  useEffect(()=>{let active=true;setData(null);setError('');service.history(clientId,feed,page).then(r=>{if(active)setData(r);}).catch(e=>{if(active)setError(numberingError(e));});return()=>{active=false;};},[clientId,feed,page,revision]);
  return <section className="dn-card"><div className="dn-intro"><span className="dn-icon"><i className="fas fa-clock-rotate-left"/></span><div><h3>Numbering history</h3><p>Allocated numbers and configuration changes · all years</p></div></div>
    <div className="dn-toolbar">{[['allocations','Allocated numbers'],['changes','Changes & manual numbers']].map(([key,label])=><button key={key} type="button" className={`dn-button ${feed===key?'primary':''}`} onClick={()=>{setFeed(key);setPage(1);}}>{label}</button>)}</div>
    <p className="dn-muted">Automatic allocations and imported records appear under Allocated numbers. Flexible manual assignments and renumbering are recorded under Changes & manual numbers. Historical reuse requires confirmation.</p>
    {error?<div className="dn-error" role="alert">{error}</div>:!data?<p className="dn-muted">Loading history…</p>:data.items.length===0?<p className="dn-muted">No history found.</p>:<div className="dn-history">{data.items.map(row=><div className="dn-history-row" key={row.document_number||row.id}>
      <strong>{row.document_number||String(row.action).replace('document_numbering.','').replaceAll('_',' ')}</strong><small className="dn-muted">{row.allocated_at||row.created_at} · {row.actor||'System / unavailable'} {row.source?`· ${row.source}`:''}</small>
      {row.properties&&<pre>{formatChange(row.properties)}</pre>}
    </div>)}</div>}
    <Pagination page={page} more={data?.has_more} setPage={setPage} disabled={!data}/>
  </section>;
}
function formatChange(raw) {try{const p=JSON.parse(raw);return Object.entries(p).map(([k,v])=>`${k.replaceAll('_',' ')}: ${typeof v==='object'?JSON.stringify(v):String(v)}`).join('\n');}catch{return String(raw);}}
export default function DocumentNumbering(){
  const {theme}=useThemeStore(),{showToast}=useToastStore(),{can}=usePermissions();
  const [nav,setNav]=useState(false),[selected,setSelected]=useState(company),[searchInput,setSearchInput]=useState(''),[search,setSearch]=useState(''),[page,setPage]=useState(1),[clients,setClients]=useState(null),[listError,setListError]=useState(''),[year,setYear]=useState(null),[yearInput,setYearInput]=useState(''),[saving,setSaving]=useState(false),[revision,setRevision]=useState(0);
  const editor=useNumberingEditor({enabled:true,clientId:selected.id,year});
  useEffect(()=>{document.title='Otelex | Document Numbering';},[]);
  useEffect(()=>{if(editor.snapshot)setYearInput(String(editor.snapshot.year));},[editor.snapshot]);
  useEffect(()=>{let active=true;setClients(null);setListError('');service.clients(search,page).then(r=>{if(active)setClients(r);}).catch(e=>{if(active)setListError(numberingError(e));});return()=>{active=false;};},[search,page,revision]);
  let dirty=false;try{dirty=!!buildNumberingPayload(editor.snapshot,editor.draft,selected.id===0,false,false);}catch{dirty=true;}
  const discard=()=>!dirty||window.confirm('Discard unsaved numbering changes?');
  const choose=client=>{if(!saving && Number(client.id)!==Number(selected.id)&&discard())setSelected({...client,id:Number(client.id)});};
  const save=async()=>{
    let payload;try{payload=buildNumberingPayload(editor.snapshot,editor.draft,selected.id===0);}catch(e){showToast(e.message,'error');return;}
    if(!payload)return;
    setSaving(true);try{await service.save(selected.id,payload);showToast('Numbering configuration saved.','success');editor.reload();setRevision(v=>v+1);}catch(e){showToast(numberingError(e),'error');}finally{setSaving(false);}
  };
  const applyYear=()=>{const n=Number(yearInput);if(!/^\d{4}$/.test(yearInput)||n<1901||n>2155){showToast('Select a year between 1901 and 2155.','error');return;}if(n!==editor.snapshot?.year&&discard())setYear(n);};
  const mayWrite=can('document_numbering.configure')||can('document_numbering.advance_sequence');
  return <div className={`main-container theme-${theme}`}><Header nav={nav} setNav={setNav}/><NavBar nav={nav} setNav={setNav}/><div className="page-content"><PageNav pageTitle="Document Numbering" links={[{label:'Dashboard',to:'/'},{label:'Administration',active:true},{label:'Document Numbering',active:true}]}/>
    <div className="dn-admin"><section className="dn-card"><div className="dn-intro"><span className="dn-icon"><i className="fas fa-list-ol"/></span><div><h2>Document numbering</h2><p className="dn-muted">Manage shared and client-specific quotation, proforma and invoice sequences.</p></div></div></section>
    <div className="dn-admin-layout"><aside className="dn-card"><strong>Numbering profiles</strong><button className={`dn-button dn-client ${selected.id===0?'active':''}`} type="button" disabled={saving} onClick={()=>choose(company)}>Company default<small>Shared sequences</small></button><form className="dn-search-form" onSubmit={e=>{e.preventDefault();setSearch(searchInput.trim());setPage(1);}}>
        <input aria-label="Search clients" className="dn-search" value={searchInput} onChange={e=>setSearchInput(e.target.value)} maxLength={200} placeholder="Search client or code"/>
        <div className="dn-search-actions">
          <button type="submit" className="dn-button">Search</button>
          <button type="button" className="dn-button" disabled={!searchInput&&!search&&page===1} onClick={()=>{setSearchInput('');setSearch('');setPage(1);}}>Clear</button>
        </div>
      </form>
      {listError?<div className="dn-error">{listError}</div>:!clients?<p className="dn-muted">Loading clients…</p>:clients.items.length===0?<p className="dn-muted">No clients found.</p>:clients.items.map(c=><button key={c.id} type="button" className={`dn-button dn-client ${Number(c.id)===selected.id?'active':''}`} disabled={saving} onClick={()=>choose(c)}><strong>{c.company_name}</strong><small>{c.code||'No custom code'}{Number(c.is_active)===0?' · Inactive':''}</small></button>)}
      <Pagination page={page} more={clients?.has_more} setPage={setPage} disabled={!clients}/></aside>
      <div className="dn-admin" style={{marginTop:0}}><section className="dn-card"><h2>{selected.company_name}</h2><div className="dn-toolbar dn-year-toolbar"><label className="dn-field">Numbering year<input type="number" min="1901" max="2155" step="1" value={yearInput} disabled={saving} onChange={e=>setYearInput(e.target.value)}/></label><button type="button" className="dn-button" disabled={saving||!editor.snapshot} onClick={applyYear}>Apply year</button><button type="button" className="dn-button" disabled={saving} onClick={()=>{if(discard())editor.reload();}}>Refresh</button></div></section>
      <NumberingEditor editor={editor} company={selected.id===0} disabled={saving}/>
      {editor.snapshot&&<SampleNumbering clientId={selected.id} year={editor.snapshot.year}/>}
      {mayWrite&&<div className="dn-save-row"><button type="button" className="dn-button" disabled={!dirty||saving} onClick={()=>{if(discard())editor.reload();}}>Discard changes</button><button type="button" className="dn-button primary" disabled={!dirty||saving||!editor.snapshot} onClick={save}>{saving?'Saving…':'Save numbering changes'}</button></div>}
      {can('document_numbering.view_history')&&<History key={selected.id} clientId={selected.id} revision={revision}/>}
      </div></div></div></div></div>;
}
