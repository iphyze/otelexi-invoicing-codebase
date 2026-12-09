<?php
// Runs the actual numbering engine and administration helper against the stateful
// mock adapter, including the revised Batch 1 + 2 regression checks.
declare(strict_types=1);
require __DIR__.'/linked_numbering_batch2_test.php';
require_once __DIR__.'/../api/utils/documentNumberingAdmin.php';
$start=$count;$db=new mysqli();$db->grants[1][]='view';
function companySet(string $type,int $next,?int $expected=null,int $actor=1,string $date='2026-12-09'): void {
    run(fn($tx)=>$tx->advanceCompany($actor,$type,$date,$next,'Owner sets starting number',$expected));
}
function snapshot(int $client=0,int $year=2026): array {global $db;return run(fn($tx)=>otNumAdminSnapshot($db,$client,$year));}
function configSet(int $client,array $payload): void {global $db;run(fn($tx)=>otNumApplyClient($db,$tx,1,$client,otNumAdminPayload($payload)));}
// A high counter does not erase unused gaps. Live/retired slots still cannot be
// allocated automatically. Repositioning updates both legacy and new cursors.
companySet('invoice',103);eq(num(10),'INV/2026/103');fixture('invoice',103,'INV/2026/103');
fixture('invoice',105,'INV/2026/105');
companySet('invoice',106);eq(num(10),'INV/2026/106');fixture('invoice',8,'INV/2026/106');
$db->state['payments']=[['invoice_id'=>8,'amount'=>580500]];
$db->state['receipts']=[['invoice_id'=>8,'invoice_number'=>'INV/2026/106']];
$db->state['stock']=[['reference_id'=>8,'quantity'=>3]];
eq(change('invoice',8,'INV/2026/106','INV/2026/002')['status'],'paid');
companySet('invoice',1,106);$s=snapshot();eq($s['series']['invoice']['standard']['floor'],0);eq($s['series']['invoice']['standard']['highest_recorded'],106);eq($s['series']['invoice']['preview'],'INV/2026/001');eq($db->state['legacy']['invoice:2026'],0);
eq(num(20),'INV/2026/001');eq(num(20),'INV/2026/003'); // paid number 002 is skipped
$before=$db->state;$s=snapshot();eq($s['series']['invoice']['preview'],'INV/2026/004');eq($db->state,$before);
companySet('invoice',103,3);eq(num(10),'INV/2026/104');eq(num(20),'INV/2026/107'); // occupied 105 and retired 106
// Missing/deleted live documents do not permit automatic reuse of history.
$before=$db->state;companySet('invoice',106,107);eq(num(20),'INV/2026/108');eq($db->state['documents'],$before['documents']);foreach(['payments','receipts','stock'] as $k)eq($db->state[$k],$before[$k]);
// Stale write, unauthorized adjustment, invalid zero, empty reason and failure
// after a cursor write all roll back without touching the document register.
bad(fn($tx)=>$tx->advanceCompany(1,'invoice','2026-12-09',2,'stale',106),409);
bad(fn($tx)=>$tx->advanceCompany(2,'invoice','2026-12-09',2,'no permission'),403);
bad(fn($tx)=>$tx->advanceCompany(1,'invoice','2026-12-09',0,'invalid'),422);
bad(fn($tx)=>$tx->advanceCompany(1,'invoice','2026-12-09',2,' '),422);
$db->failAudit=true;bad(fn($tx)=>$tx->advanceCompany(1,'invoice','2026-12-09',2,'audit rollback'),500);$db->failAudit=false;
// Exact manual history also remains reserved even without a legacy ledger row.
eq(manual('invoice','INV/2026/009'),'INV/2026/009');companySet('invoice',9,108);eq(num(10),'INV/2026/010');
// Independent custom counters and the unique historical slot constraint across
// client-code changes; reset one series without affecting the others.
code(10,'LAM');mode(10,'invoice','custom');eq(num(10),'INV/LAM/2026/001');eq(num(10),'INV/LAM/2026/002');
code(20,'DFL');mode(20,'invoice','custom');eq(num(20),'INV/DFL/2026/001');
code(10,'LEM');advance(10,'invoice',1);eq(snapshot(10)['series']['invoice']['preview'],'INV/LEM/2026/003');eq(num(10),'INV/LEM/2026/003');eq(num(20),'INV/DFL/2026/002');
// Annual resets by year; continuous profiles preserve historical slots across years.
eq(num(10,'invoice','2027-01-01'),'INV/LEM/2027/001');
mode(10,'proforma','custom','continuous');advance(10,'proforma',10);eq(num(10,'proforma'),'PRO/LEM/2026/010');
run(fn($tx)=>$tx->advanceClient(1,10,'proforma','2027-01-01',10,'reposition continuous',10));
eq(snapshot(10,2027)['series']['proforma']['preview'],'PRO/LEM/2027/011');eq(num(10,'proforma','2027-01-01'),'PRO/LEM/2027/011');
// All three shared document types, permission and configuration payload validation.
foreach(['quotation','proforma','invoice'] as $type){$prefix=otNumberingPrefix($type);companySet($type,90,null,1,'2028-01-01');eq(num(30,$type,'2028-01-01'),"$prefix/2028/090");companySet($type,4,90,1,'2028-01-01');eq(snapshot(0,2028)['series'][$type]['preview'],"$prefix/2028/004");eq(num(30,$type,'2028-01-01'),"$prefix/2028/004");}
$s=snapshot(10);$payload=['year'=>2026,'version'=>$s['version'],'reason'=>'Adjust gap','series'=>['invoice'=>['next'=>10,'expected_floor'=>3]]];configSet(10,$payload);eq(snapshot(10)['series']['invoice']['preview'],'INV/LEM/2026/010');
$payload['series']['invoice']['next']=1;bad(fn($tx)=>otNumApplyClient($db,$tx,1,10,otNumAdminPayload($payload)),409);
$companyPayload=['year'=>2026,'version'=>null,'reason'=>'adjust standard','series'=>['invoice'=>['next'=>5,'expected_floor'=>10]]];run(fn($tx)=>otNumApplyCompany($tx,1,otNumAdminPayload($companyPayload)));eq(snapshot()['series']['invoice']['preview'],'INV/2026/005');
foreach([-1,'0',null,'1.5',2147483648] as $invalid){$p=$companyPayload;$p['series']['invoice']['next']=$invalid;try{otNumAdminPayload($p);throw new LogicException('Expected invalid next');}catch(InvalidArgumentException $e){eq($e->getCode(),422);}}
$p=$companyPayload;$p['series']['invoice']['expected_floor']=-1;try{otNumAdminPayload($p);throw new LogicException('Expected invalid floor');}catch(InvalidArgumentException $e){eq($e->getCode(),422);}
// Exhausted counters can be recovered with a lower cursor; no integer overflow.
companySet('invoice',OT_NUMBERING_MAX,null,1,'2029-01-01');eq(num(30,'invoice','2029-01-01'),'INV/2029/2147483647');eq(snapshot(0,2029)['series']['invoice']['preview'],null);bad(fn($tx)=>$tx->allocate(3,30,'invoice','2029-01-01'),409);companySet('invoice',1,OT_NUMBERING_MAX,1,'2029-01-01');eq(num(30,'invoice','2029-01-01'),'INV/2029/001');
// A range with no available slots returns a clear, bounded failure. No writes.
$db=new mysqli();for($n=1;$n<=10000;$n++){$number=otNumberingFormat('quotation',null,2026,$n);$db->state['ledger'][$number]=[$number,'quotation',10,0,null,2026,2026,$n,1];}
$before=$db->state;eq(snapshot()['series']['quotation']['preview'],null);eq($db->state,$before);bad(fn($tx)=>$tx->allocate(3,10,'quotation','2026-12-09'),409);companySet('quotation',10001,0);eq(num(10,'quotation'),'QUO/2026/10001');
echo ($count-$start)." flexible sequence management checks passed (mock SQL adapter)\n";
