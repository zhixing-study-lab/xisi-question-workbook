"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict");
const {chromium}=require("playwright");
const WORK=require("./test-env.cjs").work,BASE=process.env.TEST_BASE||"http://127.0.0.1:4175/",KEY="xisi-study-v1",checks=[];
const bank=require("./test-env.cjs").bank;
const changed="qef35b09e4300",pending="q1bcff362dca7",unchanged="q5b302cd6fec6";
const pass=n=>{checks.push(n);console.log("PASS",n);};
(async()=>{
 const browser=await chromium.launch({channel:"msedge",headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});
  await ctx.addInitScript(({KEY,changed,pending,unchanged})=>{
   if(localStorage.getItem(KEY))return;
   const record={attempts:3,autoAttempts:3,correct:3,wrong:0,streak:3,mastered:true,unresolved:false,bookmark:true,note:"保留我的笔记",updatedAt:100,lastAt:100,history:[{at:100,result:"correct"}]};
   localStorage.setItem(KEY,JSON.stringify({schemaVersion:1,bankVersion:"1.0.0",preferences:{instantFeedback:true},records:{
    [changed]:record,[pending]:record,[unchanged]:record
   },session:{queue:[changed,pending,unchanged],index:0,entries:{
    [changed]:{value:"B",submitted:true,revealed:true,result:"correct"},
    [pending]:{value:"D",submitted:true,revealed:true,result:"correct"},
    [unchanged]:{value:"A",submitted:true,revealed:true,result:"correct"}
   },title:"旧版记录兼容",from:"bank/all",started:100,completed:false}}));
  },{KEY,changed,pending,unchanged});
  const p=await ctx.newPage();await p.goto(BASE+"#practice");await p.locator("#question-stem").waitFor();
  assert.equal(await p.locator(".answer-box").count(),0);
  assert.match(await p.locator(".question-card").innerText(),/旧结果不再沿用/);
  assert.equal(await p.locator('[value="B"]').isChecked(),true);pass("changed key invalidates old green result, retains original selection");
  await p.locator('[value="D"]').check();await p.locator(".answer-box.correct").waitFor();
  let state=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
  const r=state.records[changed];assert.equal(r.attempts,4);assert.equal(r.autoAttempts,4);
  assert.equal(r.note,"保留我的笔记");assert.equal(r.bookmark,true);assert.equal(r.scoringOutdated,false);
  assert.equal(r.legacyScoring,true);assert.equal(r.unresolved,true);assert.equal(r.mastered,false);
  assert.equal(r.history.length,2);pass("records, notes, bookmark, and old history preserved; revised question relearned");
  await p.locator('[data-action="next"]').click();assert.equal(await p.locator(".answer-box").count(),0);
  assert.equal(await p.locator('[value="D"]').isChecked(),true);
  await p.locator('[data-action="submit"]').click();
  assert(await p.locator(".answer-box.correct").isVisible());
  assert.match(await p.locator(".provisional-warning").innerText(),/不代表答案已核实/);
  state=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
  assert.equal(state.records[pending].scoringRevision,"1.1.1");
  assert.equal(state.records[pending].autoAttempts,4);
  pass("old result invalidated; retained original selection submitted under temporary source scoring with warning");
  await p.locator('[data-action="next"]').click();assert(await p.locator(".answer-box.correct").count());
  pass("unchanged questions keep old submitted state");
  await p.reload();await p.locator("#question-stem").waitFor();await p.locator('[data-action="previous"]').click();await p.locator('[data-action="previous"]').click();
  assert(await p.locator(".answer-box.correct").count());pass("new revision result survives reload without invalidating again");
  await p.evaluate(()=>location.hash="settings");await p.locator("#instant-feedback-settings").waitFor();
  assert.match(await p.locator("#main").innerText(),/含旧版评分/);
  pass("legacy cumulative scoring warning shown");
  await p.locator("#import-file").setInputFiles({name:"old.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({
    schemaVersion:1,records:{[changed]:{attempts:5,autoAttempts:5,correct:5,mastered:true,bookmark:true,note:"旧备份笔记",updatedAt:900}}
  }))});
  await p.locator('[data-action="import-replace"]').click();
  state=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
  assert(state.records[changed].scoringOutdated&&!state.records[changed].mastered);
  assert.equal(state.records[changed].note,"旧备份笔记");
  pass("old backup import applies same revision protection");
  await ctx.close();
  for(const id of ["qef35b09e4300","qaca1a425fec5","qa452f225f556","q5437169fd89d"]){
   const q=bank.questions.find(q=>q.id===id);assert(q.gradable&&q.scoringRevision&&q.answerMode==="reviewed");
  }
  assert.equal(bank.questions.filter(q=>q.needsReview).length,13);
  assert(bank.questions.filter(q=>q.needsReview).every(q=>q.gradable&&q.provisionalScoring&&q.scoringRevision==="1.1.1"));
  pass("four corrected keys and all 13 ambiguous questions have consistent scoring metadata");
  fs.writeFileSync(WORK+"/review-migration-results.json",JSON.stringify({checks,passed:checks.length},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
