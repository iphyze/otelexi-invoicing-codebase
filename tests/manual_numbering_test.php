<?php
// Exercise the real allocator and availability validator using the existing stateful SQL mock.
// Run with php -n tests/manual_numbering_test.php (not a live MySQL concurrency test).
require __DIR__.'/numbering_mock_test.php';
$start=$count;
class ManualNumberingDb extends mysqli {
    public array $live=[];
    public bool $failAudit=false;
    public function execute_query(string $sql,array $p=[]): mysqli_result|bool {
        if (str_starts_with($sql,'SELECT document_number FROM document_numbering_history WHERE document_number=')) {
            return new mysqli_result(isset($this->state['ledger'][$p[0]])?[['document_number'=>$p[0]]]:[]);
        }
        if (preg_match('/^SELECT id FROM (invoices|quotations|proforma_invoices) WHERE /',$sql,$m)) {
            return new mysqli_result(in_array(strtoupper($p[0]),array_map('strtoupper',$this->live[$m[1]]??[]),true)?[['id'=>1]]:[]);
        }
        if ($this->failAudit && str_starts_with($sql,'INSERT INTO activity_log')) throw new RuntimeException('simulated audit failure',500);
        return parent::execute_query($sql,$p);
    }
}
$d=new ManualNumberingDb();
function txM(callable $f){global $d;return OtNumberingTransaction::run($d,$f);}
function allocateM($client,$type='invoice',$manual=null,$date='2026-12-07'){return txM(fn($t)=>$t->allocate(3,$client,$type,$date,$manual));}
function rejectM(callable $f,int $code,string $message=''){global $d,$count;$before=$d->state;try{txM($f);}catch(Throwable $e){eq($e->getCode(),$code);if($message!=='')eq(str_contains($e->getMessage(),$message),true);eq($d->state,$before);return;}throw new RuntimeException('Expected rejection');}
// A manual entry may advance the configured company series; auto picks up afterwards.
eq(allocateM(10,'invoice',' inv/2026/007 '),'INV/2026/007');
eq($d->state['legacy']['invoice:2026'],7);
eq($d->state['floor']['0:invoice:2026'],7);
eq($d->state['audit'][0][1],'document_numbering.manual_allocated');
eq(json_decode($d->state['audit'][0][5],true)['skipped'],4);
eq(allocateM(20),'INV/2026/008');
// Ledger duplicates survive deletion; reserved gaps below the floor cannot be reused.
rejectM(fn($t)=>$t->allocate(3,20,'invoice','2026-12-07','INV/2026/007'),409,'already exists');
rejectM(fn($t)=>$t->allocate(3,20,'invoice','2026-12-07','INV/2026/006'),409,'minimum next');
$d->live['invoices']=['INV/2026/011'];
rejectM(fn($t)=>$t->allocate(3,10,'invoice','2026-12-07','INV/2026/011'),409,'already exists');
foreach(['INV/2025/009','QUO/2026/009','INV/LAM/2026/009','INV/2026/0009','INV/2026/000','INV/2026/2147483648','INV/2026/09','INV/2026/009 X','',123,[]] as $badNumber){rejectM(fn($t)=>$t->allocate(3,10,'invoice','2026-12-07',$badNumber),422);}
eq(allocateM(10,'quotation','QUO/2026/020'),'QUO/2026/020');
eq(allocateM(20,'quotation'),'QUO/2026/021');
eq(allocateM(10,'proforma','PRO/2026/005'),'PRO/2026/005');
eq(allocateM(20,'proforma'),'PRO/2026/006');
txM(fn($t)=>$t->setCode(1,10,'LAM','test'));
txM(fn($t)=>$t->configure(1,10,'invoice','custom','annual','test'));
eq(allocateM(10,'invoice','INV/LAM/2026/047'),'INV/LAM/2026/047');
eq(allocateM(10),'INV/LAM/2026/048');
eq(allocateM(20),'INV/2026/009');
rejectM(fn($t)=>$t->allocate(3,10,'invoice','2026-12-07','INV/2026/050'),422,'configured numbering format');
txM(fn($t)=>$t->setCode(1,10,'LEM','test'));
rejectM(fn($t)=>$t->allocate(3,10,'invoice','2026-12-07','INV/LAM/2026/047'),409,'already exists');
eq(allocateM(10,'invoice','INV/LEM/2026/049'),'INV/LEM/2026/049');
eq(allocateM(10,'invoice','INV/LEM/2027/003','2027-01-01'),'INV/LEM/2027/003');
txM(fn($t)=>$t->configure(1,10,'proforma','custom','continuous','test'));
eq(allocateM(10,'proforma','PRO/LEM/2026/015'),'PRO/LEM/2026/015');
eq(allocateM(10,'proforma',null,'2027-01-01'),'PRO/LEM/2027/016');
rejectM(fn($t)=>$t->allocate(3,10,'proforma','2027-01-01','PRO/LEM/2027/015'),409,'minimum next');
// A read-only preview does not reserve anything; a later submission rechecks the same input.
$before=$d->state;
$v=otNumberingValidateManual($d,'INV/LEM/2026/060','invoice','LEM',2026,49);
eq($v,['number'=>'INV/LEM/2026/060','sequence'=>60,'skipped'=>10]);eq($d->state,$before);
eq(allocateM(10,'invoice','INV/LEM/2026/060'),'INV/LEM/2026/060');
rejectM(fn($t)=>$t->allocate(3,10,'invoice','2026-12-07','INV/LEM/2026/060'),409,'already exists');
// Header/line-item or audit failures must undo allocation and counter advances.
rejectM(function($t){$t->allocate(3,10,'invoice','2026-12-07','INV/LEM/2026/070');throw new RuntimeException('simulated insert error',500);},500);
$d->failAudit=true;rejectM(fn($t)=>$t->allocate(3,10,'invoice','2026-12-07','INV/LEM/2026/070'),500);$d->failAudit=false;
eq(allocateM(10),'INV/LEM/2026/061');
eq(allocateM(10,'invoice','INV/LEM/2026/2147483647'),'INV/LEM/2026/2147483647');
rejectM(fn($t)=>$t->allocate(3,10,'invoice','2026-12-07'),409);
echo ($count-$start)." new manual numbering checks passed (mock SQL adapter)\n";
