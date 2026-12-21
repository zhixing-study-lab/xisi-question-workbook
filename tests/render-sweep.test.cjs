const fs = require("node:fs");
const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const ROOT=require("./test-env.cjs").work;
const bank = require("./test-env.cjs").bank;
(async()=>{
  const browser = await chromium.launch({channel:"msedge",headless:true});
  try {
    const ctx = await browser.newContext({viewport:{width:1440,height:1000}});
    await ctx.addInitScript(({questions})=>{
      const ids=questions.map(q=>q.id);
      const entries = Object.fromEntries(questions.map(q=>[q.id,{value:"",revealed:true,submitted:false,result:"",scoringRevision:q.scoringRevision||"original"}]));
      localStorage.setItem("xisi-study-v1",JSON.stringify({
        schemaVersion:1,records:{},session:{
          queue:ids,index:0,entries,title:"隔离环境全题渲染验收",from:"home",started:Date.now(),completed:false
        }
      }));
    },{questions:bank.questions.map(q=>({id:q.id,scoringRevision:q.scoringRevision}))});
    const p = await ctx.newPage(), errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",e=>{if(e.type()==="error")errors.push(e.text());});
    await p.goto((process.env.TEST_BASE||"http://127.0.0.1:4175/")+"#practice");
    await p.locator("#question-stem").waitFor();
    const count=await p.evaluate(()=>{
      let count=0;
      for(const q of window.QUIZ_DATA.questions){
        const stem=document.querySelector("#question-stem");
        if(!stem||stem.textContent!==q.stem)throw Error("题干渲染不符："+q.id);
        const answer=document.querySelector(".answer-text");
        if(!answer||!answer.textContent.trim())throw Error("参考答案缺失："+q.id);
        if(document.querySelectorAll(".choice").length!==q.options.length)throw Error("选项缺失："+q.id);
        if(q.provisionalScoring){
          if(!q.needsReview||!q.gradable||!document.querySelector(".provisional-warning"))throw Error("存疑题未标记原答暂判："+q.id);
          if(document.querySelector('[data-action="self-correct"]'))throw Error("存疑题误用自评："+q.id);
        }else if(q.needsReview&&q.gradable)throw Error("未说明存疑评分口径："+q.id);
        count++;
        document.querySelector('[data-action="next"]').click();
      }
      return count;
    });
    assert.equal(count,bank.questions.length);
    assert.match(await p.locator(".session-summary").innerText(),/这一轮/);
    console.log("PASS all",count,"questions and references rendered");
    for(const c of bank.chapters){
      await p.evaluate(id=>{location.hash="bank/all?chapter="+id;},c.id);
      await p.waitForFunction(id=>document.querySelector("#chapter-filter")?.value===id,c.id);
      const expected=bank.questions.filter(q=>q.chapter===c.id).length;
      assert.match(await p.locator(".result-count").innerText(),new RegExp("\\b"+expected+"\\b"));
    }
    console.log("PASS all",bank.chapters.length,"chapter routes and counts");
    let sourceCount=0;
    for(const s of bank.sources.filter(s=>s.file)){
      await p.evaluate(id=>{location.hash="source/"+id;},s.id);
      await p.waitForFunction(name=>document.querySelector(".document-header h1")?.textContent===name,s.name);
      const response=await ctx.request.get((process.env.TEST_BASE||"http://127.0.0.1:4175/")+s.file);
      assert.equal(response.status(),200,s.id);
      if(s.category==="questions")assert.match(await p.locator('[data-action="source-practice"]').innerText(),new RegExp(String(s.uniqueCount)));
      sourceCount++;
    }
    assert.deepEqual(errors,[]);
    console.log("PASS all",sourceCount,"source pages and local-file links");
    const report={questionReferences:count,chapterRoutes:bank.chapters.length,sourcePages:sourceCount,
      browser:"Microsoft Edge "+browser.version(),errors,isolatedTestContext:true};
    fs.writeFileSync(ROOT+"/render-sweep-results.json",JSON.stringify(report,null,2),"utf8");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
