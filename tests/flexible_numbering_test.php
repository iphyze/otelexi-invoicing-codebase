<?php
// Stateful SQL adapter test: executes the actual PHP engine, not a MySQL server.
// Run with php -n so the test doubles do not collide with the real mysqli extension.
declare(strict_types=1);
if (extension_loaded('mysqli')) {fwrite(STDERR,"Run with php -n (mock mysqli).\n"); exit(1);}
define('MYSQLI_ASSOC',1);
class mysqli_result {
    public function __construct(private array $rows) {}
    function fetch_assoc(): ?array { return array_shift($this->rows); }
    function fetch_all($mode): array {return $this->rows;}
    function free(): void {}
}
class MockStatement {
    private array $params=[];
    public function __construct(private mysqli $db,private string $sql) {}
    function bind_param($types,...$params): bool {$this->params=$params;return true;}
    function execute(): bool {return true;}
    function get_result(): mysqli_result {return $this->db->execute_query($this->sql,$this->params);}
    function close(): void {}
}
class mysqli {
    public array $state=['clients'=>[10,20,30], 'profiles'=>[], 'codes'=>[], 'floor'=>[], 'legacy'=>['invoice:2026'=>2], 'ledger'=>[], 'audit'=>[], 'documents'=>['invoices'=>[], 'quotations'=>[], 'proforma_invoices'=>[]], 'payments'=>[], 'receipts'=>[], 'stock'=>[]];
    public array $grants=[1=>['configure','change_code','advance_sequence'],2=>['configure'],3=>[]];
    private ?array $backup=null;
    public bool $failAudit=false;
    public bool $failNumberChangeAudit=false;
    public function begin_transaction(): bool {if($this->backup!==null) throw new RuntimeException('Nested transaction');$this->backup=$this->state;return true;}
    public function commit(): bool {$this->backup=null;return true;}
    public function rollback(): bool {$this->state=$this->backup;$this->backup=null;return true;}
    public function prepare(string $sql): MockStatement {return new MockStatement($this,$sql);}
    private function row(?array $r): mysqli_result {return new mysqli_result($r===null?[]:[$r]);}
    function execute_query(string $sql,array $p=[]): mysqli_result|bool {
        $s=&$this->state;
        if (str_contains($sql,'FROM users u')) { $rows=[];foreach($this->grants[$p[0]]??[] as $g)$rows[]=['user_id'=>$p[0],'role'=>'sales','permission_source'=>'custom','permission_key'=>'document_numbering.'.$g];return new mysqli_result($rows?:[['user_id'=>$p[0],'role'=>'sales','permission_source'=>'custom','permission_key'=>null]]); }
        if ($this->backup===null) throw new RuntimeException('Engine query outside transaction');
        if (str_starts_with($sql,'SELECT id FROM company_settings')) return $this->row(['id'=>1]);
        if (preg_match('/^SELECT id FROM (invoices|quotations|proforma_invoices) WHERE (invoice_number|quotation_number|proforma_number)=\?/', $sql,$m)) {foreach($s['documents'][$m[1]] as $d)if(strcasecmp($d[$m[2]],$p[0])===0 || (count($p)===3 && (strcasecmp((string)($d['customer_document_number']??$d[$m[2]]),$p[1])===0 || strcasecmp((string)($d['external_document_number']??''),$p[2])===0)))return $this->row(['id'=>$d['id']]);return $this->row(null);}
        if (str_starts_with($sql,'SELECT document_number FROM document_numbering_history WHERE document_number=')) return $this->row(isset($s['ledger'][$p[0]])?['document_number'=>$p[0]]:null);
        if (str_starts_with($sql,'SELECT id FROM activity_log WHERE action IN')) {foreach($s['audit'] as $i=>$r){if(!in_array($r[1],['document_numbering.flexible_allocated','document_numbering.number_changed']))continue;$props=json_decode($r[5],true);if(($props['number']??null)===$p[0]||($props['before']??null)===$p[1])return $this->row(['id'=>$i+1]);}return $this->row(null);}
        if (preg_match('/^SELECT id,(invoice_number|quotation_number|proforma_number),client_id,created_by,issue_date,status FROM (invoices|quotations|proforma_invoices) WHERE id=\? FOR UPDATE/', $sql,$m)) return $this->row($s['documents'][$m[2]][$p[0]]??null);
        if (preg_match('/^UPDATE (invoices|quotations|proforma_invoices) SET (invoice_number|quotation_number|proforma_number)=\? WHERE id=\?/', $sql,$m)) {$s['documents'][$m[1]][$p[1]][$m[2]]=$p[0];return true;}
        if (($this->failAudit || ($this->failNumberChangeAudit && ($p[1]??null)==='document_numbering.number_changed')) && str_starts_with($sql,'INSERT INTO activity_log')) throw new RuntimeException('Simulated audit failure',500);
        if (str_starts_with($sql,'SELECT id FROM clients')) return $this->row(in_array($p[0],$s['clients'],true)?['id'=>$p[0]]:null);
        if (str_starts_with($sql,'SELECT mode,rollover')) return $this->row($s['profiles'][$p[0].':'.$p[1]]??null);
        if (str_starts_with($sql,'SELECT code FROM document_numbering_codes')) {foreach($s['codes'] as $code=>$r)if($r['client_id']===$p[0]&&$r['current'])return $this->row(['code'=>$code]);return $this->row(null);}
        if (str_starts_with($sql,'INSERT INTO document_numbering_codes')) {$s['codes'][$p[0]]??=['client_id'=>$p[1],'current'=>false];return true;}
        if (str_starts_with($sql,'SELECT client_id FROM document_numbering_codes')) return $this->row($s['codes'][$p[0]]??null);
        if (str_starts_with($sql,'UPDATE document_numbering_codes SET is_current=0')) {foreach($s['codes'] as &$r)if($r['client_id']===$p[0])$r['current']=false;unset($r);return true;}
        if (str_starts_with($sql,'UPDATE document_numbering_codes SET is_current=1')) {$s['codes'][$p[0]]['current']=true;return true;}
        if (str_starts_with($sql,'INSERT INTO document_numbering_profiles')) {$k=$p[0].':'.$p[1];$s['profiles'][$k]=['mode'=>$p[2],'rollover'=>$s['profiles'][$k]['rollover']??$p[3]];return true;}
        if (str_starts_with($sql,'INSERT INTO document_number_sequences ')) {$s['legacy'][implode(':',$p)]??=0;return true;}
        if (str_starts_with($sql,'SELECT last_sequence FROM document_number_sequences ')) return $this->row(isset($s['legacy'][implode(':',$p)])?['last_sequence'=>$s['legacy'][implode(':',$p)]]:null);
        if (str_starts_with($sql,'INSERT INTO document_numbering_sequences ')) {$s['floor'][implode(':',$p)]??=0;return true;}
        if (str_starts_with($sql,'SELECT last_sequence FROM document_numbering_sequences ')) return $this->row(isset($s['floor'][implode(':',$p)])?['last_sequence'=>$s['floor'][implode(':',$p)]]:null);
        if (str_starts_with($sql,'SELECT sequence_no FROM document_numbering_history') && str_contains($sql,'sequence_no>?')) {$rows=[];foreach($s['ledger'] as $r)if([$r[3],$r[1],$r[6]]===array_slice($p,0,3)&&$r[7]>$p[3]&&$r[7]<=$p[4])$rows[]=['sequence_no'=>$r[7]];return new mysqli_result($rows);}
        if (str_starts_with($sql,'SELECT sequence_no FROM document_numbering_history')) {$last=0;foreach($s['ledger'] as $r)if([$r[3],$r[1],$r[6]]===$p)$last=max($last,$r[7]);return $this->row($last?['sequence_no'=>$last]:null);}
        if (str_starts_with($sql,'INSERT INTO document_numbering_history')) {if(isset($s['ledger'][$p[0]]))throw new RuntimeException('Duplicate number');foreach($s['ledger'] as $r)if([$r[3],$r[1],$r[6],$r[7]]===[$p[3],$p[1],$p[6],$p[7]])throw new RuntimeException('Duplicate slot');$s['ledger'][$p[0]]=$p;return true;}
        if (str_starts_with($sql,'UPDATE document_numbering_sequences')) {$s['floor'][implode(':',array_slice($p,1))]=$p[0];return true;}
        if (str_starts_with($sql,'UPDATE document_number_sequences')) {$s['legacy'][implode(':',array_slice($p,1))]=$p[0];return true;}
        if (str_starts_with($sql,'INSERT INTO activity_log')) {$s['audit'][]=$p;return true;}
        throw new RuntimeException('Unknown test SQL: '.$sql);
    }
}
require_once __DIR__.'/../api/utils/documentNumbering.php';
$db=new mysqli();$count=0;
function eq($got,$expected){global $count;if($got!==$expected)throw new RuntimeException(var_export([$got,$expected],true));$count++;}
function run(callable $f){global $db;return OtNumberingTransaction::run($db,$f);}
function bad(callable $f,int $code){global $db,$count;$old=$db->state;try{run($f);}catch(Throwable $e){if($e->getCode()!==$code)throw $e;eq($db->state,$old);$count++;return;}throw new RuntimeException('Expected error');}
function num(int $client,string $type='invoice',string $date='2026-12-02'){return run(fn($t)=>$t->allocate(3,$client,$type,$date));}
function mode(int $client,string $type,string $mode,string $policy='annual'){run(fn($t)=>$t->configure(1,$client,$type,$mode,$policy,'test'));}
function code(int $client,string $value){run(fn($t)=>$t->setCode(1,$client,$value,'test'));}
function advance(int $client,string $type,int $next){run(fn($t)=>$t->advanceClient(1,$client,$type,'2026-12-02',$next,'manual continuation'));}
eq(num(10),'INV/2026/003');eq(num(20),'INV/2026/004');
bad(fn($t)=>$t->configure(1,10,'invoice','custom','annual','x'),422);
bad(fn($t)=>$t->setCode(3,10,'LAM','x'),403);
code(10,'LAM');mode(10,'invoice','custom');eq(num(10),'INV/LAM/2026/001');
eq(num(10,'quotation'),'QUO/2026/001');
code(20,'DFL');mode(20,'invoice','custom');eq(num(20),'INV/DFL/2026/001');
advance(10,'invoice',47);eq(num(10),'INV/LAM/2026/047');
advance(10,'invoice',47); // Lower cursor, but the allocated slot remains reserved.
bad(fn($t)=>$t->advanceClient(2,10,'invoice','2026-12-02',100,'x'),403);
bad(fn($t)=>$t->setCode(1,30,'LAM','x'),409);
bad(fn($t)=>$t->setCode(2,10,'LEM','x'),403);
code(10,'LEM');eq(num(10),'INV/LEM/2026/048');
bad(fn($t)=>$t->setCode(1,30,'LAM','x'),409);
mode(10,'invoice','standard');eq(num(10),'INV/2026/005');
bad(fn($t)=>$t->advanceClient(1,10,'invoice','2026-12-02',80,'x'),422);
mode(10,'invoice','custom');eq(num(10),'INV/LEM/2026/049');
code(10,'LAM');eq(num(10),'INV/LAM/2026/050');
eq(num(10,'invoice','2027-01-01'),'INV/LAM/2027/001');
eq(num(10,'invoice','2026-12-31'),'INV/LAM/2026/051');
bad(fn($t)=>$t->configure(1,10,'invoice','custom','continuous','x'),409);
mode(10,'proforma','custom','continuous');advance(10,'proforma',8);
eq(num(10,'proforma'),'PRO/LAM/2026/008');eq(num(10,'proforma','2027-01-01'),'PRO/LAM/2027/009');
// Simulate a failed document header/item insert after allocation.
bad(function($t){$t->allocate(3,10,'invoice','2026-12-02');throw new RuntimeException('simulated document failure',500);},500);
eq(num(10),'INV/LAM/2026/052');
// Deliberately reposition cursor to 001; allocated slot 001 is skipped.
advance(10,'invoice',1);eq(num(10),'INV/LAM/2026/002');
run(fn($t)=>$t->advanceCompany(1,'invoice','2026-12-02',100,'manual company records'));eq(num(30),'INV/2026/100');
$db->state['legacy']['invoice:2026']=0;eq(num(30),'INV/2026/101');
run(fn($t)=>$t->advanceCompany(1,'invoice','2026-12-02',99,'x'));eq(num(30),'INV/2026/099');
bad(fn($t)=>$t->allocate(3,999,'invoice','2026-12-02'),404);
bad(fn($t)=>$t->advanceCompany(1,'invoice','2026-12-02',200,' '),422);
$tx=run(fn($t)=>$t);try{$tx->allocate(3,10,'invoice','2026-12-02');throw new RuntimeException('Expired context accepted');}catch(LogicException $e){$count++;}
eq(count(array_filter($db->state['audit'],fn($r)=>$r[1]==='document_numbering.sequence_advanced')),3);
echo "$count existing automatic and configuration checks passed (mock SQL adapter)\n";
require_once __DIR__.'/../api/utils/documentNumberOnly.php';
$start=$count;$db=new mysqli();
$access=['permissions'=>['invoices.view','invoices.update','invoices.view_all','quotations.view','quotations.update','quotations.view_all','proformas.view','proformas.update','proformas.view_all','document_numbering.configure']];
function manual($type,$number,$client=10,$actor=3,$confirm=false){return run(fn($t)=>$t->allocate($actor,$client,$type,'2026-12-09',$number,$confirm));}
function fixture($type,$id,$number,$status='paid',$client=10){global $db;$table=otNumberingTable($type);$db->state['documents'][$table][$id]=['id'=>$id,$type.'_number'=>$number,'client_id'=>$client,'created_by'=>1,'issue_date'=>'2026-12-09','status'=>$status,'amount_paid'=>580500,'total_amount'=>580500,'stock_deducted'=>1,'approved_by'=>7,'proforma_id'=>4];}
function change($type,$id,$old,$new,$confirmIssued=true,$confirmHistory=false,$actor=1,$grants=null){global $db,$access;return run(fn($tx)=>otNumberOnlyUpdate($db,$tx,$grants??$access,$actor,$type,$id,['number'=>$new,'expected_document_number'=>$old,'reason'=>'','confirm_issued'=>$confirmIssued,'confirm_historical_number'=>$confirmHistory]));}
run(fn($t)=>$t->advanceCompany(1,'invoice','2026-12-09',106,'Existing manual records'));
$old=num(10);eq($old,'INV/2026/106');fixture('invoice',8,$old);fixture('proforma',4,'PRO/2026/002','converted');
$db->state['payments']=[['invoice_id'=>8,'amount'=>580500]];$db->state['receipts']=[['invoice_id'=>8,'invoice_number'=>$old]];$db->state['stock']=[['reference_id'=>8,'quantity'=>3]];
$before=$db->state;
eq(change('invoice',8,$old,'INV/2026/002'),['number'=>'INV/2026/002','status'=>'paid','changed'=>true]);
$expected=$before['documents'];$expected['invoices'][8]['invoice_number']='INV/2026/002';eq($db->state['documents'],$expected);
foreach(['payments','receipts','stock','floor','legacy','ledger'] as $k)eq($db->state[$k],$before[$k]);
eq(num(20),'INV/2026/107');
eq(manual('invoice','INV/2026/005'),'INV/2026/005');eq(num(10),'INV/2026/108');
eq(manual('invoice','MY-REF 08/2025'),'MY-REF 08/2025');eq(num(10),'INV/2026/109');
eq(manual('invoice','INV/2026/150'),'INV/2026/150');eq(num(10),'INV/2026/151');
// Occupied numbers cannot be duplicated, even if another document type or case.
bad(fn($t)=>$t->allocate(3,20,'quotation','2026-12-09','inv/2026/002'),409);
bad(fn($t)=>$t->allocate(3,20,'invoice','2026-12-09','PRO/2026/002'),409);
// Prior assigned numbers require elevated authorization AND explicit confirmation.
bad(fn($t)=>$t->allocate(3,20,'invoice','2026-12-09',$old,true),403);
bad(fn($t)=>$t->allocate(1,20,'invoice','2026-12-09',$old,false),409);
eq(manual('invoice',$old,20,1,true),$old);
// Historical manual references also remain detectable after a document is changed/deleted.
bad(fn($t)=>$t->allocate(1,20,'invoice','2026-12-09','MY-REF 08/2025'),409);
eq(manual('invoice','MY-REF 08/2025',20,1,true),'MY-REF 08/2025');
// Fresh number outside configured series may collide with a future automatic suggestion.
fixture('invoice',9,'INV/2026/152');eq(num(10),'INV/2026/153');
// Stale target / authorization / issued confirmation checks, each rolls back.
$expect=$db->state;
foreach([['wrong','INV/2026/003',true,1,$access,409],['INV/2026/002','INV/2026/003',false,1,$access,409],['INV/2026/002','INV/2026/003',true,1,['permissions'=>['invoices.update','invoices.view']],403],['INV/2026/002','INV/2026/003',true,2,['permissions'=>['invoices.update','invoices.view','document_numbering.configure']],403]] as [$from,$to,$confirm,$actor,$grant,$status]){try{change('invoice',8,$from,$to,$confirm,false,$actor,$grant);throw new LogicException('Expected rejection');}catch(Exception $e){eq($e->getCode(),$status);eq($db->state,$expect);}}
// All statuses and all document types; no relation or payment edits.
foreach(['quotation'=>'converted','proforma'=>'approved','invoice'=>'overdue'] as $type=>$status){$n=otNumberingPrefix($type);fixture($type,99,"$n/2026/099",$status);$before=$db->state['documents'][otNumberingTable($type)][99];eq(change($type,99,"$n/2026/099","$n/2026/003")['status'],$status);$before[$type.'_number']="$n/2026/003";eq($db->state['documents'][otNumberingTable($type)][99],$before);}
// Audit failure must not commit the number change or floor.
$db->failAudit=true;$expect=$db->state;try{change('invoice',8,'INV/2026/002','INV/2026/900');throw new LogicException('Expected audit failure');}catch(RuntimeException $e){eq($e->getCode(),500);eq($db->state,$expect);}$db->failAudit=false;
$db->failNumberChangeAudit=true;$expect=$db->state;try{change('invoice',8,'INV/2026/002','INV/2026/900');throw new LogicException('Expected post-update audit failure');}catch(RuntimeException $e){eq($e->getCode(),500);eq($db->state,$expect);}$db->failNumberChangeAudit=false;
foreach(['','<script>','BAD\nREF',str_repeat('X',51),123] as $invalid){bad(fn($t)=>$t->allocate(3,10,'invoice','2026-12-09',$invalid),422);}
// Read-only validation must not allocate or advance.
$before=$db->state;eq(run(fn($t)=>otNumberingValidateManual($db,'INV/2026/010','invoice',null,2026,153))['sequence'],10);eq($db->state,$before);
echo ($count-$start)." flexible numbering and number-only checks passed (mock SQL adapter)\n";
