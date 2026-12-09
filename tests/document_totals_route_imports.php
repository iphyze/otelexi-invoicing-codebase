<?php
// Run from any directory: php tests/document_totals_route_imports.php /path/to/api
// Each route is tested in its own PHP process, as in a fresh HTTP request.
// Load the real route's initial require statements, skipping the connection
// and authentication bootstrap (which need live server credentials/session).
$root = realpath($argv[1] ?? __DIR__.'/../api');
if (!$root || !is_file($root.'/utils/documentTotals.php')) throw new RuntimeException('Supply the API root.');
$routes = [
 'routes/invoices/createInvoice.php','routes/proformas/createProforma.php','routes/quotations/createQuotation.php',
 'routes/quotations/convertToInvoice.php','routes/quotations/convertToProforma.php','routes/proformas/convertProformaToInvoice.php',
 'routes/invoices/updateInvoice.php','routes/proformas/updateProforma.php','routes/quotations/editQuotation.php',
];
$fail=0;
foreach ($routes as $route) {
    $path=$root.'/'.$route;
    $source=file_get_contents($path);
    preg_match_all("~require_once\\s+__DIR__\\s*\\.\\s*'([^']+)'\\s*;~",$source,$matches);
    $code='';
    foreach ($matches[1] as $dep) {
        if (in_array(basename($dep),['connection.php','authMiddleware.php'],true)) continue;
        $resolved=realpath(dirname($path).$dep);
        if (!$resolved) throw new RuntimeException('Missing dependency: '.$dep);
        $code.='require_once '.var_export($resolved,true).';';
    }
    $code.= <<<'CHECK'
$items=[['line_total'=>150000,'tax_rate'=>7.5]];
if (otDocumentTotals($items,'none',0) != [150000,0,150000,11250,161250]) exit(2);
$items=[['line_total'=>360000,'tax_rate'=>7.5]];
if (otDocumentTotals($items,'percentage',10) != [360000,36000,324000,24300,348300] || $items[0]['tax_amount'] != 24300) exit(3);
$items=[['line_total'=>100,'tax_rate'=>7.5],['line_total'=>200,'tax_rate'=>0],['line_total'=>300,'tax_rate'=>5]];
if (otDocumentTotals($items,'percentage',10) != [600,60,540,20.25,560.25]) exit(4);
CHECK;
    $cmd=escapeshellarg(PHP_BINARY).' -n -r '.escapeshellarg($code).' 2>&1';
    exec($cmd,$output,$status);
    echo ($status===0?'PASS ':'FAIL ').$route.PHP_EOL;
    if($status!==0){echo implode(PHP_EOL,$output).PHP_EOL; $fail++;}
    $output=[];
}
echo (count($routes)-$fail).'/'.count($routes).' route dependency and calculation checks passed.'.PHP_EOL;
exit($fail?1:0);
