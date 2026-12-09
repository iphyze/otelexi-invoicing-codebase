// Isolated component/handler tests using the actual JSX via TypeScript transpilation.
// Run with TYPESCRIPT_PATH pointing to an installed TypeScript module, or npm's typescript.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const ts=require(process.env.TYPESCRIPT_PATH||'typescript');
const root=process.env.FRONTEND_ROOT||path.join(__dirname,'..');
const dir=path.join(root,'src/components/numbering');
let hooks=[],cursor=0,again=false,layout=[],grants=new Set(),calls=[],confirmed=true,resolveSave,rejectSave;
const clientStore={clients:[{id:6,company_name:'Ross'},{id:3,company_name:'Caliber'}]};
const React={createElement:(type,props,...children)=>({type,props:{...props,children:children.flat(Infinity)}}),Fragment:Symbol('Fragment'),useState:(initial)=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof initial==='function'?initial():initial;return [hooks[i],next=>{const v=typeof next==='function'?next(hooks[i]):next;if(!Object.is(v,hooks[i])){hooks[i]=v;again=true;}}];},useRef:initial=>{const i=cursor++;return hooks[i]??(hooks[i]={current:initial});},useId:()=>`id-${cursor++}`,useLayoutEffect:fn=>{const i=cursor++;if(!hooks[i]){hooks[i]=true;layout.push(fn);}}};
React.default=React;
const service={save:(id,payload)=>{calls.push({id,payload});return new Promise((resolve,reject)=>{resolveSave=resolve;rejectSave=reject;});}};
const modelSource=fs.readFileSync(path.join(dir,'numberingModel.js'),'utf8');
const modelModule={exports:{}};vm.runInNewContext(ts.transpileModule(modelSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:modelModule.exports,module:modelModule,TextEncoder});const model=modelModule.exports;
const series=Object.fromEntries(model.SERIES.map(([type])=>[type,{mode:'standard',rollover:'annual',established:false,standard:{floor:104,next:105},custom:{floor:0,next:1}}]));
const snapshot={client_id:6,year:2026,code:null,version:'version',series};
let editor={snapshot,draft:model.makeDraft(snapshot),loading:false,reload:()=>calls.push('reload')};
const Editor=()=>null;const fakeDialog={open:false,showModal(){this.open=true;},close(){this.open=false;}};
const mods={'react':React,'react-dom':{createPortal:x=>x},'../../permissions/usePermissions':{usePermissions:()=>({can:p=>grants.has(p)})},'../../stores/useClientStore':{default:sel=>sel(clientStore)},'../../stores/useToastStore':{default:()=>({showToast:(...a)=>calls.push(a)})},'./NumberingEditor':{default:Editor,useNumberingEditor:args=>{calls.push({load:args});return editor;},numberingError:e=>e.message},'./numberingModel':model,'../../services/documentNumberingService':{default:service},'./QuickNumberingSettings.css':{}};
const loaded={exports:{}};
const code=fs.readFileSync(path.join(dir,'QuickNumberingSettings.jsx'),'utf8')+'\nexport {QuickNumberingDrawer};';
vm.runInNewContext(ts.transpileModule(code,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:loaded.exports,module:loaded,require:n=>{if(!(n in mods))throw Error(n);return mods[n];},document:{body:{},activeElement:null},window:{confirm:()=>confirmed}});
const {default:Button,QuickNumberingDrawer:Drawer}=loaded.exports;
const all=(x,p)=>!x||typeof x!=='object'?[]:[...(p(x)?[x]:[]),...(x.props?.children||[]).flatMap(y=>all(y,p))];
const find=(x,p)=>all(x,p)[0];const text=x=>typeof x==='string'?x:typeof x==='object'&&x? (x.props?.children||[]).map(text).join(' '):'';
function render(Component,props){for(let i=0;i<20;i++){cursor=0;again=false;layout=[];const v=Component(props);if(again)continue;const dialog=find(v,x=>x.type==='dialog');if(dialog)dialog.props.ref.current=fakeDialog;layout.forEach(f=>f());return v;}throw Error('Render loop');}
function fresh(){hooks=[];calls=[];}
const button=(tree,label)=>find(tree,x=>x.type==='button'&&text(x).includes(label));
const base={clientId:6,issueDate:'2026-12-09',type:'invoice'};
(async()=>{
 fresh();assert.equal(render(Button,base),null);grants.add('document_numbering.view');
 let tree=render(Button,{...base,clientId:''});assert.equal(button(tree,'View numbering settings').props.disabled,true);
 tree=render(Button,{...base,issueDate:'2156-01-01'});assert.equal(button(tree,'View numbering settings').props.disabled,true);
 tree=render(Button,base);button(tree,'View numbering settings').props.onClick();tree=render(Button,base);let child=find(tree,x=>x.type===Drawer);assert.equal(child.props.clientId,6);assert.equal(child.props.year,2026);assert.equal(child.props.mayWrite,false);
 tree=render(Button,{...base,clientId:3});assert.equal(find(tree,x=>x.type===Drawer),undefined);tree=render(Button,base);assert.equal(find(tree,x=>x.type===Drawer),undefined);
 grants.add('document_numbering.configure');let refreshed=0;tree=render(Button,{...base,onSaved:()=>refreshed++});button(tree,'Numbering settings').props.onClick();tree=render(Button,{...base,onSaved:()=>refreshed++});child=find(tree,x=>x.type===Drawer);assert.equal(child.props.mayWrite,true);child.props.onSaved();assert.equal(refreshed,1);assert.equal(find(render(Button,base),x=>x.type===Drawer),undefined);
 button(render(Button,base),'Numbering settings').props.onClick();grants.delete('document_numbering.view');assert.equal(render(Button,base),null);grants.add('document_numbering.view');assert.equal(find(render(Button,base),x=>x.type===Drawer),undefined);
 console.log('PASS selected-client/year scope, missing selection, permission gating, stale scope close, refresh callback');
 fresh();let saved=0,closed=0;const props={clientId:6,clientName:'Ross',year:2026,type:'invoice',editing:true,mayWrite:true,onClose:()=>closed++,onSaved:()=>saved++};
 tree=render(Drawer,{...props,mayWrite:false});assert.equal(button(tree,'Save settings'),undefined);assert.equal(find(tree,x=>x.type===Editor).props.disabled,true);
 tree=render(Drawer,props);assert.equal(button(tree,'Save settings').props.disabled,true);
 editor.draft={...model.makeDraft(snapshot),code:'ROS',series:{...model.makeDraft(snapshot).series,invoice:{mode:'custom',rollover:'annual',next:'103'}}};
 tree=render(Drawer,props);await button(tree,'Save settings').props.onClick();tree=render(Drawer,props);assert.match(text(find(tree,x=>x.props?.role==='alert')),/reason/);assert.equal(calls.filter(x=>x?.payload).length,0);
 confirmed=false;button(tree,'Cancel').props.onClick();assert.equal(closed,0);button(tree,'Refresh').props.onClick();assert.equal(calls.includes('reload'),false);confirmed=true;
 editor.draft.reason='Continue manual numbering';tree=render(Drawer,props);const pending=button(tree,'Save settings').props.onClick();const duplicate=button(tree,'Save settings').props.onClick();await duplicate;tree=render(Drawer,props);assert.equal(button(tree,'Saving').props.disabled,true);assert.equal(find(tree,x=>x.type===Editor).props.disabled,true);button(tree,'Cancel').props.onClick();assert.equal(closed,0);assert.equal(calls.filter(x=>x?.payload).length,1);assert.equal(calls.find(x=>x?.payload).id,6);assert.equal(calls.find(x=>x?.payload).payload.version,'version');assert.equal(calls.find(x=>x?.payload).payload.series.invoice.next,103);
 rejectSave(new Error('Numbering configuration changed. Reload it before saving.'));await pending;tree=render(Drawer,props);assert.match(text(find(tree,x=>x.props?.role==='alert')),/configuration changed/);assert.equal(saved,0);assert.equal(editor.draft.code,'ROS');
 const ok=button(tree,'Save settings').props.onClick();resolveSave({});await ok;assert.equal(saved,1);assert.equal(calls.some(x=>Array.isArray(x)&&x[1]==='success'),true);
 console.log('PASS existing payload, reason validation, read-only controls, unsaved discard, single save, conflict display, confirmed success');
 for(const [folder,suffix] of [['quotations','Quotation'],['proformas','Proforma'],['invoices','Invoice']])for(const prefix of ['Create','Edit']){const source=fs.readFileSync(path.join(root,'src/pages',folder,`${prefix}${suffix}.jsx`),'utf8');assert.match(source,prefix==='Create'?/<DocumentNumberField\b/:/<EditDocumentNumberField\b/);}
 for(const file of ['DocumentNumberField.jsx','EditDocumentNumberField.jsx']){const source=fs.readFileSync(path.join(dir,file),'utf8');assert.match(source,/<QuickNumberingSettings[^>]+onSaved=\{field\.retry\}/);assert.match(source,/clientId,\s*issueDate,/);}
 console.log('PASS shared integration across all six create/edit screens');
})().catch(e=>{console.error(e);process.exitCode=1;});
