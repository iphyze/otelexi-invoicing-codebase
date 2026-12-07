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
    public array $state=['clients'=>[10,20,30], 'profiles'=>[], 'codes'=>[], 'floor'=>[], 'legacy'=>['invoice:2026'=>2], 'ledger'=>[], 'audit'=>[]];
    public array $grants=[1=>['configure','change_code','advance_sequence'],2=>['configure'],3=>[]];
    private ?array $backup=null;
    public function begin_transaction(): bool {if($this->backup!==null) throw new RuntimeException('Nested transaction');$this->backup=$this->state;return true;}
    public function commit(): bool {$this->backup=null;return true;}
    public function rollback(): bool {$this->state=$this->backup;$this->backup=null;return true;}
    public function prepare(string $sql): MockStatement {return new MockStatement($this,$sql);}
    private function row(?array $r): mysqli_result {return new mysqli_result($r===null?[]:[$r]);}
    function execute_query(string $sql,array $p=[]): mysqli_result|bool {
        $s=&$this->state;
        if (str_contains($sql,'FROM users u')) { $rows=[];foreach($this->grants[$p[0]]??[] as $g)$rows[]=['user_id'=>$p[0],'role'=>'sales','permission_source'=>'custom','permission_key'=>'document_numbering.'.$g];return new mysqli_result($rows?:[['user_id'=>$p[0],'role'=>'sales','permission_source'=>'custom','permission_key'=>null]]); }
        if ($this->backup===null) throw new RuntimeException('Engine query outside transaction');
        if (str_starts_with($sql,'SELECT id FROM clients')) return $this->row(in_array($p[0],$s['clients'],true)?['id'=>$p[0]]:null);
        if (str_starts_with($sql,'SELECT mode,rollover')) return $this->row($s['profiles'][$p[0].':'.$p[1]]??null);
        if (str_starts_with($sql,'SELECT code FROM document_numbering_codes')) {foreach($s['codes'] as $code=>$r)if($r['client_id']===$p[0]&&$r['current'])return $this->row(['code'=>$code]);return $this->row(null);}
        if (str_starts_with($sql,'INSERT INTO document_numbering_codes')) {$s['codes'][$p[0]]??=['client_id'=>$p[1],'current'=>false];return true;}
        if (str_starts_with($sql,'SELECT client_id FROM document_numbering_codes')) return $this->row($s['codes'][$p[0]]??null);
        if (str_starts_with($sql,'UPDATE document_numbering_codes SET is_current=0')) {foreach($s['codes'] as &$r)if($r['client_id']===$p[0])$r['current']=false;unset($r);return true;}
        if (str_starts_with($sql,'UPDATE document_numbering_codes SET is_current=1')) {$s['codes'][$p[0]]['current']=true;return true;}
        if (str_starts_with($sql,'INSERT INTO document_numbering_profiles')) {$k=$p[0].':'.$p[1];$s['profiles'][$k]=['mode'=>$p[2],'rollover'=>$s['profiles'][$k]['rollover']??$p[3]];return true;}
        if (str_starts_with($sql,'INSERT INTO document_number_sequences ')) {$s['legacy'][implode(':',$p)]??=0;return true;}
        if (str_starts_with($sql,'SELECT last_sequence FROM document_number_sequences ')) return $this->row(['last_sequence'=>$s['legacy'][implode(':',$p)]]);
        if (str_starts_with($sql,'INSERT INTO document_numbering_sequences ')) {$s['floor'][implode(':',$p)]??=0;return true;}
        if (str_starts_with($sql,'SELECT last_sequence FROM document_numbering_sequences ')) return $this->row(['last_sequence'=>$s['floor'][implode(':',$p)]]);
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
bad(fn($t)=>$t->advanceClient(1,10,'invoice','2026-12-02',47,'x'),422);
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
// Simulate a corrupted floor; ledger retains allocated slots.
$db->state['floor']['10:invoice:2026']=0;eq(num(10),'INV/LAM/2026/053');
run(fn($t)=>$t->advanceCompany(1,'invoice','2026-12-02',100,'manual company records'));eq(num(30),'INV/2026/100');
$db->state['legacy']['invoice:2026']=0;eq(num(30),'INV/2026/101');
bad(fn($t)=>$t->advanceCompany(1,'invoice','2026-12-02',99,'x'),422);
bad(fn($t)=>$t->allocate(3,999,'invoice','2026-12-02'),404);
bad(fn($t)=>$t->advanceCompany(1,'invoice','2026-12-02',200,' '),422);
$tx=run(fn($t)=>$t);try{$tx->allocate(3,10,'invoice','2026-12-02');throw new RuntimeException('Expired context accepted');}catch(LogicException $e){$count++;}
eq(count(array_filter($db->state['audit'],fn($r)=>$r[1]==='document_numbering.sequence_advanced')),3);
echo "$count stateful engine checks passed (mock SQL adapter)\n";
