<?php
// Pure validation, permission/scoping, and query-shape tests. No live SQL or mail.
require __DIR__.'/samples_batch2_test.php';
require_once __DIR__.'/../../api/utils/sampleManagement.php';
require_once __DIR__.'/../../api/includes/notificationPermissions.php';
$before=$n;
$valid=['return_days'=>'14','reminder_enabled'=>1,'reminder_before_days'=>2,'reminder_repeat_days'=>7,'portal_enabled'=>0,'terms'=>'Return by date.'];
eq(sampleSettingsInput($valid),[14,1,2,7,0,'Return by date.']);
foreach([['return_days'=>0],['return_days'=>366],['reminder_enabled'=>2],['reminder_before_days'=>31],['reminder_repeat_days'=>0],['portal_enabled'=>true],['terms'=>str_repeat('x',4001)]] as $bad)reject(fn()=>sampleSettingsInput($bad+$valid),422);
foreach([['2026-12-14',null],['2026-12-15','before'],['2026-12-16','before'],['2026-12-17','due'],['2026-12-18','overdue-0'],['2026-12-24','overdue-0'],['2026-12-25','overdue-1'],['2027-01-01','overdue-2']] as [$day,$stage])eq(sampleReminderStage($day,'2026-12-17',2,7),$stage);
eq(sampleReminderStage('2026-12-16','2026-12-17',0,7),null);
$owner=['user_id'=>5,'permissions'=>['samples.view']];$all=['user_id'=>5,'permissions'=>['samples.view','samples.view_all']];
eq(sampleScopeFilter($owner),[' WHERE 1=1 AND s.created_by=?',[5]]);eq(sampleScopeFilter($all,9),[' WHERE 1=1 AND s.client_id=?',[9]]);eq(sampleScopeFilter($owner,9),[' WHERE 1=1 AND s.created_by=? AND s.client_id=?',[5,9]]);
eq(str_contains(appNotificationVisibility($owner),'n_s.created_by = 5'),true);eq(str_contains(appNotificationVisibility($all),"notifications.model_type = 'Sample' AND 1=1"),true);eq(str_contains(appNotificationVisibility(['user_id'=>5,'permissions'=>[]]),'Sample'),false);
class ReportMock extends mysqli {public array $queries=[];function execute_query(string $sql,array $a=[]):mysqli_result|bool{$this->queries[]=[$sql,$a];if(str_starts_with($sql,'SELECT COUNT(*) n'))return $this->rows([['n'=>1]]);if(str_starts_with($sql,'SELECT COUNT(*) records'))return $this->rows([['records'=>1]]);return $this->rows([['id'=>1]]);}}
$db=new ReportMock;$r=sampleReport($db,$owner,['mode'=>'overdue','client_id'=>9,'search'=>'Plate','from'=>'2026-01-01','page'=>2,'limit'=>20]);eq($r['total'],1);eq($r['page'],2);eq(str_contains($db->queries[1][0],'s.created_by=?'),true);eq(str_contains($db->queries[1][0],'LIMIT 20 OFFSET 20'),true);eq(str_contains($db->queries[1][0],'b.outstanding>0'),true);foreach($db->queries as [$sql,$args])eq(substr_count($sql,'?'),count($args));
reject(fn()=>sampleReport($db,$all,['mode'=>'other']),422);reject(fn()=>sampleReport($db,$all,['from'=>'2026-02-30']),422);
$db=new ReportMock;sampleManagementSummary($db,$owner,9);eq(substr_count($db->queries[0][0],'?'),count($db->queries[0][1]));eq(array_slice($db->queries[0][1],-2),[5,9]);
echo 'PASS '.($n-$before)." Batch 5 management assertions\n";
