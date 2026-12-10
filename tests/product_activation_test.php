<?php
// Offline transaction adapter: run using PHP without mysqli, or php -n.
if (extension_loaded('mysqli')) { fwrite(STDERR, "Run with php -n for this mock adapter.\n"); exit(1); }
define('MYSQLI_ASSOC', 1);
class mysqli {
    public array $products = [13=>['id'=>13,'name'=>'Turner with Wooden Handle','sku'=>'WTN-GS-012','is_active'=>0,'stock_quantity'=>70,'unit_price'=>7500], 14=>['id'=>14,'name'=>'Another product','sku'=>'T2','is_active'=>0,'stock_quantity'=>0,'unit_price'=>1200], 12=>['id'=>12,'name'=>'Active product','sku'=>'T3','is_active'=>1,'stock_quantity'=>102,'unit_price'=>7500]];
    public array $audit=[]; public $backup; public bool $failAudit=false; public int $failAfter=-1; public int $begins=0;
    function begin_transaction(){ $this->backup=[$this->products,$this->audit]; $this->begins++; return true; }
    function commit(){return true;}
    function rollback(){[$this->products,$this->audit]=$this->backup; return true;}
    function prepare($sql){return new MockStatement($this,$sql);}
}
class MockResult { function __construct(public array $rows){} function fetch_all($mode){return $this->rows;} }
class MockStatement {
    public array $args=[]; public array $rows=[]; public int $affected_rows=0;
    function __construct(public mysqli $db, public string $sql){}
    function bind_param($types,...$args){$this->args=$args;return true;}
    function execute(){
        if(str_starts_with($this->sql,'SELECT')) { if(!str_contains($this->sql,'FOR UPDATE')) throw new Exception('Missing lock'); $this->rows=array_values(array_intersect_key($this->db->products,array_flip($this->args))); }
        elseif(preg_match('/^UPDATE products SET is_active = ([01]) WHERE id = \? AND is_active = ([01])$/D',$this->sql,$m)){ $id=$this->args[0]; if($this->db->products[$id]['is_active']===(int)$m[2]){$this->db->products[$id]['is_active']=(int)$m[1];$this->affected_rows=1;}else{$this->affected_rows=0;} }
        elseif(str_starts_with($this->sql,'INSERT INTO activity_log')){ if($this->db->failAudit || $this->db->failAfter===count($this->db->audit))return false; $this->db->audit[]=$this->args; }
        else throw new Exception('Unexpected SQL');
        return true;
    }
    function get_result(){return new MockResult($this->rows);} function close(){}
}
require __DIR__.'/../api/includes/permissions.php';
require __DIR__.'/../api/utils/productActivation.php';
$n=0; function check($ok,$label){global $n;if(!$ok)throw new Exception($label);$n++;}
function rejects($fn,$code){try{$fn();}catch(Throwable $e){return $e->getCode()===$code;}return false;}
$allowed=['user_id'=>1,'permissions'=>['products.activate']];$denied=['user_id'=>2,'permissions'=>['products.update','products.deactivate']];
$db=new mysqli();$before=$db->products;
check(rejects(fn()=>productActivate($db,$denied,[13],''),403),'denied');check($db->begins===0,'no write on denial');
foreach([null,[],[0],[-1],['13abc'],[1.5],[true],['00013'],[2147483648],['id'=>13],array_fill(0,501,13)] as $invalid)check(rejects(fn()=>productActivationIds($invalid),422),'invalid ids');
check(productActivationIds([14,'13',13])===[13,14],'sorted unique');
check(rejects(fn()=>productActivate($db,$allowed,[13,999],''),404),'missing product');check($db->products===$before,'missing atomic');
$db->failAudit=true;check(rejects(fn()=>productActivate($db,$allowed,[13,14],''),0),'audit error');check($db->products===$before && $db->audit===[],'rollback audit error');$db->failAudit=false;
$result=productActivate($db,$allowed,[13,12,14,13],'127.0.0.1');check($result===['activated_count'=>2,'already_active_count'=>1],'counts');check($db->products[13]['is_active']===1 && $db->products[14]['is_active']===1,'reactivated');
$expected=$before;$expected[13]['is_active']=1;$expected[14]['is_active']=1;check($db->products===$expected,'only flag changed');check(count($db->audit)===2,'audit rows');check($db->audit[0][1]==='product.activated' && $db->audit[0][3]===13,'audit model');check(json_decode($db->audit[0][5],true)===['before'=>['is_active'=>0],'after'=>['is_active'=>1]],'audit details');
check(productActivate($db,$allowed,[13],'')===['activated_count'=>0,'already_active_count'=>1],'idempotent');check(count($db->audit)===2,'no duplicate audit');
echo "$n original activation checks passed.\n";
$start=$n; $db=new mysqli();$before=$db->products;
check(rejects(fn()=>productDeactivate($db,$allowed,[12],''),403),'activation alone cannot deactivate');
check($db->begins===0,'denied no transaction');
check(rejects(fn()=>productDeactivate($db,$denied,[12,999],''),404),'missing id');
check($db->products===$before,'missing id atomic');
check(rejects(fn()=>productDeactivate($db,$denied,['12abc'],''),422),'invalid id');
check(productDeactivate($db,$denied,[12,13,14,12],'')===['deactivated_count'=>1,'already_inactive_count'=>2],'mixed and dedup');
$expected=$before;$expected[12]['is_active']=0;
check($db->products===$expected,'deactivation only status');
check($db->audit[0][1]==='product.deactivated' && $db->audit[0][3]===12,'deactivation audit');
check(json_decode($db->audit[0][5],true)===['before'=>['is_active'=>1],'after'=>['is_active'=>0]],'deactivation audit flags');
check(productDeactivate($db,$denied,[12,13],'')===['deactivated_count'=>0,'already_inactive_count'=>2],'idempotent deactivate');
check(count($db->audit)===1,'no duplicate deactivation audit');
check(productActivate($db,$allowed,[12,13,14],'')===['activated_count'=>3,'already_active_count'=>0],'reactivate all');
$allActive=$db->products;$audit=$db->audit;
$db->failAfter=count($audit)+1;
check(rejects(fn()=>productDeactivate($db,$denied,[12,13,14],''),0),'second audit failure');
check($db->products===$allActive && $db->audit===$audit,'rollback preceding and failed writes');
$db->failAfter=-1;
check(productDeactivate($db,$denied,[12,13,14],'')===['deactivated_count'=>3,'already_inactive_count'=>0],'deactivate all');
$db->products=[]; $db->audit=[]; for($i=1;$i<=500;$i++)$db->products[$i]=['id'=>$i,'name'=>'P','sku'=>(string)$i,'is_active'=>$i%2,'stock_quantity'=>15,'unit_price'=>1];
check(productActivate($db,$allowed,range(1,500),'')===['activated_count'=>250,'already_active_count'=>250],'500 mixed activate');
check(productDeactivate($db,$denied,range(1,500),'')===['deactivated_count'=>500,'already_inactive_count'=>0],'500 deactivate');
check(count($db->audit)===750,'500 per-row audits');
check(rejects(fn()=>productDeactivate($db,$denied,range(1,501),''),422),'limit');
echo ($n-$start)." additional bulk status checks passed.\n";
