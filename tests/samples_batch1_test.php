<?php
require_once __DIR__.'/../../api/utils/samples.php';
$n=0;
function check($actual,$expected){global $n; if($actual!==$expected)throw new RuntimeException('Unexpected value '.var_export($actual,true));$n++;}
function rejects(callable $f){global $n;try{$f();}catch(InvalidArgumentException $e){check($e->getCode(),422);return;}throw new RuntimeException('Expected validation rejection');}
check(sampleFormat('',2026,1),'SMP/2026/001');
check(sampleFormat('CAL',2026,109),'SMP/CAL/2026/109');
check(sampleDecimal('1.25',8,true),'1.25');check(sampleDecimal('0',13,false),'0');
foreach(['0','-1','1.234','100000000','1e3',null] as $v) rejects(fn()=>sampleDecimal($v,8,true));
check(sampleId('7'),7);foreach([0,-1,true,1.5,'abc'] as $v) rejects(fn()=>sampleId($v));
$d=['request_date'=>'2026-12-17','issue_date'=>'2026-12-17','expected_return_date'=>'2026-12-24'];check(sampleDates($d),$d);
rejects(fn()=>sampleDates(array_replace($d,['issue_date'=>'2026-02-30'])));
rejects(fn()=>sampleDates(array_replace($d,['expected_return_date'=>'2026-12-16'])));
rejects(fn()=>sampleDates(array_replace($d,['request_date'=>'2026-12-18'])));
check(otNumberingManualInput('smp/cal/2026/001'),'SMP/CAL/2026/001');
rejects(fn()=>otNumberingManualInput('bad#number'));
check(sampleText('  returned  ',30,'condition'),'returned');rejects(fn()=>sampleText([],30,'condition'));
echo "PASS $n sample validation assertions\n";
