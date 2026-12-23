<?php
// Run from combined source tree: php -n frontend/tests/samples_batch2_test.php
// In-memory mysqli adapter exercises production transaction code, not actual SQL syntax/locking.
declare(strict_types=1);
if(extension_loaded('mysqli'))throw new RuntimeException('Run with php -n (without mysqli).');
class mysqli_result {
    public function __construct(private array $rows){} public function fetch_assoc():?array{return array_shift($this->rows);} public function fetch_all(int $mode):array{return $this->rows;} public function free():void{}
}
define('MYSQLI_ASSOC',1);
class mysqli {
    public array $s=[],$i=[],$p=[],$b=[],$e=[],$l=[],$m=[],$audit=[];public int $insert_id=0;public bool $failAudit=false;private array $backup=[];
    function begin_transaction(){ $this->backup=[$this->s,$this->i,$this->p,$this->b,$this->e,$this->l,$this->m,$this->audit,$this->insert_id];return true; }
    function commit(){ $this->backup=[];return true; }
    function rollback(){[$this->s,$this->i,$this->p,$this->b,$this->e,$this->l,$this->m,$this->audit,$this->insert_id]=$this->backup;return true;}
    function rows(array $r){return new mysqli_result(array_values($r));}
    function execute_query(string $sql,array $a=[]):mysqli_result|bool {
        if(str_starts_with($sql,'SELECT s.* FROM samples'))return $this->rows(isset($this->s[$a[0]])?[$this->s[$a[0]]]:[]);
        if(str_starts_with($sql,'SELECT * FROM sample_items'))return $this->rows(array_filter($this->i,fn($i)=>$i['sample_id']===$a[0]));
        if(str_starts_with($sql,'SELECT i.*,COALESCE')){ $r=[];foreach($this->i as $i)if($i['sample_id']===$a[0]){ $b=$this->b[$i['id']]??array_fill_keys(['outstanding','returned_good','returned_damaged','returned_broken','released'],'0.00');$r[]=$i+$b+['quarantined'=>sampleQuantity(sampleUnits($b['returned_damaged'])+sampleUnits($b['returned_broken'])-sampleUnits($b['released'])),'available_stock'=>$this->p[$i['product_id']]['stock_quantity']];}return $this->rows($r); }
        if(str_starts_with($sql,'SELECT e.*,u.name'))return $this->rows(array_reverse(array_filter($this->e,fn($e)=>$e['sample_id']===$a[0])));
        if(str_starts_with($sql,'SELECT l.*,i.description'))return $this->rows(array_filter($this->l,fn($l)=>$this->e[$l['event_id']]['sample_id']===$a[0]));
        if(str_starts_with($sql,'SELECT event_type,event_date'))return $this->rows(array_slice(array_reverse(array_filter($this->e,fn($e)=>$e['sample_id']===$a[0])),0,1));
        if(str_starts_with($sql,'SELECT id,name,stock_quantity'))return $this->rows(isset($this->p[$a[0]])?[$this->p[$a[0]]]:[]);
        if(str_starts_with($sql,'INSERT INTO sample_inventory_events')){$id=count($this->e)+1;$this->e[$id]=['id'=>$id]+array_combine(['sample_id','event_type','event_date','actor_id','contact_name','reason'],$a);$this->insert_id=$id;return true;}
        if(str_starts_with($sql,'UPDATE products SET stock_quantity')){$this->p[$a[1]]['stock_quantity']=$a[0];return true;}
        if(str_starts_with($sql,'INSERT INTO stock_movements')){$this->m[]=$a;$this->insert_id=count($this->m);return true;}
        if(str_starts_with($sql,'INSERT INTO sample_inventory_balances')){$this->b[$a[0]]=['outstanding'=>$a[1]]+array_fill_keys(['returned_good','returned_damaged','returned_broken','released'],'0.00');return true;}
        if(str_starts_with($sql,'UPDATE sample_inventory_balances SET outstanding=0')){$this->b[$a[0]]['outstanding']='0.00';return true;}
        if(preg_match('/SET outstanding=outstanding-\?, (returned_\w+)=/', $sql,$match)){$b=&$this->b[$a[2]];$b['outstanding']=sampleQuantity(sampleUnits($b['outstanding'])-sampleUnits($a[0]));$b[$match[1]]=sampleQuantity(sampleUnits($b[$match[1]])+sampleUnits($a[1]));return true;}
        if(str_starts_with($sql,'UPDATE sample_inventory_balances SET released=')){$b=&$this->b[$a[1]];$b['released']=sampleQuantity(sampleUnits($b['released'])+sampleUnits($a[0]));return true;}
        if(str_starts_with($sql,'INSERT INTO sample_inventory_event_items')){$id=count($this->l)+1;$this->l[]=['id'=>$id]+array_combine(['event_id','sample_item_id','quantity','condition_code','available_delta','stock_movement_id'],$a);return true;}
        if(str_starts_with($sql,'UPDATE samples SET status=')){$this->s[$a[1]]['status']=$a[0];$this->s[$a[1]]['revision']++;return true;}
        if(str_starts_with($sql,'INSERT INTO activity_log')){if($this->failAudit)throw new RuntimeException('Forced audit failure.');$this->audit[]=$a;return true;}
        throw new RuntimeException('Unhandled mock SQL: '.$sql);
    }
}
require __DIR__.'/../../api/utils/sampleInventory.php';
$n=0;function eq($a,$b){global $n;if($a!==$b)throw new RuntimeException('Expected '.var_export($b,true).' got '.var_export($a,true));$n++;}
function reject(callable $f,int $code){try{$f();}catch(Throwable $e){eq($e->getCode(),$code);return;}throw new RuntimeException('Expected rejection');}
function fixture(string $stock='100.00',string $date=''):mysqli{$d=new mysqli;$d->s[1]=['id'=>1,'created_by'=>5,'status'=>'draft','revision'=>1,'issue_date'=>$date?:sampleToday(),'expected_return_date'=>sampleToday(),'sample_number'=>'SMP/2026/001'];$d->i[1]=['id'=>1,'sample_id'=>1,'product_id'=>10,'quantity'=>'20.00','description'=>'Plate','sku'=>'PL'];$d->p[10]=['id'=>10,'stock_quantity'=>$stock,'is_active'=>1,'name'=>'Plate'];return $d;}
$access=['user_id'=>5,'permissions'=>['samples.view','samples.issue','samples.return','samples.historical_issue','samples.release_quarantine','samples.reverse']];
function act(mysqli $db,string $action,array $data=[],?array $override=null){global $access;return sampleInventoryAction($db,$override??$access,1,$action,$data+['revision'=>$db->s[1]['revision'],'event_date'=>$action==='issue'?$db->s[1]['issue_date']:sampleToday()]);}
function line(string $q,string $condition='good'):array{return ['items'=>[['sample_item_id'=>1,'quantity'=>$q,'condition'=>$condition]]];}
$d=fixture();$r=act($d,'issue');eq($r['status'],'issued');eq($d->p[10]['stock_quantity'],'80.00');eq($d->b[1]['outstanding'],'20.00');eq(count($d->m),1);
reject(fn()=>act($d,'issue'),409);reject(fn()=>act($d,'return',line('21')),422);reject(fn()=>act($d,'return',['revision'=>1]+line('1')),409);eq(count($d->m),1);
$r=act($d,'return',line('5'));eq($r['status'],'partially_returned');eq($d->p[10]['stock_quantity'],'85.00');eq($d->b[1]['outstanding'],'15.00');
$r=act($d,'return',line('3','damaged'));eq($r['items'][0]['quarantined'],'3.00');eq($d->p[10]['stock_quantity'],'85.00');
$r=act($d,'return',line('2','broken'));eq($r['items'][0]['quarantined'],'5.00');eq(count($d->m),2);
reject(fn()=>act($d,'release',line('4')+['reason'=>'Inspected']),422);$r=act($d,'release',line('3')+['reason'=>'Repaired']);eq($r['items'][0]['quarantined'],'2.00');eq($d->p[10]['stock_quantity'],'88.00');
reject(fn()=>act($d,'reverse',['confirmed'=>true,'reason'=>'Return']),409);$r=act($d,'return',line('10'));eq($r['status'],'returned');eq($d->p[10]['stock_quantity'],'98.00');eq($d->b[1]['outstanding'],'0.00');reject(fn()=>act($d,'return',line('1')),409);
$d=fixture('2.00');reject(fn()=>act($d,'issue'),409);eq(count($d->e),0);eq($d->p[10]['stock_quantity'],'2.00');eq($d->s[1]['status'],'draft');
$d=fixture();$d->failAudit=true;reject(fn()=>act($d,'issue'),0);eq($d->p[10]['stock_quantity'],'100.00');eq(count($d->m),0);eq(count($d->e),0);eq($d->s[1]['status'],'draft');
$d=fixture();act($d,'issue');$r=act($d,'reverse',['reason'=>'Issue corrected','confirmed'=>true]);eq($r['status'],'reversed');eq($d->p[10]['stock_quantity'],'100.00');eq(count($d->m),2);reject(fn()=>act($d,'reverse',['reason'=>'Again','confirmed'=>true]),409);
$d=fixture('80.00','2026-01-01');reject(fn()=>act($d,'issue',['mode'=>'historical','reason'=>'Pre-existing']),422);reject(fn()=>act($d,'issue',['mode'=>'historical','reason'=>'Pre-existing','confirmed'=>true],['user_id'=>5,'permissions'=>['samples.view','samples.issue']]),403);
act($d,'issue',['mode'=>'historical','reason'=>'Pre-existing','confirmed'=>true]);eq($d->p[10]['stock_quantity'],'80.00');eq(count($d->m),0);act($d,'return',line('20'));eq($d->p[10]['stock_quantity'],'100.00');
$d=fixture('80.00','2026-01-01');act($d,'issue',['mode'=>'historical','reason'=>'Pre-existing','confirmed'=>true]);act($d,'reverse',['reason'=>'Mistaken entry','confirmed'=>true]);eq($d->p[10]['stock_quantity'],'80.00');eq(count($d->m),0);
$d=fixture();reject(fn()=>act($d,'issue',[],['user_id'=>6,'permissions'=>$access['permissions']]),403);reject(fn()=>act($d,'issue',[],['user_id'=>5,'permissions'=>['samples.view']]),403);eq(count($d->e),0);
$d=fixture();$d->i[2]=['id'=>2,'sample_id'=>1,'product_id'=>11,'quantity'=>'10.00','description'=>'Glass','sku'=>'GL'];$d->p[11]=['id'=>11,'stock_quantity'=>'1.00','is_active'=>1,'name'=>'Glass'];reject(fn()=>act($d,'issue'),409);eq($d->p[10]['stock_quantity'],'100.00');eq(count($d->b),0);eq(count($d->m),0);
$d=fixture();act($d,'issue');$d->p[10]['stock_quantity']='-2.00';act($d,'return',line('1'));eq($d->p[10]['stock_quantity'],'-1.00');
$d=fixture('80.00','2026-01-01');$d->s[1]['expected_return_date']='2026-01-08';$r=act($d,'issue',['mode'=>'historical','reason'=>'Existing','confirmed'=>true]);eq($r['overdue'],true);$r=act($d,'return',line('5'));eq($r['overdue'],true);$r=act($d,'return',line('15'));eq($r['overdue'],false);
eq(sampleUnits('0.01'),1);eq(sampleQuantity(-123),'-1.23');reject(fn()=>sampleUnits('1.234',true),422);
echo "PASS $n inventory lifecycle assertions (mock SQL adapter)\n";
