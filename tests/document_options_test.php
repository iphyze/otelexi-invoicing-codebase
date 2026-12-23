<?php
// PHP -n; stand-alone mock adapter, no live connection.
declare(strict_types=1);
if (extension_loaded('mysqli')) exit(1);
class mysqli_result { function __construct(private array $rows){} function fetch_assoc(): ?array {return array_shift($this->rows);} function free():void{} }
class mysqli {
 public array $records=[]; public array $audits=[];
 public function execute_query(string $sql,array $p=[]):mysqli_result|bool {
   if(str_starts_with($sql,'SELECT id FROM company_settings')) return new mysqli_result([['id'=>1]]);
   if(preg_match('/SELECT \* FROM (\w+) WHERE id=\?/', $sql,$m)) return new mysqli_result(isset($this->records[$m[1]][$p[0]])?[$this->records[$m[1]][$p[0]]]:[]);
   if(preg_match('/SELECT id FROM (\w+) WHERE \((?:customer_document_number|external_document_number)/',$sql,$m)) {
     foreach($this->records[$m[1]]??[] as $row) if($row['id']!==$p[2] && (in_array($row['customer_document_number'],[$p[0],$p[1]],true)||in_array($row['external_document_number'],[$p[0],$p[1]],true))) return new mysqli_result([['id'=>$row['id']]]);
     return new mysqli_result([]);
   }
   if(preg_match('/UPDATE (\w+) SET external_document_number=/', $sql,$m)) {
      $row=&$this->records[$m[1]][$p[5]]; [$row['external_document_number'],$row['document_number_display'],$row['deduct_stock'],$row['stock_skip_reason'],$row['historical_entry']]=$p;
      $field=match($m[1]){'invoices'=>'invoice_number','quotations'=>'quotation_number','proforma_invoices'=>'proforma_number'};
      $row['customer_document_number']=$row['document_number_display']==='external'?($row['external_document_number']??$row[$field]):$row[$field];return true;
   }
   if(str_starts_with($sql,'INSERT INTO activity_log')){$this->audits[]=$p;return true;}
   throw new RuntimeException('Unknown SQL: '.$sql);
 }
}
require __DIR__.'/../api/includes/permissions.php';require __DIR__.'/../api/utils/documentOptions.php';
function check(bool $v):void{global $count;if(!$v)throw new RuntimeException('Failed check');$count++;}
function rejection(callable $fn,int $code):void{try{$fn();}catch(Throwable $e){check($e->getCode()===$code);return;}throw new RuntimeException('Expected rejection');}
$db=new mysqli;$count=0;$admin=['permissions'=>['invoices.skip_stock_deduction']];$staff=['permissions'=>[]];
function record(int $id,string $type,string $number):array{return ['id'=>$id,$type.'_number'=>$number,'customer_document_number'=>$number,'external_document_number'=>null,'document_number_display'=>'external','deduct_stock'=>1,'stock_skip_reason'=>null,'historical_entry'=>0];}
$db->records=['invoices'=>[1=>record(1,'invoice','INV/CAL/2026/001'),2=>record(2,'invoice','INV/2026/002')],'quotations'=>[1=>record(1,'quotation','QUO/CAL/2026/001')]];
otDocumentOptions($db,$staff,1,'invoice',1,[]);check(count($db->audits)===0);
otDocumentOptions($db,$staff,1,'invoice',1,['external_document_number'=>'inv/2026/001']);check($db->records['invoices'][1]['customer_document_number']==='INV/2026/001');check($db->records['invoices'][1]['invoice_number']==='INV/CAL/2026/001');
rejection(fn()=>otDocumentOptions($db,$staff,1,'invoice',1,['external_document_number'=>'INV/2026/002']),409);
rejection(fn()=>otDocumentOptions($db,$staff,1,'invoice',1,['deduct_stock'=>false,'stock_skip_reason'=>'Historical']),403);
rejection(fn()=>otDocumentOptions($db,$admin,1,'invoice',1,['deduct_stock'=>false]),422);
otDocumentOptions($db,$admin,1,'invoice',1,['deduct_stock'=>false,'stock_skip_reason'=>'Historical','historical_entry'=>true]);check($db->records['invoices'][1]['deduct_stock']===0);check($db->records['invoices'][1]['historical_entry']===1);
otDocumentOptions($db,$staff,1,'invoice',1,['document_number_display'=>'internal']);check($db->records['invoices'][1]['customer_document_number']==='INV/CAL/2026/001');
otDocumentOptions($db,$staff,1,'invoice',1,['external_document_number'=>null,'document_number_display'=>'external']);check($db->records['invoices'][1]['customer_document_number']==='INV/CAL/2026/001');
$src=record(3,'quotation','QUO/CAL/2026/045');$src['external_document_number']='QUO/2026/045';$src['deduct_stock']=0;$src['stock_skip_reason']='Historical';$src['historical_entry']=1;
otDocumentOptions($db,$admin,1,'invoice',1,[],$src,true);check($db->records['invoices'][1]['customer_document_number']==='INV/2026/045');check($db->records['invoices'][1]['deduct_stock']===0);check(count($db->audits)===5);
echo "$count document option checks passed (mock SQL adapter)\n";
