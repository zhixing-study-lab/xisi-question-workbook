"use strict";
(() => {
  const D = window.QUIZ_DATA, C = window.QuizCore;
  if (!D || !C) {
    document.getElementById("main").textContent = "题库加载失败。请确认 data.js、core.js 与 index.html 位于同一文件夹。";
    return;
  }
  const Q = new Map(D.questions.map(q => [q.id,q]));
  const S = new Map(D.sources.map(s => [s.id,s]));
  const CH = new Map(D.chapters.map(c => [c.id,c]));
  const KEY = "xisi-study-v1", ids = new Set(Q.keys());
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[\uf06c\uf0b7]/g,"•").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const number = n => Number(n || 0).toLocaleString("zh-CN");
  const kindNames = {single:"单选题",multiple:"多选题",boolean:"判断题",fill:"填空题",short:"简答题",essay:"论述 / 材料题"};
  const relationName = type => type==="reviewed-equivalent"?"修订后等价题":type==="same-stem"?"同题干不同选项":"近似题";
  const modeNames = {source:"原资料答案",matched:"同题来源核对", "source-color":"原PDF红色选项", "cross-reference":"资料交叉核对",reviewed:"复核后参考答案",conflict:"答案存在分歧",pending:"待核对"};
  const svgPaths = {
    home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
    star:'<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"/>',
    book:'<path d="M12 6c-2-3-7-3-10-2v15c4-1 8-1 10 2 2-3 6-3 10-2V4c-3-1-8-1-10 2z"/><path d="M12 6v15M5 8h4m-4 4h4m6-4h4m-4 4h4"/>',
    review:'<path d="M3 11a9 9 0 1 1 3 8"/><path d="M3 4v7h7m2-4v6l4 2"/>',
    link:'<path d="m10 14 4-4m-6 6-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 10 4-4a4 4 0 0 0-6-6l-1 1"/>',
    folder:'<path d="M3 6h7l2 3h9v11H3z"/><path d="M3 6V4h6l2 2h10v3"/>',
    settings:'<path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3z"/><circle cx="12" cy="12" r="3"/>',
    menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
    arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
    back:'<path d="M20 12H4m6-6-6 6 6 6"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
    bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>',
    search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
    flag:'<path d="M5 21V3m0 0c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
    play:'<path d="m8 4 12 8-12 8z"/>',
    pen:'<path d="m4 15-1 6 6-1L21 8l-5-5zM14 5l5 5"/>',
  };
  function icon(name) {return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${svgPaths[name] || svgPaths.book}</svg>`;}
  function button(action,text,style="",attrs="") {return `<button class="btn ${style}" data-action="${action}" ${attrs}>${text}</button>`;}
  let storageOK = true, storageError = "", persistenceLocked = false;
  function loadState() {
    try {
      const saved = localStorage.getItem(KEY);
      persistenceLocked = false;
      storageOK = true;
      if (!saved) return C.emptyState();
      const parsed = JSON.parse(saved), checked = C.importState(parsed,ids,Q).state;
      if (parsed.session && Array.isArray(parsed.session.queue)) {
        const ss = parsed.session;
        const queue = [...new Set(ss.queue.filter(id => ids.has(id)))];
        if (queue.length) {
          const entries = {};
          for (const id of queue) {
            const e = ss.entries?.[id];
            if (!e || typeof e !== "object") continue;
            entries[id] = {value:Array.isArray(e.value) ? e.value.filter(v => typeof v === "string") :
              typeof e.value === "string" ? e.value.slice(0,10000) : "",
              submitted:e.submitted===true,revealed:e.revealed===true,
              result:["correct","wrong","self-correct","self-wrong"].includes(e.result) ? e.result : "",
              at:Number(e.at)||0,scoringRevision:String(e.scoringRevision||"").slice(0,80),
              superseded:e.superseded===true};
            if (Q.get(id).scoringRevision && e.scoringRevision !== C.scoringRevision(Q.get(id))
              && (e.submitted || e.revealed)) {
              Object.assign(entries[id], {submitted:false,revealed:false,result:"",
                superseded:true,scoringRevision:C.scoringRevision(Q.get(id))});
            }
          }
          checked.session = {queue,index:Math.min(Math.max(0,Number(ss.index)||0),queue.length-1),
            entries,title:String(ss.title||"继续练习").slice(0,80),from:String(ss.from||"home"),
            started:Number(ss.started)||Date.now(),completed:ss.completed===true};
        }
      }
      return checked;
    } catch (e) {
      storageError = "无法读取已有学习记录。为保护原记录，本次不会覆盖存储；仍可练习并导出本次记录。请导入备份，或明确清空后重新开始。";
      storageOK = false; persistenceLocked = true; return C.emptyState();
    }
  }
  let state = loadState();
  const ui = {filters:{},pages:{},reviewTab:"active",sourceQuery:"",sourceKind:"all",
    matchType:"all",matchBank:"all",matchQuery:"",sourcePage:{},docQuery:{},imported:null};
  let toastTimer, searchTimer, saveTimer;
  const rec = id => state.records[id] || C.emptyRecord();
  function save() {
    state.updatedAt = Date.now();
    state.bankVersion = D.version;
    if (persistenceLocked) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      storageOK = true;
      $("local-status").textContent = "已保存到本机";
      $("storage-warning").hidden = true;
    } catch (e) {
      storageOK = false; storageError = "浏览器无法持久保存记录。请使用“数据与设置”导出备份，避免关闭后丢失。";
      $("local-status").textContent = "仅本次会话";
      $("storage-warning").hidden = false;
      $("storage-warning").textContent = storageError;
    }
  }
  function saveSoon() {clearTimeout(saveTimer); saveTimer = setTimeout(save,200);}
  function notify(text) {$("toast").textContent=text;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2700);}
  function route() {
    const hash = location.hash.slice(1)||"home", [p,q] = hash.split("?");
    const parts = p.split("/");
    return {name:parts[0],part:parts[1]||"",params:new URLSearchParams(q||""),key:hash};
  }
  function navigate(hash) {if(location.hash==="#"+hash) render();else location.hash=hash;}
  function chapterName(id) {const c=CH.get(id); return c ? `${c.label} · ${c.title}` : "综合";}
  function sourceLink(sid,page=1,text="查看原文件") {
    const s=S.get(sid);if(!s?.file)return "";
    const href=s.file+(s.extension===".pdf"?`#page=${Number(page)||1}`:"");
    return `<a href="${esc(href)}" target="_blank" rel="noopener" title="${esc(s.name)}">${esc(text)} ↗</a>`;
  }
  function sourcePosition(o) {
    const s=S.get(o.sourceId);
    const pg=s?.extension===".pdf"?`第 ${o.page}${o.endPage>o.page?`–${o.endPage}`:""} 页`:"Word原文";
    return `${o.originalChapter} · ${kindNames[o.kind]} ${o.number} · ${pg}`;
  }
  function formatDate(t) {return t?new Date(t).toLocaleDateString("zh-CN",{month:"numeric",day:"numeric"}):"尚未练习";}
  function summary() {
    const records=Object.values(state.records);
    const auto=records.reduce((n,r)=>n+r.autoAttempts,0),correct=records.reduce((n,r)=>n+r.correct,0);
    return {practiced:records.filter(r=>r.attempts>0).length,active:records.filter(r=>r.unresolved).length,
      mastered:records.filter(r=>r.mastered).length,bookmarked:records.filter(r=>r.bookmark).length,
      outdated:records.filter(r=>r.scoringOutdated).length,legacy:records.some(r=>r.legacyScoring),
      provisional:Object.entries(state.records).some(([id,r])=>Q.get(id)?.provisionalScoring&&r.autoAttempts>0),
      auto,correct,accuracy:auto?`${Math.round(100*correct/auto)}%`:"—"};
  }
  function renderNav(r) {
    const n = summary();
    const items=[["home","home","学习总览",""],["bank/priority","star","重点题",D.stats.priority],
      ["bank/other","book","其他题",D.stats.supplementary],["review","review","错题回顾",n.active||""],
      ["matches","link","题目对应",""],["sources","folder","原始资料",""],["settings","settings","数据与设置",""]];
    $("main-nav").innerHTML=items.map(([href,ic,text,count])=>`<a class="nav-link ${(r.name+(r.part?"/"+r.part:"")===href)?"active":""}" href="#${href}">${icon(ic)}<span>${text}</span>${count!==""?`<span class="nav-count">${number(count)}</span>`:""}</a>`).join("");
    $("chapter-nav").innerHTML=D.chapters.map((c,i)=>`<a class="chapter-link ${r.params.get("chapter")===c.id?"active":""}" href="#bank/all?chapter=${c.id}"><span class="chapter-no">${i===0?"序":i<13?String(i).padStart(2,"0"):"+"}</span><span>${esc(c.title)}</span></a>`).join("");
  }
  function stat(title,value,foot="") {return `<div class="stat"><small>${title}</small><strong>${value}</strong>${foot?`<div class="stat-foot">${foot}</div>`:""}</div>`;}
  function renderHome() {
    const n=summary();
    const resume=state.session&&!state.session.completed;
    return `<section class="hero"><div class="hero-copy"><span class="eyebrow">LOCAL QUESTION WORKBOOK · 习思想</span>
      <h1>一题一回顾，<br>把知识真正留在脑海里。</h1><p>重点题单独练，其他题对照学。保留原始出处，让每一次查漏补缺都有据可循。</p>
      <div class="btn-row">${button(resume?"resume":"quick-priority",icon(resume?"play":"star")+(resume?"继续上次练习":"从重点题开始"))}<a class="btn secondary" href="#review">${icon("review")}回顾我的错题</a></div></div>
      <div class="hero-art" aria-hidden="true">${icon("book")}<span>温 故 · 知 新</span></div></section>
      <div class="stat-grid">${stat("题库条目",number(D.stats.unique),`由 ${number(D.stats.occurrences)} 条来源习题整理`)}${stat("已练习",number(n.practiced),`客观题累计正确率 ${n.accuracy}${n.provisional?" · 含存疑题原答暂判":""}${n.legacy?" · 含旧版评分":""}`)}${stat("待回顾",number(n.active),"错题与手动加入的复习题")}${stat("已移入掌握",number(n.mastered),"含手动标记 · 随时可重练")}</div>
      <div class="hint-box audit-notice"><strong>当前版本 ${esc(D.version)}：</strong>${D.stats.review} 道存疑题按原资料答案暂时判分，提交后显示疑点；这不代表答案已经核实。上轮已修正 ${D.review.objectiveKeysCorrected} 道客观题答案键，并恢复 1 道原先串入答案的题。<a href="#bank/all?status=review">查看存疑题</a> · <a href="${D.scoringPolicy.report}" target="_blank" rel="noopener">临时评分说明 ↗</a> · <a href="${D.review.report}" target="_blank" rel="noopener">复核明细 ↗</a>${n.outdated?`<p>你做过的 ${n.outdated} 道题答案或评分方式有更新，已加入待回顾；收藏、笔记和累计记录保留。</p>`:""}</div>
      ${resume?`<div class="review-banner"><div><h3>上次练习还在这里</h3><p>${esc(state.session.title)} · 停在第 ${state.session.index+1} / ${state.session.queue.length} 题</p></div>${button("resume","继续练习 "+icon("arrow"),"secondary")}</div>`:""}
      <div class="two-col"><section class="card quick-card priority"><span class="mini-count">${D.stats.priority}</span><span class="eyebrow">01 / PRIORITY</span><h2>重点题</h2><p>来自文件夹明确标注“考到部分选择题大题原题”的资料。同题按原始题干归并；修订后等价题为兼容旧记录保留题号并标注。</p><div class="btn-row"><a href="#bank/priority" class="btn small">进入重点题 ${icon("arrow")}</a><span class="tag">单列 · ${number(D.stats.priority)} 题</span></div></section>
      <section class="card quick-card other"><span class="mini-count">${D.stats.supplementary}</span><span class="eyebrow">02 / COMPLEMENT</span><h2>其他题</h2><p>练习卷、学习通、自测题及简答提纲的补充练习。原始同题已归并，近似变式仍保留；修订后等价题有专门标记，方便比较。</p><div class="btn-row"><a href="#bank/other" class="btn secondary small">进入其他题 ${icon("arrow")}</a><span class="tag neutral">补充 · ${number(D.stats.supplementary)} 题</span></div></section></div>
      <div class="hint-box"><strong>关于“重点”：</strong>仅表示原资料文件夹的标记，不是本次考试预测。不同年份资料存在表述差异；存疑题保留标记，暂按原答案练习，不据此认定答案正确。</div>
      <div class="section-head"><h2>按主题循序练习</h2><a href="#bank/all">查看全部题目 →</a></div><p class="section-note">以主题归类，不机械套用旧文件的章号。原章节、页码及题号均可在每题下方查到。</p>
      <div class="chapter-grid">${D.chapters.slice(0,13).map(chapterCard).join("")}</div>
      <div class="section-head"><h2>资料中的延伸专题</h2><span class="muted small">保留归档，不与主章节混排</span></div><div class="chapter-grid">${D.chapters.slice(13).map(chapterCard).join("")}</div>
      <div class="section-head"><h2>每道题，都能追溯来源</h2><a href="#matches">查看题目对应 →</a></div>
      <div class="card"><div class="two-col"><div><h3>${number(D.stats.duplicatesRemoved)} 条重复来源已合并</h3><p class="muted small">同一道题的所有出处一起保留；选项顺序不同，按选项内容对应，不直接搬用答案字母。</p></div><div><h3>错题不会做完就消失</h3><p class="muted small">答错自动加入回顾，连续答对 2 次后移入已掌握。还可收藏、写笔记、手动加入复习，并导出学习记录。</p></div></div></div>`;
  }
  function chapterCard(c) {
    const list=D.questions.filter(q=>q.chapter===c.id), practiced=list.filter(q=>rec(q.id).attempts>0).length;
    return `<a class="chapter-card" href="#bank/all?chapter=${c.id}"><small>${esc(c.label)}</small><h3>${esc(c.title)}</h3><div class="chapter-meta"><span>${list.length} 题 · 重点 ${list.filter(q=>q.priority).length}</span><span>已练 ${practiced}</span></div><div class="progress-track" aria-label="已练 ${practiced} / ${list.length}"><span style="width:${list.length?100*practiced/list.length:0}%"></span></div></a>`;
  }
  function getFilters(r) {
    if(!ui.filters[r.key]) ui.filters[r.key]={query:"",chapter:r.params.get("chapter")||"all",kind:"all",status:r.params.get("status")||"all",count:"20",order:"sequence"};
    return ui.filters[r.key];
  }
  function filterList(list,f) {
    const terms=f.query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return list.filter(q=>{
      const record=rec(q.id);
      if(f.chapter!=="all"&&q.chapter!==f.chapter)return false;
      if(f.kind!=="all"&&q.kind!==f.kind)return false;
      if(f.status==="unseen"&&record.attempts>0)return false;
      if(f.status==="wrong"&&!record.unresolved)return false;
      if(f.status==="bookmarked"&&!record.bookmark)return false;
      if(f.status==="mastered"&&!record.mastered)return false;
      if(f.status==="review"&&q.status!=="review")return false;
      if(f.status==="revised"&&!q.reviewAudit?.length)return false;
      if(f.status==="due"&&(!record.unresolved||record.reviewAt>Date.now()))return false;
      if(terms.length){const text=(q.stem+" "+q.options.map(o=>o.text).join(" ")+" "+q.id).toLowerCase();if(!terms.every(t=>text.includes(t)))return false;}
      return true;
    });
  }
  function baseList(r) {
    if(r.name==="review") return D.questions.filter(q=>{
      const v=rec(q.id);return ui.reviewTab==="mastered"?v.mastered:ui.reviewTab==="bookmarked"?v.bookmark:ui.reviewTab==="all"?(v.unresolved||v.mastered):v.unresolved;
    });
    return D.questions.filter(q=>r.part==="priority"?q.priority:r.part==="other"?!q.priority:true);
  }
  function filterPanel(r,list) {
    const f=getFilters(r), current=ui.reviewTab;
    const statuses=[["all","全部状态"],["unseen","尚未作答"],["wrong","待回顾"],["due","现在到期"],["bookmarked","已收藏"],["mastered","已掌握"],["review","答案需核对"],["revised","本轮复核有说明"]];
    return `<section class="card filter-card"><div class="filter-grid">
      <label class="field"><span>搜索题干、选项或题目编号</span><input id="question-search" type="search" placeholder="例如：共同富裕 / 中国式现代化" value="${esc(f.query)}" data-filter="query"></label>
      <label class="field"><span>章节 / 主题</span><select id="chapter-filter" data-filter="chapter"><option value="all">全部主题</option>${D.chapters.map(c=>`<option value="${c.id}" ${f.chapter===c.id?"selected":""}>${esc(c.label+" · "+c.title)}</option>`).join("")}</select></label>
      <label class="field"><span>题型</span><select id="kind-filter" data-filter="kind"><option value="all">全部题型</option>${Object.entries(kindNames).map(([k,v])=>`<option value="${k}" ${f.kind===k?"selected":""}>${v}</option>`).join("")}</select></label>
      <label class="field"><span>学习状态</span><select id="status-filter" data-filter="status">${statuses.map(([k,v])=>`<option value="${k}" ${f.status===k?"selected":""}>${v}</option>`).join("")}</select></label>
      </div><div class="filter-bottom"><div class="result-count">符合条件 <strong>${number(list.length)}</strong> 题 ${button("reset-filter","重置筛选","ghost small")}</div>
      <div class="practice-controls"><label class="visually-hidden" for="practice-order">练习顺序</label><select id="practice-order" data-filter="order"><option value="sequence" ${f.order==="sequence"?"selected":""}>顺序练习</option><option value="random" ${f.order==="random"?"selected":""}>随机练习</option></select>
      <label class="visually-hidden" for="practice-count">练习数量</label><select id="practice-count" data-filter="count">${["10","20","50","all"].map(n=>`<option value="${n}" ${f.count===n?"selected":""}>${n==="all"?"全部符合条件":n+" 题 / 组"}</option>`).join("")}</select>
      ${button("start-filter",icon("play")+"开始练习","",list.length?"":"disabled")}</div></div></section>`;
  }
  function renderBank(r) {
    const review=r.name==="review", n=summary();
    let title=review?"错题回顾":r.part==="priority"?"重点题":r.part==="other"?"其他题":"章节练习";
    const f=getFilters(r), list=filterList(baseList(r),f);
    let intro=review?"把错过的地方，再稳稳地走一遍。这里也收录你主动加入复习的题。":
      r.part==="priority"?"原题文件夹单列题库。每题保留原出处与其他资料的对应关系。":
      r.part==="other"?"排除重点题后的补充练习。相同题已合并，近似题保留供对照。":"跨两个题库按主题学习，重点标识仍然保留。";
    let before=`<div class="page-head"><div><span class="eyebrow">${review?"REVIEW & REFLECT":"QUESTION BANK"}</span><h1>${title}</h1><p>${intro}</p></div>${review?`<a class="btn secondary small" href="#settings">${icon("download")}备份记录</a>`:`<a class="btn secondary small" href="#matches">${icon("link")}题目对应</a>`}</div>`;
    if(review) before+=`<div class="tabs" role="tablist" aria-label="错题分类">${[["active","待回顾",n.active],["mastered","已掌握",n.mastered],["bookmarked","收藏",n.bookmarked],["all","全部回顾",""]].map(([k,v,c])=>`<button role="tab" aria-selected="${ui.reviewTab===k}" class="tab ${ui.reviewTab===k?"active":""}" data-action="review-tab" data-value="${k}">${v} ${c!==""?c:""}</button>`).join("")}</div><div class="hint-box">客观题答错会自动加入；连续答对 <strong>2 次</strong> 后移入“已掌握”。首次答对仍保留，次日再回顾。主观题按自己的掌握情况自评，统计与自动判分分开。</div>`;
    else if(r.part==="priority")before+=`<div class="hint-box red">“重点”依据原文件夹命名，并非对考试命题的保证。遇到答案有疑点的题，先看来源，不机械记字母。</div>`;
    before+=filterPanel(r,list);
    if(!list.length) return before+empty("暂无符合条件的题目",review?"先做一组练习；答错的题目会自动进入这里。也可清除筛选查看已有记录。":"换一个关键词或重置筛选试试。",review?`<a class="btn" href="#bank/priority">去做重点题</a>`:"");
    return before+paginate(list,r.key,(q,index)=>questionRow(q,index),20);
  }
  function empty(title,text,action="") {return `<section class="card empty">${icon("book")}<h2>${title}</h2><p>${text}</p>${action}</section>`;}
  function questionTags(q) {
    const v=rec(q.id);
    return `<span class="tag ${q.priority?"":"neutral"}">${q.priority?"重点题":"其他题"}</span><span class="tag neutral">${kindNames[q.kind]}</span>
      ${q.status==="review"?`<span class="tag gold">答案需核对${q.provisionalScoring?" · 原答暂判":""}</span>`:q.answerMode==="reviewed"?`<span class="tag neutral">答案已校订</span>`:""}${q.reviewEquivalent?`<span class="tag neutral">修订后等价题</span>`:""}${v.unresolved?`<span class="tag">待回顾</span>`:v.mastered?`<span class="tag green">已掌握</span>`:""}`;
  }
  function questionRow(q,index) {
    const v=rec(q.id);
    return `<article class="card question-row"><span class="question-seq">${index+1}</span><div class="question-summary"><div class="tags">${questionTags(q)}</div>
      <h3>${esc(q.stem)}</h3><div class="row-meta"><span>${esc(chapterName(q.chapter))}</span><span>${q.occurrences.length} 处来源${q.related.length?` · ${q.related.length} 道近似题`:""}</span>
      ${v.attempts?`<span>已练 ${v.attempts} 次 · 最近 ${formatDate(v.lastAt)}</span>`:""}</div>${v.note?`<div class="note-inline">${icon("pen")} 有个人笔记</div>`:""}</div>
      <div class="row-actions"><button class="icon-button bookmark-button ${v.bookmark?"active":""}" data-action="bookmark" data-id="${q.id}" aria-label="${v.bookmark?"取消收藏":"收藏题目"}" aria-pressed="${v.bookmark}">${icon("bookmark")}</button>${button("single","练这道题","secondary small",`data-id="${q.id}"`)}</div></article>`;
  }
  function paginate(list,key,renderer,size=15) {
    const total=Math.max(1,Math.ceil(list.length/size)),page=Math.max(1,Math.min(ui.pages[key]||1,total));ui.pages[key]=page;
    return `<div class="question-list">${list.slice((page-1)*size,page*size).map((x,i)=>renderer(x,(page-1)*size+i)).join("")}</div>
      <div class="pagination">${button("page","上一页","ghost small",`data-delta="-1" ${page===1?"disabled":""}`)}<span>第 ${page} / ${total} 页 · 共 ${number(list.length)} 题</span>${button("page","下一页","ghost small",`data-delta="1" ${page===total?"disabled":""}`)}</div>`;
  }
  function startPractice(list,title,from="home") {
    if(!list.length){notify("当前没有可练习的题目。");return;}
    state.session={queue:list.map(q=>typeof q==="string"?q:q.id),index:0,entries:{},title,from,started:Date.now(),completed:false};
    save();navigate("practice");
  }
  function current() {const s=state.session;if(!s)return {};return {s,q:Q.get(s.queue[s.index]),entry:s.entries[s.queue[s.index]]||{value:"",submitted:false,revealed:false,result:""}};}
  function entryFor(id) {const s=state.session;return s.entries[id]||(s.entries[id]={value:Q.get(id)?.kind==="multiple"?[]:"",submitted:false,revealed:false,result:"",scoringRevision:C.scoringRevision(Q.get(id))});}
  function reference(q) {
    if(Array.isArray(q.answer))return q.answer.map(label=>{const o=q.options.find(o=>o.label===label);return `${label==="T"||label==="F"?"":label+"．"}${o?o.text:label}`;}).join("\n");
    return q.answer || "原资料未提供可确认的参考答案，请查看出处核对。";
  }
  function feedbackControl(context) {
    const checked=state.preferences.instantFeedback;
    return `<div class="feedback-setting"><label class="feedback-switch" for="instant-feedback-${context}">
      <input id="instant-feedback-${context}" type="checkbox" role="switch" data-preference="instantFeedback" ${checked?"checked":""} aria-describedby="feedback-help-${context}">
      <span class="switch-track" aria-hidden="true"></span><span>选择后立即判分</span><span class="switch-status">${checked?"已开启":"已关闭"}</span>
      </label><p id="feedback-help-${context}">适用于可判分的单选题和判断题，含按原答案暂判的存疑题；开启后选中即显示对错并锁定作答，存疑题同时显示提示。关闭后可修改选项，再点击提交。多选题始终需要提交。</p></div>`;
  }
  function renderPractice() {
    const {s,q,entry}=current();
    if(!s||!q)return empty("还没有开始练习","选择一个题库，或按章节挑选你想复习的内容。",`<a href="#bank/priority" class="btn">进入重点题</a>`);
    if(s.completed)return renderCompletion(s);
    const v=rec(q.id), done=Object.values(s.entries).filter(e=>e.submitted).length, shown=entry.submitted||entry.revealed;
    const choices=q.options.length ? `<div class="choices" role="${q.kind==="multiple"?"group":"radiogroup"}" aria-label="${kindNames[q.kind]}选项">${q.options.map(o=>{
      const selected=Array.isArray(entry.value)?entry.value.includes(o.label):entry.value===o.label;
      const correct=shown&&q.gradable&&q.answer.includes(o.label),wrong=shown&&q.gradable&&selected&&!q.answer.includes(o.label);
      return `<label class="choice ${q.kind==="multiple"?"multiple":""} ${selected?"selected":""} ${correct?"correct":""} ${wrong?"incorrect":""}"><input type="${q.kind==="multiple"?"checkbox":"radio"}" name="answer-${q.id}" value="${o.label}" data-choice="${q.id}" ${selected?"checked":""} ${shown?"disabled":""}><span class="choice-label">${q.kind==="boolean"?(o.label==="T"?"✓":"×"):o.label}</span><span class="choice-text">${esc(o.text)}</span>${correct?`<span class="choice-mark">参考答案</span>`:wrong?`<span class="choice-mark">本次选择</span>`:""}</label>`;
    }).join("")}</div>`:`<label class="field"><span>${q.kind==="fill"?"填写你的答案（多空可用分号隔开；不做机械字符串判分）":"先写答题要点，再展开参考答案对照"}</span><textarea id="written-answer" data-written="${q.id}" placeholder="${q.kind==="fill"?"在这里输入答案……":"写下关键词或论述提纲……"}" ${entry.submitted?"readonly":""}>${esc(entry.value||"")}</textarea></label>`;
    const instant=C.shouldGradeOnSelect(q,state.preferences),hasSelection=Array.isArray(entry.value)?entry.value.length>0:!!entry.value;
    const mainAction=shown?"":q.gradable?(instant&&!hasSelection?"":button("submit",icon("check")+(instant?"提交当前选择":"提交答案"))):button("reveal","查看参考答案");
    return `<div class="practice-layout"><div class="practice-top"><a class="back-link" href="#${esc(s.from)}">${icon("back")}返回列表</a><span>学习记录自动保存 · 随时可离开</span></div>
      <section class="card session-head"><div class="session-line"><h2>${esc(s.title)}</h2><span class="small muted">${s.index+1} / ${s.queue.length}</span></div><div class="progress-track large"><span style="width:${100*(s.index+1)/s.queue.length}%"></span></div><div class="session-meta"><span>本轮已作答 ${done} 题</span><span>当前位置 ${s.index+1} / ${s.queue.length}</span><span>${q.provisionalScoring?"存疑题：暂按原资料答案判分":q.kind==="multiple"?"多选需选全，少选、多选均记为错题":q.gradable?"按当前参考答案判分":"参考答案 + 自评，不计入客观正确率"}</span></div>${feedbackControl("practice")}</section>
      <article class="card question-card"><div class="question-head"><div class="tags">${questionTags(q)}</div><div class="question-tools"><button class="icon-button bookmark-button ${v.bookmark?"active":""}" data-action="bookmark" data-id="${q.id}" aria-label="${v.bookmark?"取消收藏":"收藏"}" aria-pressed="${v.bookmark}">${icon("bookmark")}</button><button class="icon-button ${v.unresolved?"bookmark-button active":""}" data-action="manual-review" data-id="${q.id}" aria-label="${v.unresolved?"移出待回顾":"加入待回顾"}" aria-pressed="${v.unresolved}">${icon("flag")}</button></div></div>
      <div class="question-kicker">${esc(chapterName(q.chapter))} <span> · ${q.occurrences.length} 处来源</span></div><h1 class="question-stem" id="question-stem">${esc(q.stem)}</h1>
      ${q.status==="review"?`<div class="hint-box red">${q.provisionalScoring?"这道题的原答案或措辞仍需核对，暂按原资料答案判分。提交后显示具体疑点及出处。":"这道题的原答案或措辞需要核对，暂不自动判分。"}</div>`:""}${entry.superseded||v.scoringOutdated?`<div class="hint-box">本题答案或评分方式已更新，旧结果不再沿用；原选择、笔记和历史记录保留，请重新作答。</div>`:""}${choices}${shown?renderAnswer(q,entry):""}
      <div class="question-footer">${button("previous",icon("back")+"上一题","ghost",s.index===0?"disabled":"")}<div class="btn-row">${mainAction}${button("next",s.index===s.queue.length-1?"结束本轮":shown?"下一题 "+icon("arrow"):"跳过 / 下一题","secondary")}</div></div>
      <p class="keyboard-hint">快捷键：<kbd>1</kbd>–<kbd>5</kbd> 选择 · <kbd>Enter</kbd> 提交 / 下一题 · <kbd>N</kbd> 下一题 · <kbd>P</kbd> 上一题</p></article>
      <div class="question-extras">${renderExtras(q,s)}</div></div>`;
  }
  function renderAnswer(q,e) {
    const correct=e.result==="correct",wrong=e.result==="wrong",v=rec(q.id);
    const title=q.provisionalScoring?(correct?"按原答案判定：答对":wrong?"按原答案判定：答错":"原资料参考答案（待核对）"):q.gradable?(correct?"回答正确":wrong?"这题需要再看一遍":"参考答案"):"对照参考答案，自评掌握情况";
    let outcome="";
    if(e.submitted){
      if(v.mastered)outcome="已移入已掌握，仍可随时重练。";
      else if(v.unresolved)outcome=correct||e.result==="self-correct"?"本次答对，先保留在待回顾；再答对一次后自动移出。":"已加入待回顾。记下容易混淆的关键词，下次再练。";
      else outcome="本次记录已保存。";
    }
    const ref=q.answerRef, source=ref?S.get(ref.sourceId):null;
    return `<section class="answer-box ${correct?"correct":wrong?"wrong":""}" aria-live="polite" tabindex="-1"><div class="answer-title"><strong>${icon(correct?"check":wrong?"review":"book")} ${title}</strong><small>${esc(modeNames[q.answerMode]||"原资料参考")}</small></div>
      ${provisionalNotice(q)}<p class="small muted">${q.provisionalScoring?"原资料参考答案":"参考答案"}${q.gradable?"（按当前选项顺序）":""}</p><div class="answer-text">${esc(reference(q))}</div>
      <div class="answer-details">${q.explanation?`<p><strong>原资料解析：</strong>${esc(q.explanation)}</p>`:`<p>原资料${q.kind==="short"||q.kind==="essay"?"提供上述答题要点":"未另附详细解析"}。请结合原题语境理解，不只记选项字母。</p>`}
      ${q.answerEvidence?`<p>${esc(q.answerEvidence)}</p>`:""}${q.notes.map(n=>`<p>※ ${esc(n)}</p>`).join("")}${reviewDetails(q)}${v.legacyScoring?`<p>历史累计次数包含旧版评分，旧选择未完整保存，无法追溯重算。本次采用当前版本；原历史记录不删除。</p>`:""}${outcome?`<p><strong>${outcome}</strong></p>`:""}</div>
      ${source?`<div class="answer-source">答案出处：${esc(source.name)}${source.extension===".pdf"?` · 第 ${ref.page} 页`:""} · ${sourceLink(ref.sourceId,ref.page,"打开原件")}${ref.questionId?` · ${button("compare","对照同知识点题","ghost small",`data-id="${q.id}" data-other="${ref.questionId}"`)}`:""}</div>`:""}
      ${!q.gradable&&!e.submitted?`<div class="self-grade"><p>自评不计入客观题正确率。需要复习的题同样进入错题回顾。</p><div class="btn-row">${button("self-wrong","还没掌握 · 加入回顾","secondary")}${button("self-correct","自评掌握了","green")}</div></div>`:""}</section>`;
  }
  function provisionalNotice(q) {
    if (!q.provisionalScoring) return "";
    return `<aside class="provisional-warning" aria-label="存疑题临时评分说明"><strong>答案存疑，暂按原资料答案判分</strong><p>本次对错仅表示你的选择是否与原答案一致，不代表答案已核实。下方保留具体疑点及原始出处，请结合课程教材或教师说明核对。</p></aside>`;
  }
  function reviewDetails(q) {
    if (!q.reviewAudit?.length) return "";
    return `<div class="review-details"><strong>${q.provisionalScoring?"具体存疑原因（尚未确认）":"本轮复核说明"}</strong>${q.reviewAudit.map(a=>`<p>${esc(a.reason)}</p>${a.evidence?.length?`<ul>${a.evidence.map(e=>`<li><a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">${esc(e.title)} ↗</a></li>`).join("")}</ul>`:""}`).join("")}</div>`;
  }
  function renderExtras(q,s) {
    const v=rec(q.id);
    return `<details class="fold"><summary>${icon("pen")}我的笔记${v.note?" · 已保存":""}</summary><div class="fold-body"><label class="field"><span>记录自己的易混点、记忆线索（最多 5,000 字）</span><textarea id="personal-note" data-note="${q.id}" maxlength="5000" placeholder="例如：先看题干问的是根本保证、基本制度，还是重要形式……">${esc(v.note)}</textarea></label><p class="small muted" style="margin-top:8px">输入后自动保存到本机。建议定期导出备份。</p></div></details>
      <details class="fold"><summary>${icon("folder")}来源与整理说明 · ${q.occurrences.length} 处</summary><div class="fold-body">${s.entries[q.id]?.revealed||s.entries[q.id]?.submitted?q.notes.map(n=>`<div class="hint-box">${esc(n)}</div>`).join(""):"<p class='small muted'>含答案的整理说明将在作答或展开参考答案后显示。</p>"}
      <p class="small muted">题目ID：<span class="mono">${q.id}</span>。原编号可能重复；以下同时给出原章节与位置，便于核对。</p>
      ${q.occurrences.map(o=>`<div class="source-entry"><strong>${o.priority?"<span class='tag'>原题文件夹</span> ":""}${esc(S.get(o.sourceId)?.name||o.sourceId)}</strong><small>${esc(sourcePosition(o))}${o.originHint?" · "+esc(o.originHint):""}</small><div class="btn-row"><a href="#source/${o.sourceId}" class="small">阅读提取文本</a>${sourceLink(o.sourceId,o.page,"打开原文件")}</div></div>`).join("")}</div></details>
      ${q.related.length?`<details class="fold"><summary>${icon("link")}题目关联对照 · ${q.related.length} 道</summary><div class="fold-body"><p class="small muted">近似题不代表答案通用，注意“根本 / 基本”“最 / 重要”和否定问法。“修订后等价题”是修正错字后内容相同、为保留旧记录而暂留两个题号的题。</p>${q.related.map(rel=>{const b=Q.get(rel.id);return `<div class="related-mini"><div><span class="tag ${b.priority?"":"neutral"}">${b.priority?"重点题":"其他题"}</span> <span class="tag neutral">${relationName(rel.type)}</span><p>${esc(b.stem)}</p></div>${button("compare","并排对照","secondary small",`data-id="${q.id}" data-other="${b.id}"`)}</div>`;}).join("")}</div></details>`:""}
      <details class="fold"><summary>${icon("book")}本轮题目导航</summary><div class="fold-body"><div class="palette">${s.queue.map((id,i)=>{const e=s.entries[id];return `<button data-action="jump" data-index="${i}" class="${i===s.index?"current":""} ${e?.submitted?(e.result.endsWith("wrong")?"wrong":"done"):""}" aria-label="第 ${i+1} 题${e?.submitted?"，已作答":""}">${i+1}</button>`;}).join("")}</div></div></details>`;
  }
  function submit() {
    const {s,q,entry}=current();if(!s||!q||entry.submitted)return;
    if(!q.gradable){reveal();return;}
    if(entry.revealed)return;
    const values=Array.isArray(entry.value)?entry.value:[entry.value].filter(Boolean);
    if(!values.length){notify("请先选择答案。");return;}
    const result=C.grade(q,entry.value)?"correct":"wrong", e=entryFor(q.id);
    Object.assign(e,{submitted:true,revealed:true,result,at:Date.now(),superseded:false,scoringRevision:C.scoringRevision(q)});
    state.records[q.id]=C.recordAttempt(rec(q.id),result,"auto");
    state.records[q.id].scoringRevision=C.scoringRevision(q);
    save();renderKeep();
  }
  function reveal() {
    const {q}=current();if(!q)return;Object.assign(entryFor(q.id),{revealed:true,scoringRevision:C.scoringRevision(q)});save();renderKeep();
  }
  function selfGrade(good) {
    const {q,entry}=current();if(!q||entry.submitted||q.gradable)return;
    Object.assign(entryFor(q.id),{submitted:true,revealed:true,result:good?"self-correct":"self-wrong",at:Date.now(),superseded:false,scoringRevision:C.scoringRevision(q)});
    state.records[q.id]=C.recordAttempt(rec(q.id),good?"correct":"wrong","self");
    state.records[q.id].scoringRevision=C.scoringRevision(q);
    save();renderKeep();
  }
  function move(delta) {
    const {s}=current();if(!s)return;
    if(s.index+delta>=s.queue.length)s.completed=true;
    else s.index=Math.max(0,s.index+delta);
    save();render();window.scrollTo({top:0,behavior:"instant"});
  }
  function renderCompletion(s) {
    const entries=Object.values(s.entries),good=entries.filter(e=>e.result==="correct").length,
      wrong=entries.filter(e=>e.result==="wrong").length,self=entries.filter(e=>e.result.startsWith("self-")).length,
      skipped=s.queue.length-good-wrong-self, errors=s.queue.filter(id=>s.entries[id]?.result.endsWith("wrong"));
    return `<section class="card session-summary"><div class="completion-heading">${icon("check")}<span class="eyebrow">SESSION COMPLETE</span><h1>这一轮，先到这里。</h1><p>${esc(s.title)} · 共 ${s.queue.length} 题。跳过的题不会计为答对，也不会计入正确率。</p></div>
      <div class="summary-stats"><div><strong>${good}</strong><small>客观题答对</small></div><div><strong>${wrong}</strong><small>客观题答错</small></div><div><strong>${self}</strong><small>已自评</small></div><div><strong>${skipped}</strong><small>未完成作答</small></div></div>
      <div class="hint-box">客观题本轮正确率：${good+wrong?Math.round(100*good/(good+wrong))+"%":"暂无"}。${s.queue.some(id=>Q.get(id)?.provisionalScoring&&["correct","wrong"].includes(s.entries[id]?.result))?"含存疑题原答暂判；这些题的对错只表示是否与原答案一致，不代表已核实。":""}错题已加入待回顾；下一次练习时，再关注自己为什么会选错。</div>
      <div class="btn-row">${button("retry-errors","重练本轮未掌握题","",errors.length?"":"disabled")}${button("session-reopen","回看本轮作答","secondary")}<a class="btn ghost" href="#${esc(s.from)}">返回题库</a></div></section>`;
  }
  function renderMatches(r) {
    let list=D.questions.filter(q=>(ui.matchType==="all"||q.matchStatus===ui.matchType)&&
      (ui.matchBank==="all"||(ui.matchBank==="priority"?q.priority:!q.priority)));
    const t=ui.matchQuery.trim().toLowerCase();if(t)list=list.filter(q=>(q.stem+" "+q.id+" "+q.occurrences.map(o=>S.get(o.sourceId).name).join(" ")).toLowerCase().includes(t));
    return `<div class="page-head"><div><span class="eyebrow">SOURCE CORRESPONDENCE</span><h1>题目对应，不只查重</h1><p>同题合并，变式分开。这里能看到一道题在哪些文件出现，以及哪些题值得并排比较。</p></div><a class="btn secondary small" href="audit/题目索引.csv" download>${icon("download")}下载索引</a></div>
      <div class="stat-grid">${stat("同题归并组",number(D.stats.duplicateGroups),"每组保留全部出处")}${stat("合并重复条目",number(D.stats.duplicatesRemoved),"按原始题干归并")}${stat("关联题对",number(D.stats.relatedPairs),"含4组修订后等价题")}${stat("答案需核对",number(D.stats.review),"暂按原资料答案判分")}</div>
      <div class="hint-box">同题判据：题型相同，规范化题干与选项内容集合相同。近似题只做关联展示，不因“看起来相像”而直接合并。未匹配项仍完整保留。本轮另有4组经错字修正后相同的题，为保留旧记录暂留两题号，并明确标为“修订后等价题”。</div>
      <section class="card filter-card"><div class="filter-grid"><label class="field"><span>搜索题干、ID 或来源文件名</span><input type="search" id="match-search" value="${esc(ui.matchQuery)}" placeholder="输入关键词" data-match="query"></label>
      <label class="field"><span>对应类型</span><select data-match="type">${[["all","全部对应情况"],["exact","有多个同题出处"],["related","仅有近似题关联"],["unique","暂未找到可靠近似题"]].map(([k,v])=>`<option value="${k}" ${ui.matchType===k?"selected":""}>${v}</option>`).join("")}</select></label>
      <label class="field"><span>所属题库</span><select data-match="bank">${[["all","全部题库"],["priority","重点题"],["other","其他题"]].map(([k,v])=>`<option value="${k}" ${ui.matchBank===k?"selected":""}>${v}</option>`).join("")}</select></label></div><div class="result-count" style="margin-top:12px">符合条件 ${list.length} 题</div></section>
      ${list.length?paginate(list,r.key,q=>`<article class="card relation-item"><div class="tags">${questionTags(q)}<span class="tag neutral">${q.occurrences.length>1?"同题 · "+q.occurrences.length+" 处":q.reviewEquivalent?"修订后等价题":q.related.length?"有近似题":"暂未匹配"}</span></div><h3>${esc(q.stem)}</h3>
      <div class="relation-sources">${[...new Set(q.occurrences.map(o=>o.sourceId))].map(id=>`<a href="#source/${id}">${esc(S.get(id).name)}</a>`).join("")}</div>
      <div class="btn-row">${button("single","查看 / 练习本题","secondary small",`data-id="${q.id}"`)}${q.related.slice(0,2).map(rel=>button("compare",`${relationName(rel.type)}对照`,"ghost small",`data-id="${q.id}" data-other="${rel.id}"`)).join("")}</div></article>`):empty("没有找到对应结果","请换一个关键词。")}
      <div class="hint-box">完整关系清单保存在 <a href="audit/对应关系.json" target="_blank" rel="noopener">对应关系.json</a>，整理方法见 <a href="audit/整理核对说明.md" target="_blank" rel="noopener">核对说明</a>。公开资料不含个人学习记录。</div>`;
  }
  function renderSources() {
    const term=ui.sourceQuery.trim().toLowerCase();
    const list=D.sources.filter(s=>s.category!=="metadata"&&(ui.sourceKind==="all"||s.category===ui.sourceKind)&&
      (!term||(s.name+" "+s.path+" "+(D.sourceTexts[s.id]||[]).map(p=>p.text).join("\n")).toLowerCase().includes(term)));
    return `<div class="page-head"><div><span class="eyebrow">SOURCE LIBRARY</span><h1>原始资料，都留在这里</h1><p>网站使用独立副本。原压缩包与其他项目没有被修改；原文中的建议与网页功能设置相互独立。</p></div></div>
      <section class="card filter-card"><div class="filter-grid"><label class="field"><span>搜索文件名或提取文本</span><input id="source-search" type="search" value="${esc(ui.sourceQuery)}" data-source-filter="query" placeholder="例如：老师重点 / 群众路线"></label>
      <label class="field"><span>资料类型</span><select data-source-filter="kind"><option value="all">全部资料</option><option value="questions" ${ui.sourceKind==="questions"?"selected":""}>习题文件</option><option value="reference" ${ui.sourceKind==="reference"?"selected":""}>参考 / 答案 / 提纲</option></select></label></div><p class="small muted" style="margin:12px 0 0">共 ${list.length} 个文件。参考表格不是习题，不因位于重点文件夹而凭空生成题目。</p></section>
      <div class="source-grid">${list.map(s=>`<article class="card source-card"><div class="tags"><span class="tag ${s.priority?"":"neutral"}">${s.priority?"原题文件夹":"其他资料"}</span><span class="tag neutral">${s.extension.replace(".","").toUpperCase()}</span><span class="tag neutral">${s.category==="questions"?s.occurrenceCount+" 条习题":"参考资料"}</span></div><h3>${esc(s.name)}</h3><p>${esc(s.path)}${s.identicalFiles.length?"<br>另有完全相同文件，已保留来源记录。":""}</p><div class="btn-row"><a class="btn secondary small" href="#source/${s.id}">阅读文本 / 出处</a>${sourceLink(s.id,1,"打开原件")}</div></article>`).join("")}</div>`;
  }
  function renderSource(sid) {
    const s=S.get(sid);if(!s)return empty("资料不存在","请从原始资料列表重新选择。");
    const pages=D.sourceTexts[sid]||[],term=ui.docQuery[sid]||"",matches=term?pages.filter(p=>p.text.toLowerCase().includes(term.toLowerCase())):pages;
    let page=ui.sourcePage[sid]||1;if(matches.length&&!matches.some(p=>p.page===page))page=matches[0].page;ui.sourcePage[sid]=page;
    const current=matches.find(p=>p.page===page),ptext=current?.text||"当前搜索没有找到匹配文本。";
    function highlighted(text) {
      if(!term)return esc(text);
      const regex=new RegExp("("+term.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+")","gi");
      return text.split(regex).map((t,i)=>i%2?`<mark>${esc(t)}</mark>`:esc(t)).join("");
    }
    return `<div class="document-header"><a href="#sources" class="back-link">${icon("back")}返回资料库</a><h1 style="margin-top:18px">${esc(s.name)}</h1><div class="file-path">${esc(s.path)}</div></div>
      <div class="btn-row"><a class="btn secondary small" href="${esc(s.file)}" target="_blank" rel="noopener">打开原文件 ↗</a>${s.category==="questions"?button("source-practice",`练习本文件涉及的 ${s.uniqueCount} 道题`,"small",`data-source="${sid}"`):""}</div>
      <div class="hint-box">下方是方便检索的提取文本，不保留原PDF的红色答案和版式；页码以PDF实际页序计。核对选项颜色、表格和排版，请打开原文件。Word 的“第1页”指全文提取，不表示打印页码。</div>
      ${pages.length?`<div class="document-tools"><label class="field"><span>搜索此文档</span><input type="search" id="doc-search" data-doc-query="${sid}" value="${esc(term)}" placeholder="输入关键词"></label><label class="field"><span>${term?"匹配页":"选择页"} · ${matches.length} 页</span><select data-doc-page="${sid}">${matches.map(p=>`<option value="${p.page}" ${page===p.page?"selected":""}>第 ${p.page} 页</option>`).join("")}</select></label>${sourceLink(sid,page,"打开这一页")}</div>
      <section class="card document-text">${highlighted(ptext)}</section>`:s.extension===".png"?`<section class="card" style="margin-top:20px"><img src="${esc(s.file)}" alt="原始资料截图" style="max-width:100%;height:auto"></section>`:empty("此文件无可提取正文","请使用上方链接打开原文件。")}
      <div class="hint-box"><span class="mono">SHA-256: ${s.sha256}</span></div>`;
  }
  function renderSettings() {
    const n=summary();
    return `<div class="page-head"><div><span class="eyebrow">LOCAL DATA & SETTINGS</span><h1>把学习记录，留在自己手里</h1><p>无需账号，无需上传。当前浏览器保存你的错题、收藏、笔记与练习位置。</p></div></div>
      <section class="card preferences-card"><h2>${icon("settings")}练习偏好</h2>${feedbackControl("settings")}<p class="small muted">开关自动保存在当前浏览器，也可在练习页顶部随时调整。切换不会追溯提交已经选中的答案；已判分的题目也不会重新计次。</p></section>
      <div class="settings-grid"><section class="card"><h2>${icon("download")}备份与迁移</h2><p>建议每次集中复习结束后导出一次。更换浏览器、清理缓存或切换 file / localhost 打开方式时，请先备份。</p><div class="btn-row">${button("export",icon("download")+"导出学习记录")}${button("import",icon("upload")+"导入记录","secondary")}</div><input class="hidden-input" id="import-file" type="file" accept=".json,application/json">
      <div class="setting-block"><h3>当前记录</h3><p>已练 ${n.practiced} 题 · 待回顾 ${n.active} 题 · 收藏 ${n.bookmarked} 题<br>累计自动判分 ${n.auto} 次 · 正确率 ${n.accuracy}${n.provisional?"（含存疑题原答暂判）":""}${n.legacy?"（含旧版评分，无法追溯重算）":""}</p>${n.outdated?`<p>${n.outdated} 道已练题答案或评分方式有更新，已加入待回顾。</p>`:""}<small class="data-notice">备份包含个人笔记，请保存在合适的位置。题库文件无需重复导出。</small></div></section>
      <section class="card"><h2>${icon("review")}回顾如何工作</h2><ul class="bullet-list"><li>单选、多选、判断按当前参考答案判分；13 道存疑题暂按原资料答案判分，提交后提示疑点，不代表答案已经核实。多选少选或多选均记错。</li><li>填空、简答与论述不做机械字符串匹配，查看参考后自行评估。</li><li>答错立即进入“待回顾”；首次答对保留，建议次日复习，连续答对2次移入“已掌握”。存疑题的“答对”或“已掌握”只表示原答练习情况。</li><li>手动加入、移出不会伪造答题次数。已掌握题仍可重练，答错会重新进入回顾。</li><li>收藏不等于做错，笔记不会因移出错题而删除。</li></ul></section>
      <section class="card"><h2>${icon("info")}题库与隐私说明</h2><p>${D.stats.unique} 个题库条目，重点 ${D.stats.priority} 个，其他 ${D.stats.supplementary} 个。包含原始资料的独立副本和对应关系。本轮修正后等价的4组题暂保留原题号，避免丢失旧记录。</p><ul class="bullet-list"><li>所有页面脚本、字体设置、题库与图标随站点提供，下载后可离线使用，无统计追踪或第三方业务接口。</li><li>记录依赖当前浏览器与网址。无痕模式可能在关闭后清除；在线与本地、不同端口和不同浏览器的记录不会自动同步，切换入口前请导出备份。</li><li>网站已公开托管于 GitHub Pages；网页加载需要联网，但答题内容与个人笔记只保存在本机，不上传。原资料版权归原作者或编者所有。</li></ul><div class="btn-row"><a href="audit/答案复核说明.md" class="btn ghost small" target="_blank" rel="noopener">本轮答案复核 ↗</a><a href="audit/整理核对说明.md" class="btn ghost small" target="_blank" rel="noopener">整理核对说明 ↗</a><a href="README.md" class="btn ghost small" target="_blank" rel="noopener">使用说明 ↗</a><a href="https://github.com/zhixing-study-lab/xisi-question-workbook" class="btn ghost small" target="_blank" rel="noopener noreferrer">GitHub 仓库 ↗</a>${button("about","完整说明","ghost small")}</div></section>
      <section class="card danger-box"><h2>清空本机学习记录</h2><p>只清除本站当前浏览器中的练习数据，不删除题库、网站文件或压缩包。此操作不能撤销，建议先导出。</p>${button("clear-dialog","清空前确认","ghost small")}</section></div>`;
  }
  function compare(a,b) {
    const left=Q.get(a),right=Q.get(b);if(!left||!right)return;
    const pane=q=>`<div class="compare-pane"><div class="tags">${questionTags(q)}</div><h3>${esc(q.stem)}</h3><div class="compare-options">${q.options.map(o=>`<p><strong>${o.label==="T"?"✓":o.label==="F"?"×":o.label}.</strong> ${esc(o.text)}</p>`).join("")}</div>
      <div class="compare-answer" hidden>${provisionalNotice(q)}<strong>${q.provisionalScoring?"原资料参考答案（待核对）":"参考答案"}：</strong><br>${esc(reference(q))}<p class="small muted">${esc(modeNames[q.answerMode]||"")}${q.status==="review"?(q.provisionalScoring?" · 需核对，原答暂判":" · 需核对，不自动判分"):""}</p>${reviewDetails(q)}</div><p class="small muted" style="margin:12px 0 0">${q.occurrences.length} 处来源 · ${esc(chapterName(q.chapter))}</p></div>`;
    const hint=left.reviewEquivalent===right.id?"本组经修正错字或移除泄答注后内容相同。为保护已有学习记录，暂留两个题号；不必把它们当作两个知识点重复背诵。":"相近的句子，不一定问同一件事。先比较关键词、空缺位置和选项，再看参考答案。";
    modal("并排对照",`<div class="hint-box" style="margin-top:0">${hint}</div><div class="btn-row" style="margin-bottom:17px">${button("compare-reveal","显示两题参考答案","secondary small")}</div><div class="compare-grid">${pane(left)}${pane(right)}</div>`);
  }
  function modal(title,body) {
    $("modal-content").innerHTML=`<div class="modal-head"><h2>${title}</h2><button class="icon-button" data-action="close-modal" aria-label="关闭">${icon("close")}</button></div><div class="modal-body">${body}</div>`;
    if(!$("modal").open)$("modal").showModal();
  }
  function closeModal() {$("modal").close();}
  function render() {
    const r=route();renderNav(r);
    const names={home:"学习总览",bank:r.part==="priority"?"重点题":r.part==="other"?"其他题":"章节练习",review:"错题回顾",practice:"正在练习",matches:"题目对应",sources:"原始资料",source:"资料阅读",settings:"数据与设置"};
    $("crumb").textContent=names[r.name]||"学习总览";document.title=`${names[r.name]||"学习总览"} · 知行题册`;
    const views={home:renderHome,bank:()=>renderBank(r),review:()=>renderBank(r),practice:renderPractice,matches:()=>renderMatches(r),sources:renderSources,source:()=>renderSource(r.part),settings:renderSettings};
    $("main").innerHTML=(views[r.name]||renderHome)();
    $("storage-warning").hidden=storageOK;
    if(!storageOK)$("storage-warning").textContent=storageError;
    $("local-status").textContent=storageOK?"本机自动保存":"仅本次会话";
  }
  function renderKeep() {
    const top=window.scrollY,el=document.activeElement,id=el?.id,start=el?.selectionStart,end=el?.selectionEnd;
    const openIds=[...document.querySelectorAll("details[open]")].map(d=>[...d.parentNode.children].indexOf(d));
    render();
    const details=document.querySelector(".question-extras");
    if(details)openIds.forEach(i=>{if(details.children[i]?.tagName==="DETAILS")details.children[i].open=true;});
    if(id&&$(id)){try{$(id).focus({preventScroll:true});if(typeof start==="number"&&$(id).setSelectionRange)$(id).setSelectionRange(start,end);}catch(e){}}
    window.scrollTo({top,behavior:"instant"});
  }
  function exportData() {
    const data={schemaVersion:C.VERSION,bankVersion:D.version,exportedAt:new Date().toISOString(),records:state.records,session:state.session,preferences:state.preferences};
    download(JSON.stringify(data,null,2),`习思想-学习记录-${new Date().toLocaleDateString("sv-SE")}.json`,"application/json");
    notify("备份已生成，请妥善保存下载的 JSON 文件。");
  }
  function download(text,name,type) {
    const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement("a");
    a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  async function importFile(file) {
    if(!file)return;
    if(file.size>12*1024*1024){notify("备份文件过大，请选择本站导出的 JSON 文件。");return;}
    try {
      const parsed=JSON.parse(await file.text()),checked=C.importState(parsed,ids,Q);
      if(!checked.count&&Object.keys(parsed.records).length)throw new Error("没有找到与本题库匹配的学习记录。");
      ui.imported=checked;
      modal("导入学习记录",`<p>识别到 <strong>${checked.count}</strong> 道题的记录${checked.ignored?`，忽略 ${checked.ignored} 个不属于当前题库的编号`:""}。</p><div class="hint-box">推荐合并：同一道题保留更新时间较新的整条记录，不把答题次数重复相加，并保留本机练习偏好。替换会覆盖当前记录并恢复备份中的偏好（旧备份默认开启立即判分）。导入不改变题库，也不恢复旧练习队列。</div><div class="btn-row">${button("import-merge","合并导入")}${button("import-replace","替换现有记录","secondary")}${button("close-modal","取消","ghost")}</div>`);
    } catch(e){notify("导入失败："+e.message);}
  }
  const actions = {
    "quick-priority":()=>startPractice(D.questions.filter(q=>q.priority).slice(0,20),"重点题 · 顺序20题","bank/priority"),
    resume:()=>navigate("practice"),
    single:b=>startPractice([b.dataset.id],"单题练习",route().key),
    "reset-filter":()=>{delete ui.filters[route().key];ui.pages[route().key]=1;renderKeep();},
    "start-filter":()=>{const r=route(),f=getFilters(r);let list=filterList(baseList(r),f);if(f.order==="random")list=C.shuffle(list);if(f.count!=="all")list=list.slice(0,Number(f.count));startPractice(list,`${r.name==="review"?"错题回顾":r.part==="priority"?"重点题":r.part==="other"?"其他题":"章节练习"} · ${f.order==="random"?"随机":"顺序"}${list.length}题`,r.key);},
    "review-tab":b=>{ui.reviewTab=b.dataset.value;ui.pages[route().key]=1;renderKeep();},
    page:b=>{const r=route();ui.pages[r.key]=(ui.pages[r.key]||1)+Number(b.dataset.delta);render();window.scrollTo({top:0,behavior:"instant"});},
    bookmark:b=>{const r=rec(b.dataset.id);r.bookmark=!r.bookmark;r.updatedAt=Date.now();state.records[b.dataset.id]=r;save();renderKeep();notify(r.bookmark?"已收藏，记得回来再看。":"已取消收藏。");},
    "manual-review":b=>{const r=rec(b.dataset.id);r.unresolved=!r.unresolved;r.mastered=!r.unresolved;r.reviewAt=Date.now();r.streak=0;r.updatedAt=Date.now();state.records[b.dataset.id]=r;save();renderKeep();notify(r.unresolved?"已加入待回顾。":"已移入已掌握，笔记仍保留。");},
    submit:submit,reveal:reveal,"self-correct":()=>selfGrade(true),"self-wrong":()=>selfGrade(false),
    previous:()=>move(-1),next:()=>move(1),
    jump:b=>{state.session.index=Number(b.dataset.index);state.session.completed=false;save();render();window.scrollTo({top:0,behavior:"instant"});},
    "session-reopen":()=>{state.session.completed=false;state.session.index=0;save();render();},
    "retry-errors":()=>{const s=state.session;startPractice(s.queue.filter(id=>s.entries[id]?.result.endsWith("wrong")),"本轮未掌握题重练",s.from);},
    compare:b=>compare(b.dataset.id,b.dataset.other),
    "compare-reveal":b=>{document.querySelectorAll(".compare-answer").forEach(el=>el.hidden=false);b.disabled=true;b.textContent="参考答案已展开";},
    "close-modal":closeModal,export:exportData,import:()=>$("import-file").click(),
    "import-merge":()=>{const incoming=ui.imported?.state.records;if(!incoming)return;for(const [id,r] of Object.entries(incoming)){if(!state.records[id]||r.updatedAt>=state.records[id].updatedAt)state.records[id]=r;}state.session=null;persistenceLocked=false;save();closeModal();ui.imported=null;render();notify("合并完成；重复记录没有累加答题次数。");},
    "import-replace":()=>{if(!ui.imported)return;state.records=ui.imported.state.records;state.preferences=ui.imported.state.preferences;state.session=null;persistenceLocked=false;save();closeModal();ui.imported=null;render();notify("已替换学习记录与练习偏好。");},
    "clear-dialog":()=>modal("确认清空学习记录",`<p>题库和原文件不会删除，但错题、笔记、收藏与练习位置将全部清空；保留立即判分开关等练习偏好。</p><label class="field"><span>请输入“清空”确认</span><input id="clear-confirm" type="text" autocomplete="off" placeholder="清空"></label><div class="btn-row" style="margin-top:18px">${button("clear-confirmed","确认清空","secondary")}${button("close-modal","取消","ghost")}</div>`),
    "clear-confirmed":()=>{if($("clear-confirm").value!=="清空"){notify("请输入“清空”后确认。");return;}const preferences=state.preferences;state=C.emptyState();state.preferences=preferences;persistenceLocked=false;save();closeModal();render();notify("当前浏览器学习记录已清空，练习偏好已保留。");},
    "source-practice":b=>startPractice(D.questions.filter(q=>q.occurrences.some(o=>o.sourceId===b.dataset.source)),S.get(b.dataset.source).name,route().key),
    about:()=>modal("关于这份题册",`<div class="legal-copy"><p>本网站由课程资料整理，支持在线刷题和本地离线复习，已按资料提供者的确认上传到公开 GitHub 仓库。</p><h3>重点标识的依据</h3><p>至少一个原始出处位于“题库（考到部分选择题大题原题”文件夹，即归入重点题。按原始题干归并同题，全部出处保留。本轮错字修正后等价的4组题为兼容旧记录暂保留题号，其中2组横跨两库；页面已标明，不必当成不同知识点重复背诵。</p><h3>答案与整理边界</h3><p>答案来自原资料的答题标注、配套答案和红色选项；另使用同包资料交叉核对。本轮以公开原文修正4道客观题答案、补齐若干主观要点，曾将13道疑点题暂停自动评分；当前按资料提供者要求恢复按原答案暂时判分，提交后保留具体疑点提示，不代表答案已获确认。逐题复读不等于所有选项均获独立权威认证。没有把一般说明、参考表格或编者备注编造成习题。近似题的关联不构成答案等同判断。</p><h3>旧版表述与疑点</h3><p>资料包含不同年份及课程版本。原始错字、重号和需要核对的措辞在题目处注明；不保证原资料本身完全无误。以本课程教材、授课教师说明为准。</p><h3>本机存储与资料权利</h3><p>无需账号，无答题后台和分析追踪脚本。在线版网页资源由 GitHub Pages 提供；答题内容和个人笔记只写入当前浏览器的 localStorage。在线与本地记录互不相通，可通过导出、导入迁移。原课程资料版权归原作者或编者所有，公开访问不等于授权再次传播或商业使用。</p><p class="small">题库版本 ${D.version} · 原压缩包 SHA-256</p><p class="mono">${D.archiveHash}</p></div>`),
  };
  document.addEventListener("click",e=>{
    const b=e.target.closest("[data-action]");if(b&&!b.disabled){e.preventDefault();actions[b.dataset.action]?.(b);}
    if(e.target.closest(".sidebar a"))closeSidebar();
  });
  function closeSidebar() {$("sidebar").classList.remove("open");$("sidebar-shade").classList.remove("show");$("menu-button").setAttribute("aria-expanded","false");}
  $("menu-button").innerHTML=icon("menu");$("settings-link").innerHTML=icon("settings");
  $("menu-button").addEventListener("click",()=>{const open=$("sidebar").classList.toggle("open");$("sidebar-shade").classList.toggle("show",open);$("menu-button").setAttribute("aria-expanded",String(open));});
  $("sidebar-shade").addEventListener("click",closeSidebar);
  document.addEventListener("change",e=>{
    const t=e.target;
    if(t.dataset.preference==="instantFeedback"){
      state.preferences.instantFeedback=t.checked;save();renderKeep();
      notify(t.checked?"已开启：单选、判断选中即判分；已有选择不自动提交。":"已关闭：选择后点击提交答案。");
    }
    if(t.dataset.choice){
      const {s,q,entry}=current();
      if(!q||s.completed||q.id!==t.dataset.choice||entry.submitted||entry.revealed)return;
      const en=entryFor(q.id);
      en.value=q.kind==="multiple"?[...document.querySelectorAll("[data-choice]:checked")].map(i=>i.value):t.value;
      if(C.shouldGradeOnSelect(q,state.preferences)){
        submit();
        document.querySelector(".answer-box")?.focus({preventScroll:true});
      } else {
        save();
        document.querySelectorAll(".choice").forEach(l=>l.classList.toggle("selected",l.querySelector("input").checked));
      }
    }
    if(t.dataset.filter&&t.dataset.filter!=="query"){getFilters(route())[t.dataset.filter]=t.value;ui.pages[route().key]=1;renderKeep();}
    if(["type","bank"].includes(t.dataset.match)){ui[t.dataset.match==="type"?"matchType":"matchBank"]=t.value;ui.pages[route().key]=1;renderKeep();}
    if(t.dataset.sourceFilter==="kind"){ui.sourceKind=t.value;renderKeep();}
    if(t.dataset.docPage){ui.sourcePage[t.dataset.docPage]=Number(t.value);renderKeep();}
    if(t.id==="import-file"){importFile(t.files?.[0]);t.value="";}
  });
  document.addEventListener("input",e=>{
    const t=e.target;
    if(t.dataset.written){entryFor(t.dataset.written).value=t.value.slice(0,10000);saveSoon();}
    if(t.dataset.note){const r=rec(t.dataset.note);r.note=t.value.slice(0,5000);r.updatedAt=Date.now();state.records[t.dataset.note]=r;saveSoon();}
    if(t.dataset.filter==="query"){getFilters(route()).query=t.value;ui.pages[route().key]=1;clearTimeout(searchTimer);searchTimer=setTimeout(renderKeep,220);}
    if(t.dataset.match==="query"){ui.matchQuery=t.value;ui.pages[route().key]=1;clearTimeout(searchTimer);searchTimer=setTimeout(renderKeep,220);}
    if(t.dataset.sourceFilter==="query"){ui.sourceQuery=t.value;clearTimeout(searchTimer);searchTimer=setTimeout(renderKeep,220);}
    if(t.dataset.docQuery){ui.docQuery[t.dataset.docQuery]=t.value;clearTimeout(searchTimer);searchTimer=setTimeout(renderKeep,220);}
  });
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"){closeSidebar();return;}
    if($("modal").open||route().name!=="practice"||!state.session||state.session.completed)return;
    if(["TEXTAREA","SELECT"].includes(e.target.tagName)||e.target.tagName==="INPUT"&&!e.target.dataset.choice)return;
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const {q,entry}=current();if(!q)return;
    if(/^[1-5]$/.test(e.key)&&!entry.revealed&&!entry.submitted){
      const option=q.options[Number(e.key)-1],input=option&&document.querySelector(`[data-choice="${q.id}"][value="${option.label}"]`);
      if(input){e.preventDefault();input.click();if(input.isConnected)input.focus({preventScroll:true});}
    } else if(e.key==="Enter"&&e.target.tagName!=="BUTTON"&&e.target.tagName!=="A"){e.preventDefault();entry.submitted?move(1):q.gradable?submit():reveal();}
    else if(e.key.toLowerCase()==="n"){e.preventDefault();move(1);}else if(e.key.toLowerCase()==="p"){e.preventDefault();move(-1);}
  });
  window.addEventListener("hashchange",()=>{clearTimeout(searchTimer);render();window.scrollTo({top:0,behavior:"instant"});});
  window.addEventListener("beforeunload",()=>{clearTimeout(saveTimer);save();});
  window.addEventListener("storage",e=>{if(e.key===KEY){state=loadState();renderKeep();notify("已同步当前浏览器另一标签页的记录。");}});
  $("modal").addEventListener("click",e=>{if(e.target===$("modal"))closeModal();});
  render();
})();
