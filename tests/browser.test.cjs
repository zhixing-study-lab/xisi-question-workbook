const fs = require("node:fs");
const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");
const {chromium} = require("playwright");
const OUT = require("./test-env.cjs").root;
const WORK=require("./test-env.cjs").work;
const KEY = "xisi-study-v1";
const bank = require("./test-env.cjs").bank;
const checks = [], errors = [], requests = [];
function pass(name) { checks.push(name); console.log("PASS", name); }
function observe(p) {
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",e=>{ if(e.type()==="error")errors.push(e.text()); });
  p.on("request",r=>requests.push(r.url()));
}
async function go(p,hash) {
  await p.evaluate(h=>{location.hash=h;},hash);
  await p.waitForFunction(h=>location.hash==="#"+h,hash);
  await p.waitForFunction(h=>{
    const n=h.split(/[/?]/)[0],t=document.getElementById("crumb").textContent;
    const expected=n==="bank"?(h.startsWith("bank/priority")?"重点题":h.startsWith("bank/other")?"其他题":"章节练习"):
      ({home:"学习总览",review:"错题回顾",practice:"正在练习",matches:"题目对应",sources:"原始资料",source:"资料阅读",settings:"数据与设置"})[n];
    return t===expected;
  },hash);
}
async function record(p,id) {
  return p.evaluate(({k,id})=>JSON.parse(localStorage.getItem(k)||'{"records":{}}').records[id],{k:KEY,id});
}
async function state(p) {return p.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);}
async function start(p,id) {
  await go(p,"bank/all");
  await p.locator("#question-search").fill(id);
  await p.locator(`[data-action="single"][data-id="${id}"]`).waitFor();
  await p.locator(`[data-action="single"][data-id="${id}"]`).click();
  await p.locator("#question-stem").waitFor();
  assert.equal((await state(p)).session.queue[0],id);
}
async function answer(p,labels) {
  for(const label of labels) await p.locator(".choice").filter({has:p.locator(`input[value="${label}"]`)}).click();
  if(await p.locator('[data-action="submit"]').count()) await p.locator('[data-action="submit"]').click();
  await p.locator(".answer-box").waitFor();
}
async function noOverflow(p,label) {
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),label+" overflows");
  pass(label);
}

