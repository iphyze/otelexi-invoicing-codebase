// Static checks for the final release; does not execute DDL or a database connection.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=(name)=>fs.readFileSync(path.join(root,name),'utf8');
const migration=(name)=>read('api/database/migrations/live/'+name);
const b2=migration('20261218_samples_batch2.sql'),b4=migration('20261218_samples_batch4.sql');
const values=(s,re)=>{const match=s.match(re);assert.ok(match);return match[1].split(',').map(v=>v.trim());};
test('consolidated Batch 2 cannot narrow Batch 4 sample status enum',()=>{
  const re=/ALTER TABLE samples MODIFY COLUMN status ENUM\(([^)]+)\)/;
  assert.deepEqual(values(b2,re),values(b4,re));
  for(const status of ["'converted'","'partially_resolved'","'closed'"])assert.ok(values(b2,re).includes(status));
});
test('inventory event enum is compatible with final sale and resolution states',()=>{
  assert.deepEqual(values(b2,/event_type ENUM\(([^)]+)\)/),values(b4,/MODIFY COLUMN event_type ENUM\(([^)]+)\)/));
});
test('schema diagnostic is CLI-only and starts a read-only transaction',()=>{
  const source=read('api/tools/checkSampleSchema.php');
  assert.match(source,/PHP_SAPI !== 'cli'/);
  assert.match(source,/MYSQLI_TRANS_START_READ_ONLY/);
  assert.match(source,/finally\s*\{\$conn->rollback\(\);\}/);
  assert.doesNotMatch(source,/\b(?:ALTER TABLE|INSERT INTO|UPDATE samples|DELETE FROM|DROP TABLE)\b/i);
});
