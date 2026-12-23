<?php
// Run from combined tree with php -n; reuse Batch 2's in-memory adapter.
require __DIR__.'/samples_batch2_test.php';
require_once __DIR__.'/../../api/utils/sampleCommunication.php';
class CommunicationDB extends mysqli {
    public array $extensions=[]; private array $extensionBackup=[];
    function begin_transaction(){ $this->extensionBackup=$this->extensions;return parent::begin_transaction(); }
    function rollback(){ $this->extensions=$this->extensionBackup;return parent::rollback(); }
    function execute_query(string $sql,array $a=[]):mysqli_result|bool {
        if(str_starts_with($sql,'INSERT INTO sample_extensions')){$this->extensions[]=$a;return true;}
        if(str_starts_with($sql,'UPDATE samples SET expected_return_date')){$this->s[$a[1]]['expected_return_date']=$a[0];$this->s[$a[1]]['revision']++;return true;}
        if(str_starts_with($sql,'SELECT terms FROM sample_document_preferences'))return $this->rows([]);
        if(str_starts_with($sql,'SELECT old_return_date FROM sample_extensions'))return $this->rows($this->extensions?[['old_return_date'=>$this->extensions[0][1]]]:[]);
        if(str_starts_with($sql,'SELECT billing_address'))return $this->rows([['billing_address'=>'Street','city'=>'Lagos','email'=>'test@example.com']]);
        if(str_starts_with($sql,'SELECT company_name,address'))return $this->rows([['company_name'=>'Otelex']]);
        if(str_starts_with($sql,'SELECT i.description,i.sku'))return $this->rows([['description'=>'Plate','sku'=>'PL','unit_of_measure'=>'pcs','quantity'=>'3.00','issue_condition'=>'Good','condition_code'=>'damaged']]);
        if(str_starts_with($sql,'SELECT * FROM sample_inventory_events WHERE id='))return $this->rows(isset($this->e[$a[0]])?[$this->e[$a[0]]]:[]);
        return parent::execute_query($sql,$a);
    }
}
$before=$n;$base=fixture();$db=new CommunicationDB;$db->s=$base->s;$db->i=$base->i;$db->p=$base->p;
$db->s[1]+=['document_number_display'=>'external','external_document_number'=>'SMP/2026/099','client_id'=>7,'client_name'=>'Client','contact_name'=>'Contact','purpose'=>'Evaluation','collection_method'=>'pickup','customer_notes'=>'Customer note','internal_notes'=>'Private'];
$actor=['user_id'=>5,'permissions'=>['samples.view','samples.extend','samples.issue','samples.return']];
act($db,'issue',[],$actor);$old=$db->s[1]['expected_return_date'];$future=(new DateTimeImmutable($old))->modify('+7 days')->format('Y-m-d');$original=$db->s[1];$params=['revision'=>$original['revision'],'new_return_date'=>$future,'reason'=>'More time'];
reject(fn()=>sampleExtend($db,['user_id'=>5,'permissions'=>['samples.view']],1,$params),403);
reject(fn()=>sampleExtend($db,['user_id'=>99,'permissions'=>['samples.view','samples.extend']],1,$params),403);
reject(fn()=>sampleExtend($db,$actor,1,['reason'=>' ']+$params),422);
reject(fn()=>sampleExtend($db,$actor,1,['new_return_date'=>$old]+$params),422);
reject(fn()=>sampleExtend($db,$actor,1,['new_return_date'=>'2026-02-30']+$params),422);
$stock=$db->p;$movements=$db->m;$balances=$db->b;$db->failAudit=true;reject(fn()=>sampleExtend($db,$actor,1,$params),0);eq($db->s[1],$original);eq($db->extensions,[]);$db->failAudit=false;
$r=sampleExtend($db,$actor,1,$params);eq($r['expected_return_date'],$future);eq($r['revision'],$original['revision']+1);eq($db->extensions[0][1],$old);eq($db->p,$stock);eq($db->m,$movements);eq($db->b,$balances);
reject(fn()=>sampleExtend($db,$actor,1,$params),409);
$event=$db->e[1];[$e,$rec]=sampleCommunicationEvent($db,$actor,1);eq($e,$event);eq($rec['id'],1);
reject(fn()=>sampleCommunicationEvent($db,['user_id'=>77,'permissions'=>['samples.view']],1),403);reject(fn()=>sampleCommunicationEvent($db,$actor,999),404);
$doc=sampleNoteData($db,$event,$db->s[1]);eq($doc['number'],'SMP/2026/099');eq($doc['original_return_date'],$old);eq($doc['sample_revision'],$r['revision']);eq($doc['customer_notes'],'Customer note');eq(isset($doc['internal_notes']),false);eq(isset($doc['items'][0]['unit_value']),false);eq($doc['items'][0]['condition'],'Good');
$return=$event;$return['id']=37;$return['event_type']='return';$doc=sampleNoteData($db,$return,$db->s[1]);eq($doc['number'],'SRN/'.substr($event['event_date'],0,4).'/037');eq($doc['sample_reference'],'SMP/2026/099');eq($doc['items'][0]['quantity'],'3.00');eq($doc['items'][0]['condition'],'damaged');eq($doc['customer_notes'],'');
eq(sampleCustomerNumber(['document_number_display'=>'internal','sample_number'=>'SMP/CAL/2026/001','external_document_number'=>'SMP/2026/001']),'SMP/CAL/2026/001');
$meta=sampleEvidenceMetadata('../../ signed report.PDF','application/pdf','%PDF-1.7');eq($meta['file_name'],'signed_report.pdf');eq($meta['sha256'],hash('sha256','%PDF-1.7'));eq($meta['file_size'],8);
reject(fn()=>sampleEvidenceMetadata('x.php','text/x-php','<?php echo 1;'),422);reject(fn()=>sampleEvidenceMetadata('x.pdf','application/pdf','not pdf'),422);reject(fn()=>sampleEvidenceMetadata('x.pdf','application/pdf','%PDF-'.str_repeat('x',2*1024*1024)),422);
eq(sampleEvidenceMetadata('x.jpg','image/jpeg',"\xff\xd8\xffabcd")['mime_type'],'image/jpeg');eq(sampleEvidenceMetadata('x.png','image/png',"\x89PNG\r\n\x1a\n")['mime_type'],'image/png');
$closed=$db->s[1];$closed['status']='returned';reject(fn()=>sampleExtensionDate($closed,['revision'=>$closed['revision'],'new_return_date'=>$future],$old),409);
echo 'PASS '.($n-$before)." Batch 3 communication assertions\n";
