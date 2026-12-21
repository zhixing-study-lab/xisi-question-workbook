const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const root = require("node:path").resolve(__dirname,"..");
const ctx = {window:{}};
vm.runInNewContext(fs.readFileSync(root+"/core.js","utf8"),ctx);
const c = ctx.window.QuizCore;
let checks=0;
const check=(name,fn)=>{fn();checks++;console.log("PASS",name);};
const q={gradable:true,answer:["A","C"]};
check("multiple: order independent",()=>assert.equal(c.grade(q,["C","A"]),true));
check("multiple: omission wrong",()=>assert.equal(c.grade(q,["A"]),false));
check("multiple: extra wrong",()=>assert.equal(c.grade(q,["A","B","C"]),false));
check("unverified answer not graded",()=>assert.equal(c.grade({...q,gradable:false},["A","C"]),null));
check("single answer",()=>assert.equal(c.grade({gradable:true,answer:["B"]},"B"),true));
check("boolean answer",()=>assert.equal(c.grade({gradable:true,answer:["F"]},"T"),false));
let r=c.emptyRecord();
r=c.recordAttempt(r,"wrong","auto",1000);
check("wrong enters review",()=>assert(r.unresolved&&!r.mastered&&r.wrong===1&&r.autoAttempts===1));
r=c.recordAttempt(r,"correct","auto",2000);
check("one correct retains review",()=>assert(r.unresolved&&!r.mastered&&r.streak===1&&r.reviewAt===86402000));
r=c.recordAttempt(r,"correct","auto",3000);
check("two correct mastered",()=>assert(!r.unresolved&&r.mastered&&r.reviewAt===604803000));
r=c.recordAttempt(r,"wrong","auto",4000);
check("new error resets mastery",()=>assert(r.unresolved&&!r.mastered&&r.streak===0));
r=c.recordAttempt(r,"correct","self",5000);
check("self assessment separate",()=>assert.equal(r.autoAttempts,4));
check("self assessment counts",()=>assert.equal(r.selfAttempts,1));
for(let i=0;i<50;i++)r=c.recordAttempt(r,"correct","auto",6000+i);
check("history bounded",()=>assert.equal(r.history.length,30));
const imported=c.importState({schemaVersion:1,records:{known:{note:"hi",attempts:-3,correct:Infinity,unresolved:true,mastered:true,bookmark:true},unknown:{attempts:20}}},new Set(["known"]));
check("unknown IDs ignored",()=>assert.equal(imported.ignored,1));
check("invalid counters sanitized",()=>assert.equal(imported.state.records.known.attempts,0));
check("exclusive review states",()=>assert.equal(imported.state.records.known.mastered,false));
check("bad schema rejected",()=>assert.throws(()=>c.importState({schemaVersion:99,records:{}},new Set())));
check("shuffle preserves IDs",()=>assert.equal([...c.shuffle(["a","b","c"])].sort().join(),"a,b,c"));
check("shuffle does not mutate",()=>{const a=[1,2,3];c.shuffle(a);assert.equal(a.join(),"1,2,3");});
check("instant feedback enabled by default",()=>assert.equal(c.emptyState().preferences.instantFeedback,true));
check("old backup defaults enabled without losing records",()=>{
  assert.equal(imported.state.preferences.instantFeedback,true);
  assert.equal(imported.state.records.known.note,"hi");
});
check("disabled preference survives import",()=>assert.equal(c.importState({schemaVersion:1,records:{},preferences:{instantFeedback:false}},new Set()).state.preferences.instantFeedback,false));
check("nonboolean preference safely defaults enabled",()=>assert.equal(c.sanitizePreferences({instantFeedback:"false"}).instantFeedback,true));
check("instant grading only single and boolean",()=>{
  for(const kind of ["single","boolean"])assert.equal(c.shouldGradeOnSelect({kind,gradable:true},{instantFeedback:true}),true);
  for(const kind of ["multiple","fill","short","essay"])assert.equal(c.shouldGradeOnSelect({kind,gradable:true},{instantFeedback:true}),false);
});
check("disabled preference and unverified questions never auto-submit",()=>{
  assert.equal(c.shouldGradeOnSelect({kind:"single",gradable:true},{instantFeedback:false}),false);
  assert.equal(c.shouldGradeOnSelect({kind:"boolean",gradable:false},{instantFeedback:true}),false);
});
const revised={id:"changed",scoringRevision:"1.1.0",gradable:true,answer:["D"]};
let old=c.sanitizeRecord({attempts:4,autoAttempts:4,correct:4,streak:4,mastered:true,
  bookmark:true,note:"我的旧笔记",history:[{at:100,result:"correct"}]});
old=c.reconcileRecord(old,revised);
check("revised key resets mastery and requests review",()=>{
  assert(old.scoringOutdated&&old.unresolved&&!old.mastered&&old.streak===0);
  assert.equal(old.scoringRevision,"1.1.0");
});
check("revision preserves notes, bookmarks, counts and history",()=>{
  assert.equal(old.note,"我的旧笔记");assert(old.bookmark);
  assert.equal(old.attempts,4);assert.equal(old.correct,4);assert.equal(old.history.length,1);
  assert(old.legacyScoring);
});
check("unattempted revised question is not falsely marked wrong",()=>{
  assert(!c.reconcileRecord(c.emptyRecord(),revised).scoringOutdated);
});
check("unchanged question does not lose mastery",()=>{
  const r=c.reconcileRecord(c.sanitizeRecord({attempts:4,mastered:true,streak:4}),{id:"same"});
  assert(r.mastered&&!r.unresolved);assert.equal(r.streak,4);
});
check("current revision is not reset on every reload",()=>{
  const r=c.reconcileRecord(c.sanitizeRecord({attempts:5,scoringRevision:"1.1.0",streak:1,unresolved:true}),revised);
  assert.equal(r.streak,1);assert(!r.scoringOutdated);
});
check("new attempt clears stale marker but retains legacy warning",()=>{
  const r=c.recordAttempt(old,"correct","auto",900);
  assert(!r.scoringOutdated&&r.legacyScoring&&r.unresolved);assert.equal(r.streak,1);
});
check("old backup import applies question revision mapping",()=>{
  const qmap=new Map([["changed",revised]]);
  const x=c.importState({schemaVersion:1,records:{changed:{attempts:2,autoAttempts:2,mastered:true,note:"保留"}}},
    new Set(["changed"]),qmap).state.records.changed;
  assert(x.scoringOutdated&&x.unresolved&&!x.mastered&&x.legacyScoring);
  assert.equal(x.note,"保留");
});
check("pending question always rejects automatic scoring",()=>{
  assert.equal(c.grade({...revised,gradable:false},"D"),null);
  assert.equal(c.shouldGradeOnSelect({...revised,kind:"single",gradable:false},{instantFeedback:true}),false);
});
console.log(JSON.stringify({checks,passed:checks},null,2));
