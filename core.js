"use strict";
(() => {
  const VERSION = 1;
  function emptyState() {
    return {schemaVersion:VERSION,bankVersion:"1.1.0",records:{},session:null,
      preferences:{instantFeedback:true},updatedAt:0};
  }
  function sanitizePreferences(input) {
    return {instantFeedback:typeof input?.instantFeedback === "boolean" ? input.instantFeedback : true};
  }
  function shouldGradeOnSelect(q, preferences) {
    return preferences?.instantFeedback === true && q?.gradable === true
      && ["single","boolean"].includes(q.kind);
  }
  function emptyRecord() {
    return {attempts:0,autoAttempts:0,correct:0,wrong:0,selfAttempts:0,streak:0,
      unresolved:false,mastered:false,bookmark:false,note:"",lastResult:"",lastAt:0,updatedAt:0,
      reviewAt:0,history:[],scoringRevision:"",scoringOutdated:false,legacyScoring:false};
  }
  function grade(q, value) {
    if (!q.gradable || !Array.isArray(q.answer)) return null;
    const selected = Array.isArray(value) ? [...new Set(value)].sort() : [value].filter(Boolean);
    return JSON.stringify(selected) === JSON.stringify([...q.answer].sort());
  }
  function recordAttempt(previous, outcome, mode, now = Date.now()) {
    const r = {...emptyRecord(), ...previous};
    r.scoringOutdated = false;
    const good = outcome === "correct";
    r.attempts++;
    if (mode === "auto") {r.autoAttempts++; r[good ? "correct" : "wrong"]++;}
    else r.selfAttempts++;
    r.lastResult = (mode === "auto" ? "" : "self-") + outcome;
    r.lastAt = r.updatedAt = now;
    r.history = [...r.history, {at:now,result:r.lastResult}].slice(-30);
    if (!good) {
      r.unresolved = true; r.mastered = false; r.streak = 0; r.reviewAt = now;
    } else {
      r.streak++;
      if (r.unresolved) {
        if (r.streak >= 2) {r.unresolved = false; r.mastered = true; r.reviewAt = now + 7*86400000;}
        else r.reviewAt = now + 86400000;
      }
    }
    return r;
  }
  function sanitizeRecord(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) return null;
    const r = emptyRecord();
    for (const k of ["attempts","autoAttempts","correct","wrong","selfAttempts","streak"]) {
      r[k] = Number.isSafeInteger(input[k]) && input[k] >= 0 && input[k] < 10000000 ? input[k] : 0;
    }
    for (const k of ["lastAt","updatedAt","reviewAt"]) {
      r[k] = Number.isFinite(input[k]) && input[k] >= 0 && input[k] < 4102444800000 ? input[k] : 0;
    }
    for (const k of ["unresolved","mastered","bookmark","scoringOutdated","legacyScoring"]) r[k] = input[k] === true;
    r.scoringRevision = typeof input.scoringRevision === "string" ? input.scoringRevision.slice(0,80) : "";
    if (r.unresolved) r.mastered = false;
    r.note = typeof input.note === "string" ? input.note.slice(0,5000) : "";
    if (["correct","wrong","self-correct","self-wrong"].includes(input.lastResult)) r.lastResult = input.lastResult;
    r.history = Array.isArray(input.history) ? input.history.filter(h => h && Number.isFinite(h.at)
      && ["correct","wrong","self-correct","self-wrong"].includes(h.result))
      .slice(-30).map(h => ({at: h.at,result:h.result})) : [];
    return r;
  }
  function scoringRevision(q) {return q?.scoringRevision || "original";}
  function reconcileRecord(r, q) {
    if (!q) return r;
    const revision = scoringRevision(q);
    if (q.scoringRevision && r.attempts > 0 && r.scoringRevision !== revision) {
      r.scoringOutdated = true;
      r.legacyScoring = r.legacyScoring || r.autoAttempts > 0;
      r.mastered = false; r.unresolved = true; r.streak = 0; r.reviewAt = 0;
    }
    r.scoringRevision = revision;
    return r;
  }
  function importState(input, knownIds, questionMap) {
    if (!input || typeof input !== "object" || input.schemaVersion !== VERSION
      || !input.records || typeof input.records !== "object" || Array.isArray(input.records)) {
      throw new Error("这不是支持的学习记录备份（需要 schemaVersion: 1）。");
    }
    const result = emptyState();
    result.preferences = sanitizePreferences(input.preferences);
    let ignored = 0;
    for (const [id, value] of Object.entries(input.records)) {
      if (!knownIds.has(id)) {ignored++; continue;}
      const r = sanitizeRecord(value);
      if (r) result.records[id] = reconcileRecord(r, questionMap?.get(id));
    }
    return {state:result,ignored,count:Object.keys(result.records).length};
  }
  function shuffle(items, random = Math.random) {
    const a = [...items];
    for (let i = a.length-1; i > 0; i--) {
      const j = Math.floor(random() * (i+1)); [a[i],a[j]] = [a[j],a[i]];
    }
    return a;
  }
  window.QuizCore = {VERSION,emptyState,emptyRecord,grade,recordAttempt,sanitizeRecord,
    sanitizePreferences,shouldGradeOnSelect,importState,shuffle,scoringRevision,reconcileRecord};
})();
