"use strict";
const fs=require("node:fs"),assert=require("node:assert/strict");
const {chromium}=require("playwright");
const {work,bank}=require("./test-env.cjs");
const BASE=process.env.TEST_BASE||"http://127.0.0.1:4175/",KEY="xisi-study-v1";
const keys={
  q3b88a1d74e7c:"A",q1be018adce19:"C",q5f3b3c281423:"A",q1bcff362dca7:"D",
  qa06925e68380:"D",q2828b1742e0d:"D",q35e625574730:"ABCD",qe01dc6f5fc93:"C",
  q75507dba3f63:"F",q114711343482:"B",q27b6ba513d79:"D",qf5ded4b2383f:"ABCD",
  qc3eac5ef4f3d:"ABCD"
};
const checks=[],errors=[];
const pass=n=>{checks.push(n);console.log("PASS",n);};
const state=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
const record=async(p,id)=>(await state(p))?.records[id];
async function go(p,hash){
  await p.evaluate(h=>location.hash=h,hash);
  await p.waitForFunction(h=>location.hash==="#"+h,hash);
  await p.waitForFunction(h=>document.querySelector("#crumb")?.textContent===
    (h==="settings"?"数据与设置":h==="home"?"学习总览":"章节练习"),hash);
}
async function start(p,q){
  await go(p,"bank/all");
  await p.locator("#question-search").fill(q.id);
  await p.locator(`[data-action="single"][data-id="${q.id}"]`).click();
  await p.locator("#question-stem").waitFor();
}
async function choose(p,label){await p.locator(`.choice:has(input[value="${label}"])`).click();}
async function expectFeedback(p,q,correct){
  assert(await p.locator(".answer-box."+ (correct?"correct":"wrong")).isVisible());
  assert.match(await p.locator(".answer-title").innerText(),new RegExp("按原答案判定："+(correct?"答对":"答错")));
  const warning=await p.locator(".answer-box .provisional-warning").innerText();
  assert.match(warning,/答案存疑，暂按原资料答案判分/);
  assert.match(warning,/不代表答案已核实/);
  assert.match(await p.locator(".review-details").innerText(),/具体存疑原因（尚未确认）/);
  for(const entry of q.reviewAudit)assert((await p.locator(".review-details").innerText()).includes(entry.reason));
  assert(await p.locator(".answer-source a").count());
  assert.equal(await p.locator('[data-action="self-correct"],[data-action="self-wrong"]').count(),0);
  assert(await p.locator("[data-choice]").evaluateAll(els=>els.every(el=>el.disabled)));
}
(async()=>{
  assert.equal(bank.version,"1.1.1");
  assert.equal(bank.stats.gradable,1199);
  assert.equal(bank.stats.provisionalScoring,13);
  const pending=bank.questions.filter(q=>q.provisionalScoring);
  assert.deepEqual(pending.map(q=>q.id).sort(),Object.keys(keys).sort());
  for(const q of pending){
    assert.equal(q.answer.join(""),keys[q.id]);
    assert(q.gradable&&q.needsReview&&q.status==="review"&&q.scoringRevision==="1.1.1");
  }
  pass("exactly 13 unchanged original keys, review flags retained, no authoritative confirmation");
  const browser=await chromium.launch({channel:"msedge",headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844}});
    const p=await ctx.newPage();
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",e=>{if(e.type()==="error")errors.push(e.text());});
    await p.goto(BASE);
    for(const q of pending){
      for(const instant of [true,false]){
        for(const correct of [true,false]){
          await start(p,q);
          await p.locator('[data-preference="instantFeedback"]').setChecked(instant);
          const count=(await record(p,q.id))?.autoAttempts||0;
          const labels=correct?q.answer:q.kind==="multiple"?[q.answer[0]]:
            [q.options.find(o=>!q.answer.includes(o.label)).label];
          for(const label of labels)await choose(p,label);
          if(!instant||q.kind==="multiple"){
            assert.equal(await p.locator(".answer-box").count(),0);
            assert.equal((await record(p,q.id))?.autoAttempts||0,count);
            await p.locator('[data-action="submit"]').click();
          }
          await expectFeedback(p,q,correct);
          let r=await record(p,q.id);
          assert.equal(r.autoAttempts,count+1);
          assert.equal(r.scoringRevision,"1.1.1");
          if(!correct)assert(r.unresolved&&!r.mastered&&r.streak===0);
          await p.reload();await p.locator("#question-stem").waitFor();
          await expectFeedback(p,q,correct);
          assert.equal((await record(p,q.id)).autoAttempts,count+1);
        }
        pass(q.id+": "+(instant?"instant":"manual")+" correct/wrong, reasons, reload, one count only");
      }
    }
    await go(p,"home");
    assert.match(await p.locator(".stat-grid").innerText(),/含存疑题原答暂判/);
    await go(p,"settings");
    assert.match(await p.locator(".setting-block").innerText(),/含存疑题原答暂判/);
    pass("home and settings correctly qualify accuracy including provisional results");

    const q=pending.find(q=>q.kind==="single");
    for(let i=0;i<2;i++){
      await start(p,q);
      await p.locator('[data-preference="instantFeedback"]').setChecked(true);
      await choose(p,q.answer[0]);
    }
    assert((await record(p,q.id)).mastered);
    await p.locator('[data-action="next"]').click();
    assert.match(await p.locator(".session-summary").innerText(),/含存疑题原答暂判/);
    pass("wrong-review mastery and completion summary still work with provisional qualification");

    const linked=pending.find(q=>q.related.length);
    assert(linked);
    await start(p,linked);
    await p.locator('.fold summary').filter({hasText:"题目关联对照"}).click();
    await p.locator('[data-action="compare"]').first().click();
    assert.equal(await p.locator("dialog[open] .provisional-warning:visible").count(),0);
    await p.locator('[data-action="compare-reveal"]').click();
    assert(await p.locator("dialog[open] .provisional-warning").first().isVisible());
    assert.match(await p.locator("dialog[open]").innerText(),/不代表答案已核实/);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await p.screenshot({path:work+"/provisional-comparison.png",fullPage:true});
    await p.locator('[data-action="close-modal"]').click();
    pass("comparison reveal also retains visible uncertainty without mobile overflow");

    await go(p,"settings");
    const old={schemaVersion:1,bankVersion:"1.1.0",preferences:{instantFeedback:true},
      records:{[q.id]:{attempts:2,autoAttempts:0,selfAttempts:2,streak:2,mastered:true,
        scoringRevision:"1.1.0",bookmark:true,note:"旧版自评笔记保留",
        history:[{at:100,result:"self-correct"},{at:200,result:"self-correct"}],updatedAt:200}}};
    await p.locator("#import-file").setInputFiles({name:"old-self-assessment.json",
      mimeType:"application/json",buffer:Buffer.from(JSON.stringify(old))});
    await p.locator('[data-action="import-replace"]').click();
    let r=await record(p,q.id);
    assert(r.scoringOutdated&&r.unresolved&&!r.mastered&&r.bookmark);
    assert.equal(r.note,"旧版自评笔记保留");assert.equal(r.history.length,2);
    assert.equal(r.autoAttempts,0);assert.equal(r.selfAttempts,2);
    await start(p,q);
    assert.match(await p.locator(".question-card").innerText(),/旧结果不再沿用/);
    await choose(p,q.answer[0]);await expectFeedback(p,q,true);
    r=await record(p,q.id);
    assert.equal(r.attempts,3);assert.equal(r.autoAttempts,1);assert.equal(r.selfAttempts,2);
    assert.equal(r.history.length,3);assert(r.bookmark&&!r.scoringOutdated);
    pass("1.1.0 self-assessment imports safely: preserved notes/history, fresh source-scored result");
    assert.deepEqual(errors,[]);
    pass("zero browser console/page errors");
    fs.writeFileSync(work+"/provisional-scoring-results.json",
      JSON.stringify({version:bank.version,base:BASE,passed:checks.length,checks,errors,
        sourceKeys:keys,scoringCases:pending.length*4,isolatedTestContext:true},null,2));
    await ctx.close();
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
