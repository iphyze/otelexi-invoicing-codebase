<?php
// Route-level regression. Actual preview handler and engine; only auth/SQL are mocked.
// Run in the merged application tree: php -n tests/number_preview_route_test.php
// Never loads the real connection or uses live records.
declare(strict_types=1);
ob_start();
require __DIR__.'/linked_numbering_batch2_test.php';
ob_end_clean();
define('MYSQLI_TRANS_START_READ_ONLY',4);
class PreviewDb extends mysqli {
    private bool $readOnly=false;
    public array $previewGrants=[];
    public function begin_transaction(int $flags=0): bool {$this->readOnly=$flags===MYSQLI_TRANS_START_READ_ONLY;return parent::begin_transaction();}
    public function execute_query(string $sql,array $p=[]): mysqli_result|bool {
        if ($this->readOnly && (preg_match('/^(INSERT|UPDATE|DELETE|REPLACE)\b/i',$sql)||str_contains($sql,'FOR UPDATE'))) throw new LogicException('Write/lock in read-only preview');
        if (str_contains($sql,'FROM users u')) return new mysqli_result(array_map(fn($key)=>['user_id'=>1,'role'=>'sales','permission_source'=>'custom','permission_key'=>$key],$this->previewGrants?:[null]));
        if (preg_match('/^SELECT client_id,created_by,status,expiry_date,external_document_number,document_number_display,deduct_stock,stock_skip_reason,historical_entry,(quotation|proforma)_number AS source_number FROM (quotations|proforma_invoices) WHERE id=\?$/',$sql,$m)) {
            $r=$this->state['documents'][$m[2]][$p[0]]??null;
            return new mysqli_result($r?[$r+['source_number'=>$r[$m[1].'_number'],'expiry_date'=>'2099-12-31','external_document_number'=>null,'document_number_display'=>'external','deduct_stock'=>1,'stock_skip_reason'=>null,'historical_entry'=>0]]:[]);
        }
        if ($sql==='SELECT id,is_active FROM clients WHERE id=?') return new mysqli_result(in_array($p[0],$this->state['clients'],true)?[['id'=>$p[0],'is_active'=>1]]:[]);
        if (preg_match('/^SELECT \* FROM (quotations|proforma_invoices|invoices) WHERE id=\?$/',$sql,$m)) return new mysqli_result(isset($this->state['documents'][$m[1]][$p[0]])?[$this->state['documents'][$m[1]][$p[0]]]:[]);
        if (preg_match('/^SELECT id FROM (invoices|proforma_invoices|payments|payment_receipts|credit_notes|refunds|delivery_notes|payment_links|customer_portal_links|invoice_reminder_logs) WHERE (quotation_id|proforma_id|invoice_id)=\? LIMIT 1$/',$sql)) return new mysqli_result([]);
        return parent::execute_query($sql,$p);
    }
}
$root=sys_get_temp_dir().'/otelex-preview-'.bin2hex(random_bytes(8));
mkdir($root.'/routes/numbering',0700,true);mkdir($root.'/includes',0700,true);
$source=realpath(__DIR__.'/../api');
symlink($source.'/utils',$root.'/utils');
copy($source.'/routes/numbering/previewNumber.php',$root.'/routes/numbering/previewNumber.php');
file_put_contents($root.'/includes/connection.php','<?php // Test-only injected connection.');
file_put_contents($root.'/includes/authMiddleware.php','<?php function authenticateUser(){return ["id"=>1];}');
register_shutdown_function(function()use($root){unlink($root.'/routes/numbering/previewNumber.php');unlink($root.'/includes/connection.php');unlink($root.'/includes/authMiddleware.php');unlink($root.'/utils');rmdir($root.'/routes/numbering');rmdir($root.'/routes');rmdir($root.'/includes');rmdir($root);});
function preview(PreviewDb $conn,array $params,int $status=200): array {
    global $root;
    $before=$conn->state;
    $_SERVER['REQUEST_METHOD']='GET';$_GET=$params+['issue_date'=>'2026-12-09'];http_response_code(200);
    ob_start();try {include $root.'/routes/numbering/previewNumber.php';$body=ob_get_contents();}finally{ob_end_clean();}
    $actual=json_decode($body,true,512,JSON_THROW_ON_ERROR);
    if(http_response_code()!==$status)throw new RuntimeException('Unexpected HTTP '.http_response_code().': '.$body);
    eq($conn->state,$before);
    return $actual['data']??$actual;
}
$start=$count;$conn=new PreviewDb();$conn->previewGrants=['quotations.convert_invoice','quotations.convert_proforma','proformas.convert_invoice','invoices.create','proformas.create','quotations.create','invoices.update','document_numbering.advance_sequence'];
$conn->state['documents']['quotations'][1]=['id'=>1,'quotation_number'=>'QUO/2026/001','client_id'=>10,'created_by'=>1,'status'=>'sent'];
$conn->state['documents']['proforma_invoices'][1]=['id'=>1,'proforma_number'=>'PRO/2026/001','client_id'=>10,'created_by'=>1,'status'=>'sent'];
$conn->state['legacy']['invoice:2026']=106;
foreach([['proforma','invoice','INV/2026/001'],['quotation','invoice','INV/2026/001'],['quotation','proforma','PRO/2026/001']] as [$sourceType,$target,$number]){
    $q=['type'=>$target,'source_type'=>$sourceType,'source_id'=>'1'];
    eq(preview($conn,$q)['linked_number'],$number);
    $p=preview($conn,$q+['manual_document_number'=>$number]);
    // PRO/001 is already occupied by the fixture; this must be a normal validation result.
    eq($p['manual_validation']['valid'],$target==='invoice');
    if($target==='invoice'){eq($p['manual_validation']['historical'],false);eq($p['number'],'INV/2026/107');}
}
$q=['type'=>'invoice','source_type'=>'proforma','source_id'=>'1'];
$conn->state['documents']['proforma_invoices'][1]['external_document_number']='PRO/2026/045';
$conn->state['documents']['proforma_invoices'][1]['deduct_stock']=0;
$conn->state['documents']['proforma_invoices'][1]['stock_skip_reason']='Historical';
$conn->state['documents']['proforma_invoices'][1]['historical_entry']=1;
$opts=preview($conn,$q)['source_options'];eq($opts['external_document_number'],'INV/2026/045');eq($opts['deduct_stock'],false);eq($opts['historical_entry'],true);
$conn->state['ledger']['INV/2026/001']=['INV/2026/001','invoice',10,0,null,2026,2026,1,1];
$p=preview($conn,$q+['manual_document_number'=>'INV/2026/001']);eq($p['manual_validation']['valid'],true);eq($p['manual_validation']['historical'],true);eq($p['manual_validation']['can_reuse_history'],true);
$conn->previewGrants=array_values(array_diff($conn->previewGrants,['document_numbering.advance_sequence']));
eq(preview($conn,$q+['manual_document_number'=>'INV/2026/001'])['manual_validation']['can_reuse_history'],false);
$conn->state['documents']['invoices'][5]=['id'=>5,'invoice_number'=>'INV/2026/002','client_id'=>10,'created_by'=>1,'status'=>'paid'];
eq(preview($conn,$q+['manual_document_number'=>'INV/2026/002'])['manual_validation']['valid'],false);
eq(preview($conn,$q+['manual_document_number'=>'!bad'])['manual_validation']['valid'],false);
$conn->state['profiles']['10:invoice']=['mode'=>'custom','rollover'=>'continuous'];$conn->state['codes']['LAM']=['client_id'=>10,'current'=>true];
$p=preview($conn,$q+['manual_document_number'=>'INV/LAM/2026/005']);eq($p['number'],'INV/LAM/2026/001');eq($p['manual_validation']['valid'],true);
foreach(['invoice','quotation','proforma'] as $type)eq(preview($conn,['type'=>$type,'client_id'=>'10','manual_document_number'=>'CUSTOM-123'])['manual_validation']['valid'],true);
$conn->state['documents']['invoices'][6]=['id'=>6,'invoice_number'=>'INV/2026/006','client_id'=>10,'created_by'=>1,'status'=>'draft','issue_date'=>'2026-12-09','stock_deducted'=>0,'amount_paid'=>0,'credited_amount'=>0,'refunded_amount'=>0];
eq(preview($conn,['type'=>'invoice','client_id'=>'10','edit_id'=>'6','expected_document_number'=>'INV/2026/006','manual_document_number'=>'INV/2026/004'])['manual_validation']['valid'],true);
$conn->state['documents']['proforma_invoices'][1]['created_by']=2;
eq(preview($conn,$q,403)['status'],'failed');
$conn->state['documents']['proforma_invoices'][1]['created_by']=1;$conn->state['documents']['proforma_invoices'][1]['status']='converted';
eq(preview($conn,$q,409)['status'],'failed');
echo ($count-$start)." route-level assertions passed (mock SQL/auth, real endpoint and helpers)\n";
