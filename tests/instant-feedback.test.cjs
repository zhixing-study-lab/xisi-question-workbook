const fs = require("node:fs");
const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const WORK=require("./test-env.cjs").work, KEY="xisi-study-v1", URL=process.env.TEST_BASE||"http://127.0.0.1:4175/";
const bank=require("./test-env.cjs").bank;
const checks=[],errors=[];
const pass=name=>{checks.push(name);console.log("PASS",name);};
const state=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
const record=async(p,q)=>(await state(p))?.records[q.id];
const observe=p=>{p.on("pageerror",e=>errors.push(e.message));p.on("console",e=>{if(e.type()==="error")errors.push(e.text());});};
async function go(p,hash){
  await p.evaluate(h=>location.hash=h,hash);
  await p.waitForFunction(h=>location.hash==="#"+h,hash);
  await p.waitForFunction(h=>document.querySelector("#crumb").textContent===(h==="settings"?"数据与设置":h==="bank/all"?"章节练习":"正在练习"),hash);
}
async function start(p,q){
  await go(p,"bank/all");
  await p.locator("#question-search").fill(q.id);
  await p.locator(`[data-action="single"][data-id="${q.id}"]`).click();
  await p.locator("#question-stem").waitFor();
}
async function choose(p,label){await p.locator(`.choice:has(input[value="${label}"])`).click();}
async function set(p,value){
  const switcher=p.locator('[data-preference="instantFeedback"]');
  await switcher.setChecked(value);
  await p.waitForFunction(({k,v})=>JSON.parse(localStorage.getItem(k)).preferences.instantFeedback===v,{k:KEY,v:value});
}
async function upload(p,obj,mode){
  await p.locator("#import-file").setInputFiles({name:"feedback-test.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(obj))});
  await p.locator("dialog[open]").waitFor();
  await p.locator(`[data-action="import-${mode}"]`).click();
}
(async()=>{
  const browser=await chromium.launch({channel:"msedge",headless:true});
  try{
    const ctx=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
    const p=await ctx.newPage();observe(p);await p.goto(URL);
    const single=bank.questions.find(q=>q.kind==="single"&&q.gradable);
    const boolean=bank.questions.find(q=>q.kind==="boolean"&&q.gradable);
    const multiple=bank.questions.find(q=>q.kind==="multiple"&&q.gradable);
    const wrong=single.options.find(o=>!single.answer.includes(o.label)).label;
    await start(p,single);
    assert(await p.locator('[data-preference="instantFeedback"]').isChecked());
    assert.equal(await p.locator('[data-action="submit"]').count(),0);
    pass("default enabled, new single choice needs no submit button");
    await choose(p,single.answer[0]);
    assert(await p.locator(".answer-box.correct").isVisible());
    assert.equal((await record(p,single)).autoAttempts,1);
    assert(await p.locator("[data-choice]").evaluateAll(list=>list.every(i=>i.disabled)));
    assert.equal(await p.locator(".answer-box").evaluate(el=>el===document.activeElement),true);
    pass("single answer immediately graded, locked and accessible focus retained");
    await p.keyboard.press(String(single.options.findIndex(o=>o.label===wrong)+1));
    await p.evaluate(()=>{
      document.querySelector("[data-choice]").dispatchEvent(new Event("change",{bubbles:true}));
    });
    assert.equal((await record(p,single)).autoAttempts,1);
    await set(p,false);await set(p,true);
    assert.equal((await record(p,single)).autoAttempts,1);
    pass("repeated events, keyboard and switches never double count a graded answer");
    await start(p,single);await choose(p,wrong);
    assert(await p.locator(".answer-box.wrong").isVisible());
    assert.equal((await record(p,single)).wrong,1);
    assert((await record(p,single)).unresolved);
    pass("immediate wrong answer enters review");
    await start(p,boolean);await choose(p,boolean.answer[0]);
    assert(await p.locator(".answer-box.correct").isVisible());
    assert.equal((await record(p,boolean)).autoAttempts,1);
    pass("boolean choice immediately graded");
    await start(p,single);
    await p.locator("#question-stem").click();
    await p.keyboard.press(String(single.options.findIndex(o=>o.label===single.answer[0])+1));
    assert(await p.locator(".answer-box.correct").isVisible());
    assert.equal((await record(p,single)).autoAttempts,3);
    assert((await record(p,single)).unresolved);
    await start(p,single);await choose(p,single.answer[0]);
    assert((await record(p,single)).mastered);
    pass("number shortcut works and two correct reviews still mark mastered");
    await start(p,single);await set(p,false);
    await choose(p,wrong);
    assert.equal(await p.locator(".answer-box").count(),0);
    assert.equal((await record(p,single)).autoAttempts,4);
    await choose(p,single.answer[0]);
    await p.reload();await p.locator("#question-stem").waitFor();
    assert.equal(await p.locator('[data-preference="instantFeedback"]').isChecked(),false);
    assert.equal(await p.locator(".answer-box").count(),0);
    assert.equal(await p.locator(`[data-choice][value="${single.answer[0]}"]`).isChecked(),true);
    await p.locator('[data-action="submit"]').click();
    assert.equal((await record(p,single)).autoAttempts,5);
    pass("disabled mode allows changed selection, reload and explicit submission");
    await go(p,"settings");assert.equal(await p.locator('[data-preference="instantFeedback"]').isChecked(),false);
    await set(p,true);await start(p,single);
    assert(await p.locator('[data-preference="instantFeedback"]').isChecked());
    await set(p,false);await choose(p,single.answer[0]);await set(p,true);
    assert.equal(await p.locator(".answer-box").count(),0);
    assert.equal((await record(p,single)).autoAttempts,5);
    assert.match(await p.locator('[data-action="submit"]').innerText(),/当前选择/);
    await p.locator('[data-action="submit"]').click();
    assert.equal((await record(p,single)).autoAttempts,6);
    pass("both switch locations share settings, enabling never retroactively submits");
    await start(p,multiple);await choose(p,multiple.answer[0]);
    assert.equal(await p.locator(".answer-box").count(),0);
    assert.equal(await record(p,multiple),undefined);
    for(const label of multiple.answer.slice(1))await choose(p,label);
    await p.locator('[data-action="submit"]').click();
    assert(await p.locator(".answer-box.correct").isVisible());
    pass("multiple choices still require explicit submit while instant mode enabled");
    for(const q of bank.questions.filter(q=>q.needsReview)){
      await start(p,q);
      for(const label of q.answer)await choose(p,label);
      if(q.kind==="multiple"){
        assert.equal(await p.locator(".answer-box").count(),0);
        assert.equal(await record(p,q),undefined);
        await p.locator('[data-action="submit"]').click();
      }
      assert(await p.locator(".answer-box.correct").isVisible());
      assert.match(await p.locator(".provisional-warning").innerText(),/不代表答案已核实/);
      assert.equal((await record(p,q)).autoAttempts,1);
    }
    pass("all 13 questionable questions retain source keys; singles/boolean instant, multiples submit with warning");
    await go(p,"settings");await set(p,false);
    const dp=p.waitForEvent("download");await p.locator('[data-action="export"]').click();
    const download=await dp;
    const backup=JSON.parse(fs.readFileSync(await download.path(),"utf8"));
    assert.equal(backup.preferences.instantFeedback,false);
    const count=backup.records[single.id].autoAttempts;
    await set(p,true);await upload(p,backup,"merge");
    assert.equal((await state(p)).preferences.instantFeedback,true);
    assert.equal((await record(p,single)).autoAttempts,count);
    await upload(p,backup,"replace");
    assert.equal((await state(p)).preferences.instantFeedback,false);
    assert.equal((await record(p,single)).autoAttempts,count);
    pass("backup exports setting, merge retains local setting, replace restores backup");
    const old={schemaVersion:1,records:backup.records};
    await upload(p,old,"replace");
    assert.equal((await state(p)).preferences.instantFeedback,true);
    assert.equal((await record(p,single)).autoAttempts,count);
    pass("old backups preserve records and safely default setting to enabled");
    await set(p,false);
    await p.locator('[data-action="clear-dialog"]').click();
    await p.locator("#clear-confirm").fill("清空");
    await p.locator('[data-action="clear-confirmed"]').click();
    assert.deepEqual((await state(p)).records,{});
    assert.equal((await state(p)).preferences.instantFeedback,false);
    await upload(p,{schemaVersion:1,records:{},preferences:{instantFeedback:true}},"replace");
    assert.equal((await state(p)).preferences.instantFeedback,true);
    pass("clearing learning records keeps setting and preferences-only backup can import");
    await start(p,single);await choose(p,wrong);
    await p.locator(".toast:not(.show)").waitFor({state:"attached"});
    await p.screenshot({path:WORK+"/instant-feedback-desktop.png",fullPage:true});
    await go(p,"settings");
    await p.screenshot({path:WORK+"/instant-feedback-settings.png",fullPage:true});
    for(const width of [320,375]){
      await p.setViewportSize({width,height:812});
      await start(p,boolean);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await choose(p,boolean.answer[0]);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(width===375){
        await p.locator(".toast:not(.show)").waitFor({state:"attached"});
        await p.screenshot({path:WORK+"/instant-feedback-mobile.png",fullPage:true});
      }
      await go(p,"settings");
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      pass(width+"px switch, question, feedback and settings do not overflow");
    }
    assert.deepEqual(errors,[]);
    pass("zero console and browser errors");
    const report={passed:checks.length,checks,errors};
    fs.writeFileSync(WORK+"/instant-feedback-results.json",JSON.stringify(report,null,2));
    console.log(JSON.stringify(report,null,2));
    await ctx.close();
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
