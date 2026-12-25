import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {subjects} from '../src/study/course';
for(const s of subjects.filter(x=>x.pages)){
 test(s.id+' study pack and sources',()=>{
 const path='public/notes/'+s.id;
 const data=JSON.parse(readFileSync(path+'.json','utf8'));
 assert.equal(readFileSync(path+'.pdf').subarray(0,5).toString(),'%PDF-');
 assert.equal(data.pages.length,s.pages);
 const seen=new Set();
 for(const item of data.questions){
 assert.equal(new Set(item.options).size,4);
 assert.ok(item.options[item.answer]);
 assert.ok(item.page>=1&&item.page<=s.pages);
 assert.ok(!seen.has(item.q));seen.add(item.q);
 if(item.kind==='gap')assert.equal(item.q.replace('____',item.options[item.answer]).toLowerCase(),item.explain.toLowerCase());
 }
 for(const item of data.points)assert.ok(item.page>=1&&item.page<=s.pages&&item.text);
 console.log(s.id,seen.size,data.questions.filter((q:{kind:string})=>q.kind==='exam').length,data.points.length)
 })
}
