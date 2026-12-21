"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const {chromium,webkit} = require("playwright");
const WORK=require("./test-env.cjs").work, BASE=process.env.TEST_BASE||"http://127.0.0.1:4175/", KEY="xisi-study-v1";
const bank=require("./test-env.cjs").bank;
const tests=[], errors=[], measurements=[], fonts=[];
const pass=n=>{tests.push(n);console.log("PASS",n);};
const longest=kind=>bank.questions.filter(q=>q.kind===kind&&q.gradable===["single","multiple"].includes(kind))
  .sort((a,b)=>(b.stem+b.options.map(o=>o.text).join("")).length-(a.stem+a.options.map(o=>o.text).join("")).length)[0];
const queue=[longest("single"),longest("multiple"),bank.questions.filter(q=>q.kind==="short").sort((a,b)=>b.answer.length-a.answer.length)[0],
  bank.questions.find(q=>q.id==="qef35b09e4300"),bank.questions.find(q=>q.id==="qc3eac5ef4f3d")];
async function go(p,route){
  await p.evaluate(r=>location.hash=r,route);
  await p.waitForFunction(r=>location.hash==="#"+r,route);
  await p.waitForTimeout(70);
}
async function overflow(p,label){
  const m=await p.evaluate(()=>{
    const bad=[...document.querySelectorAll("#main *, .topbar *, dialog[open] *")].filter(el=>{
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      return r.width&&r.height&&s.display!=="none"&&s.visibility!=="hidden"&&
        (r.right>innerWidth+2||r.left < -2)&&!el.closest("svg")&&!el.closest("[hidden]");
    }).slice(0,8).map(el=>({tag:el.tagName,cls:el.className,text:el.textContent.slice(0,65)}));
    return {viewport:innerWidth,scroll:document.documentElement.scrollWidth,bad};
  });
  measurements.push({label,...m});
  assert(m.scroll<=m.viewport+2,label+" document overflow "+JSON.stringify(m));
  assert.equal(m.bad.length,0,label+" card overflow "+JSON.stringify(m.bad));
}
async function jump(p,index){
  await p.locator('[data-action="jump"][data-index="'+index+'"]').evaluate(el=>el.click());
  await p.waitForFunction(id=>document.querySelector("#question-stem")?.textContent===id,queue[index].stem);
}
async function shot(p,name,fullPage=true){
  if(fullPage)await p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await p.screenshot({path:WORK+"/"+name+".png",fullPage});
}
async function fontReport(p,ctx,width){
  await p.evaluate(async()=>{
    await document.fonts.ready;
    const wrap=document.createElement("div");
    wrap.id="font-probe";wrap.style.cssText="position:fixed;bottom:0;left:0;z-index:-1";
    wrap.innerHTML='<span id="han-probe">人民学习思想</span><span id="latin-probe">ABC123</span>';
    document.body.append(wrap);
  });
  const cdp=await ctx.newCDPSession(p);
  await cdp.send("DOM.enable");await cdp.send("CSS.enable");
  const doc=await cdp.send("DOM.getDocument");
  const result={width,loaded:await p.evaluate(()=>({kai:document.fonts.check('16px "Study Kai"',"人民"),times:document.fonts.check('16px "Study Times"',"ABC123"),family:getComputedStyle(document.body).fontFamily}))};
  for(const [k,selector] of [["chinese","#han-probe"],["latin","#latin-probe"]]){
    const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:doc.root.nodeId,selector});
    result[k]=(await cdp.send("CSS.getPlatformFontsForNode",{nodeId})).fonts;
  }
  assert(result.loaded.kai&&result.loaded.times);
  assert(result.chinese.some(f=>f.isCustomFont&&/WenKai/i.test(f.familyName)),JSON.stringify(result));
  assert(result.latin.some(f=>/Times New Roman|Tinos/i.test(f.familyName)),JSON.stringify(result));
  await p.evaluate(async()=>{
    const probe=document.querySelector("#latin-probe");
    probe.style.fontFamily='"Study Times", "Study Kai", serif';
    await document.fonts.load('16px "Study Times"',"ABC123");
    probe.getBoundingClientRect();
    await new Promise(requestAnimationFrame);
  });
  const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:doc.root.nodeId,selector:"#latin-probe"});
  result.latinWithoutNativeTimes=(await cdp.send("CSS.getPlatformFontsForNode",{nodeId})).fonts;
  assert(result.latinWithoutNativeTimes.some(f=>f.isCustomFont&&/Tinos/i.test(f.familyName)),JSON.stringify(result));
  await p.evaluate(()=>document.querySelector("#font-probe").remove());
  fonts.push(result);
}
(async()=>{
  const browser=await chromium.launch({channel:"msedge",headless:true});
  try{
    for(const [width,height] of [[320,740],[360,800],[375,812],[390,844],[414,896],[430,932],[768,1024],[844,390],[932,430]]){
      const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
      await ctx.addInitScript(({queue,key})=>{
        if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
          schemaVersion:1,records:{},preferences:{instantFeedback:true},
          session:{queue:queue.map(q=>q.id),index:0,entries:{},title:"移动端长题验收",from:"bank/all",started:Date.now(),completed:false}
        }));
      },{queue:queue.map(q=>({id:q.id})),key:KEY});
      const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));
      p.on("console",e=>{if(e.type()==="error")errors.push(e.text());});
      await p.goto(BASE+"#home");await p.locator(".hero").waitFor();await p.evaluate(()=>document.fonts.ready);
      for(const route of ["home","bank/priority","bank/other","review","matches","sources","settings"]){
        await go(p,route);await overflow(p,width+"x"+height+" "+route);
        const bad=await p.locator('input[type=search],input[type=text],input[type=number],select,textarea').evaluateAll(els=>els.filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).map(e=>e.outerHTML.slice(0,80)));
        assert.equal(bad.length,0,"small form font "+width+JSON.stringify(bad));
      }
      if(width===390){
        await fontReport(p,ctx,width);
        await shot(p,"review-mobile-settings");
      }
      await go(p,"practice");await p.locator("#question-stem").waitFor();
      await overflow(p,width+" long single before");
      const m=await p.evaluate(()=>({
        stem:getComputedStyle(document.querySelector(".question-stem")).fontSize,
        option:getComputedStyle(document.querySelector(".choice")).fontSize,
        body:getComputedStyle(document.body).fontSize,
        line:getComputedStyle(document.querySelector(".choice")).lineHeight,
        touch:[...document.querySelectorAll(".btn,.icon-button")].filter(e=>{
          const r=e.getBoundingClientRect();return r.width&&r.height&&(r.width<43.5||r.height<43.5);
        }).map(e=>({text:e.textContent,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}))
      }));
      assert(parseFloat(m.stem)>=19&&parseFloat(m.option)>=16,JSON.stringify(m));
      assert.equal(m.touch.length,0,"small touch targets "+width+JSON.stringify(m.touch));
      measurements.push({label:width+" font and touch",...m});
      await p.locator('[data-choice="'+queue[0].id+'"][value="'+queue[0].answer[0]+'"]').check();
      await p.locator(".answer-box").waitFor();await overflow(p,width+" long single after");
      if(width===320)await shot(p,"review-mobile-320");
      await jump(p,1);await overflow(p,width+" long multiple before");
      await p.locator('[data-choice="'+queue[1].id+'"]').first().check();
      await p.locator('[data-action="submit"]').click();await overflow(p,width+" long multiple after");
      await jump(p,2);await p.locator('[data-action="reveal"]').click();
      await overflow(p,width+" longest subjective answer");
      await jump(p,3);await p.locator('[data-choice="'+queue[3].id+'"][value="D"]').check();
      await overflow(p,width+" revised answer and evidence");
      if(width===390)await shot(p,"review-mobile-revised");
      if(width===844)await shot(p,"review-mobile-landscape");
      if(width===390){
        await p.evaluate(()=>{
          document.querySelectorAll("#main *").forEach(el=>{
            const s=getComputedStyle(el);el.dataset.originalFont=s.fontSize;
          });
          document.querySelectorAll("#main *").forEach(el=>el.style.fontSize=(parseFloat(el.dataset.originalFont)*2)+"px");
        });
        await overflow(p,"390 text only 200 percent simulation");
        await shot(p,"review-mobile-text200");
        await go(p,"home");await go(p,"practice");
      }
      await jump(p,4);await p.locator('[data-choice="'+queue[4].id+'"]').first().check();
      await p.locator('[data-action="submit"]').click();
      assert(await p.locator(".answer-box.wrong .provisional-warning").isVisible());
      assert.equal(await p.locator(".provisional-warning").evaluate(el=>getComputedStyle(el).fontSize),"16px");
      await overflow(p,width+" provisional warning and reason");
      if(width===320||width===390)await shot(p,"provisional-mobile-"+width);
      await go(p,"review");
      assert(await p.locator(".question-row").count()>0);await overflow(p,width+" populated review");
      await p.locator("#menu-button").click();assert.equal(await p.locator("#menu-button").getAttribute("aria-expanded"),"true");
      await p.waitForFunction(()=>document.querySelector(".sidebar").getBoundingClientRect().x>=-1);
      const side=await p.locator(".sidebar").boundingBox();
      assert(side.x>=-1&&side.x+side.width<=width+1,JSON.stringify({width,side}));
      await p.keyboard.press("Escape");assert.equal(await p.locator("#menu-button").getAttribute("aria-expanded"),"false");
      await go(p,"matches");const compare=p.locator('[data-action="compare"]').first();
      await compare.click();await p.locator("dialog[open]").waitFor();await overflow(p,width+" compare modal");
      await p.locator('[data-action="compare-reveal"]').click();await overflow(p,width+" revealed modal");
      if(width<=580)assert(await p.locator(".compare-options p, .compare-answer").evaluateAll(els=>els.every(e=>parseFloat(getComputedStyle(e).fontSize)>=16)),"compare reading text below 16px");
      if(width===390)await shot(p,"review-mobile-dialog",false);
      await p.locator('[data-action="close-modal"]').click();
      await go(p,"source/s22");await overflow(p,width+" original source");
      pass(width+"x"+height+" all routes, long questions, fonts, controls, dialog, review");
      await ctx.close();
    }
    let webkitStatus, wk;
    try{
      wk=await webkit.launch({headless:true});
    }catch(e){
      if(!/Executable doesn't exist/.test(e.message))throw e;
      webkitStatus={tested:false,reason:e.message.split("\n")[0]};
    }
    if(wk){
      try{
        for(const [width,height] of [[390,844],[844,390]]){
          const ctx=await wk.newContext({viewport:{width,height},isMobile:true,hasTouch:true});
          await ctx.addInitScript(({queue,key})=>{
            if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
              schemaVersion:1,records:{},preferences:{instantFeedback:true},
              session:{queue,index:0,entries:{},title:"WebKit移动端验收",from:"bank/all",started:Date.now(),completed:false}
            }));
          },{queue:queue.map(q=>q.id),key:KEY});
          const p=await ctx.newPage();
          p.on("pageerror",e=>errors.push(e.message));
          p.on("console",e=>{if(e.type()==="error")errors.push(e.text());});
          await p.goto(BASE+"#home");await p.locator(".hero").waitFor();
          for(const route of ["home","bank/priority","bank/other","review","sources","settings"]){
            await go(p,route);await overflow(p,"WebKit "+width+" "+route);
          }
          await go(p,"practice");await p.locator("#question-stem").waitFor();
          await p.evaluate(()=>document.fonts.ready);
          assert(await p.evaluate(()=>document.fonts.check('16px "Study Kai"',"人民")));
          for(let i=0;i<queue.length;i++){
            await jump(p,i);
            if(queue[i].gradable){
              for(const label of queue[i].answer)await p.locator('[data-choice="'+queue[i].id+'"][value="'+label+'"]').check();
              if(await p.locator('[data-action="submit"]').count())await p.locator('[data-action="submit"]').click();
            }else await p.locator('[data-action="reveal"]').click();
            await p.locator(".answer-box").waitFor();await overflow(p,"WebKit "+width+" question "+i);
            if(queue[i].provisionalScoring)assert(await p.locator(".provisional-warning").isVisible());
          }
          await p.locator("#menu-button").click();
          await p.waitForFunction(()=>document.querySelector(".sidebar").getBoundingClientRect().x>=-1);
          assert.equal(await p.locator("#menu-button").getAttribute("aria-expanded"),"true");
          await p.keyboard.press("Escape");
          assert.equal(await p.locator("#menu-button").getAttribute("aria-expanded"),"false");
          await go(p,"matches");await p.locator('[data-action="compare"]').first().click();
          await p.locator('[data-action="compare-reveal"]').click();await overflow(p,"WebKit "+width+" modal");
          if(width<=580)assert(await p.locator(".compare-options p, .compare-answer").evaluateAll(els=>els.every(e=>parseFloat(getComputedStyle(e).fontSize)>=16)),"WebKit compare reading text below 16px");
          if(width===390)await shot(p,"review-webkit-dialog",false);
          await ctx.close();pass("WebKit "+width+"x"+height+" routes, local font, long answers, drawer and modal");
        }
        webkitStatus={tested:true,version:wk.version(),physicalDevice:false};
      }finally{await wk.close();}
    }
    assert.deepEqual(errors,[]);
    pass("no mobile browser console/page errors");
    const result={date:"2026-12-21",base:BASE,engine:"Microsoft Edge "+browser.version(),physicalDevice:false,checks:tests,errors,fonts,measurements,webkit:webkitStatus};
    fs.writeFileSync(WORK+"/mobile-review-results.json",JSON.stringify(result,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