(async()=>{
  const browser = await chromium.launch({channel:"msedge",headless:true});
  try {
    const ctx = await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
    const p = await ctx.newPage();observe(p);
    await p.goto((process.env.TEST_BASE||"http://127.0.0.1:4175/"),{waitUntil:"networkidle"});
    assert.match(await p.title(),/知行题册/);
    assert.equal(await p.locator(".chapter-card").count(),18);
    assert.match(await p.locator(".stat-grid").innerText(),new RegExp(bank.questions.length.toLocaleString("en-US")));
    await noOverflow(p,"desktop home layout");
    const fonts=await p.evaluate(()=>({font:getComputedStyle(document.body).fontFamily,size:getComputedStyle(document.body).fontSize,line:getComputedStyle(document.body).lineHeight}));
    assert(fonts.font.includes("Times New Roman")&&fonts.font.includes("KaiTi"));
    assert.equal(fonts.size,"16px");assert.equal(fonts.line,"30.4px");
    pass("reference fonts and 1.9 line height");
    await p.screenshot({path:WORK+"/home-desktop.png",fullPage:true});
    await go(p,"bank/priority");
    assert.match(await p.locator(".result-count").innerText(),/365/);
    const firstIds=await p.locator('.question-row [data-action="single"]').evaluateAll(el=>el.map(x=>x.dataset.id));
    assert(firstIds.every(id=>bank.questions.find(q=>q.id===id).priority));
    await p.locator('[data-action="page"][data-delta="1"]').click();
    assert.equal(await p.locator(".question-seq").first().textContent(),"21");
    pass("priority separated and pagination");
    await go(p,"bank/other");
    assert.match(await p.locator(".result-count").innerText(),new RegExp(bank.questions.filter(q=>!q.priority).length.toLocaleString("en-US")));
    const otherIds=await p.locator('.question-row [data-action="single"]').evaluateAll(el=>el.map(x=>x.dataset.id));
    assert(otherIds.every(id=>!bank.questions.find(q=>q.id===id).priority));
    pass("other bank excludes priority duplicates");
    await go(p,"bank/all?chapter=c07");
    assert.equal(await p.locator("#chapter-filter").inputValue(),"c07");
    await p.locator("#kind-filter").selectOption("single");
    const expected=bank.questions.filter(q=>q.chapter==="c07"&&q.kind==="single").length;
    assert.match(await p.locator(".result-count").innerText(),new RegExp("\\b"+expected+"\\b"));
    pass("chapter and type filters");
    await go(p,"bank/priority");
    await p.locator("#practice-order").selectOption("random");
    await p.locator("#practice-count").selectOption("10");
    await p.locator('[data-action="start-filter"]').click();
    await p.locator("#question-stem").waitFor();
    let ss=(await state(p)).session;
    assert.equal(ss.queue.length,10);assert.equal(new Set(ss.queue).size,10);
    assert(ss.queue.every(id=>bank.questions.find(q=>q.id===id).priority));
    await p.locator('[data-action="next"]').click();
    await p.reload();
    await p.locator("#question-stem").waitFor();
    assert.equal((await state(p)).session.index,1);
    pass("random queue and resume after reload");

    const single=bank.questions.find(q=>q.kind==="single"&&q.gradable);
    await start(p,single.id);
    const wrong=single.options.find(o=>!single.answer.includes(o.label)).label;
    await answer(p,[wrong]);
    let r=await record(p,single.id);
    assert(r.unresolved&&!r.mastered&&r.autoAttempts===1&&r.wrong===1);
    assert.equal(await p.locator('[data-action="submit"]').count(),0);
    await p.locator('.fold summary').filter({hasText:"我的笔记"}).click();
    await p.locator("#personal-note").fill("先看清题干关键词，再比较选项。");
    await p.locator('[data-action="bookmark"]').click();
    await p.reload();await p.locator("#question-stem").waitFor();
    r=await record(p,single.id);
    assert(r.bookmark&&r.note==="先看清题干关键词，再比较选项。");
    pass("wrong answer enters review, note and bookmark persist");
    await go(p,"review");
    assert.equal(await p.locator(`[data-action="single"][data-id="${single.id}"]`).count(),1);
    await start(p,single.id);await answer(p,single.answer);
    r=await record(p,single.id);
    assert(r.unresolved&&!r.mastered&&r.streak===1&&r.reviewAt>r.lastAt);
    await start(p,single.id);await answer(p,single.answer);
    r=await record(p,single.id);
    assert(!r.unresolved&&r.mastered&&r.streak===2&&r.bookmark);
    await go(p,"review");await p.locator('[data-action="review-tab"][data-value="mastered"]').click();
    assert.equal(await p.locator(`[data-action="single"][data-id="${single.id}"]`).count(),1);
    await start(p,single.id);await answer(p,[wrong]);
    r=await record(p,single.id);
    assert(r.unresolved&&!r.mastered&&r.streak===0);
    pass("two-correct mastery and subsequent error reset");

    const multiple=bank.questions.find(q=>q.kind==="multiple"&&q.gradable&&q.answer.length>1&&q.answer.length<q.options.length);
    await start(p,multiple.id);await answer(p,[multiple.answer[0]]);
    assert((await record(p,multiple.id)).unresolved);
    await start(p,multiple.id);
    await answer(p,[...multiple.answer,multiple.options.find(o=>!multiple.answer.includes(o.label)).label]);
    assert.equal((await record(p,multiple.id)).wrong,2);
    await start(p,multiple.id);await answer(p,[...multiple.answer].reverse());
    assert.equal((await record(p,multiple.id)).correct,1);
    pass("multiselect omission, extra, and exact-set scoring");
    const boolean=bank.questions.find(q=>q.kind==="boolean"&&q.gradable);
    await start(p,boolean.id);await answer(p,boolean.answer);
    assert.equal((await record(p,boolean.id)).correct,1);
    pass("boolean scoring");

    for(const kind of ["short","fill"]) {
      const q=bank.questions.find(q=>q.kind===kind&&(!q.priority||kind==="fill"));
      await start(p,q.id);
      assert.equal(await p.locator('[data-action="submit"]').count(),0);
      await p.locator("#written-answer").fill("我的要点：先列关键词，再补全概念。");
      await p.locator('[data-action="reveal"]').click();
      assert((await p.locator(".answer-text").innerText()).length>0);
      await p.locator('[data-action="self-wrong"]').click();
      r=await record(p,q.id);
      assert(r.unresolved&&r.selfAttempts===1&&r.autoAttempts===0);
      pass(kind+" answer and separate self-assessment");
    }
    for(const q of bank.questions.filter(q=>q.needsReview)) {
      await start(p,q.id);
      assert.match(await p.locator(".question-card").innerText(),/暂按原资料答案判分/);
      await answer(p,q.answer);
      assert(await p.locator(".answer-box.correct").isVisible());
      assert.match(await p.locator(".provisional-warning").innerText(),/不代表答案已核实/);
      assert.equal(await p.locator('[data-action="self-correct"]').count(),0);
      assert.equal((await record(p,q.id)).autoAttempts,1);
    }
    pass("all 13 questionable keys provisionally source-graded with visible uncertainty");

    await go(p,"matches");
    await p.locator('[data-match="bank"]').selectOption("priority");
    await p.locator('[data-match="type"]').selectOption("exact");
    await p.locator('[data-match="query"]').fill("中国");
    await p.locator("h1").click();
    await p.waitForFunction(()=>document.querySelector('[data-match="query"]').value==="中国");
    assert.equal(await p.locator('[data-match="bank"]').inputValue(),"priority");
    assert.equal(await p.locator('[data-match="type"]').inputValue(),"exact");
    await p.locator('[data-match="type"]').selectOption("related");
    await p.locator('[data-match="query"]').fill("");
    await p.locator('[data-action="compare"]').first().waitFor();
    await p.locator('[data-action="compare"]').first().click();
    assert.equal(await p.locator("dialog[open] .compare-pane").count(),2);
    assert.equal(await p.locator(".compare-answer:visible").count(),0);
    await p.locator('[data-action="compare-reveal"]').click();
    assert.equal(await p.locator(".compare-answer:visible").count(),2);
    await p.locator('[data-action="close-modal"]').click();
    pass("matching search, source-bank filter, and comparison reveal");

    await go(p,"sources");
    assert.equal(await p.locator(".source-card").count(),50);
    await p.locator('[data-source-filter="kind"]').selectOption("questions");
    await p.locator("#source-search").fill("老师重点");
    await p.locator("h1").click();
    await p.locator('.source-card a[href="#source/s38"]').waitFor();
    assert.equal(await p.locator('[data-source-filter="kind"]').inputValue(),"questions");
    await p.locator('.source-card a[href="#source/s38"]').click();
    await p.locator("#doc-search").fill("共同富裕");
    await p.locator(".document-text mark").first().waitFor();
    assert((await p.locator(".document-text").innerText()).includes("共同富裕"));
    await p.locator('[data-action="source-practice"]').click();
    await p.locator("#question-stem").waitFor();
    ss=(await state(p)).session;
    assert.equal(ss.queue.length,bank.sources.find(s=>s.id==="s38").uniqueCount);
    pass("50 local sources, full-text search, source practice");

    // Backup/import only touches this isolated browser context.
    await go(p,"settings");
    const downloadPromise=p.waitForEvent("download");
    await p.locator('[data-action="export"]').click();
    const download=await downloadPromise;
    const exported=JSON.parse(fs.readFileSync(await download.path(),"utf8"));
    assert.equal(exported.schemaVersion,1);
    assert.equal(exported.records[single.id].note,"先看清题干关键词，再比较选项。");
    const originalCount=exported.records[single.id].attempts;
    const incoming=JSON.parse(JSON.stringify(exported));
    incoming.records[single.id].note="导入校验记录";
    incoming.records[single.id].updatedAt+=10000;
    incoming.records.unknown={attempts:99};
    const upload=async(obj)=>{
      await p.locator("#import-file").setInputFiles({name:"test-backup.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(obj))});
      await p.locator("dialog[open]").waitFor();
      await p.locator('[data-action="import-merge"]').click();
    };
    await upload(incoming);
    r=await record(p,single.id);
    assert.equal(r.note,"导入校验记录");assert.equal(r.attempts,originalCount);
    await upload(exported);
    r=await record(p,single.id);
    assert.equal(r.note,"导入校验记录");assert.equal(r.attempts,originalCount);
    assert.equal((await state(p)).records.unknown,undefined);
    assert.equal((await state(p)).session,null);
    pass("export and latest-record merge without double counting");
    await p.locator('[data-action="clear-dialog"]').click();
    await p.locator("#clear-confirm").fill("错误确认");
    await p.locator('[data-action="clear-confirmed"]').click();
    assert.equal((await record(p,single.id)).note,"导入校验记录");
    await p.locator("#clear-confirm").fill("清空");
    await p.locator('[data-action="clear-confirmed"]').click();
    assert.deepEqual((await state(p)).records,{});
    pass("clear requires explicit confirmation");

    const corruptContext=await browser.newContext();
    const cp=await corruptContext.newPage();observe(cp);
    await cp.goto(new URL("README.md", process.env.TEST_BASE||"http://127.0.0.1:4175/").href);
    await cp.evaluate(k=>localStorage.setItem(k,"{broken-backup"),KEY);
    await cp.goto((process.env.TEST_BASE||"http://127.0.0.1:4175/"));
    assert(await cp.locator("#storage-warning").isVisible());
    await cp.locator('[data-action="quick-priority"]').click();
    await cp.reload();
    assert.equal(await cp.evaluate(k=>localStorage.getItem(k),KEY),"{broken-backup");
    await go(cp,"settings");
    await cp.locator('[data-action="clear-dialog"]').click();
    await cp.locator("#clear-confirm").fill("清空");
    await cp.locator('[data-action="clear-confirmed"]').click();
    assert.equal((await state(cp)).schemaVersion,1);
    pass("unreadable saved data preserved until explicit reset");
    await corruptContext.close();

    const offlineContext=await browser.newContext({offline:true});
    const op=await offlineContext.newPage();observe(op);
    await op.goto(pathToFileURL(OUT+"/index.html").href,{waitUntil:"load"});
    assert.equal(await op.locator(".chapter-card").count(),18);
    await op.locator('[data-action="quick-priority"]').click();
    await op.locator("#question-stem").waitFor();
    assert.equal((await state(op)).session.queue.length,20);
    pass("file:// fully offline load and practice");
    await offlineContext.close();

    const mobileContext=await browser.newContext({viewport:{width:375,height:812},isMobile:true,deviceScaleFactor:1});
    const mp=await mobileContext.newPage();observe(mp);
    await mp.goto((process.env.TEST_BASE||"http://127.0.0.1:4175/"),{waitUntil:"networkidle"});
    await noOverflow(mp,"375px home layout");
    await mp.screenshot({path:WORK+"/home-mobile.png",fullPage:true});
    await mp.locator("#menu-button").click();
    assert.equal(await mp.locator("#menu-button").getAttribute("aria-expanded"),"true");
    await mp.locator('#main-nav a[href="#bank/priority"]').click();
    assert.equal(await mp.locator("#menu-button").getAttribute("aria-expanded"),"false");
    await noOverflow(mp,"375px bank and filters");
    const mq=bank.questions.find(q=>q.priority&&q.kind==="single"&&q.gradable);
    await start(mp,mq.id);await answer(mp,mq.answer);
    await noOverflow(mp,"375px question and answer");
    await mp.screenshot({path:WORK+"/question-mobile.png",fullPage:true});
    await go(mp,"review");await noOverflow(mp,"375px review tabs");
    await go(mp,"sources");await noOverflow(mp,"375px source cards");
    await go(mp,"settings");await noOverflow(mp,"375px settings");
    pass("mobile drawer navigation");
    await mobileContext.close();

    await go(p,"home");
    await p.screenshot({path:WORK+"/home-desktop.png",fullPage:true});
    await go(p,"bank/priority");
    await p.screenshot({path:WORK+"/bank-desktop.png",fullPage:true});
    const sq=bank.questions.find(q=>q.priority&&q.kind==="short");
    await start(p,sq.id);await p.locator('[data-action="reveal"]').click();
    await p.screenshot({path:WORK+"/short-answer-desktop.png",fullPage:true});
    assert.deepEqual(errors,[]);
    assert(requests.every(u=>u.startsWith((process.env.TEST_BASE||"http://127.0.0.1:4175/"))||u.startsWith("file:")||u.startsWith("blob:")));
    pass("zero browser errors and zero third-party requests");
    const report={passed:checks.length,checks,errors,externalRequests:requests.filter(u=>!u.startsWith((process.env.TEST_BASE||"http://127.0.0.1:4175/"))&&!u.startsWith("file:")&&!u.startsWith("blob:"))};
    fs.writeFileSync(WORK+"/browser-results.json",JSON.stringify(report,null,2),"utf8");
    console.log(JSON.stringify(report,null,2));
    await ctx.close();
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
