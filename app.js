// Workout app: screens and interactions.
(function () {
  var E = ENG;
  var KEY = 'workoutapp.v1';
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var WD_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON_FIRST = [1, 2, 3, 4, 5, 6, 0];

  // ---------- saved data ----------
  function blank() {
    return { v: 1, theme: 'sporty', installSeen: false, setupDone: false, profile: null, plan: null, prefs: {}, swapLog: {}, hist: {}, log: [], bw: [], cardio: [], nprof: null, mplan: null, food: {}, groc: null, custom: {}, ease: null, wbSeen: '', showBW: true, ytSkip: false, session: null, goals: {}, kcalAdd: {} };
  }
  var D = blank();
  var storageOk = true;
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) D = Object.assign(blank(), JSON.parse(raw));
  } catch (e) { storageOk = false; }
  Object.keys(D.custom || {}).forEach(function (k) { E.register(D.custom[k]); });
  // Older saved data: everyone who set up before had Weights; old cardio entries get an activity type and an id.
  function migrate() {
    if (D.profile && !D.profile.acts) D.profile.acts = ['weights'];
    D.goals = D.goals || {}; D.kcalAdd = D.kcalAdd || {}; D.cardio = D.cardio || [];
    D.cardio.forEach(function (c, i) { if (!c.act) c.act = E.actOf(c); if (!c.id) c.id = 'c' + i + '_' + c.d; });
  }
  migrate();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { storageOk = false; } }
  function today() { return E.ds(); }
  // What this person trains: 'weights', 'run', 'bike', 'walk'.
  var ACT_ORDER = ['weights', 'run', 'bike', 'walk'];
  function acts() { return (D.profile && D.profile.acts) || ['weights']; }
  function lifts() { return acts().indexOf('weights') >= 0 && !!D.plan; }
  function cActs() { return acts().filter(function (a) { return a !== 'weights' && E.CARDIO[a]; }); }
  function orderActs(list) { return ACT_ORDER.filter(function (a) { return list.indexOf(a) >= 0; }); }

  // ---------- screen state ----------
  var standalone = false;
  try { standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch (e) {}
  var U = { nDate: E.ds(), nView: 'day', chip: {}, route: '', step: 0, draft: null, mode: 'first', tab: 'home', todayLoc: null, pDay: 0, pLoc: 'gym', sheet: null, dialog: null, toast: '', frame: 0, progEx: '', exportText: '', importText: '', finishIdx: -1, openDay: 0, blocked: false };
  if (!D.setupDone) U.route = (!D.installSeen && !standalone) ? 'install' : 'setup';
  else if (D.session) U.route = 'workout';
  else U.route = 'tabs';

  // ---------- helpers ----------
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var PLACEHOLDER = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320"><rect width="480" height="320" fill="#2C3650"/><g fill="none" stroke="#A7B0C2" stroke-width="14" stroke-linecap="round"><path d="M180 110v100M300 110v100M150 140v40M330 140v40M180 160h120"/></g></svg>');
  function img(id, k) { var x = E.BY_ID[id]; if (x && x.custom) return x.photo || PLACEHOLDER; return 'img/' + id + '_' + (k || 0) + '.jpg'; }
  function ex(id) { return E.BY_ID[id]; }
  function fmtT(sec) { sec = Math.max(0, Math.round(sec)); var m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  function units() { return D.profile ? D.profile.units : 'lb'; }
  function setText(x, s) { var e = x.ex ? x : ex(x.id); if (!(e.s > 0)) return (e.sec ? s.r + ' sec' : s.r + ' reps'); return E.fmtW(s.w) + ' ' + units() + ' × ' + s.r; }
  function rangeText(e, prm) { return prm.sets + ' × ' + prm.lo + '–' + prm.hi + (e.sec ? ' sec' : ''); }
  function estMins(items, loc) { return E.totalMins(items, D.profile, loc || D.profile.loc); }
  function activeEase() { return D.ease && today() <= D.ease.until ? D.ease : null; }
  function weekNum() { return Math.floor(E.daysBetween(D.plan.start, today()) / 7) + 1; }
  function toast(msg) { U.toast = msg; render(); clearTimeout(toast.t); toast.t = setTimeout(function () { U.toast = ''; render(); }, 2600); }
  function reduceMotion() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  var audio = null;
  function unlockAudio() { try { if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) {} }
  function beep() {
    try {
      if (!audio) return;
      [0, 0.25].forEach(function (d) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.2, audio.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d + 0.18);
        o.start(audio.currentTime + d); o.stop(audio.currentTime + d + 0.2);
      });
    } catch (e) {}
  }

  var I = {
    back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    x: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    list: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    gear: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    flame: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z"/></svg>',
    swap: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>',
    play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5l12 7-12 7z"/></svg>',
    check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
    checkBig: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
    chev: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    trophy: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
    home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
    dumb: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/></svg>',
    fork: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3v8a2 2 0 0 0 2 2v8M5 3v5M9 3v5M17 3c-2 0-3 3-3 6s1 4 3 4v8"/></svg>',
    chart: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>'
  };

  // ---------- setup ----------
  var HEALTH_Q = [
    'Has a doctor ever said you have a heart condition or high blood pressure?',
    'Do you get chest pain when you are active, or at rest?',
    'Do you lose your balance from dizziness, or have you passed out recently?',
    'Do you have a bone, joint or muscle problem that exercise could make worse?',
    'Are you pregnant, or have you given birth in the last 6 months?',
    'Do you take medicine for a heart condition or blood pressure?'
  ];
  var GOAL_OPTS = [['muscle', 'Build muscle', 'Get bigger and more defined'], ['fatloss', 'Lose fat', 'Burn fat while keeping your muscle'], ['strength', 'Get stronger', 'Lift heavier, with fewer reps'], ['general', 'General fitness', 'Feel better and move well']];
  var EXP_OPTS = [['beginner', 'Beginner', 'New to lifting, or under 6 months of regular training'], ['intermediate', 'Intermediate', 'Lifting regularly for 6 months or more'], ['advanced', 'Advanced', 'Training seriously for 2+ years and you know your lifts']];
  var LEN_OPTS = [[30, '30 min', 'Quick and focused'], [45, '45 min', 'The sweet spot for most people'], [60, '60 min', 'Room for more exercises'], [75, '75+ min', 'Long sessions']];
  var LOC_OPTS = [['gym', 'Gym', 'Barbells, dumbbells, machines and cables'], ['home', 'Home', 'No equipment needed. Add any you own later in Personalize.']];
  var ACT_OPTS = [['weights', 'Weights', 'Gym or home strength workouts, with a plan built for you'], ['run', 'Running / jogging', 'Log your runs and set distance, time or session goals'], ['biking', 'Biking', ''], ['walk', 'Walking', 'Log your walks and set goals']];
  ACT_OPTS[2] = ['bike', 'Biking', 'Log your rides and set goals'];
  var CGOAL_OPTS = [['fatloss', 'Lose fat', 'Burn fat and get lighter'], ['general', 'Get fitter', 'Build stamina and feel better'], ['race', 'Train for a race or distance', 'Work up to a 5K, a long ride or a long walk']];
  var CEXP_OPTS = [['beginner', 'Beginner', 'New to it, or getting back into it'], ['intermediate', 'Intermediate', 'Doing it regularly for 6 months or more'], ['advanced', 'Advanced', 'Training seriously for 2+ years']];
  function hasOpt(opts, v) { return opts.some(function (o) { return String(o[0]) === String(v); }); }
  // The setup screens, in order, for what the person picked.
  function setupKeys(d) {
    d = d || U.draft || {};
    var a = d.acts || [], w = a.indexOf('weights') >= 0, c = a.some(function (x) { return x !== 'weights'; });
    if (U.mode === 'addWeights') return ['goal', 'exp', 'days', 'len', 'loc'];
    var head = U.mode === 'first' ? ['style', 'acts'] : ['acts'];
    var body = w ? ['goal', 'exp', 'days', 'len', 'loc', 'about', 'health'] : (a.length ? ['cgoal', 'cexp', 'about', 'health'] : []);
    return head.concat(body, c ? ['goals'] : []);
  }
  function stepKey() { return setupKeys()[U.step]; }

  function newDraft() {
    var p = D.profile || {};
    var d = { wd: (p.wd || (D.plan && D.plan.wd) || []).slice(), goal: p.goal || '', exp: p.exp || '', days: p.days || 0, length: p.length || 0, loc: p.loc || '', units: p.units || 'lb', age: p.age || '', sex: p.sex || '', weight: p.weight || '', ft: '', inch: '', cm: '', health: {},
      acts: (p.acts || []).slice(), cexp: p.cexp || '', goals: JSON.parse(JSON.stringify(D.goals || {})) };
    if (p.height) { if (p.units === 'kg') d.cm = p.height; else { d.ft = Math.floor(p.height / 12); d.inch = p.height % 12; } }
    return d;
  }
  if (U.route === 'setup' && !U.draft) U.draft = newDraft();

  function aboutValid(d) {
    var age = +d.age, w = +d.weight;
    var h = d.units === 'kg' ? +d.cm : (+d.ft) * 12 + (+d.inch || 0);
    var hOk = d.units === 'kg' ? (h >= 120 && h <= 230) : (h >= 48 && h <= 90);
    var wOk = d.units === 'kg' ? (w >= 30 && w <= 270) : (w >= 70 && w <= 600);
    return { ok: age >= 18 && age <= 100 && d.sex && hOk && wOk, young: d.age !== '' && age > 0 && age < 18, h: h };
  }
  function stepReady(d, s) {
    var k = typeof s === 'number' ? setupKeys(d)[s] : s;
    if (k === 'acts') return d.acts.length > 0;
    if (k === 'goal') return hasOpt(GOAL_OPTS, d.goal);
    if (k === 'cgoal') return hasOpt(CGOAL_OPTS, d.goal);
    if (k === 'exp') return !!d.exp;
    if (k === 'cexp') return !!d.cexp;
    if (k === 'days') return !!d.days && d.wd.length === d.days;
    if (k === 'len') return !!d.length;
    if (k === 'loc') return !!d.loc;
    if (k === 'about') return aboutValid(d).ok;
    if (k === 'health') return HEALTH_Q.every(function (q, i) { return d.health[i] === 'yes' || d.health[i] === 'no'; });
    return true;
  }
  function finishSetup() {
    var d = U.draft, old = D.profile || {};
    if (U.mode === 'addWeights') {
      // Turning Weights on later: only the lifting answers change.
      var pw = D.profile;
      pw.goal = d.goal; pw.exp = d.exp; pw.days = d.days; pw.wd = d.wd.slice().sort(); pw.length = d.length; pw.loc = d.loc;
      pw.acts = orderActs(pw.acts.concat(['weights']));
      pw.cMinWk = E.cardioMinWk(D.goals, pw.acts);
      D.plan = E.generatePlan(pw, today());
      D.session = null; U.openDay = 0;
      save(); U.route = 'reveal';
      return;
    }
    var a = aboutValid(d), lift = d.acts.indexOf('weights') >= 0;
    D.profile = {
      goal: d.goal, exp: lift ? d.exp : (old.exp || ''), days: lift ? d.days : (old.days || 0), wd: (lift ? d.wd : (old.wd || [])).slice().sort(), length: lift ? d.length : (old.length || 0), loc: lift ? d.loc : (old.loc || 'gym'), units: d.units,
      age: +d.age, sex: d.sex, height: a.h, weight: +d.weight,
      healthFlag: HEALTH_Q.some(function (q, i) { return d.health[i] === 'yes'; }),
      homeEquip: old.homeEquip || [], injuries: old.injuries || [], avoid: old.avoid || [], focus: old.focus || [],
      activity: old.activity || 'desk', pace: old.pace || 'steady', restOverride: old.restOverride || 0, machine: old.machine || 'any', finisher: old.goal === d.goal ? old.finisher : undefined,
      acts: orderActs(d.acts), cexp: d.cexp || old.cexp || ''
    };
    d.acts.forEach(function (k) { if (k !== 'weights') D.goals[k] = d.goals[k] || null; });
    if (old.units && old.units !== d.units) { // convert saved weights to the new unit
      var f = d.units === 'kg' ? 0.4536 : 1 / 0.4536;
      Object.keys(D.hist).forEach(function (k) { D.hist[k].forEach(function (x) { x.sets.forEach(function (st) { if (st.w != null) st.w = Math.round(st.w * f * 2) / 2; }); }); });
      D.log.forEach(function (l) { l.vol = Math.round(l.vol * f); });
      D.bw.forEach(function (b) { b.w = Math.round(b.w * f * 10) / 10; });
      // distances and distance goals follow the unit too (miles <-> km)
      var fd = d.units === 'kg' ? 1.609 : 1 / 1.609;
      D.cardio.forEach(function (c) { if (c.dist) c.dist = Math.round(c.dist * fd * 100) / 100; });
      Object.keys(D.goals).forEach(function (k) { var g = D.goals[k]; if (g && g.m === 'dist') { g.target = Math.max(1, Math.round(g.target * fd)); g.unit = E.distUnit(d.units); } });
    }
    D.profile.cMinWk = E.cardioMinWk(D.goals, D.profile.acts);
    if (lift) D.plan = E.generatePlan(D.profile, today());
    D.setupDone = true;
    D.session = null;
    U.openDay = 0;
    save();
    U.route = 'reveal';
  }

  // ---------- workout ----------
  function makeItem(x, sessLoc) {
    var e = ex(x.id);
    var pf = E.prefill(e, x.prm, D.hist, D.profile, activeEase());
    var item = { key: x.key, p: x.p, id: x.id, origId: x.id, alts: x.alts, prm: x.prm, filler: !!x.filler, sets: pf.sets.map(function (s) { return { w: s.w, r: s.r, done: false }; }), tag: pf.tag, kind: pf.kind, swapped: false, pw: pf.sets.length ? pf.sets[0].w : null, pr: pf.sets.length ? pf.sets[0].r : 0 };
    planFromEffort(item, pf);
    return item;
  }
  // A change suggested from last session's Easy/Grind taps: remember the plain plan and log it on set 1.
  function planFromEffort(item, pf) {
    item.planned = null; item.keep = '';
    if (!pf.effort || !pf.planned || !item.sets.length) return;
    item.planned = pf.planned.map(function (x) { return { w: x.w, r: x.r }; });
    item.keep = 'last';
    item.sets[0].a = { src: 'last session (' + pf.effort + ')', old: { w: pf.planned[0].w, r: pf.planned[0].r }, new: { w: item.sets[0].w, r: item.sets[0].r }, overridden: false };
  }
  function dayItems(dayIdx, loc) { return E.buildDay(D.plan, dayIdx, loc, D.profile, D.prefs, E.feelTrend(D.log)); }
  function startWorkout(dayIdx, loc) {
    var list = dayItems(dayIdx, loc);
    D.session = { dayIdx: dayIdx, loc: loc, name: D.plan.days[dayIdx].name, started: Date.now(), items: list.map(function (x) { return makeItem(x, loc); }), ex: 0, restEnd: 0, restTotal: 0, restNextEx: false, stage: 'warm', timerEnd: 0, timerLeft: 0, fin: null, finOn: E.finisherOn(D.profile), finDone: false, warmDone: false, coolDone: false };
    U.frame = 0;
    save();
    U.route = 'workout';
  }
  function cur() { var s = D.session; return s.items[s.ex]; }
  function activeIdx(it) { for (var i = 0; i < it.sets.length; i++) if (!it.sets[i].done) return i; return -1; }
  function editSet(field, dir) {
    var it = cur(), e = ex(it.id), ai = activeIdx(it);
    if (ai < 0) return;
    if (field === 'w' && !(e.s > 0)) return;
    var step = field === 'w' ? E.stepOf(e, units()) : (e.sec ? 5 : 1);
    var v = it.sets[ai][field] + dir * step;
    v = field === 'w' ? Math.max(0, Math.round(v * 100) / 100) : Math.max(1, v);
    for (var i = ai; i < it.sets.length; i++) it.sets[i][field] = v;
    save(); render();
  }
  function logSet() {
    var s = D.session, it = cur(), ai = activeIdx(it);
    if (ai < 0) return;
    it.sets[ai].done = true;
    if (s.readyAt) it.sets[ai].secs = Math.round((Date.now() - s.readyAt) / 1000);
    s.readyAt = 0;
    s.lastSet = { ex: s.ex, i: ai };
    var exDone = activeIdx(it) < 0;
    var allDone = s.items.every(function (x) { return activeIdx(x) < 0; });
    if (allDone) { save(); U.dialog = { type: 'effortLast' }; render(); return; }
    var rest = restFor(it);
    s.restTotal = rest; s.restEnd = Date.now() + rest * 1000; s.restNextEx = exDone;
    save(); render();
  }
  function restFor(it) { return (D.profile.restOverride || it.prm.rest) + (it.prm.restAdd || 0) + (it.tough ? 15 : 0); }

  // ---------- effort taps: Easy / Solid / Grind ----------
  function openAfter(it, i) { return it.sets.filter(function (x, j) { return j > i && !x.done; }); }
  function shiftSets(list, dw, dr) {
    list.forEach(function (x) {
      if (dw && x.w != null) x.w = Math.max(0, Math.round((x.w + dw) * 100) / 100);
      if (dr) x.r = Math.max(1, x.r + dr);
    });
  }
  // Undo whatever an earlier tap on this set changed.
  function revertEffort(it, i) {
    var st = it.sets[i], a = st.adj;
    if (!a) return;
    shiftSets(openAfter(it, i), -a.w, -a.r);
    it.sets.forEach(function (x) { if (x.a && x.a.fromSet === i + 1) delete x.a; });
    var s = D.session;
    if (a.rest && s.restEnd && s.lastSet && s.items[s.lastSet.ex] === it && s.lastSet.i === i) { s.restEnd -= a.rest * 1000; s.restTotal -= a.rest; }
    st.adj = null;
  }
  function applyEffort(v) {
    var s = D.session, ls = s && s.lastSet;
    if (!ls) return;
    var it = s.items[ls.ex], st = it.sets[ls.i], e = ex(it.id);
    if (!st || !st.done) return;
    revertEffort(it, ls.i);
    st.e = v;
    var rest = openAfter(it, ls.i), a = { w: 0, r: 0, rest: 0 };
    if (v === 'grind') a.rest = 30;
    // Limits count only what taps changed (not your own edits): at most 2 steps up or down per exercise.
    var cw = 0, cr = 0;
    it.sets.forEach(function (x, j) { if (j !== ls.i && x.adj) { cw += x.adj.w || 0; cr += x.adj.r || 0; } });
    if (rest.length && e.s > 0 && rest[0].w != null && (v === 'grind' || (v === 'easy' && st.r >= it.prm.hi))) {
      var step = E.stepOf(e, units());
      var nc = Math.min(2 * step, Math.max(-2 * step, cw + (v === 'grind' ? -step : step)));
      a.w = Math.max(-rest[0].w, Math.round((nc - cw) * 100) / 100);
    }
    if (rest.length && !(e.s > 0) && v === 'easy' && st.r >= it.prm.hi) {
      var add = e.sec ? 10 : 2;
      a.r = Math.max(0, Math.min(add, 2 * add - cr));
    }
    var before = rest.length ? { w: rest[0].w, r: rest[0].r } : null;
    shiftSets(rest, a.w, a.r);
    if (a.rest && s.restEnd) { s.restEnd += a.rest * 1000; s.restTotal += a.rest; }
    st.adj = a;
    if (before && (a.w || a.r)) rest[0].a = { src: 'set ' + (ls.i + 1) + ' tap', fromSet: ls.i + 1, effort: v, setSecs: st.secs == null ? null : st.secs, old: before, new: { w: rest[0].w, r: rest[0].r }, overridden: false };
    updateCarry(it);
    save(); render();
  }
  // "Keep planned": undo the suggested weight or rep change. The tap itself stays (it still counts for next time).
  function keepSet() {
    var s = D.session, ls = s && s.lastSet;
    if (!ls) return;
    var it = s.items[ls.ex], st = it.sets[ls.i], a = st && st.adj;
    if (!a || !(a.w || a.r)) return;
    shiftSets(openAfter(it, ls.i), -a.w, -a.r);
    it.sets.forEach(function (x) { if (x.a && x.a.fromSet === ls.i + 1) x.a.overridden = true; });
    a.w = 0; a.r = 0; a.kept = true;
    save(); render(); toast('Kept the planned target');
  }
  // "Keep planned" on an exercise: undo the change from the last exercise's grind or from last session's taps.
  function keepItem() {
    var it = cur();
    if (it.sets.some(function (x) { return x.done; })) return;
    if (it.keep === 'carry' && it.carryAdj) { shiftSets(it.sets, it.carryAdj, 0); if (it.pw != null) it.pw += it.carryAdj; it.tough = false; }
    if (it.keep === 'last' && it.planned) it.sets.forEach(function (x, i) { var pl = it.planned[Math.min(i, it.planned.length - 1)]; x.w = pl.w; x.r = pl.r; });
    if (it.sets[0].a) it.sets[0].a.overridden = true;
    it.keep = 'kept'; it.note = ''; it.carryAdj = null;
    if (it.pw != null && it.sets[0].w != null) it.pw = it.sets[0].w;
    save(); render(); toast('Kept the planned target');
  }
  // What a grind passes on to the next exercise you start.
  function updateCarry(it) {
    var s = D.session, done = it.sets.filter(function (x) { return x.done; });
    if (s.carry && s.carry.from === it.key) s.carry = null;
    var light = done.length && done[done.length - 1].e === 'grind';
    var tough = done.some(function (x, k) { return k > 0 && x.e === 'grind' && done[k - 1].e === 'grind'; });
    if (light || tough) s.carry = { from: it.key, id: it.id, light: !!light, tough: tough };
  }
  function claimCarry() {
    var s = D.session, c = s.carry, it = cur();
    if (!c || it.key === c.from || it.sets.some(function (x) { return x.done; })) return;
    var e = ex(it.id), notes = [];
    if (c.tough) { it.tough = true; notes.push('Tough day? Start light and build up.'); }
    var old0 = { w: it.sets[0].w, r: it.sets[0].r };
    if (c.light && e.s > 0 && E.sameMuscles(ex(c.id), e)) {
      var step = E.stepOf(e, units());
      shiftSets(it.sets, -step, 0);
      if (it.pw != null) it.pw = Math.max(0, it.pw - step);
      it.carryAdj = step;
      it.sets[0].a = { src: 'grind on ' + ex(c.id).n, effort: 'grind', old: old0, new: { w: it.sets[0].w, r: it.sets[0].r }, overridden: false };
      notes.push('Suggested one step lighter: same muscles as your last grind.');
    }
    if (notes.length) { it.note = notes.join(' '); it.keep = 'carry'; }
    s.carry = null;
    save();
  }
  function afterLift() {
    var s = D.session;
    s.restEnd = 0; s.timerEnd = 0;
    s.stage = s.finOn ? 'fin' : 'cool';
    if (s.finOn) s.fin = { round: 1, phase: 'ready', end: 0, left: 0 };
    save(); render();
  }
  function stageTimer(sec) { var s = D.session; s.timerEnd = Date.now() + sec * 1000; s.timerLeft = 0; save(); render(); }
  function finPlan() { return E.finisher(D.profile, D.session.loc); }
  function finTick() {
    var s = D.session, f = s.fin, fp = finPlan();
    if (!f || f.phase === 'ready' || f.phase === 'paused' || f.phase === 'done') return;
    if (Date.now() < f.end) return;
    beep(); try { if (navigator.vibrate) navigator.vibrate(150); } catch (e) {}
    if (f.phase === 'work') { f.phase = 'easy'; f.end = Date.now() + fp.rest * 1000; }
    else if (f.round < fp.rounds) { f.round++; f.phase = 'work'; f.end = Date.now() + fp.work * 1000; }
    else { f.phase = 'done'; s.finDone = true; s.stage = 'cool'; save(); render(); toast('Cardio finisher done'); return; }
    save(); render();
  }
  function endRest() {
    var s = D.session; if (!s || !s.restEnd) return;
    s.restEnd = 0; s.readyAt = Date.now();
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
    beep();
    if (s.restNextEx) {
      var nxt = nextOpenIdx(s.ex);
      if (nxt >= 0) { s.ex = nxt; U.frame = 0; }
    }
    save(); render();
  }
  function nextOpenIdx(from) {
    var s = D.session;
    for (var k = 1; k <= s.items.length; k++) { var i = (from + k) % s.items.length; if (activeIdx(s.items[i]) >= 0) return i; }
    return -1;
  }
  function doSwap(newId) {
    var s = D.session, it = cur(), old = ex(it.id);
    var all = [it.origId].concat(it.alts).filter(function (v, i, a) { return a.indexOf(v) === i; });
    var e = ex(newId);
    var prm = E.params(e, D.profile, it.p || e.p);
    var pf = E.prefill(e, prm, D.hist, D.profile, activeEase());
    var doneSets = it.sets.filter(function (x) { return x.done; });
    if (doneSets.length) {
      // keep the sets already logged on the old exercise, and do the rest on the new one
      var kept = JSON.parse(JSON.stringify(it)); kept.sets = doneSets; kept.alts = []; kept.key = it.key + '|done';
      s.items.splice(s.ex, 0, kept);
      s.ex += 1;
      it = s.items[s.ex];
      var leftN = Math.max(1, prm.sets - doneSets.length);
      prm = Object.assign({}, prm, { sets: leftN });
      pf.sets = pf.sets.slice(0, leftN);
    }
    it.id = newId; it.prm = prm; it.sets = pf.sets.map(function (x) { return { w: x.w, r: x.r, done: false }; }); it.tag = pf.tag; it.kind = pf.kind;
    it.pw = pf.sets.length ? pf.sets[0].w : null; it.pr = pf.sets.length ? pf.sets[0].r : 0; it.note = ''; it.carryAdj = null; planFromEffort(it, pf);
    it.swapped = newId !== it.origId;
    it.alts = all.filter(function (x) { return x !== newId; });
    U.sheet = null; U.frame = 0;
    save();
    var lk = it.key + '|' + s.loc, prev = D.swapLog[lk];
    if (it.swapped && prev && prev.to === newId && prev.n >= 1) { U.dialog = { type: 'always', from: it.origId, to: newId, lk: lk }; render(); }
    else toast('Swapped for today only');
  }
  function finishWorkout() {
    var s = D.session; if (!s) return;
    var d = today(), sets = 0, vol = 0, prs = [], bumps = [];
    var ease = activeEase();
    s.items.forEach(function (it) {
      var e = ex(it.id);
      var done = it.sets.filter(function (x) { return x.done; }).map(function (x) { var o = { w: x.w, r: x.r, e: x.e || 'solid' }; if (x.secs != null) o.secs = x.secs; if (x.a) o.a = x.a; return o; });
      var lk = it.key + '|' + s.loc;
      if (it.swapped) { var pv = D.swapLog[lk]; D.swapLog[lk] = { to: it.id, n: (pv && pv.to === it.id ? pv.n : 0) + 1 }; }
      else delete D.swapLog[lk];
      if (!done.length) return;
      sets += done.length;
      done.forEach(function (x) { if (e.s > 0) vol += x.w * x.r; });
      var prevBest = E.bestEver(e, D.hist);
      var b = E.best(e, done);
      if (prevBest && E.score(e, b) > E.score(e, prevBest) + 0.01) prs.push({ id: it.id, text: setText(e, b) });
      (D.hist[it.id] = D.hist[it.id] || []).push({ d: d, sets: done, k: it.kind || '' });
      if (D.hist[it.id].length > 40) D.hist[it.id] = D.hist[it.id].slice(-40);
      var nx = E.prefill(e, it.prm, D.hist, D.profile, null);
      if (['bump', 'hold', 'drop', 'reset'].indexOf(nx.kind) >= 0 && !bumps.some(function (b) { return b.id === it.id; })) bumps.push({ id: it.id, text: nx.tag });
      if (ease) ease.done[it.id] = 1;
    });
    var mins = Math.max(1, Math.round((Date.now() - s.started) / 60000));
    if (sets > 0) {
      var fp0 = E.finisher(D.profile, s.loc);
      D.log.push({ cardioMin: s.finDone ? Math.round(fp0.secs / 60) : 0, warm: !!s.warmDone, cool: !!s.coolDone, d: d, name: s.name, loc: s.loc, mins: mins, secs: Math.round((Date.now() - s.started) / 1000), sets: sets, vol: Math.round(vol), prs: prs, bumps: bumps, feel: '' });
      D.plan.next = (s.dayIdx + 1) % D.plan.days.length;
      U.finishIdx = D.log.length - 1;
      U.route = 'finish';
    } else {
      U.route = 'tabs'; U.tab = 'home';
    }
    D.session = null;
    save(); render();
  }

  function ytQuery(name) { return name + ' proper form' + (D.profile && D.profile.sex === 'female' ? ' women' : ''); }

  // ---------- training days ----------
  function toggleDay(list, w, max) {
    var i = list.indexOf(w);
    if (i >= 0) { list.splice(i, 1); return true; }
    if (list.length >= max) { toast('You picked ' + max + ' days. Tap one to remove it first'); return false; }
    list.push(w); return true;
  }
  function dayPicker(list, max, act, compact) {
    var n = list.length, adj = false;
    if (max <= 3) list.forEach(function (w) { if (list.indexOf((w + 1) % 7) >= 0) adj = true; });
    return (compact ? '' : '<b style="font-size:17px;margin-top:4px">Which days?</b>') +
      '<div class="week" role="group" aria-label="Training days">' + MON_FIRST.map(function (w) {
        var on = list.indexOf(w) >= 0;
        return '<button data-act="' + act + '" data-v="' + w + '" aria-pressed="' + on + '" aria-label="' + WD_LONG[w] + '" style="border:none;background:none;padding:0;min-height:56px;color:inherit"><div class="d">' + WD[w] + '</div><div class="b' + (on ? ' done' : ' rest') + '" style="width:36px;height:36px">' + (on ? I.check : '') + '</div></button>';
      }).join('') + '</div>' +
      '<span class="small ' + (n === max ? 'muted' : '') + '" style="' + (n === max ? '' : 'color:var(--accent);font-weight:700') + '">' + (n === max ? n + ' of ' + max + ' days picked' : 'Pick ' + (max - n) + ' more day' + (max - n === 1 ? '' : 's') + ' (' + n + ' of ' + max + ')') + '</span>' +
      (adj && n === max ? '<span class="small muted">Full-body workouts on back-to-back days are harder to recover from. Leave a rest day between them if you can.</span>' : '');
  }

  // ---------- pieces ----------
  function header(title, backAct, right) {
    return '<div class="top"><button class="icon" aria-label="Back" data-act="' + backAct + '">' + I.back + '</button><div class="disp" style="font-size:18px">' + esc(title) + '</div>' + (right || '<span style="width:44px"></span>') + '</div>';
  }
  function exRow(id, sub, act, v, cls) {
    var e = ex(id);
    var tag = act ? 'button' : 'div';
    return '<' + tag + ' class="exrow ' + (cls || '') + '"' + (act ? ' data-act="' + act + '" data-v="' + esc(v) + '"' : '') + '><img src="' + img(id) + '" alt=""><span style="flex:1"><span class="t">' + esc(e.n) + '</span><span class="s">' + sub + '</span></span></' + tag + '>';
  }
  function weekStrip() {
    var t = today(), ws = E.weekStart(t), html = '<div class="week" aria-label="This week">';
    for (var i = 0; i < 7; i++) {
      var d = E.addDays(ws, i), wd = MON_FIRST[i];
      var done = D.log.some(function (l) { return l.d === d; }), moved = D.cardio.some(function (c) { return c.d === d; });
      var planned = lifts() && D.plan.wd.indexOf(wd) >= 0;
      var cls = done ? 'done' : moved ? 'cardio' : d === t ? 'today' : planned ? '' : 'rest';
      html += '<div><div class="d"' + (d === t ? ' style="color:var(--accent);font-weight:800"' : '') + '>' + WD[wd][0] + '</div><div class="b ' + cls + '" title="' + WD_LONG[wd] + (done ? ', workout done' : moved ? ', activity logged' : planned ? ', training day' : lifts() ? ', rest day' : '') + '">' + (done ? I.check : '') + '</div></div>';
    }
    return html + '</div>';
  }
  function tabBar() {
    var t = [['home', 'Home', I.home], ['workouts', 'Workouts', I.dumb], ['nutrition', 'Nutrition', I.fork], ['progress', 'Progress', I.chart]].filter(function (x) { return !(D.hideNutri && x[0] === 'nutrition') && !(x[0] === 'workouts' && !lifts()); });
    return '<nav class="tabs" aria-label="Main" style="grid-template-columns:repeat(' + t.length + ',minmax(0,1fr))">' + t.map(function (x) { return '<button data-act="tab" data-v="' + x[0] + '" class="' + (U.tab === x[0] ? 'on' : '') + '"' + (U.tab === x[0] ? ' aria-current="page"' : '') + '>' + x[2] + x[1] + '</button>'; }).join('') + '</nav>';
  }

  // ---------- screens ----------
  function scrInstall() {
    return '<div class="page" style="padding-top:36px">' +
      '<h1 class="disp" style="font-size:36px">Add this app to your Home Screen first</h1>' +
      '<p class="muted" style="margin:0">It opens full screen like a regular app, works at the gym without a browser bar, and keeps your workouts safely saved on your phone. On iPhone, the Home Screen version keeps its own data, so add it before you set up.</p>' +
      '<div class="card"><b>iPhone (Safari)</b><ol><li>Tap the Share button (the square with an arrow).</li><li>Choose <b>Add to Home Screen</b>.</li><li>Open the app from your Home Screen and set up there.</li></ol></div>' +
      (U.bip ? '<div class="card"><b>Android</b><button class="btn" data-act="pwaInstall">Install app</button></div>' :
      '<div class="card"><b>Android (Chrome)</b><ol><li>Tap the ⋮ menu in the top corner.</li><li>Choose <b>Add to Home screen</b> or <b>Install app</b>.</li><li>Open the app from your Home Screen.</li></ol></div>') +
      '<div style="margin-top:auto;display:flex;flex-direction:column;gap:8px"><button class="btn" data-act="installDone">Continue</button><button class="link" data-act="installDone">Skip for now</button></div></div>';
  }
  function miniPreview(th) {
    var sp = th === 'sporty';
    var bg = sp ? '#0E1525' : '#F5F7F8', card = sp ? '#FF7A2E' : '#FFFFFF', tx = sp ? '#FFFFFF' : '#15202B', ink = sp ? '#0E1525' : '#15202B', acc = sp ? '#0E1525' : '#0B7A65', f = sp ? "'Barlow Condensed','Arial Narrow',sans-serif" : "'Inter',system-ui,sans-serif";
    return '<div class="mini" style="background:' + bg + ';color:' + tx + '">' +
      '<div style="font-family:' + f + ';font-weight:800;font-size:' + (sp ? '20px' : '16px') + ';' + (sp ? 'text-transform:uppercase' : '') + '">' + (sp ? 'Ready to train' : 'Good morning') + '</div>' +
      '<div style="background:' + card + ';color:' + ink + ';border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;' + (sp ? '' : 'box-shadow:0 1px 3px rgba(0,0,0,.1)') + '">' +
      '<div style="font-family:' + f + ';font-weight:800;font-size:' + (sp ? '22px' : '15px') + ';line-height:1;' + (sp ? 'text-transform:uppercase' : '') + '">Upper body</div>' +
      '<div style="background:' + acc + ';color:#fff;border-radius:8px;font-size:12px;font-weight:700;text-align:center;padding:7px 0">' + (sp ? 'START WORKOUT' : 'Start workout') + '</div></div>' +
      '<div style="display:flex;gap:4px">' + [1, 0, 1, 0, 1, 0, 0].map(function (o) { return '<i style="flex:1;height:14px;border-radius:' + (sp ? '4px' : '50%') + ';background:' + (o ? (sp ? '#FFFFFF' : '#0B7A65') : (sp ? '#2C3650' : '#E3E8EC')) + '"></i>'; }).join('') + '</div></div>';
  }
  function setupTop() {
    var s = U.step, n = setupKeys().length;
    var canBack = s > 0;
    var dots = '';
    for (var i = 0; i < n; i++) dots += '<i class="' + (i === s ? 'on' : '') + '"></i>';
    return '<div class="top">' + (canBack ? '<button class="icon" aria-label="Back" data-act="sBack">' + I.back + '</button>' : (U.mode !== 'first' ? '<button class="icon" aria-label="Cancel" data-act="cancelNew">' + I.x + '</button>' : '<span style="width:44px"></span>')) +
      '<div class="dots" aria-label="Step ' + (s + 1) + ' of ' + n + '">' + dots + '</div><span style="width:44px"></span></div>';
  }
  function choiceList(opts, val, act) {
    return opts.map(function (o) { return '<button class="choice' + (String(val) === String(o[0]) ? ' on' : '') + '" data-act="' + act + '" data-v="' + o[0] + '" aria-pressed="' + (String(val) === String(o[0])) + '"><b>' + esc(o[1]) + '</b><span>' + esc(o[2]) + '</span></button>'; }).join('');
  }
  function scrSetup() {
    var d = U.draft, s = U.step, body = '', k = stepKey();
    if (k === 'acts') {
      body = '<h1 class="disp">What do you want to train?</h1><p class="muted" style="margin:0">Pick one or more. You can change this any time in Settings.</p>' +
        ACT_OPTS.map(function (o) { var on = d.acts.indexOf(o[0]) >= 0; return '<button class="choice' + (on ? ' on' : '') + '" data-act="sAct" data-v="' + o[0] + '" aria-pressed="' + on + '"><b>' + esc(o[1]) + '</b><span>' + esc(o[2]) + '</span></button>'; }).join('');
    } else if (k === 'cgoal') {
      body = '<h1 class="disp">What\'s your main goal?</h1>' + choiceList(CGOAL_OPTS, d.goal, 'sGoal');
    } else if (k === 'cexp') {
      body = '<h1 class="disp">How much experience do you have?</h1><p class="muted" style="margin:0">With ' + esc(d.acts.filter(function (x) { return x !== 'weights'; }).map(function (x) { return E.CARDIO[x].label.toLowerCase(); }).join(', ').replace(/, ([^,]*)$/, ' or $1')) + '. This only sets your starting goal numbers.</p>' + choiceList(CEXP_OPTS, d.cexp, 'sCexp');
    } else if (k === 'goals') {
      body = '<h1 class="disp">Set your goals</h1><p class="muted" style="margin:0">Optional. Each one starts with a suggestion you can change. You can edit them any time in Settings.</p>' +
        d.acts.filter(function (x) { return x !== 'weights'; }).map(function (x) { return goalEditor(x, 'd'); }).join('');
    } else if (k === 'style') {
      body = '<h1 class="disp">Pick your style</h1><p class="muted" style="margin:0">Tap one to try it. You can change it any time in Settings.</p>' +
        '<div class="grid2">' + ['sporty', 'classic'].map(function (th) { return '<button class="preview' + (D.theme === th ? ' on' : '') + '" data-act="theme" data-v="' + th + '" aria-pressed="' + (D.theme === th) + '">' + miniPreview(th) + '<b style="font-size:17px;padding:4px 2px">' + (th === 'sporty' ? 'Sporty' : 'Classic') + '</b></button>'; }).join('') + '</div>';
    } else if (k === 'goal') {
      body = '<h1 class="disp">What\'s your main goal?</h1>' + (U.mode === 'addWeights' ? '<p class="muted" style="margin:0">For your weight training.</p>' : '') + choiceList(GOAL_OPTS, d.goal, 'sGoal');
    } else if (k === 'exp') {
      body = '<h1 class="disp">How much experience do you have?</h1>' + choiceList(EXP_OPTS, d.exp, 'sExp');
    } else if (k === 'days') {
      body = '<h1 class="disp">How many days a week?</h1><div class="grid3">' + [2, 3, 4, 5, 6].map(function (n) { return '<button class="choice' + (d.days === n ? ' on' : '') + '" data-act="sDays" data-v="' + n + '" aria-pressed="' + (d.days === n) + '" style="align-items:center"><b style="font-size:26px">' + n + '</b><span>days</span></button>'; }).join('') + '</div>' +
        (d.days ? '<div class="card"><span class="label">YOUR SPLIT</span><b>' + esc(E.SPLITS[d.days].name) + '</b></div>' + dayPicker(d.wd, d.days, 'sWd') : '');
    } else if (k === 'len') {
      body = '<h1 class="disp">How long is each workout?</h1>' + choiceList(LEN_OPTS, d.length, 'sLen');
    } else if (k === 'loc') {
      body = '<h1 class="disp">Where do you usually train?</h1>' + choiceList(LOC_OPTS, d.loc, 'sLoc') + '<p class="muted small" style="margin:0">This is just your default. You can switch between gym and home for any workout.</p>';
    } else if (k === 'about') {
      var kg = d.units === 'kg', a = aboutValid(d);
      body = '<h1 class="disp">About you</h1><p class="muted" style="margin:0">Used to set your calorie and protein targets. It stays on your phone.</p>' +
        '<div class="between"><span style="font-weight:600">Units</span><div class="seg"><button data-act="sUnits" data-v="lb" class="' + (!kg ? 'on' : '') + '">lb · ft</button><button data-act="sUnits" data-v="kg" class="' + (kg ? 'on' : '') + '">kg · cm</button></div></div>' +
        '<div class="field"><label for="f_age">Age</label><input id="f_age" data-f="age" type="number" inputmode="numeric" min="18" max="100" value="' + esc(d.age) + '"></div>' +
        (a.young ? '<div class="warn">This app is built for adults 18 and older, so we can\'t create a plan for you here.</div>' : '') +
        '<div class="field"><span style="font-size:14px;font-weight:600">Sex</span><div class="grid3">' + [['male', 'Male'], ['female', 'Female'], ['other', 'Prefer not to say']].map(function (o) { return '<button class="chip' + (d.sex === o[0] ? ' on' : '') + '" data-act="sSex" data-v="' + o[0] + '" aria-pressed="' + (d.sex === o[0]) + '" style="padding:6px">' + o[1] + '</button>'; }).join('') + '</div></div>' +
        (kg ? '<div class="field"><label for="f_cm">Height (cm)</label><input id="f_cm" data-f="cm" type="number" inputmode="numeric" value="' + esc(d.cm) + '"></div>'
          : '<div class="grid2"><div class="field"><label for="f_ft">Height (ft)</label><input id="f_ft" data-f="ft" type="number" inputmode="numeric" value="' + esc(d.ft) + '"></div><div class="field"><label for="f_in">(in)</label><input id="f_in" data-f="inch" type="number" inputmode="numeric" value="' + esc(d.inch) + '"></div></div>') +
        '<div class="field"><label for="f_w">Weight (' + (kg ? 'kg' : 'lb') + ')</label><input id="f_w" data-f="weight" type="number" inputmode="decimal" value="' + esc(d.weight) + '"></div>';
    } else if (k === 'health') {
      body = '<h1 class="disp">Quick health check</h1><p class="muted" style="margin:0">A few yes or no questions before you start.</p>' +
        HEALTH_Q.map(function (q, i) {
          return '<div class="card" style="gap:8px"><span>' + esc(q) + '</span><div class="seg" style="align-self:flex-start" role="group" aria-label="Answer"><button data-act="sHealth" data-v="' + i + ':no" class="' + (d.health[i] === 'no' ? 'on' : '') + '">No</button><button data-act="sHealth" data-v="' + i + ':yes" class="' + (d.health[i] === 'yes' ? 'on' : '') + '">Yes</button></div></div>';
        }).join('');
    }
    var ready = stepReady(d, s), last = s === setupKeys(d).length - 1;
    var label = !last ? 'Continue' : d.acts.indexOf('weights') >= 0 || U.mode === 'addWeights' ? 'Build my plan' : 'Finish setup';
    return setupTop() + '<div class="page" style="padding-top:8px">' + body + '</div>' +
      '<div style="padding:8px 16px calc(16px + env(safe-area-inset-bottom))"><button class="btn" data-act="sNext" id="sNext"' + (ready ? '' : ' disabled') + '>' + label + '</button></div>';
  }
  function planDayRows(dayIdx, loc) {
    return dayItems(dayIdx, loc).map(function (x) { return exRow(x.id, rangeText(ex(x.id), x.prm)); }).join('');
  }
  // ---------- activity goals ----------
  function newGoal(a, m, per, exp, u) { return { m: m, per: per, target: E.goalSuggest(a, m, per, exp || 'beginner', u || 'lb'), unit: E.distUnit(u || 'lb') }; }
  function nounPl(a, n) { var w = E.CARDIO[a].noun; return n === 1 ? w : w + 's'; }
  function fmtD(x) { return String(Math.round(x * 10) / 10); }
  function fmtGoalVal(g, v) { return g.m === 'dist' ? fmtD(v) : String(Math.round(v)); }
  function goalUnit(a, g, n) { return g.m === 'dist' ? g.unit || du() : g.m === 'time' ? 'min' : nounPl(a, n == null ? 2 : n); }
  function goalText(a, g) {
    if (!g) return 'No goal: just log your ' + nounPl(a, 2);
    var per = g.per === 'month' ? ' a month' : ' a week';
    if (g.m === 'count') return E.CARDIO[a].verb + ' ' + g.target + ' time' + (g.target === 1 ? '' : 's') + per;
    return E.CARDIO[a].verb + ' ' + g.target + ' ' + (g.m === 'dist' ? g.unit || du() : 'min') + per;
  }
  function du() { return E.distUnit(units()); }
  function goalsOf(where) { return where === 'd' ? U.draft.goals : D.goals; }
  function goalCtx(where) { var d = U.draft || {}, p = D.profile || {}; return where === 'd' ? { exp: d.cexp || d.exp, u: d.units } : { exp: p.cexp || p.exp, u: p.units }; }
  function goalEditor(a, where) {
    var g = goalsOf(where)[a], on = !!g, id = where + '_' + a;
    var h = '<div class="card" style="gap:10px"><div class="between"><b style="font-size:17px">' + esc(E.CARDIO[a].label) + '</b><div class="seg"><button data-act="gOn" data-v="' + where + ':' + a + ':1" class="' + (on ? 'on' : '') + '">Goal</button><button data-act="gOn" data-v="' + where + ':' + a + ':0" class="' + (!on ? 'on' : '') + '">Just log</button></div></div>';
    if (!on) return h + '<span class="small muted">' + esc(goalText(a, null)) + '. You can add a goal later.</span></div>';
    h += '<div class="seg" role="group" aria-label="What to count">' + [['dist', 'Distance'], ['time', 'Time'], ['count', 'Sessions']].map(function (o) { return '<button data-act="gM" data-v="' + where + ':' + a + ':' + o[0] + '" class="' + (g.m === o[0] ? 'on' : '') + '" style="flex:1">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="seg" role="group" aria-label="How often">' + [['week', 'Per week'], ['month', 'Per month']].map(function (o) { return '<button data-act="gP" data-v="' + where + ':' + a + ':' + o[0] + '" class="' + (g.per === o[0] ? 'on' : '') + '" style="flex:1">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="step"><div class="r"><button class="pm" aria-label="Lower goal" data-act="gStep" data-v="' + where + ':' + a + ':-1">−</button><input id="gt_' + id + '" data-goal="' + where + ':' + a + '" type="number" inputmode="decimal" value="' + g.target + '" aria-label="Goal number" style="width:90px;text-align:center;font-size:24px;font-weight:800"><button class="pm" aria-label="Raise goal" data-act="gStep" data-v="' + where + ':' + a + ':1">+</button></div></div>' +
      '<span class="small" style="font-weight:700;color:var(--accent)" id="gs_' + id + '">' + esc(goalText(a, g)) + '</span>';
    return h + '</div>';
  }
  function goalChanged(where) { if (where === 'D') { D.profile.cMinWk = E.cardioMinWk(D.goals, D.profile.acts); save(); } }
  function scrGoals() {
    var list = cActs();
    return header('Activity goals', 'closeGoals') + '<div class="page" style="padding-top:8px"><p class="muted" style="margin:0">Each goal counts distance, time or sessions, per week or per month. Changes save right away.</p>' +
      list.map(function (a) { return goalEditor(a, 'D'); }).join('') + '</div>';
  }
  // ---------- running, biking, walking ----------
  function entriesOf(a) { return D.cardio.filter(function (c) { return c.act === a; }); }
  function secsOf(c) { return c.secs != null ? c.secs : (c.min || 0) * 60; }
  function fmtDur(secs) { secs = Math.round(secs); var h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), sc = secs % 60; return h ? h + ':' + String(m).padStart(2, '0') + ':' + String(sc).padStart(2, '0') : m + ':' + String(sc).padStart(2, '0'); }
  function paceText(a, dist, secs) {
    if (!(dist > 0) || !(secs > 0)) return '';
    if (a === 'bike') return fmtD(dist / (secs / 3600)) + (du() === 'km' ? ' km/h' : ' mph');
    return fmtDur(secs / dist) + ' /' + du();
  }
  function entryLine(c) {
    var parts = [];
    if (c.dist) parts.push(fmtD(c.dist) + ' ' + du());
    if (secsOf(c)) parts.push(fmtDur(secsOf(c)));
    var pc = paceText(c.act, c.dist, secsOf(c)); if (pc) parts.push(pc);
    return parts.join(' · ');
  }
  function kgOf() { var p = D.profile || {}; return p.units === 'kg' ? p.weight : (p.weight || 170) * 0.4536; }
  function actLabel(c) { return c.act === 'other' ? (c.type && c.type !== 'Other' ? c.type : 'Other cardio') : E.CARDIO[c.act].label; }
  function lastEntry(a) { var l = entriesOf(a).slice().sort(function (x, y) { return x.d < y.d ? -1 : x.d > y.d ? 1 : 0; }); return l[l.length - 1]; }
  function shortDate(d) { return E.parse(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
  function goalCard(a, compact) {
    var g = D.goals[a], label = E.CARDIO[a].label.toUpperCase(), last = lastEntry(a), t = today();
    var logBtn = '<button class="btn2" data-act="logAct" data-v="' + a + '" style="min-height:40px">Log ' + E.CARDIO[a].noun + '</button>';
    var lastTxt = last ? '<span class="small muted">Last ' + E.CARDIO[a].noun + ': ' + esc(shortDate(last.d)) + (entryLine(last) ? ' · ' + esc(entryLine(last)) : '') + '</span>' : '<span class="small muted">No ' + nounPl(a, 2) + ' logged yet.</span>';
    if (!g) {
      var wk = E.periodOf('week', t), mine = entriesOf(a).filter(function (c) { return c.d >= wk[0] && c.d <= t; });
      var dist = mine.reduce(function (x, c) { return x + (c.dist || 0); }, 0);
      return '<div class="card" style="gap:8px"><div class="between"><span class="label">' + label + '</span><button class="link small" data-act="goals">Set a goal</button></div><span>This week: <b>' + mine.length + ' ' + nounPl(a, mine.length) + '</b>' + (dist ? ' · ' + fmtD(dist) + ' ' + du() : '') + '</span>' + (compact ? '' : lastTxt) + logBtn + '</div>';
    }
    var st = E.goalStatus(g, a, D.cardio, t), u = goalUnit(a, g, st.target);
    var daysTxt = st.daysLeft === 0 ? 'last day' : (st.daysLeft + 1) + ' days left';
    var status = st.state === 'done' ? '<b style="color:var(--accent)">Goal hit! ' + (g.per === 'month' ? 'Nice month.' : 'Nice week.') + '</b>'
      : st.state === 'ontrack' ? '<span><b>On track</b> · ' + daysTxt + '</span>'
      : g.m === 'count' ? '<span><b>Behind</b> · ' + Math.ceil(st.remain) + ' more ' + nounPl(a, Math.ceil(st.remain)) + ', ' + daysTxt + '</span>'
      : '<span><b>' + fmtGoalVal(g, st.behindBy) + ' ' + u + ' behind</b> · about ' + fmtGoalVal(g, st.perSession) + ' ' + u + ' per ' + E.CARDIO[a].noun + ' to finish on time</span>';
    return '<div class="card" style="gap:8px"><div class="between"><span class="label">' + label + ' · ' + (g.per === 'month' ? 'THIS MONTH' : 'THIS WEEK') + '</span><button class="link small" data-act="goals">Edit goal</button></div>' +
      '<div class="row" style="align-items:baseline;gap:6px"><b class="disp" style="font-size:' + (compact ? '26px' : '34px') + ';line-height:1">' + fmtGoalVal(g, st.done) + '</b><span class="muted">of ' + st.target + ' ' + esc(u) + '</span></div>' +
      '<div class="bar" style="position:relative" role="img" aria-label="' + Math.round(st.pct * 100) + '% of goal"><div style="width:' + Math.round(st.pct * 100) + '%"></div>' + (st.state !== 'done' ? '<i style="position:absolute;left:calc(' + Math.round(st.expPct * 100) + '% - 1px);top:-3px;bottom:-3px;width:2px;background:var(--text);opacity:.55" title="Where you\'d be at an even pace"></i>' : '') + '</div>' +
      '<span class="small">' + status + '</span>' + (compact ? '' : lastTxt) + logBtn + '</div>';
  }
  function axSecs() { var ax = U.ax; return (+ax.min || 0) * 60 + (+ax.sec || 0); }
  function axValid() { var ax = U.ax, dist = +ax.dist || 0, sc = axSecs(); return (dist > 0 || sc > 0) && dist <= 300 && sc <= 86400 && dist >= 0 && sc >= 0 && !!ax.d && ax.d <= today(); }
  function axPreview() { var ax = U.ax; return paceText(ax.act, +ax.dist || 0, axSecs()); }
  function saveAct() {
    var ax = U.ax; if (!axValid()) return;
    var dist = Math.round((+ax.dist || 0) * 100) / 100, sc = axSecs();
    var c = { id: ax.id || ('c' + Date.now()), d: ax.d, act: ax.act, type: ax.act === 'other' ? (ax.type || 'Other') : E.CARDIO[ax.act].verb, min: Math.round(sc / 60) };
    if (sc) c.secs = sc;
    if (dist) c.dist = dist;
    if (ax.feel) c.feel = ax.feel;
    var ix = -1; D.cardio.forEach(function (x, i) { if (x.id === c.id) ix = i; });
    if (ix >= 0) D.cardio[ix] = c; else D.cardio.push(c);
    if (D.cardio.length > 5000) D.cardio = D.cardio.slice(-5000);
    U.dialog = null; save();
    if (ix >= 0) { toast('Saved'); return; }
    var kc = E.burnKcal(c, kgOf(), units());
    toast('Logged ' + (c.dist ? fmtD(c.dist) + ' ' + du() + ' ' : '') + (c.act === 'other' ? 'cardio' : E.CARDIO[c.act].noun) + (paceText(c.act, c.dist, sc) ? ' · ' + paceText(c.act, c.dist, sc) : '') + ' · about ' + kc + ' cal burned');
  }
  function scrRevealCardio() {
    var p = D.profile;
    var html = '<div class="page" style="padding-top:28px"><span class="label">YOU\'RE ALL SET</span><h1 class="disp" style="font-size:38px">Here\'s your plan</h1>' +
      '<div class="chips">' + [E.GOALS[p.goal] ? E.GOALS[p.goal].label : '', { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' }[p.cexp] || ''].filter(Boolean).map(function (c) { return '<span class="chip" style="min-height:0;padding:6px 12px;font-size:14px">' + esc(c) + '</span>'; }).join('') + '</div>' +
      (p.healthFlag ? '<div class="warn">Based on your health answers, check with a doctor before you start training.</div>' : '');
    cActs().forEach(function (a) { html += '<div class="card"><span class="label">' + esc(E.CARDIO[a].label.toUpperCase()) + '</span><b style="font-size:18px">' + esc(goalText(a, D.goals[a])) + '</b></div>'; });
    html += '<div class="card"><span class="muted small">Log each ' + cActs().map(function (a) { return E.CARDIO[a].noun; }).join(', ').replace(/, ([^,]*)$/, ' or $1') + ' from the Home screen: distance, time, or both. The app tracks your goals and your pace, and you can change goals any time in Settings.</span></div>' +
      '</div><div style="padding:8px 16px calc(16px + env(safe-area-inset-bottom))"><button class="btn" data-act="revealDone">Let\'s go</button></div>';
    return html;
  }
  function scrReveal() {
    if (!lifts()) return scrRevealCardio();
    var p = D.profile, pl = D.plan;
    var html = '<div class="page" style="padding-top:28px"><span class="label">YOUR PLAN IS READY</span><h1 class="disp" style="font-size:38px">Here\'s your plan</h1>' +
      '<div class="chips">' + [E.GOALS[p.goal].label, p.days + ' days a week', (p.length === 75 ? '75+' : p.length) + ' min', p.loc === 'gym' ? 'Gym' : 'Home', { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' }[p.exp]].map(function (c) { return '<span class="chip" style="min-height:0;padding:6px 12px;font-size:14px">' + esc(c) + '</span>'; }).join('') + '</div>' +
      '<div class="card"><span class="label">SPLIT · 8 WEEKS</span><b style="font-size:18px">' + esc(pl.split) + '</b><span class="muted small">Training days: ' + pl.wd.map(function (w) { return WD[w]; }).join(', ') + '. The plan moves to the next workout whenever you finish one, so a missed day never throws it off.</span></div>' +
      (p.healthFlag ? '<div class="warn">Based on your health answers, check with a doctor before you start training.</div>' : '');
    pl.days.forEach(function (d, i) {
      var open = U.openDay === i;
      html += '<div class="card" style="gap:8px"><button class="between" data-act="openDay" data-v="' + i + '" aria-expanded="' + open + '" style="border:none;background:none;padding:0;min-height:40px;text-align:left"><b style="font-size:17px">Day ' + (i + 1) + ': ' + esc(d.name) + '</b>' + I.chev + '</button>' + (open ? planDayRows(i, p.loc) : '') + '</div>';
    });
    html += '<button class="card" data-act="personalize" style="border:2px dashed var(--border);text-align:left;color:var(--text)"><b style="font-size:17px">Personalize your plan</b><span class="muted small">Home equipment, injuries or limits, focus areas, exercises to skip, daily activity. Optional, any time.</span></button>' +
      '</div><div style="padding:8px 16px calc(16px + env(safe-area-inset-bottom))"><button class="btn" data-act="revealDone">Start my plan</button></div>';
    return html;
  }
  function allDates() { return D.log.map(function (l) { return l.d; }).concat(D.cardio.map(function (c) { return c.d; })); }
  function scrHomeCardio() {
    var t = today(), wdNow = new Date().getDay();
    var greet = (function () { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; })();
    var streak = E.streakWeeks(allDates(), t);
    var html = '<div class="page">' +
      '<div class="between" style="align-items:flex-end"><div><div class="small muted" style="font-weight:700;letter-spacing:1px">' + WD_LONG[wdNow].toUpperCase() + ' · ' + esc(shortDate(t).toUpperCase()) + '</div><h1 class="disp" style="margin-top:2px">' + (D.theme === 'sporty' ? 'Ready to move' : greet) + '</h1></div>' +
      '<div class="row" style="gap:4px">' + (streak ? '<span class="chip nowrap" style="min-height:36px;padding:4px 10px;display:flex;align-items:center;gap:4px;color:var(--accent)" title="Weeks in a row with activity">' + I.flame + streak + ' wk</span>' : '') + '<button class="icon" aria-label="Settings" data-act="settings">' + I.gear + '</button></div></div>';
    cActs().forEach(function (a) { html += goalCard(a, false); });
    html += '<button class="btn" data-act="logAct">+ Log activity</button>';
    html += homeNutrition();
    html += weekStrip();
    if (!storageOk) html += '<div class="warn small">Your browser is blocking storage here, so progress won\'t be saved after you close this page.</div>';
    return html + verLine() + '</div>';
  }
  function scrHome() {
    if (!lifts()) return scrHomeCardio();
    var p = D.profile, pl = D.plan, t = today(), wdNow = new Date().getDay();
    var wk = weekNum();
    var greet = (function () { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; })();
    var streak = E.streakWeeks(cActs().length ? allDates() : D.log.map(function (l) { return l.d; }), t);
    var html = '<div class="page">' +
      '<div class="between" style="align-items:flex-end"><div><div class="small muted" style="font-weight:700;letter-spacing:1px">' + WD_LONG[wdNow].toUpperCase() + ' · WEEK ' + Math.min(wk, pl.weeks) + ' OF ' + pl.weeks + '</div><h1 class="disp" style="margin-top:2px">' + (D.theme === 'sporty' ? 'Ready to train' : greet) + '</h1></div>' +
      '<div class="row" style="gap:4px">' + (streak ? '<span class="chip nowrap" style="min-height:36px;padding:4px 10px;display:flex;align-items:center;gap:4px;color:var(--accent)" title="Weeks in a row with a workout">' + I.flame + streak + ' wk</span>' : '') + '<button class="icon" aria-label="Settings" data-act="settings">' + I.gear + '</button></div></div>';
    if (wk > pl.weeks) html += '<div class="card"><b>You finished your ' + pl.weeks + '-week plan.</b><span class="muted small">Keep going with it, or make a new plan with fresh goals.</span><div class="grid2"><button class="btn2" data-act="extendPlan">Keep going</button><button class="btn2" data-act="newPlan">New plan</button></div></div>';
    var doneToday = D.log.some(function (l) { return l.d === t; });
    var nextIdx = pl.next % pl.days.length, nd = pl.days[nextIdx];
    var loc = U.todayLoc || p.loc;
    if (D.session) {
      var s = D.session, left = s.items.filter(function (x) { return activeIdx(x) >= 0; }).length;
      html += '<div class="hero"><div class="small" style="font-weight:700;letter-spacing:1px">WORKOUT IN PROGRESS</div><div class="disp" style="font-size:36px;line-height:1">' + esc(s.name) + '</div><div style="font-weight:600">' + left + ' exercise' + (left === 1 ? '' : 's') + ' left</div><button class="btn" data-act="resume">Resume workout</button></div>';
    } else if (doneToday) {
      var last = D.log[D.log.length - 1];
      html += '<div class="hero"><div class="small" style="font-weight:700;letter-spacing:1px">DONE FOR TODAY</div><div class="disp" style="font-size:36px;line-height:1">' + esc(last.name) + '</div><div style="font-weight:600">' + last.sets + ' sets · ' + last.mins + ' min</div><div class="small" style="font-weight:600">Next up: ' + esc(nd.name) + '</div></div>';
    } else {
      var planned = pl.wd.indexOf(wdNow) >= 0;
      var items = dayItems(nextIdx, loc);
      var segs = '<div class="seg" role="group" aria-label="Workout location"><button data-act="todayLoc" data-v="gym" class="' + (loc === 'gym' ? 'on' : '') + '">Gym</button><button data-act="todayLoc" data-v="home" class="' + (loc === 'home' ? 'on' : '') + '">Home</button></div>';
      if (planned) {
        html += '<div class="hero"><div class="between"><div class="small" style="font-weight:700;letter-spacing:1px">TODAY\'S WORKOUT</div>' + segs + '</div><div class="disp" style="font-size:' + (D.theme === 'sporty' ? '44px' : '26px') + ';line-height:1">' + esc(nd.name) + '</div><div class="row" style="gap:14px;font-weight:600;font-size:15px"><span>' + items.length + ' exercises</span><span>~' + estMins(items, loc) + ' min</span><span>' + esc(E.GOALS[p.goal].label) + '</span></div><button class="btn" data-act="preview" data-v="' + nextIdx + '">Start workout ' + I.play + '</button></div>';
      } else {
        var nw = null; for (var k = 1; k <= 7; k++) { var w2 = (wdNow + k) % 7; if (pl.wd.indexOf(w2) >= 0) { nw = w2; break; } }
        html += '<div class="card" style="gap:12px"><span class="label">REST DAY</span><div class="disp" style="font-size:30px;line-height:1.05">Recover and recharge</div><span class="muted">Next workout: <b style="color:var(--text)">' + esc(nd.name) + '</b> on ' + WD_LONG[nw] + '.</span>' + restCardio() + '<div class="between">' + segs + '<button class="btn2" data-act="preview" data-v="' + nextIdx + '">Train anyway</button></div></div>';
      }
    }
    cActs().forEach(function (a) { html += goalCard(a, true); });
    html += homeNutrition();
    html += weekStrip();
    var lastPr = null; for (var j = D.log.length - 1; j >= 0 && !lastPr; j--) if (D.log[j].prs && D.log[j].prs.length) lastPr = D.log[j].prs[0];
    if (lastPr) html += '<div class="card" style="flex-direction:row;align-items:center;gap:12px;padding:12px 16px"><span style="color:var(--accent)">' + I.trophy + '</span><div><div class="small muted">Latest personal best</div><b>' + esc(ex(lastPr.id).n) + ': ' + esc(lastPr.text) + '</b></div></div>';
    if (!storageOk) html += '<div class="warn small">Your browser is blocking storage here, so progress won\'t be saved after you close this page.</div>';
    return html + verLine() + '</div>';
  }
  function restCardio() {
    var p = D.profile, t = today(), ca = cActs()[0];
    var done = D.cardio.filter(function (c) { return c.d === t; });
    var sug = ca ? 'Rest from weights: an easy ' + E.CARDIO[ca].easy[du() === 'km' ? 1 : 0] + '-' + (du() === 'km' ? 'km' : 'mile') + ' ' + E.CARDIO[ca].noun + '?'
      : 'Suggested: ' + (p.goal === 'fatloss' ? '30 to 45 minutes of easy cardio, like a brisk walk or bike ride' : '20 to 30 minutes of easy cardio, like a brisk walk') + '.';
    var wk = E.cardioWeek(D.log, D.cardio, t);
    return '<div style="border-top:1px solid var(--border);padding-top:10px;display:flex;flex-direction:column;gap:8px"><span class="label">REST-DAY CARDIO</span>' +
      (done.length ? '<b>Done today: ' + done.map(function (c) { return esc((c.act === 'other' ? (c.type || 'cardio') : E.CARDIO[c.act].noun).toLowerCase()) + (entryLine(c) ? ' (' + esc(entryLine(c)) + ')' : ''); }).join(', ') + '</b>' : '<span>' + esc(sug) + '</span>') +
      '<div class="between"><span class="small muted">This week: ' + wk + ' of 150 min</span><button class="btn2" data-act="logAct" style="min-height:40px">' + (done.length ? 'Log more' : 'Log activity') + '</button></div></div>';
  }
  function scrWorkouts() {
    var pl = D.plan, p = D.profile;
    var html = '<div class="page"><h1 class="disp">Your plan</h1><div class="card"><b>' + esc(pl.split) + '</b><span class="muted small">Week ' + Math.min(weekNum(), pl.weeks) + ' of ' + pl.weeks + ' · ' + p.days + ' days a week · next up: ' + esc(pl.days[pl.next % pl.days.length].name) + '</span></div>';
    pl.days.forEach(function (d, i) {
      var items = dayItems(i, p.loc);
      html += '<div class="card" style="gap:8px"><div class="between"><b style="font-size:17px">' + esc(d.name) + (i === pl.next % pl.days.length ? ' <span class="tag" style="margin-left:4px">Next</span>' : '') + '</b><button class="btn2" data-act="preview" data-v="' + i + '" style="min-height:40px">Start</button></div>' +
        '<span class="muted small">' + items.map(function (x) { return esc(ex(x.id).n); }).join(' · ') + '</span></div>';
    });
    html += '<h2 class="disp" style="margin-top:8px">History</h2>';
    if (!D.log.length) html += '<div class="card muted">Finished workouts show up here.</div>';
    D.log.slice().reverse().slice(0, 30).forEach(function (l) {
      html += '<div class="card" style="gap:2px"><div class="between"><b>' + esc(l.name) + '</b><span class="small muted">' + esc(E.parse(l.d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + '</span></div><span class="small muted">' + l.sets + ' sets · ' + l.mins + ' min · ' + (l.loc === 'gym' ? 'Gym' : 'Home') + (l.vol ? ' · ' + l.vol.toLocaleString('en-US') + ' ' + units() + ' lifted' : '') + (l.feel ? ' · felt ' + esc(l.feel.toLowerCase()) : '') + '</span></div>';
    });
    return html + '</div>';
  }
  // ---------- nutrition ----------
  var N = NUT;
  function kcalFor(ds) {
    var tg = E.targets(D.profile); if (!tg) return 2000;
    var trained = D.log.some(function (l) { return l.d === ds; }) || D.cardio.some(function (c) { return c.d === ds; });
    var wd = E.parse(ds).getDay();
    return (trained || (lifts() && D.plan.wd.indexOf(wd) >= 0) ? tg.train : tg.rest) + ((D.kcalAdd || {})[ds] || 0);
  }
  function mealsFor(ds) { return N.dayMeals(D.mplan, D.nprof, ds, kcalFor(ds)); }
  function entries(ds) { return D.food[ds] || []; }
  function mealEntry(ds, key) { return entries(ds).filter(function (e) { return (e.t === 'meal' || e.t === 'skip') && e.slot === key; })[0]; }
  function track() { return (D.nprof && D.nprof.track) || 'full'; }
  function addEntry(ds, e) { (D.food[ds] = D.food[ds] || []).push(e); save(); }
  function logMeal(ds, m, factor) {
    var r = N.RC[m.rid], mult = m.mult * factor;
    addEntry(ds, { t: 'meal', slot: m.key, rid: m.rid, name: r.n, f: factor, mult: mult, k: Math.round(r.k * mult), p: Math.round(r.p * mult) });
  }
  function dayLabel(ds) {
    var t = today();
    if (ds === t) return 'Today';
    if (ds === E.addDays(t, -1)) return 'Yesterday';
    if (ds === E.addDays(t, 1)) return 'Tomorrow';
    return E.parse(ds).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: ds.slice(0, 4) === t.slice(0, 4) ? undefined : 'numeric' });
  }
  function servingText(f) { return f === 1 ? '' : ' (' + ({ 0.5: '½', 0.75: '¾', 1.5: '1½' }[f] || f) + ' portion)'; }
  function portionText(mult) { return N.frac(mult) + (mult <= 1 ? ' serving' : ' servings'); }
  function numsText(k, p) { var tr = track(); return tr === 'full' ? k.toLocaleString('en-US') + ' cal · ' + p + ' g protein' : tr === 'protein' ? p + ' g protein' : ''; }
  function leftText(have, want, unit) {
    var d = Math.round(want - have);
    return d >= 0 ? d.toLocaleString('en-US') + unit + ' left' : (-d).toLocaleString('en-US') + unit + ' over target';
  }
  function progressCard(ds, compact) {
    var tr = track(); if (tr === 'off') return '';
    var tg = E.targets(D.profile); if (!tg) return '';
    var tot = N.totals(entries(ds)), kc = kcalFor(ds);
    function row(label, have, want, unit) {
      return '<div><div class="between"><span class="small" style="font-weight:600">' + label + '</span><span class="small muted">' + have.toLocaleString('en-US') + ' of ' + want.toLocaleString('en-US') + unit + ' · ' + leftText(have, want, unit) + '</span></div><div class="bar" style="margin-top:6px"><div style="width:' + Math.min(100, Math.round(have / want * 100)) + '%"></div></div></div>';
    }
    return '<div class="card">' + (compact ? '' : '<span class="label">' + (ds === today() ? 'TODAY' : dayLabel(ds).toUpperCase()) + '</span>') +
      (tr === 'full' ? row('Calories', tot.k, kc, '') : '') + row('Protein', tot.p, tg.protein, ' g') + '</div>';
  }
  function mealCard(ds, m) {
    var e = mealEntry(ds, m.key), r = m.rid ? N.RC[m.rid] : null, canLog = ds <= today();
    if (!r) return '<div class="card"><span class="label">' + esc(m.label.toUpperCase()) + '</span><span class="small">No meal fits all your preferences for this spot. Log what you eat with Add food, or loosen a preference in Nutrition preferences.</span></div>';
    var h = '<div class="card" style="gap:8px"><div class="between"><span class="label">' + esc(m.label.toUpperCase()) + '</span>' + (e ? '<span class="small" style="font-weight:700;color:' + (e.t === 'skip' ? 'var(--muted)' : 'var(--accent)') + '">' + (e.t === 'skip' ? (e.other ? 'Ate something else' : 'Skipped') : 'Logged') + '</span>' : '') + '</div>' +
      '<button data-act="recipe" data-v="' + ds + '|' + m.key + '" style="border:none;background:none;padding:0;text-align:left;color:var(--text)"><b style="font-size:17px">' + esc(r.n) + '</b> <span class="small muted" style="white-space:nowrap">Recipe ›</span></button>' +
      '<span class="small muted">' + portionText(m.mult) + (numsText(m.k, m.p) ? ' · ' + numsText(m.k, m.p) : '') + '</span>';
    if (e && e.t === 'meal') h += '<div class="between"><span class="small">Ate this' + servingText(e.f) + (numsText(e.k, e.p) ? ' · ' + numsText(e.k, e.p) : '') + '</span><button class="link small" data-act="unlog" data-v="' + ds + '|' + m.key + '">Undo</button></div>';
    else if (e) h += '<div class="between"><span class="small muted">' + (e.other ? 'Logged under other food below.' : 'You skipped this meal.') + '</span><button class="link small" data-act="unlog" data-v="' + ds + '|' + m.key + '">Undo</button></div>';
    else if (canLog) {
      var cf = (U.chip && U.chip[ds + m.key]) || 1;
      h += '<div class="row" style="gap:6px" role="group" aria-label="Portion">' + [[0.5, '½'], [0.75, '¾'], [1, '1'], [1.5, '1½']].map(function (c) { return '<button class="chip' + (cf === c[0] ? ' on' : '') + '" data-act="chipF" data-v="' + ds + m.key + '|' + c[0] + '" aria-pressed="' + (cf === c[0]) + '" aria-label="' + c[1] + ' portion" style="flex:1;padding:4px 0;min-height:40px">' + c[1] + '</button>'; }).join('') + '</div>' +
        '<div class="grid3"><button class="btn2" data-act="ate" data-v="' + ds + '|' + m.key + '" style="background:var(--accent);color:var(--onAccent);border-color:var(--accent);font-weight:700">Ate this</button><button class="btn2" data-act="addFood" data-v="' + ds + '|' + m.key + '">Other</button><button class="btn2" data-act="skipMeal" data-v="' + ds + '|' + m.key + '">Skip</button></div>';
    }
    if (!e) h += '<button class="link small" data-act="swapMeal" data-v="' + m.key + '" style="align-self:flex-start;padding:0">' + I.swap + ' Swap this meal in your weekly plan</button>';
    return h + '</div>';
  }
  // A long run, ride or walk (60+ min): offer some extra calories to recover. Nothing changes unless the person taps Add.
  function longNote(ds) {
    var long = D.cardio.filter(function (c) { return c.d === ds && secsOf(c) >= 3600; });
    if (!long.length || !E.targets(D.profile)) return '';
    var burn = long.reduce(function (a, c) { return a + E.burnKcal(c, kgOf(), units()); }, 0);
    var add = Math.min(600, Math.round(burn * 0.4 / 50) * 50);
    if (add < 50) return '';
    var noun = long[0].act === 'other' ? 'session' : E.CARDIO[long[0].act].noun, added = (D.kcalAdd || {})[ds];
    if (added) return '<div class="card" style="gap:8px"><span>Added <b>+' + added + ' calories</b> for your long ' + noun + '.</span><button class="link small" data-act="kUndo" data-v="' + ds + '" style="align-self:flex-start">Undo</button></div>';
    return '<div class="card" style="gap:8px"><span>Long ' + noun + (ds === today() ? ' today' : ' this day') + ': about <b>+' + add + ' calories</b> to recover. You burned about ' + burn + '.</span><button class="btn2" data-act="kAdd" data-v="' + ds + ':' + add + '">Add to ' + (ds === today() ? 'today' : 'this day') + '</button></div>';
  }
  function dayView(ds) {
    var t = today(), meals = mealsFor(ds), tg = E.targets(D.profile);
    var h = '<div class="between"><button class="icon" aria-label="Previous day" data-act="nDay" data-v="-1">' + I.back + '</button>' +
      '<label class="row" style="gap:8px;font-weight:700;font-size:17px;position:relative;min-height:44px;padding:0 8px;cursor:pointer">' + esc(dayLabel(ds)) + '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg><input id="nDateIn" type="date" max="' + t + '" value="' + ds + '" aria-label="Pick a date" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:none"></label>' +
      '<button class="icon" aria-label="Next day" data-act="nDay" data-v="1"' + (ds >= t ? ' disabled style="opacity:.3"' : '') + '>' + I.chev + '</button></div>';
    h += progressCard(ds);
    h += longNote(ds);
    meals.forEach(function (m) { h += mealCard(ds, m); });
    var planned = meals.reduce(function (a, m) { return a + (m.p || 0); }, 0);
    if (tg && track() !== 'off' && planned < tg.protein * 0.9) h += '<div class="warn small">The planned meals give about ' + planned + ' g of protein, short of your ' + tg.protein + ' g target. A protein shake or Greek yogurt closes the gap.</div>';
    var other = entries(ds).map(function (e, i) { return { e: e, i: i }; }).filter(function (x) { return x.e.t === 'food' || x.e.t === 'quick'; });
    h += '<div class="card" style="gap:8px"><span class="label">OTHER FOOD AND DRINKS</span>' +
      (other.length ? other.map(function (x) { return '<div class="between" style="border-top:1px solid var(--border);padding-top:8px"><span><b style="font-size:15px">' + esc(x.e.name) + '</b><span class="small muted" style="display:block">' + (x.e.t === 'food' ? esc(x.e.serv + ' × ' + N.FD[x.e.fid].s[0]) + ' · ' : '') + (numsText(x.e.k, x.e.p) || 'logged') + '</span></span><button class="icon" aria-label="Remove ' + esc(x.e.name) + '" data-act="rmEntry" data-v="' + ds + '|' + x.i + '">' + I.x + '</button></div>'; }).join('') : '<span class="small muted">Snacks, drinks and anything off the plan go here.</span>') +
      (ds <= t ? '<div class="grid2"><button class="btn2" data-act="addFood" data-v="' + ds + '|">+ Add food</button><button class="btn2" data-act="quickAdd" data-v="' + ds + '">Quick add</button></div>' : '') + '</div>';
    h += '<button class="card" data-act="grocery" style="border:none;text-align:left;color:var(--text)"><div class="between"><b>Grocery list</b>' + I.chev + '</div><span class="small muted">Everything for this week\'s meals, by store section</span></button>';
    return h;
  }
  function avgBlock(days) {
    var tg = E.targets(D.profile), logged = days.filter(function (d) { return entries(d).some(function (e) { return e.t !== 'skip'; }); });
    if (!logged.length) return '<span class="small muted">No food logged in this stretch yet.</span>';
    var tk = 0, tp = 0, hit = 0;
    logged.forEach(function (d) { var x = N.totals(entries(d)); tk += x.k; tp += x.p; if (tg && x.p >= tg.protein * 0.95) hit++; });
    var tr = track();
    return '<div class="grid2">' + (tr === 'full' ? '<div><div class="disp" style="font-size:26px">' + Math.round(tk / logged.length).toLocaleString('en-US') + '</div><div class="small muted">average calories</div></div>' : '') +
      '<div><div class="disp" style="font-size:26px">' + Math.round(tp / logged.length) + '<span class="u"> g</span></div><div class="small muted">average protein</div></div></div>' +
      '<span class="small">Protein target hit on ' + hit + ' of ' + logged.length + ' logged day' + (logged.length === 1 ? '' : 's') + '. Averages count only days with food logged.</span>';
  }
  function weekView() {
    var t = today(), ws = E.weekStart(U.nDate), tg = E.targets(D.profile), days = [], tr = track();
    for (var i = 0; i < 7; i++) days.push(E.addDays(ws, i));
    var h = '<div class="between"><button class="icon" aria-label="Previous week" data-act="nWeek" data-v="-7">' + I.back + '</button><b>Week of ' + esc(E.parse(ws).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + '</b><button class="icon" aria-label="Next week" data-act="nWeek" data-v="7"' + (E.addDays(ws, 7) > t ? ' disabled style="opacity:.3"' : '') + '>' + I.chev + '</button></div>';
    h += '<div class="card">' + avgBlock(days.filter(function (d) { return d <= t; })) + '</div><div class="card" style="gap:4px">';
    days.forEach(function (d) {
      var x = N.totals(entries(d)), want = tr === 'full' ? kcalFor(d) : tg ? tg.protein : 1, have = tr === 'full' ? x.k : x.p;
      h += '<button data-act="openDay" data-v="' + d + '" style="border:none;background:none;color:var(--text);padding:6px 0;text-align:left;display:flex;align-items:center;gap:10px;min-height:44px"' + (d > t ? ' disabled' : '') + '><span style="width:40px;font-weight:700;font-size:14px">' + WD[E.parse(d).getDay()] + '</span><span class="bar" style="flex:1"><span style="display:block;height:8px;border-radius:4px;background:var(--accent);width:' + Math.min(100, Math.round(have / want * 100)) + '%"></span></span><span class="small muted" style="width:96px;text-align:right">' + (have ? have.toLocaleString('en-US') + (tr === 'full' ? ' cal' : ' g') : d > t ? '' : '–') + '</span></button>';
    });
    return h + '<span class="small muted">' + (tr === 'full' ? 'Calories' : 'Protein') + ' each day against your target. Tap a day to see what you ate.</span></div>';
  }
  function monthView() {
    var t = today(), mo = U.nMonth || t.slice(0, 7), p = mo.split('-'), first = mo + '-01';
    var dim = new Date(+p[0], +p[1], 0).getDate(), lead = (E.parse(first).getDay() + 6) % 7, tg = E.targets(D.profile);
    var days = []; for (var i = 1; i <= dim; i++) days.push(mo + '-' + String(i).padStart(2, '0'));
    var prev = new Date(+p[0], +p[1] - 2, 1), next = new Date(+p[0], +p[1], 1);
    var pm = prev.getFullYear() + '-' + String(prev.getMonth() + 1).padStart(2, '0'), nm = next.getFullYear() + '-' + String(next.getMonth() + 1).padStart(2, '0');
    var h = '<div class="between"><button class="icon" aria-label="Previous month" data-act="nMonth" data-v="' + pm + '">' + I.back + '</button><b>' + esc(E.parse(first).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })) + '</b><button class="icon" aria-label="Next month" data-act="nMonth" data-v="' + nm + '"' + (nm > t.slice(0, 7) ? ' disabled style="opacity:.3"' : '') + '>' + I.chev + '</button></div>';
    h += '<div class="card">' + avgBlock(days.filter(function (d) { return d <= t; })) + '</div>';
    h += '<div class="card"><div class="week" style="gap:4px">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (x) { return '<div class="d">' + x + '</div>'; }).join('');
    for (var j = 0; j < lead; j++) h += '<div></div>';
    days.forEach(function (d) {
      var x = N.totals(entries(d)), any = entries(d).some(function (e) { return e.t !== 'skip'; }), hit = any && tg && x.p >= tg.protein * 0.95;
      h += '<button data-act="openDay" data-v="' + d + '"' + (d > t ? ' disabled' : '') + ' aria-label="' + esc(d) + (any ? ', logged' : '') + (hit ? ', protein target hit' : '') + '" style="border:none;border-radius:10px;min-height:44px;background:' + (hit ? 'var(--accent)' : any ? 'var(--plan)' : 'transparent') + ';color:' + (hit ? 'var(--onAccent)' : d > t ? 'var(--muted)' : 'var(--text)') + ';font-weight:' + (d === t ? '800' : '600') + ';' + (d === t ? 'outline:2px solid var(--accent);' : '') + '">' + (+d.slice(8)) + '</button>';
    });
    return h + '</div><span class="small muted">Filled days have food logged. Highlighted days hit the protein target.</span></div>';
  }
  function scrNutrition() {
    var p = D.profile, tg = E.targets(p);
    var html = '<div class="page">';
    if (!D.nprof) {
      html += '<h1 class="disp">Nutrition</h1><div class="hero"><div class="small" style="font-weight:700;letter-spacing:1px">MEAL PLAN</div><div class="disp" style="font-size:' + (D.theme === 'sporty' ? '34px' : '24px') + ';line-height:1.05">Set up your meal plan</div><span style="font-weight:600">6 quick questions. You get a weekly plan sized to your targets, a grocery list and one-tap logging.</span><button class="btn" data-act="nSetup">Get started</button></div>';
      if (tg) html += '<div class="card"><span class="label">DAILY TARGETS</span><div class="grid2"><div><div class="disp" style="font-size:30px;line-height:1">' + tg.train.toLocaleString('en-US') + '</div><div class="small muted">calories on training days</div></div><div><div class="disp" style="font-size:30px;line-height:1">' + tg.protein + '<span class="u"> g</span></div><div class="small muted">protein</div></div></div></div>';
      return html + '</div>';
    }
    var v = U.nView || 'day';
    html += '<h1 class="disp">Nutrition</h1><div class="seg" role="group" aria-label="View" style="align-self:flex-start"><button data-act="nView" data-v="day" class="' + (v === 'day' ? 'on' : '') + '">Day</button><button data-act="nView" data-v="week" class="' + (v === 'week' ? 'on' : '') + '">Week</button><button data-act="nView" data-v="month" class="' + (v === 'month' ? 'on' : '') + '">Month</button></div>';
    html += v === 'week' ? weekView() : v === 'month' ? monthView() : dayView(U.nDate);
    if (tg) html += '<details class="card" style="padding:12px 16px"><summary>Your targets and how they\'re set</summary><span class="small" style="line-height:1.5;display:block;margin-top:6px">' + tg.train.toLocaleString('en-US') + ' calories on training days, ' + tg.rest.toLocaleString('en-US') + ' on rest days, and ' + tg.protein + ' g protein every day. Estimated from your age, height, weight, sex, daily activity and ' + (lifts() ? p.days + ' training days a week' : 'your activity goals') + (lifts() && cActs().length ? ' plus your activity goals' : '') + ', then adjusted for your goal (' + esc(E.GOALS[p.goal].label.toLowerCase()) + '). Targets never go below a safe minimum. Meal portions are scaled to these numbers.</span></details>';
    html += '<div class="grid2"><button class="btn2" data-act="nSetup">Meal preferences</button><button class="btn2" data-act="askNewMeals">New meal plan</button></div>' +
      '<p class="small muted" style="margin:0">Calories and protein are estimates. General guidance only, not medical advice.' + (D.nprof.diet === 'halal' || D.nprof.diet === 'kosher' ? ' Choose ' + D.nprof.diet + '-certified meat and products.' : '') + '</p></div>';
    return html;
  }
  function homeNutrition() {
    if (D.hideNutri) return '';
    var t = today(), tg = E.targets(D.profile), txt;
    if (!D.nprof) txt = 'Meal plan not set up yet';
    else {
      var tr = track(), tot = N.totals(entries(t));
      txt = tr === 'full' && tg ? 'Today\'s food: ' + tot.k.toLocaleString('en-US') + ' of ' + kcalFor(t).toLocaleString('en-US') + ' cal' : tr === 'protein' && tg ? 'Today\'s protein: ' + tot.p + ' of ' + tg.protein + ' g' : 'Today\'s meal plan';
    }
    return '<button data-act="tab" data-v="nutrition" class="between" style="border:none;background:var(--surface);border-radius:14px;padding:0 16px;min-height:52px;color:var(--text);width:100%;text-align:left"><span class="row" style="gap:10px;font-weight:600;font-size:15px"><span style="color:var(--accent)">' + I.fork + '</span>' + txt + '</span><span class="small muted row" style="gap:2px">Open' + I.chev + '</span></button>';
  }
  function scrGrocery() {
    var t = today(), ws = E.weekStart(t);
    if (!D.groc || D.groc.week !== ws) D.groc = { week: ws, checked: {} };
    var list = N.grocery(D.mplan, D.nprof, ws, kcalFor), u = units();
    var h = header('Grocery list', 'closeGrocery') + '<div class="page" style="padding-top:8px"><div class="between"><span class="muted">Week of ' + esc(E.parse(ws).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + ' · tap items as you shop</span></div><button class="btn2" data-act="copyGroc">Copy list</button>';
    var pantry = [];
    list.forEach(function (sec) {
      var items = sec.items.filter(function (i) { if (i.pan) { pantry.push(i); return false; } return true; });
      if (!items.length) return;
      h += '<div class="card" style="gap:6px"><span class="label">' + esc(sec.name.toUpperCase()) + '</span>' + items.map(function (i) {
        var on = !!D.groc.checked[i.id];
        return '<button class="set' + (on ? ' done' : '') + '" data-act="grocCheck" data-v="' + i.id + '" aria-pressed="' + on + '" style="text-align:left;width:100%;min-height:48px"><span style="flex:1;' + (on ? 'text-decoration:line-through;opacity:.6' : '') + '"><b style="font-size:15px">' + esc(grocName(i.id)) + '</b><span class="small muted" style="display:block">' + esc(N.amount(i.id, i.g, u, true)) + '</span></span><span class="dot">' + (on ? I.check : '') + '</span></button>';
      }).join('') + '</div>';
    });
    if (pantry.length) h += '<div class="card"><span class="label">CHECK YOUR PANTRY</span><span class="small">' + pantry.map(function (i) { return esc(grocName(i.id)); }).join(', ') + '</span></div>';
    return h + '<p class="small muted" style="margin:0">Amounts cover this week\'s planned meals at your portion sizes, rounded up to what stores sell.</p></div>';
  }
  function grocName(id) { return N.FD[id].n.replace(/, (cooked|cooked or canned|canned in water|fresh or frozen|shelled|plain nonfat|firm|2%|part-skim|grated|unsweetened|dry)$/i, ''); }
  function grocText() {
    var list = N.grocery(D.mplan, D.nprof, E.weekStart(today()), kcalFor), u = units(), out = ['Grocery list, week of ' + E.weekStart(today())];
    list.forEach(function (sec) { out.push('', sec.name.toUpperCase()); sec.items.forEach(function (i) { out.push('- ' + grocName(i.id) + (i.pan ? ' (check pantry)' : ': ' + N.amount(i.id, i.g, u, true))); }); });
    return out.join('\n');
  }
  // nutrition setup
  var NSTEPS = 6;
  function newNDraft() { var p = D.nprof || {}; return { diet: p.diet || '', allergies: (p.allergies || []).slice(), avoid: (p.avoid || []).join(', '), meals: p.meals || 0, snack: p.snack === undefined ? null : p.snack, cook: p.cook || '', budget: p.budget || '', track: p.track || '' }; }
  function nReady(d, s) { return s === 0 ? !!d.diet : s === 1 ? true : s === 2 ? !!d.meals && d.snack !== null : s === 3 ? !!d.cook : s === 4 ? !!d.budget : !!d.track; }
  function scrNSetup() {
    var d = U.ndraft, s = U.nstep, body = '';
    var dots = ''; for (var i = 0; i < NSTEPS; i++) dots += '<i class="' + (i === s ? 'on' : '') + '"></i>';
    var top = '<div class="top"><button class="icon" aria-label="' + (s ? 'Back' : 'Cancel') + '" data-act="nsBack">' + (s ? I.back : I.x) + '</button><div class="dots" aria-label="Step ' + (s + 1) + ' of ' + NSTEPS + '">' + dots + '</div><button class="link small" data-act="nsExit" style="min-width:44px">Not now</button></div>';
    if (s === 0) body = '<h1 class="disp">How do you eat?</h1>' + choiceList(N.DIETS.map(function (x) { return [x[0], x[1], { any: 'No restrictions', vegetarian: 'No meat or fish', vegan: 'No animal products', pescatarian: 'Fish but no meat', halal: 'No pork', kosher: 'No pork or shellfish, no meat with dairy' }[x[0]]]; }), d.diet, 'nsDiet');
    if (s === 1) body = '<h1 class="disp">Allergies or foods to avoid</h1><p class="muted" style="margin:0">Meals with these are left out completely. Skip if none.</p><div class="chips">' + N.ALLERGENS.map(function (a) { var on = d.allergies.indexOf(a[0]) >= 0; return '<button class="chip' + (on ? ' on' : '') + '" data-act="nsAll" data-v="' + a[0] + '" aria-pressed="' + on + '">' + a[1] + '</button>'; }).join('') + '</div>' +
      '<div class="field"><label for="nsAvoid">Foods you don\'t like (optional)</label><input id="nsAvoid" data-nf="avoid" type="text" placeholder="For example: mushrooms, tuna" value="' + esc(d.avoid) + '"></div>';
    if (s === 2) body = '<h1 class="disp">Meals per day</h1><div class="grid3">' + [2, 3, 4].map(function (n) { return '<button class="choice' + (d.meals === n ? ' on' : '') + '" data-act="nsMeals" data-v="' + n + '" aria-pressed="' + (d.meals === n) + '" style="align-items:center"><b style="font-size:26px">' + n + '</b><span>meals</span></button>'; }).join('') + '</div>' +
      '<b style="font-size:17px;margin-top:6px">Snacks?</b><div class="grid2">' + [[true, 'Yes, one a day'], [false, 'No snacks']].map(function (o) { return '<button class="choice' + (d.snack === o[0] ? ' on' : '') + '" data-act="nsSnack" data-v="' + (o[0] ? 1 : 0) + '" aria-pressed="' + (d.snack === o[0]) + '"><b>' + o[1] + '</b></button>'; }).join('') + '</div>';
    if (s === 3) body = '<h1 class="disp">How much do you like to cook?</h1>' + choiceList([['love', 'I love to cook', 'Recipes up to 30 to 40 minutes'], ['simple', 'Simple meals', 'Mostly 15 minutes or less'], ['grab', 'Grab-and-go', 'Little or no cooking']], d.cook, 'nsCook');
    if (s === 4) body = '<h1 class="disp">Food budget</h1>' + choiceList([['cheap', 'Keep it cheap', 'Chicken, eggs, beans, rice and oats'], ['middle', 'Middle', 'Some pricier picks like shrimp'], ['any', 'Doesn\'t matter', 'Salmon, steak and the rest']], d.budget, 'nsBudget');
    if (s === 5) body = '<h1 class="disp">How do you want to track?</h1>' + choiceList([['full', 'Full tracking', 'Calories and protein'], ['protein', 'Protein only', 'Just make sure you get enough protein'], ['off', 'No tracking', 'Just follow the meal plan, no numbers']], d.track, 'nsTrack');
    return top + '<div class="page" style="padding-top:8px">' + body + '</div><div style="padding:8px 16px calc(16px + env(safe-area-inset-bottom))"><button class="btn" data-act="nsNext" id="nsNext"' + (nReady(d, s) ? '' : ' disabled') + '>' + (s === NSTEPS - 1 ? 'Build my meal plan' : 'Continue') + '</button></div>';
  }
  function scrProgress() {
    var t = today(), pl = D.plan;
    var html = '<div class="page"><h1 class="disp">Progress</h1>';
    if (lifts()) {
    var since = D.log.filter(function (l) { return l.d >= pl.start; }).length;
    var wk = Math.min(weekNum(), pl.weeks);
    html += '<div class="card"><div class="between"><span class="label">PLAN</span><span class="small muted">Week ' + wk + ' of ' + pl.weeks + '</span></div><div class="bar"><div style="width:' + Math.min(100, Math.round(wk / pl.weeks * 100)) + '%"></div></div><span class="small">' + since + ' workout' + (since === 1 ? '' : 's') + ' done on this plan</span></div>';
    }
    var cw = E.cardioWeek(D.log, D.cardio, t);
    html += '<div class="card"><div class="between"><span class="label">CARDIO THIS WEEK</span><span class="small muted">' + cw + ' of 150 min</span></div><div class="bar"><div style="width:' + Math.min(100, Math.round(cw / 150 * 100)) + '%"></div></div><span class="small muted">Health guidelines recommend at least 150 minutes of moderate activity a week. ' + (lifts() ? 'Cardio finishers count automatically; log runs, rides, walks and other cardio yourself.' : 'Logged runs, rides and walks with a time count here.') + '</span><button class="btn2" data-act="logAct">Log activity</button></div>';
    // last 4 weeks: one row per week, labeled, with a key
    var ws = E.addDays(E.weekStart(t), -21);
    var rowNames = ['3 weeks ago', '2 weeks ago', 'Last week', 'This week'];
    var grid = '<div class="cal4" role="table" aria-label="Your last 4 weeks"><span></span>' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (x) { return '<span class="cal4h">' + x + '</span>'; }).join('');
    var wkWorkouts = 0, wkCardio = 0;
    for (var r = 0; r < 4; r++) {
      grid += '<span class="cal4r">' + rowNames[r] + '</span>';
      for (var c = 0; c < 7; c++) {
        var d = E.addDays(ws, r * 7 + c);
        var lifted = D.log.some(function (l) { return l.d === d; });
        var cday = D.cardio.filter(function (x) { return x.d === d; }), cmin = cday.reduce(function (a, x) { return a + x.min; }, 0);
        var cls = lifted ? 'lift' : cday.length ? 'cardio' : d > t ? 'fut' : '';
        if (r === 3 && d <= t) { if (lifted) wkWorkouts++; wkCardio += cmin; }
        var ctx = cday.length ? (cmin ? cmin + ' min cardio' : 'cardio') : '';
        var what = lifted ? 'workout' + (ctx ? ' and ' + ctx : '') : ctx ? ctx : d > t ? 'coming up' : 'no activity';
        grid += '<span class="cal4c ' + cls + (d === t ? ' today' : '') + '" role="cell" aria-label="' + esc(E.parse(d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })) + ': ' + what + (d === t ? ' (today)' : '') + '" title="' + esc(d + ': ' + what) + '">' + (lifted ? I.check : '') + '</span>';
      }
    }
    grid += '</div>';
    var streak = E.streakWeeks(lifts() && !cActs().length ? D.log.map(function (l) { return l.d; }) : allDates(), t);
    html += '<div class="card"><div class="between"><span class="label">LAST 4 WEEKS</span><span class="small muted">' + (streak ? streak + ' week' + (streak === 1 ? '' : 's') + ' in a row' + (lifts() ? ' with a workout' : ' with activity') : 'No streak yet') + '</span></div>' + grid +
      '<div class="row small" style="flex-wrap:wrap;gap:6px 14px">' + (lifts() || D.log.length ? '<span class="row" style="gap:6px"><span class="cal4c lift key">' + I.check + '</span>Workout</span>' : '') + '<span class="row" style="gap:6px"><span class="cal4c cardio key"></span>' + (lifts() || D.log.length ? 'Cardio only' : 'Activity') + '</span><span class="row" style="gap:6px"><span class="cal4c today key"></span>Today</span></div>' +
      '<span class="small">This week so far: ' + (lifts() ? '<b>' + wkWorkouts + ' workout' + (wkWorkouts === 1 ? '' : 's') + '</b> and ' : '') + '<b>' + wkCardio + ' min</b> of logged cardio.</span><button class="btn2" data-act="history">See past months</button></div>';
    // running, biking, walking
    var shown = cActs().slice();
    ['run', 'bike', 'walk'].forEach(function (a) { if (shown.indexOf(a) < 0 && entriesOf(a).length) shown.push(a); });
    shown.forEach(function (a) { html += cardioSection(a); });
    // personal bests
    var ids = Object.keys(D.hist).filter(function (k) { return ex(k) && D.hist[k].length; });
    if (!lifts() && !ids.length) {} else if (!ids.length) html += '<div class="card"><span class="label">PERSONAL BESTS</span><span class="muted">Finish your first workout to see your bests and strength charts here.</span></div>';
    else {
      var pbs = ids.map(function (id) { var e = ex(id), b = E.bestEver(e, D.hist); var when = ''; D.hist[id].forEach(function (s) { if (E.score(e, E.best(e, s.sets)) >= E.score(e, b) - 0.01 && !when) when = s.d; }); return { id: id, b: b, when: when }; })
        .sort(function (a, b) { return a.when < b.when ? 1 : -1; }).slice(0, 8);
      html += '<div class="card"><span class="label">PERSONAL BESTS</span>' + pbs.map(function (x) { return '<div class="between" style="border-top:1px solid var(--border);padding-top:8px"><span>' + esc(ex(x.id).n) + '</span><b>' + esc(setText(ex(x.id), x.b)) + '</b></div>'; }).join('') + '</div>';
      if (!U.progEx || !D.hist[U.progEx]) U.progEx = ids[0];
      var e = ex(U.progEx), h = D.hist[U.progEx].slice(-10);
      var max = Math.max.apply(null, h.map(function (s) { return E.score(e, E.best(e, s.sets)); }));
      html += '<div class="card"><span class="label">STRENGTH OVER TIME</span><div class="field"><label class="sr" for="progEx">Exercise</label><select id="progEx">' + ids.map(function (id) { return '<option value="' + id + '"' + (id === U.progEx ? ' selected' : '') + '>' + esc(ex(id).n) + '</option>'; }).join('') + '</select></div>' +
        '<div class="bars">' + h.map(function (s) { var b = E.best(e, s.sets); return '<div style="height:' + Math.max(6, Math.round(E.score(e, b) / max * 100)) + '%" title="' + esc(s.d + ': ' + setText(e, b)) + '"></div>'; }).join('') + '</div>' +
        '<span class="small muted">Best set each session' + (e.s > 0 ? ', ranked by weight and reps together' : '') + '. Latest: ' + esc(setText(e, E.best(e, h[h.length - 1].sets))) + '</span></div>';
    }
    if (D.showBW) {
      var bw = D.bw.slice(-12);
      html += '<div class="card"><div class="between"><span class="label">BODY WEIGHT</span><button class="link small" data-act="hideBW">Hide</button></div>' +
        '<div class="row"><div class="field" style="flex:1"><label class="sr" for="bwIn">Today\'s weight</label><input id="bwIn" type="number" inputmode="decimal" placeholder="Today\'s weight (' + units() + ')"></div><button class="btn2" data-act="saveBW" style="min-height:48px">Save</button></div>';
      if (bw.length) {
        var mx = Math.max.apply(null, bw.map(function (x) { return x.w; })), mn = Math.min.apply(null, bw.map(function (x) { return x.w; }));
        var avg = D.bw.slice(-7).reduce(function (a, x) { return a + x.w; }, 0) / Math.min(7, D.bw.length);
        html += '<div class="bars" style="height:70px">' + bw.map(function (x) { return '<div style="height:' + (mx === mn ? 60 : Math.round(30 + (x.w - mn) / (mx - mn) * 70)) + '%;opacity:.75" title="' + esc(x.d + ': ' + x.w) + '"></div>'; }).join('') + '</div><span class="small muted">Average of your last ' + Math.min(7, D.bw.length) + ' entries: ' + E.fmtW(Math.round(avg * 10) / 10) + ' ' + units() + '. Daily ups and downs are normal; the trend is what counts.</span>';
      }
      html += '</div>';
    }
    return html + '</div>';
  }
  function cardioSection(a) {
    var list = entriesOf(a).slice().sort(function (x, y) { return x.d < y.d ? 1 : x.d > y.d ? -1 : 0; }), g = D.goals[a], t = today(), lbl = E.CARDIO[a].label;
    var h = '<div class="card" style="gap:10px"><div class="between"><span class="label">' + esc(lbl.toUpperCase()) + '</span><button class="link small" data-act="logAct" data-v="' + a + '">Log ' + E.CARDIO[a].noun + '</button></div>';
    if (!list.length) return h + '<span class="muted small">No ' + nounPl(a, 2) + ' logged yet. Your goal history, totals and bests show up here.</span></div>';
    var hasDist = list.some(function (c) { return c.dist; });
    var m = g ? g.m : hasDist ? 'dist' : 'time', per = g ? g.per : 'week', n = per === 'month' ? 6 : 8;
    var hist = E.goalHistory({ m: m, per: per, target: g ? g.target : 0 }, a, D.cardio, t, n);
    var top = Math.max.apply(null, hist.map(function (x) { return x.v; }).concat([g ? g.target : 0, 0.0001]));
    var u = g ? goalUnit(a, g) : m === 'dist' ? du() : 'min';
    h += '<span class="small" style="font-weight:700">' + (g ? 'Goal: ' + esc(goalText(a, g)) + ' · hit ' + hist.filter(function (x) { return x.hit; }).length + ' of last ' + n + ' ' + per + 's' : 'Last ' + n + ' weeks (' + (m === 'dist' ? 'distance' : 'minutes') + ')') + '</span>';
    h += '<div class="bars" style="height:100px;position:relative">' + hist.map(function (x, i) {
      var lab = per === 'month' ? E.parse(x.start).toLocaleDateString('en-US', { month: 'short' }) : 'Week of ' + shortDate(x.start);
      return '<div style="height:' + Math.max(3, Math.round(x.v / top * 100)) + '%;' + (g && !x.hit ? 'opacity:.45' : '') + (i === n - 1 ? ';outline:2px solid var(--text);outline-offset:1px' : '') + '" title="' + esc(lab + ': ' + fmtGoalVal({ m: m }, x.v) + ' ' + u) + '"></div>';
    }).join('') + (g ? '<i style="position:absolute;left:0;right:0;bottom:' + Math.round(g.target / top * 100) + '%;border-top:2px dashed var(--text);opacity:.6" aria-hidden="true"></i>' : '') + '</div>';
    h += '<span class="small muted">' + (per === 'month' ? 'Each bar is a month' : 'Each bar is a week') + ', newest on the right' + (g ? '. Dashed line: your goal. Faded bars missed it.' : '.') + '</span>';
    // totals
    var mo = t.slice(0, 7), mList = list.filter(function (c) { return c.d.slice(0, 7) === mo; });
    function tot(arr) { var dist = arr.reduce(function (x, c) { return x + (c.dist || 0); }, 0), sc = arr.reduce(function (x, c) { return x + secsOf(c); }, 0); return '<b>' + arr.length + ' ' + nounPl(a, arr.length) + '</b>' + (dist ? '<br>' + fmtD(dist) + ' ' + du() : '') + (sc ? '<br>' + fmtDur(sc) : ''); }
    h += '<div class="grid2"><div><span class="small muted">This month</span><div class="small" style="margin-top:2px">' + tot(mList) + '</div></div><div><span class="small muted">All time</span><div class="small" style="margin-top:2px">' + tot(list) + '</div></div></div>';
    // personal bests
    var pb = [];
    var longest = list.slice().sort(function (x, y) { return hasDist ? (y.dist || 0) - (x.dist || 0) : secsOf(y) - secsOf(x); })[0];
    if (longest && (hasDist ? longest.dist : secsOf(longest))) pb.push(['Longest ' + E.CARDIO[a].noun, (hasDist ? fmtD(longest.dist) + ' ' + du() : fmtDur(secsOf(longest))) + ' · ' + shortDate(longest.d)]);
    var timed = list.filter(function (c) { return c.dist && secsOf(c); });
    if (timed.length) { var fast = timed.slice().sort(function (x, y) { return secsOf(x) / x.dist - secsOf(y) / y.dist; })[0]; pb.push([a === 'bike' ? 'Fastest speed' : 'Fastest pace', paceText(a, fast.dist, secsOf(fast)) + ' · ' + shortDate(fast.d)]); }
    var wks = {}; list.forEach(function (c) { var w = E.weekStart(c.d); wks[w] = (wks[w] || 0) + E.entryVal(c, m); });
    var bw = Object.keys(wks).sort(function (x, y) { return wks[y] - wks[x]; })[0];
    if (bw && wks[bw]) pb.push(['Best week', fmtGoalVal({ m: m }, wks[bw]) + ' ' + (m === 'count' ? nounPl(a, wks[bw]) : m === 'dist' ? du() : 'min') + ' · week of ' + shortDate(bw)]);
    if (pb.length) h += '<span class="label" style="margin-top:4px">PERSONAL BESTS</span>' + pb.map(function (x) { return '<div class="between" style="border-top:1px solid var(--border);padding-top:6px"><span class="small">' + esc(x[0]) + '</span><b class="small" style="text-align:right">' + esc(x[1]) + '</b></div>'; }).join('');
    // recent
    h += '<span class="label" style="margin-top:4px">RECENT</span>' + list.slice(0, 10).map(function (c) {
      return '<button class="between" data-act="editAct" data-v="' + esc(c.id) + '" style="border:none;border-top:1px solid var(--border);background:none;padding:8px 0 0;min-height:40px;text-align:left;color:var(--text)" aria-label="Edit ' + esc(E.CARDIO[a].noun) + ' on ' + esc(shortDate(c.d)) + '"><span class="small">' + esc(shortDate(c.d)) + (c.feel ? ' · ' + esc(c.feel) : '') + '</span><span class="small" style="font-weight:700;text-align:right">' + esc(entryLine(c) || 'logged') + '</span></button>';
    }).join('') + '<span class="small muted">Tap one to edit or delete it.</span>';
    return h + '</div>';
  }
  function cardioOn(d) {
    return D.cardio.filter(function (x) { return x.d === d; }).reduce(function (a, x) { return a + x.min; }, 0) +
      D.log.filter(function (l) { return l.d === d; }).reduce(function (a, l) { return a + (l.cardioMin || 0); }, 0);
  }
  function scrHistory() {
    var t = today(), mo = U.hMonth || t.slice(0, 7), p = mo.split('-'), first = mo + '-01';
    var dim = new Date(+p[0], +p[1], 0).getDate(), lead = (E.parse(first).getDay() + 6) % 7;
    var prev = new Date(+p[0], +p[1] - 2, 1), next = new Date(+p[0], +p[1], 1);
    var pm = prev.getFullYear() + '-' + String(prev.getMonth() + 1).padStart(2, '0'), nm = next.getFullYear() + '-' + String(next.getMonth() + 1).padStart(2, '0');
    var days = []; for (var i = 1; i <= dim; i++) days.push(mo + '-' + String(i).padStart(2, '0'));
    var past = days.filter(function (d) { return d <= t; });
    var logs = D.log.filter(function (l) { return l.d.slice(0, 7) === mo; });
    var workoutDays = {}; logs.forEach(function (l) { workoutDays[l.d] = 1; });
    var planned = lifts() ? past.filter(function (d) { return d >= D.plan.start && D.plan.wd.indexOf(E.parse(d).getDay()) >= 0; }).length : 0;
    var cardioMin = past.reduce(function (a, d) { return a + cardioOn(d); }, 0);
    var sets = logs.reduce(function (a, l) { return a + l.sets; }, 0), vol = logs.reduce(function (a, l) { return a + (l.vol || 0); }, 0);
    var prs = []; logs.forEach(function (l) { (l.prs || []).forEach(function (x) { prs.push(x); }); });
    // weeks that start in this month and have begun
    var wk150 = 0, wkN = 0;
    days.forEach(function (d) { if (E.parse(d).getDay() === 1 && d <= t) { wkN++; var m = 0; for (var k = 0; k < 7; k++) m += cardioOn(E.addDays(d, k)); if (m >= 150) wk150++; } });
    var h = header('History', 'closeHistory') + '<div class="page" style="padding-top:8px">' +
      '<div class="between"><button class="icon" aria-label="Previous month" data-act="hMonth" data-v="' + pm + '">' + I.back + '</button><b style="font-size:18px">' + esc(E.parse(first).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })) + '</b><button class="icon" aria-label="Next month" data-act="hMonth" data-v="' + nm + '"' + (nm > t.slice(0, 7) ? ' disabled style="opacity:.3"' : '') + '>' + I.chev + '</button></div>';
    // calendar
    h += '<div class="card"><div class="calm" role="grid" aria-label="Workouts and cardio by day">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (x) { return '<span class="cal4h">' + x + '</span>'; }).join('');
    for (var j = 0; j < lead; j++) h += '<span></span>';
    days.forEach(function (d) {
      var lifted = !!workoutDays[d], cm = cardioOn(d), any = cm || D.cardio.some(function (c) { return c.d === d; }), cls = lifted ? 'lift' : any ? 'cardio' : d > t ? 'fut' : '';
      var ctx = any ? (cm ? cm + ' min cardio' : 'cardio') : '';
      var what = lifted ? 'workout' + (ctx ? ' and ' + ctx : '') : ctx ? ctx : d > t ? 'coming up' : 'no activity';
      h += '<button class="cal4c ' + cls + (d === t ? ' today' : '') + (U.hDay === d ? ' sel' : '') + '" data-act="hDay" data-v="' + d + '"' + (d > t ? ' disabled' : '') + ' aria-label="' + esc(E.parse(d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })) + ': ' + what + '">' + (+d.slice(8)) + '</button>';
    });
    var lg = lifts() || D.log.length;
    h += '</div><div class="row small" style="flex-wrap:wrap;gap:6px 14px">' + (lg ? '<span class="row" style="gap:6px"><span class="cal4c lift key"></span>Workout</span>' : '') + '<span class="row" style="gap:6px"><span class="cal4c cardio key"></span>' + (lg ? 'Cardio only' : 'Activity') + '</span><span class="row" style="gap:6px"><span class="cal4c today key"></span>Today</span></div><span class="small muted">Tap a day to see what you did.</span></div>';
    // the selected day
    if (U.hDay && U.hDay.slice(0, 7) === mo) h += dayDetail(U.hDay);
    // month summary
    h += '<div class="card"><span class="label">' + esc(E.parse(first).toLocaleDateString('en-US', { month: 'long' }).toUpperCase()) + ' SUMMARY</span><div class="grid2">' +
      (lifts() || logs.length ? '<div><div class="disp" style="font-size:28px;line-height:1">' + Object.keys(workoutDays).length + '</div><div class="small muted">workout days' + (planned ? ' of ' + planned + ' planned' : '') + '</div></div>' : '') +
      '<div><div class="disp" style="font-size:28px;line-height:1">' + cardioMin + '</div><div class="small muted">min of cardio</div></div>' +
      (lifts() || logs.length ? '<div><div class="disp" style="font-size:28px;line-height:1">' + sets + '</div><div class="small muted">sets</div></div>' +
      '<div><div class="disp" style="font-size:28px;line-height:1">' + vol.toLocaleString('en-US') + '</div><div class="small muted">' + units() + ' lifted</div></div>' : '') +
      ['run', 'bike', 'walk'].map(function (a) { var ms = D.cardio.filter(function (c) { return c.act === a && c.d.slice(0, 7) === mo; }); if (!ms.length) return ''; var dist = ms.reduce(function (x, c) { return x + (c.dist || 0); }, 0); return '<div><div class="disp" style="font-size:28px;line-height:1">' + (dist ? fmtD(dist) : ms.length) + '</div><div class="small muted">' + (dist ? du() + ' ' : '') + esc(E.CARDIO[a].label.toLowerCase()) + (dist ? ' (' + ms.length + ' ' + nounPl(a, ms.length) + ')' : ' sessions') + '</div></div>'; }).join('') + '</div>' +
      (wkN ? '<span class="small">Cardio goal of 150 min hit in ' + wk150 + ' of ' + wkN + ' week' + (wkN === 1 ? '' : 's') + ' starting this month.</span>' : '') + '</div>';
    if (lifts() || prs.length) h += '<div class="card"><span class="label">PERSONAL BESTS THIS MONTH</span>' + (prs.length ? prs.map(function (x) { return '<div class="row" style="border-top:1px solid var(--border);padding-top:8px"><span style="color:var(--accent)">' + I.trophy + '</span><span>' + esc(ex(x.id) ? ex(x.id).n : 'Exercise') + ': <b>' + esc(x.text) + '</b></span></div>'; }).join('') : '<span class="small muted">None this month.</span>') + '</div>';
    return h + '</div>';
  }
  function dayDetail(d) {
    var logs = D.log.filter(function (l) { return l.d === d; });
    var exs = Object.keys(D.hist).filter(function (id) { return ex(id) && D.hist[id].some(function (x) { return x.d === d; }); });
    var cardio = D.cardio.filter(function (x) { return x.d === d; });
    var h = '<div class="card" style="gap:8px;border:2px solid var(--accent)"><span class="label">' + esc(E.parse(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()) + '</span>';
    if (!logs.length && !cardio.length) return h + '<span class="small muted">Nothing logged this day.</span></div>';
    logs.forEach(function (l) { h += '<b style="font-size:17px">' + esc(l.name) + '</b><span class="small muted">' + l.sets + ' sets · ' + l.mins + ' min · ' + (l.loc === 'gym' ? 'Gym' : 'Home') + (l.vol ? ' · ' + l.vol.toLocaleString('en-US') + ' ' + units() + ' lifted' : '') + (l.feel ? ' · felt ' + esc(l.feel.toLowerCase()) : '') + (l.cardioMin ? ' · ' + l.cardioMin + ' min cardio finisher' : '') + '</span>'; });
    exs.forEach(function (id) {
      var e = ex(id), sess = D.hist[id].filter(function (x) { return x.d === d; });
      sess.forEach(function (x) { h += '<div class="between" style="border-top:1px solid var(--border);padding-top:6px"><span style="font-size:15px">' + esc(e.n) + '</span><span class="small" style="text-align:right;font-weight:600">' + x.sets.map(function (st) { return esc(setText(e, st)); }).join('<br>') + '</span></div>'; });
    });
    cardio.forEach(function (c) { h += '<button class="between" data-act="editAct" data-v="' + esc(c.id) + '" style="border:none;border-top:1px solid var(--border);background:none;padding:6px 0 0;min-height:40px;text-align:left;color:var(--text)"><span style="font-size:15px">' + esc(actLabel(c)) + (c.feel ? ' <span class="small muted">· ' + esc(c.feel) + '</span>' : '') + '</span><b class="small" style="text-align:right">' + esc(entryLine(c) || (c.min + ' min')) + '</b></button>'; });
    return h + '</div>';
  }
  function scrSettings() {
    var p = D.profile;
    var rests = [[0, 'Auto (by goal)'], [60, '1:00'], [90, '1:30'], [120, '2:00'], [150, '2:30'], [180, '3:00'], [240, '4:00'], [300, '5:00']];
    var html = header('Settings', 'closeSettings') + '<div class="page" style="padding-top:8px">' +
      (U.bip && !standalone ? '<div class="card"><b>Install the app</b><span class="small muted">Adds it to your Home Screen so it opens full screen and works offline.</span><button class="btn2" data-act="pwaInstall">Install app</button></div>' : '') +
      '<div class="card"><div class="between"><b>Style</b><div class="seg"><button data-act="theme" data-v="sporty" class="' + (D.theme === 'sporty' ? 'on' : '') + '">Sporty</button><button data-act="theme" data-v="classic" class="' + (D.theme === 'classic' ? 'on' : '') + '">Classic</button></div></div></div>' +
      '<div class="card"><b>What you train</b><div class="chips">' + ACT_ORDER.map(function (a) { var on = acts().indexOf(a) >= 0; return '<button class="chip' + (on ? ' on' : '') + '" data-act="actTog" data-v="' + a + '" aria-pressed="' + on + '">' + (a === 'weights' ? 'Weights' : E.CARDIO[a].label) + '</button>'; }).join('') + '</div><span class="small muted">Turning one off hides it but keeps your history.</span>' +
      (cActs().length ? '<button class="btn2" data-act="goals">Activity goals</button>' : '') + '</div>' +
      (lifts() ? '<div class="card"><div class="field"><label for="restSel">Rest timer</label><select id="restSel">' + rests.map(function (r) { return '<option value="' + r[0] + '"' + ((p.restOverride || 0) === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select></div><span class="small muted">Auto uses ' + (p.goal === 'strength' ? '2:30 for big lifts and 1:30 for the rest' : fmtT(E.GOALS[p.goal].rest[0]) + ' for big lifts') + '. You can still add or take off 15 seconds during any rest.</span></div>' +
      '<button class="card" data-act="personalize" style="text-align:left;color:var(--text);border:none"><div class="between"><b>Personalize your plan</b>' + I.chev + '</div><span class="small muted">Equipment, limits, focus areas, exercises to skip, activity</span></button>' +
      '<div class="card"><b>Plan</b><span class="small muted">' + esc(D.plan.split) + ', started ' + esc(E.parse(D.plan.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + '. Your workout history stays when you restart or make a new plan.</span><div class="grid2"><button class="btn2" data-act="askRestart">Restart plan</button><button class="btn2" data-act="newPlan">New plan</button></div></div>' : '<div class="card"><b>Your setup</b><span class="small muted">Change your goal, experience or details. Your logs are kept.</span><button class="btn2" data-act="newPlan">Redo setup</button></div>') +
      '<div class="card"><b>Backup</b><span class="small muted">Your data is saved on this phone only. Copy a backup to move it to a new phone or keep it safe.</span><div class="grid2"><button class="btn2" data-act="export">Copy backup</button><button class="btn2" data-act="import">Restore backup</button></div>' +
      (U.exportText ? '<textarea readonly id="exportBox" aria-label="Backup text">' + esc(U.exportText) + '</textarea><button class="btn2" data-act="copyExport">Copy to clipboard</button>' : '') +
      (U.importOpen ? '<textarea id="importBox" aria-label="Paste a backup" placeholder="Paste your backup here"></textarea><button class="btn2" data-act="doImport">Restore from this backup</button>' : '') + '</div>' +
      '<div class="card"><div class="between"><b>Nutrition section</b><div class="seg"><button data-act="nutriShow" data-v="1" class="' + (!D.hideNutri ? 'on' : '') + '">On</button><button data-act="nutriShow" data-v="0" class="' + (D.hideNutri ? 'on' : '') + '">Off</button></div></div><span class="small muted">Off hides the Nutrition tab and the food line on Home. Your food history is kept.</span>' +
      (!D.hideNutri ? '<button class="btn2" data-act="nSetup">Meal preferences</button>' : '') + '</div>' +
      '<div class="card"><div class="between"><b>Show body weight on Progress</b><div class="seg"><button data-act="bwShow" data-v="1" class="' + (D.showBW ? 'on' : '') + '">On</button><button data-act="bwShow" data-v="0" class="' + (!D.showBW ? 'on' : '') + '">Off</button></div></div></div>' +
      '<div class="card"><b>Reset everything</b><span class="small muted">Deletes your plan, history and settings from this phone.</span><button class="btn2 danger" data-act="askReset">Reset everything</button></div>' +
      '<p class="small muted" style="margin:0">Exercise photos and how-to steps: Free Exercise DB (public domain). This app gives general fitness guidance, not medical advice.</p>' + verLine() + '</div>';
    return html;
  }
  function scrPersonalize() {
    var p = D.profile;
    function chips(list, field, labels) {
      return '<div class="chips">' + list.map(function (v, i) { var on = (p[field] || []).indexOf(v) >= 0; return '<button class="chip' + (on ? ' on' : '') + '" data-act="pChip" data-v="' + field + ':' + v + '" aria-pressed="' + on + '">' + esc(labels ? labels[i] : v[0].toUpperCase() + v.slice(1)) + '</button>'; }).join('') + '</div>';
    }
    var inPlan = {};
    D.plan.days.forEach(function (d, i) { dayItems(i, p.loc).forEach(function (x) { inPlan[x.id] = 1; }); });
    (p.avoid || []).forEach(function (id) { inPlan[id] = 1; });
    if (!U.wdDraft) U.wdDraft = D.plan.wd.slice();
    var same = U.wdDraft.length === D.plan.wd.length && U.wdDraft.every(function (w) { return D.plan.wd.indexOf(w) >= 0; });
    var html = header('Personalize', 'closePersonalize') + '<div class="page" style="padding-top:8px">' +
      '<div class="card"><b>Training days</b>' + dayPicker(U.wdDraft, p.days, 'pWd', true) +
      (same ? '' : '<button class="btn2" data-act="pWdSave"' + (U.wdDraft.length === p.days ? '' : ' disabled') + ' style="background:var(--accent);color:var(--onAccent);border-color:var(--accent)">Save training days</button>') +
      '<span class="small muted">To train more or fewer days a week, make a new plan in Settings.</span></div>' +
      '<div class="card"><b>Home equipment</b><span class="small muted">Used for home workouts.</span>' + chips(['db', 'band', 'bar', 'bench', 'kb'], 'homeEquip', ['Dumbbells', 'Resistance bands', 'Pull-up bar', 'Bench', 'Kettlebell']) + '</div>' +
      '<div class="card"><b>Injuries or limits</b><span class="small muted">Exercises that load these areas are left out.</span>' + chips(['knees', 'lower back', 'shoulders', 'wrists'], 'injuries', ['Knees', 'Lower back', 'Shoulders', 'Wrists']) + '</div>' +
      '<div class="card"><b>Focus areas</b><span class="small muted">Adds an extra set to exercises for these areas.</span>' + chips(['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'core'], 'focus') + '</div>' +
      '<div class="card"><b>Exercises to skip</b><span class="small muted">Tap any you don\'t want. We\'ll pick another for that spot.</span><div class="chips">' + Object.keys(inPlan).map(function (id) { var on = (p.avoid || []).indexOf(id) >= 0; return '<button class="chip' + (on ? ' on' : '') + '" data-act="pChip" data-v="avoid:' + id + '" aria-pressed="' + on + '">' + esc(ex(id).n) + '</button>'; }).join('') + '</div></div>' +
      '<div class="card"><b>Cardio finisher after lifting</b><span class="small muted">Short intervals at the end of each workout. On by default for fat loss.</span><div class="grid2">' + [[1, 'On'], [0, 'Off']].map(function (o) { var on = E.finisherOn(p) === !!o[0]; return '<button class="chip' + (on ? ' on' : '') + '" data-act="pFin" data-v="' + o[0] + '" aria-pressed="' + on + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<span class="small" style="font-weight:600;margin-top:4px">Favorite cardio machine at the gym</span><div class="chips">' + [['any', 'Any'], ['bike', 'Bike'], ['rower', 'Rower'], ['treadmill', 'Treadmill']].map(function (o) { var on = (p.machine || 'any') === o[0]; return '<button class="chip' + (on ? ' on' : '') + '" data-act="pSet" data-v="machine:' + o[0] + '" aria-pressed="' + on + '">' + o[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="card"><b>Daily activity outside the gym</b><div class="grid3">' + [['desk', 'Desk job'], ['feet', 'On my feet'], ['physical', 'Physical job']].map(function (o) { return '<button class="chip' + ((p.activity || 'desk') === o[0] ? ' on' : '') + '" data-act="pSet" data-v="activity:' + o[0] + '" style="padding:6px">' + o[1] + '</button>'; }).join('') + '</div></div>' +
      (p.goal === 'fatloss' || p.goal === 'muscle' ? '<div class="card"><b>Goal pace</b><div class="grid2">' + [['steady', 'Slow and steady'], ['faster', 'Faster']].map(function (o) { return '<button class="chip' + ((p.pace || 'steady') === o[0] ? ' on' : '') + '" data-act="pSet" data-v="pace:' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div><span class="small muted">Faster has sensible limits built in.</span></div>' : '') +
      '</div>';
    return html;
  }
  function scrPreview() {
    var p = D.profile, items = dayItems(U.pDay, U.pLoc);
    var ease = activeEase();
    var html = header('Workout preview', 'closePreview') + '<div class="page" style="padding-top:8px">' +
      '<h1 class="disp" style="font-size:' + (D.theme === 'sporty' ? '40px' : '28px') + '">' + esc(D.plan.days[U.pDay].name) + '</h1>' +
      '<div class="between"><span class="muted">' + items.length + ' exercises · ~' + estMins(items, U.pLoc) + ' min</span><div class="seg" role="group" aria-label="Workout location"><button data-act="pLoc" data-v="gym" class="' + (U.pLoc === 'gym' ? 'on' : '') + '">Gym</button><button data-act="pLoc" data-v="home" class="' + (U.pLoc === 'home' ? 'on' : '') + '">Home</button></div></div>' +
      (ease ? '<div class="warn small">Easing back in: weights start a little lighter so you can build back up.</div>' : '') +
      (items.some(function (x) { return x.filler; }) ? '<div class="warn small">Some exercises need equipment you don\'t have here, so we picked ones you can do. Add equipment in Personalize.</div>' : '');
    function stageRow(t, sub) { return '<div class="exrow"><div style="width:72px;height:48px;border-radius:8px;background:var(--surface2);display:flex;align-items:center;justify-content:center;color:var(--accent);flex-shrink:0">' + I.flame + '</div><span style="flex:1"><span class="t">' + t + '</span><span class="s">' + sub + '</span></span></div>'; }
    html += stageRow('Warm-up', '5 min · easy cardio and joint prep');
    if (items.some(function (x) { return x.prm.feelEasy; })) html += '<div class="warn small">Your last 3 workouts felt easy, so today has an extra set on the main lifts.</div>';
    if (items.some(function (x) { return x.prm.feelHard; })) html += '<div class="warn small">Your last 3 workouts felt hard, so today is a little lighter: one fewer set on the extra exercises' + (items.some(function (x) { return x.prm.restAdd; }) ? ' and 15 seconds more rest' : '') + '.</div>';
    if (items.some(function (x) { return x.prm.extra || x.extraEx; })) html += '<div class="warn small">You have time to spare in ' + (p.length === 75 ? '75+' : p.length) + ' minutes, so today has ' + [items.some(function (x) { return x.prm.extra; }) ? 'an extra set on the main lifts' : '', items.some(function (x) { return x.extraEx; }) ? 'an extra exercise' : ''].filter(Boolean).join(' and ') + '.</div>';
    if (items.some(function (x) { return x.prm.trimmed; })) html += '<div class="warn small">To fit ' + (p.length === 75 ? '75+' : p.length) + ' minutes, some sets and rests are a little shorter today.</div>';
    items.forEach(function (x) {
      var e = ex(x.id), pf = E.prefill(e, x.prm, D.hist, p, ease);
      html += exRow(x.id, rangeText(e, x.prm) + ' · ' + (e.s > 0 ? 'start at ' + E.fmtW(pf.sets[0].w) + ' ' + E.unitLabel(e, units()) : (D.hist[x.id] ? 'last: ' + esc(E.lastSummary(e, D.hist)) : 'bodyweight')) + (pf.kind === 'bump' ? ' · ↑' : ''));
    });
    if (E.finisherOn(p)) { var fp = E.finisher(p, U.pLoc); html += stageRow('Cardio finisher', '~' + Math.round(fp.secs / 60) + ' min · ' + fp.rounds + ' rounds of ' + fp.work + 's hard, ' + fp.rest + 's easy'); }
    html += stageRow('Cool-down', '5 min · slow down and stretch');
    return html + '</div><div style="padding:8px 16px calc(16px + env(safe-area-inset-bottom))"><button class="btn" data-act="start">Start workout ' + I.play + '</button></div>';
  }
  function stageTop(title) {
    var s = D.session;
    return '<div class="top"><button class="icon" aria-label="Pause or end workout" data-act="leave">' + I.x + '</button><div style="text-align:center"><div class="disp" style="font-size:17px">' + title + '</div><div class="small muted" id="elapsed">' + fmtT((Date.now() - s.started) / 1000) + ' elapsed</div></div><span style="width:44px"></span></div>';
  }
  function timerCard(sec, label) {
    var s = D.session, running = s.timerEnd > Date.now();
    var left = running ? Math.ceil((s.timerEnd - Date.now()) / 1000) : sec;
    return '<div class="card" style="align-items:center;gap:8px"><span class="label">' + label + '</span><div class="timer" id="stimer" style="font-size:64px">' + fmtT(left) + '</div>' +
      (running ? '<button class="btn2" data-act="stopTimer">Stop timer</button>' : '<button class="btn2" data-act="startTimer" data-v="' + sec + '">' + I.play + 'Start ' + fmtT(sec) + ' timer</button>') + '</div>';
  }
  function checkList(list, key) {
    var s = D.session; s.checks = s.checks || {};
    return '<div style="display:flex;flex-direction:column;gap:6px">' + list.map(function (m, i) {
      var k = key + i, on = !!s.checks[k];
      return '<button class="set' + (on ? ' done' : '') + '" data-act="check" data-v="' + k + '" aria-pressed="' + on + '" style="text-align:left;width:100%"><span class="v" style="font-weight:600;font-size:15px">' + esc(m) + '</span><span class="dot">' + (on ? I.check : '') + '</span></button>';
    }).join('') + '</div>';
  }
  function scrWarm() {
    var s = D.session, w = E.warmup(D.plan, s.dayIdx, s.loc), first = ex(s.items[0].id);
    return stageTop('Warm-up') + '<div class="wscroll" style="gap:12px"><h1 class="disp">Warm up · 5 min</h1><span class="muted">Gets your heart rate up and your joints ready, so you lift better and lower your injury risk.</span>' +
      '<span class="label">1. EASY CARDIO</span><span>' + esc(w.cardio) + '</span>' + timerCard(w.secs, 'EASY CARDIO') +
      '<span class="label">2. MOVE YOUR JOINTS</span>' + checkList(w.moves, 'w') +
      '<span class="label">3. WARM-UP SETS</span><span class="small">On your first exercise (' + esc(first.n) + '), do 1 or 2 light sets before your working weight' + (first.s > 0 ? ': about half the weight for 8 reps, then about three quarters for 3 to 5' : '') + '.</span></div>' +
      '<div style="padding:8px 16px calc(14px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:6px"><button class="btn" data-act="warmDone">Start lifting ' + I.play + '</button><button class="link" data-act="warmSkip">Skip warm-up</button></div>';
  }
  function scrFin() {
    var s = D.session, f = s.fin, fp = finPlan();
    var move = fp.moves[(f.round - 1) % fp.moves.length];
    var left = f.phase === 'work' || f.phase === 'easy' ? Math.max(0, Math.ceil((f.end - Date.now()) / 1000)) : f.phase === 'paused' ? f.left : fp.work;
    var work = f.phase === 'work' || (f.phase === 'paused' && f.was === 'work') || f.phase === 'ready';
    return stageTop('Cardio finisher') + '<div class="wscroll" style="gap:12px;align-items:stretch"><h1 class="disp">Cardio finisher</h1><span class="muted">' + fp.rounds + ' rounds of ' + fp.work + ' seconds hard, ' + fp.rest + ' seconds easy. About ' + Math.round(fp.secs / 60) + ' minutes. "Hard" means breathing heavily, not all-out.</span>' +
      '<div class="card" style="align-items:center;gap:6px;padding:20px"><span class="label">ROUND ' + f.round + ' OF ' + fp.rounds + '</span><div class="disp" style="font-size:26px;color:' + (work ? 'var(--accent)' : 'var(--muted)') + '">' + (work ? 'Go hard' : 'Easy') + '</div><div class="timer" id="ftimer">' + fmtT(left) + '</div><b style="text-align:center">' + esc(work ? move : fp.easy) + '</b></div>' +
      (f.phase === 'ready' ? '<button class="btn" data-act="finStart">Start finisher ' + I.play + '</button>' : f.phase === 'paused' ? '<button class="btn" data-act="finResume">Resume</button>' : '<button class="btn2" data-act="finPause" style="min-height:54px">Pause</button>') +
      '</div><div style="padding:8px 16px calc(14px + env(safe-area-inset-bottom))"><button class="link" data-act="finSkip" style="width:100%">Skip finisher</button></div>';
  }
  function scrCool() {
    var s = D.session, c = E.cooldown(D.plan, s.dayIdx, s.loc);
    return stageTop('Cool-down') + '<div class="wscroll" style="gap:12px"><h1 class="disp">Cool down · 5 min</h1><span class="muted">Brings your heart rate down gently and loosens up what you just worked.</span>' +
      '<span class="label">1. SLOW DOWN</span><span>' + esc(c.cardio) + '</span>' + timerCard(c.secs, 'EASY MOVEMENT') +
      '<span class="label">2. STRETCH, 30 SECONDS EACH</span>' + checkList(c.moves, 'c') + '<span class="small muted">Stretch to mild tension, never pain. Breathe slowly.</span></div>' +
      '<div style="padding:8px 16px calc(14px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:6px"><button class="btn" data-act="coolDone">Finish workout</button><button class="link" data-act="coolSkip">Skip cool-down</button></div>';
  }
  function scrWorkout() {
    var s0 = D.session;
    if (s0.stage === 'warm') return scrWarm();
    if (s0.stage === 'fin') return scrFin();
    if (s0.stage === 'cool') return scrCool();
    claimCarry();
    var s = D.session, it = cur(), e = ex(it.id), ai = activeIdx(it), ai2 = ai < 0 ? 0 : ai;
    var total = 0, done = 0; s.items.forEach(function (x) { x.sets.forEach(function (y) { total++; if (y.done) done++; }); });
    var nxtI = nextOpenIdx(s.ex), nxt = nxtI >= 0 && nxtI !== s.ex ? s.items[nxtI] : null;
    var yt = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(ytQuery(e.n));
    var html = '<div class="top"><button class="icon" aria-label="Pause or end workout" data-act="leave">' + I.x + '</button><div style="text-align:center"><div class="disp" style="font-size:17px">Exercise ' + (s.ex + 1) + ' of ' + s.items.length + '</div><div class="small muted" id="elapsed">' + fmtT((Date.now() - s.started) / 1000) + ' elapsed</div></div><button class="icon" aria-label="See full workout" data-act="sheet" data-v="plan">' + I.list + '</button></div>' +
      '<div class="prog"><div style="width:' + Math.round(done / total * 100) + '%"></div></div>' +
      '<div class="wscroll">' +
      '<button class="photo" data-act="flip" aria-label="Show the other position"><img id="photo" src="' + img(it.id, U.frame) + '" alt="' + esc(e.n) + ', ' + (U.frame ? 'end' : 'start') + ' position"><span class="c" id="photoC">' + (U.frame ? 'End' : 'Start') + '</span></button>' +
      '<div><h1 class="disp">' + esc(e.n) + '</h1><div class="small muted" style="margin-top:4px">' + rangeText(e, it.prm) + ' · Last time: ' + esc(E.lastSummary(e, D.hist)) + '</div>' + (it.tag ? '<div class="tag" style="margin-top:8px">' + esc(it.tag) + '</div>' : '') + (it.note ? '<div class="warn small" style="margin-top:8px">' + esc(it.note) + '</div>' : '') + keepItemBtn(it) + '</div>' +
      '<div class="grid2" style="grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr)"><button class="btn2 nowrap" style="font-size:14px" data-act="sheet" data-v="swap"' + (it.alts.length ? '' : ' disabled') + '>' + I.swap + 'Swap</button>' +
      (D.ytSkip ? '<a class="btn2 nowrap" style="font-size:14px" href="' + yt + '" target="_blank" rel="noopener">' + I.play + 'Watch on YouTube</a>' : '<button class="btn2 nowrap" style="font-size:14px" data-act="yt">' + I.play + 'Watch on YouTube</button>') + '</div>' +
      '<div style="display:flex;flex-direction:column;gap:6px">' + it.sets.map(function (x, i) {
        var lastDone = x.done && (i === it.sets.length - 1 || !it.sets[i + 1].done);
        var inner = '<span class="n">Set ' + (i + 1) + '</span><span class="v">' + esc(setText(e, x)) + '</span><span class="dot">' + (x.done ? I.check : '') + '</span>';
        return lastDone ? '<button class="set done" data-act="undo" data-v="' + i + '" aria-label="Set ' + (i + 1) + ' done. Tap to reopen it">' + inner + '</button>' : '<div class="set' + (x.done ? ' done' : '') + (i === ai ? ' active' : '') + '">' + inner + '</div>';
      }).join('') + '</div>' +
      '<button class="link small" data-act="addEx" style="align-self:flex-start;padding:0 2px">+ Add an exercise to today</button>' +
      (e.how && e.how.length ? '<details class="card" style="padding:10px 14px"><summary>How to do it</summary><ol>' + e.how.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ol></details>' : '') + '</div>';
    if (ai >= 0) {
      var sv = it.sets[ai2];
      html += '<div class="card pinned"><div class="grid2" style="gap:10px">' +
        (e.s > 0 ? '<div class="step"><div class="label">' + esc(E.unitLabel(e, units()).toUpperCase()) + '</div><div class="r"><button class="pm" aria-label="Less weight" data-act="w-">−</button><span class="num">' + E.fmtW(sv.w) + '</span><button class="pm" aria-label="More weight" data-act="w+">+</button></div></div>'
          : '<div class="step muted" style="align-self:center;font-weight:600">Bodyweight</div>') +
        '<div class="step"><div class="label">' + (e.sec ? 'SECONDS' : 'REPS') + '</div><div class="r"><button class="pm" aria-label="' + (e.sec ? 'Fewer seconds' : 'Fewer reps') + '" data-act="r-">−</button><span class="num">' + sv.r + '</span><button class="pm" aria-label="' + (e.sec ? 'More seconds' : 'More reps') + '" data-act="r+">+</button></div></div></div>' +
        '<button class="btn" data-act="log">' + I.checkBig + 'Log set ' + (ai2 + 1) + '</button></div>';
    } else {
      html += '<div class="card pinned" style="text-align:center;font-weight:600">All sets done for this exercise.</div>';
    }
    html += nxt ? '<button class="next" data-act="goEx" data-v="' + nxtI + '"><img src="' + img(nxt.id) + '" alt=""><span style="flex:1"><span class="small muted" style="display:block;font-weight:700">UP NEXT</span><b>' + esc(ex(nxt.id).n) + '</b></span>' + I.chev + '</button>'
      : '<button class="btn2" data-act="finishNow" style="margin:0 12px 14px;min-height:54px;border:2px solid var(--accent)">Finish workout</button>';
    if (s.restEnd) {
      var left = Math.max(0, Math.ceil((s.restEnd - Date.now()) / 1000));
      var after = s.restNextEx && nxt ? 'Up next: ' + ex(nxt.id).n : 'Next: set ' + (ai2 + 1) + ' of ' + e.n;
      html += '<div class="overlay"><div class="label" style="letter-spacing:2px">REST</div><div class="timer" id="timer" role="timer">' + fmtT(left) + '</div><div class="bar" style="width:260px"><div id="restbar" style="width:' + Math.round(left / Math.max(1, s.restTotal) * 100) + '%"></div></div>' +
        effortRow() + '<div class="row"><button class="rbtn" data-act="rest" data-v="-15">−15s</button><button class="rbtn" data-act="rest" data-v="15">+15s</button><button class="rbtn go" data-act="skipRest">Skip</button></div><div class="muted" style="text-align:center">' + esc(after) + '</div></div>';
    }
    return html;
  }
  function keepItemBtn(it) {
    if (it.sets.some(function (x) { return x.done; })) return '';
    if (it.keep === 'last' && it.planned) { var pl = it.planned[0], e = ex(it.id); return '<button class="btn2" data-act="keepItem" style="margin-top:8px;min-height:44px;font-size:14px">Keep planned (' + esc(setText(e, { w: pl.w, r: pl.r })) + ')</button>'; }
    if (it.keep === 'carry') return '<button class="btn2" data-act="keepItem" style="margin-top:8px;min-height:44px;font-size:14px">Keep planned</button>';
    return '';
  }
  function effortRow() {
    var s = D.session, ls = s.lastSet, st = ls && s.items[ls.ex] && s.items[ls.ex].sets[ls.i];
    if (!st) return '';
    var cv = st.e || 'solid';
    return '<div style="display:flex;flex-direction:column;align-items:center;gap:6px;margin:4px 0 2px"><span class="small muted" style="font-weight:700">How was that set?</span><div class="seg eff" role="group" aria-label="How was that set">' +
      [['easy', 'Easy'], ['solid', 'Solid'], ['grind', 'Grind']].map(function (o) { return '<button data-act="effort" data-v="' + o[0] + '" class="' + (cv === o[0] ? 'on' : '') + '" aria-pressed="' + (cv === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>' + effortChange(s.items[ls.ex], st) + '</div>';
  }
  function effortChange(it, st) {
    var a = st.adj, nx = it.sets.filter(function (x) { return !x.done; })[0], e = ex(it.id);
    if (!a || !nx) return '';
    if (a.kept) return '<span class="small muted" style="font-weight:700">Keeping the planned target</span>';
    var txt = a.w ? E.fmtW(nx.w) + ' ' + E.unitLabel(e, units()) + ' (' + (a.w > 0 ? '+' : '−') + E.fmtW(Math.abs(a.w)) + ')' : a.r ? nx.r + (e.sec ? ' sec' : ' reps') + ' (+' + a.r + ')' : '';
    if (!txt) return '';
    return '<span class="small" style="color:var(--accent);font-weight:700">Suggested next set: ' + txt + '</span><button class="rbtn" data-act="keepSet" style="min-height:40px;padding:0 16px">Keep planned</button>';
  }
  function scrFinish() {
    var l = D.log[U.finishIdx];
    if (!l) { U.route = 'tabs'; return scrTabs(); }
    var html = '<div class="page" style="padding-top:32px;gap:16px"><span class="label">' + esc(l.name.toUpperCase()) + '</span><h1 class="disp" style="font-size:42px">Workout complete</h1>' +
      '<div class="stats"><div class="stat"><b>' + fmtT(l.secs || l.mins * 60) + '</b><span>time</span></div><div class="stat"><b>' + l.sets + '</b><span>sets</span></div><div class="stat"><b>' + (l.vol ? l.vol.toLocaleString('en-US') : '–') + '</b><span>' + units() + ' lifted</span></div></div>';
    if (l.prs.length) html += '<div class="card"><span class="label">NEW PERSONAL BESTS</span>' + l.prs.map(function (x) { return '<div class="row"><span style="color:var(--accent)">' + I.trophy + '</span><b>' + esc(ex(x.id).n) + ': ' + esc(x.text) + '</b></div>'; }).join('') + '</div>';
    html += '<div class="card"><span class="label">NEXT TIME</span>' + (l.bumps.length ? l.bumps.map(function (x) { return '<div><b>' + esc(ex(x.id).n) + '</b> <span class="tag">' + esc(x.text) + '</span></div>'; }).join('') : '<span class="small">Same targets next time. Hit the top of the rep range on every set to earn a step up.</span>') + '</div>' +
      '<b>How did that feel?</b><div class="grid3">' + ['Easy', 'Just right', 'Hard'].map(function (f) { return '<button class="chip' + (l.feel === f ? ' on' : '') + '" data-act="feel" data-v="' + f + '" aria-pressed="' + (l.feel === f) + '">' + f + '</button>'; }).join('') + '</div>' +
      feelNote() + '</div><div style="padding:8px 16px calc(16px + env(safe-area-inset-bottom))"><button class="btn" data-act="finishDone">Done</button></div>';
    return html;
  }
  function feelNote() {
    var t = E.feelTrend(D.log);
    if (t === 'easy') return '<div class="warn small">Last 3 felt easy, so next workout adds an extra set on the main lifts if it fits your time.</div>';
    if (t === 'hard') return '<div class="warn small">Last 3 felt hard, so next workout is a little lighter: one fewer set on the extra exercises and more rest where it fits.</div>';
    return '';
  }
  function scrTabs() {
    if (D.hideNutri && U.tab === 'nutrition') U.tab = 'home';
    if (U.tab === 'workouts' && !lifts()) U.tab = 'home';
    var body = U.tab === 'workouts' ? scrWorkouts() : U.tab === 'nutrition' ? scrNutrition() : U.tab === 'progress' ? scrProgress() : scrHome();
    return body + tabBar();
  }
  // ---------- overlays ----------
  function overlays() {
    var h = '';
    var s = D.session;
    if (U.sheet === 'swap' && s) {
      var it = cur();
      h += '<div class="shade" data-act="closeSheet"><div class="sheet" data-stop="1" role="dialog" aria-label="Swap exercise"><div class="between"><h2 class="disp">Swap for today</h2><button class="link" data-act="closeSheet">Cancel</button></div>' +
        it.alts.map(function (id) { return exRow(id, esc(equipName(ex(id))) + (id === it.origId ? ' · original' : ''), 'swapTo', id); }).join('') + '</div></div>';
    }
    if (U.sheet === 'plan' && s) {
      h += '<div class="shade" data-act="closeSheet"><div class="sheet" data-stop="1" role="dialog" aria-label="Today\'s workout"><div class="between"><h2 class="disp">' + esc(s.name) + '</h2><button class="link" data-act="closeSheet">Close</button></div>' +
        s.items.map(function (x, i) { var d = x.sets.filter(function (y) { return y.done; }).length; return exRow(x.id, d + ' of ' + x.sets.length + ' sets done · ' + rangeText(ex(x.id), x.prm), 'goEx', i, i === s.ex ? 'cur' : ''); }).join('') + '<button class="btn2" data-act="addEx">+ Add an exercise</button></div></div>';
    }
    if (U.sheet === 'addFood') {
      var res = N.search(U.fq);
      h += '<div class="shade" data-act="closeSheet"><div class="sheet" data-stop="1" role="dialog" aria-label="Add food"><div class="between"><h2 class="disp">Add food</h2><button class="link" data-act="closeSheet">Close</button></div>' +
        '<div class="field"><label class="sr" for="fq">Search foods</label><input id="fq" type="search" placeholder="Search, e.g. chicken, pizza, banana" value="' + esc(U.fq || '') + '" autocomplete="off"></div>' +
        (U.fq && !res.length ? '<span class="small muted">No match in the built-in list. Use Quick add to enter calories and protein from a label.</span>' : '') +
        res.map(function (f) {
          var open = U.fsel === f.id, sv = U.fserv || 1, en = N.foodEntry(f.id, sv);
          return '<div class="card" style="padding:10px 12px;gap:8px;' + (open ? 'border:2px solid var(--accent)' : '') + '"><button data-act="fPick" data-v="' + f.id + '" style="border:none;background:none;color:var(--text);text-align:left;padding:0;min-height:36px"><b style="font-size:15px">' + esc(f.n) + '</b><span class="small muted" style="display:block">' + esc(f.s[0]) + (track() !== 'off' ? ' · ' + numsText(N.foodEntry(f.id, 1).k, Math.round(N.foodEntry(f.id, 1).p)) : '') + '</span></button>' +
            (open ? '<div class="row" style="gap:6px">' + [0.5, 1, 1.5, 2, 3].map(function (x) { return '<button class="chip' + (sv === x ? ' on' : '') + '" data-act="fServ" data-v="' + x + '" style="flex:1;padding:4px 0;min-height:40px">' + N.frac(x) + '×</button>'; }).join('') + '</div><button class="btn2" data-act="fAdd" style="background:var(--accent);color:var(--onAccent);border-color:var(--accent);font-weight:700">Add ' + esc(N.frac(sv)) + ' × ' + esc(f.s[0]) + (track() !== 'off' ? ' · ' + numsText(en.k, Math.round(en.p)) : '') + '</button>' : '') + '</div>';
        }).join('') +
        '<button class="link" data-act="quickAdd" data-v="' + U.nAddDate + '">Can\'t find it? Quick add from a label</button></div></div>';
    }
    if (U.sheet === 'recipe' && U.rec) {
      var rr = N.RC[U.rec.rid];
      h += '<div class="shade" data-act="closeSheet"><div class="sheet" data-stop="1" role="dialog" aria-label="Recipe"><div class="between"><h2 class="disp">' + esc(rr.n) + '</h2><button class="link" data-act="closeSheet">Close</button></div>' +
        '<span class="muted small">' + portionText(U.rec.mult) + (numsText(Math.round(rr.k * U.rec.mult), Math.round(rr.p * U.rec.mult)) ? ' · ' + numsText(Math.round(rr.k * U.rec.mult), Math.round(rr.p * U.rec.mult)) : '') + ' · ' + ['', 'No cooking', 'About 15 minutes', 'About 30 to 40 minutes'][rr.c] + '</span>' +
        '<div class="card" style="gap:6px"><span class="label">INGREDIENTS FOR YOUR PORTION</span>' + N.lines(rr.id, U.rec.mult, units()).map(function (l) { return '<div class="between" style="border-top:1px solid var(--border);padding-top:6px"><span>' + esc(l.name) + '</span><b style="white-space:nowrap">' + esc(l.amt) + '</b></div>'; }).join('') + '</div>' +
        (rr.st.length ? '<div class="card"><span class="label">STEPS</span><ol style="margin:0">' + rr.st.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></div>' : '') + '</div></div>';
    }
    if (U.sheet === 'swapMeal') {
      var opts = N.swapOptions(D.mplan, D.nprof, U.swapKey, 6);
      h += '<div class="shade" data-act="closeSheet"><div class="sheet" data-stop="1" role="dialog" aria-label="Swap meal"><div class="between"><h2 class="disp">Swap this meal</h2><button class="link" data-act="closeSheet">Cancel</button></div><span class="small muted">The new meal takes its place every day it comes up in your weekly plan. Portions adjust to your targets.</span>' +
        (opts.length ? opts.map(function (r) { return '<button class="card" data-act="swapTo2" data-v="' + r.id + '" style="text-align:left;color:var(--text);border:1px solid var(--border);padding:12px"><b>' + esc(r.n) + '</b><span class="small muted">Per serving: ' + (numsText(r.k, r.p) || '') + (numsText(r.k, r.p) ? ' · ' : '') + ['', 'no cooking', 'about 15 min', '30 to 40 min'][r.c] + '</span></button>'; }).join('') : '<span>No other meals fit your preferences for this spot.</span>') + '</div></div>';
    }
    if (U.sheet === 'addEx' && s) {
      var axq = (U.axq || '').toLowerCase().trim(), words = axq.split(/\s+/).filter(Boolean);
      var pool = E.LIB.concat(Object.keys(D.custom || {}).map(function (k) { return D.custom[k]; }));
      var inToday = s.items.map(function (x) { return x.id; });
      var res = words.length ? pool.filter(function (x) { var n = x.n.toLowerCase(); return words.every(function (w) { return n.indexOf(w) >= 0; }); }).slice(0, 20) : [];
      h += '<div class="shade" data-act="closeSheet"><div class="sheet" data-stop="1" role="dialog" aria-label="Add an exercise"><div class="between"><h2 class="disp">Add an exercise</h2><button class="link" data-act="closeSheet">Close</button></div>' +
        '<div class="field"><label class="sr" for="axq">Search exercises</label><input id="axq" type="search" autocomplete="off" placeholder="Type a name, e.g. leg press, hack squat" value="' + esc(U.axq || '') + '"></div>' +
        res.map(function (x) { var used2 = inToday.indexOf(x.id) >= 0; return used2 ? exRow(x.id, 'Already in today\'s workout') : exRow(x.id, esc(equipName(x)) + (x.custom ? ' · your exercise' : ''), 'axPick', x.id); }).join('') +
        (axq && !res.length ? '<span class="small muted">Not in the app\'s list yet. Create it below: it gets a YouTube search, and you can add your own photo.</span>' : '') +
        '<button class="btn2" data-act="cxStart">' + (axq ? 'Create "' + esc(U.axq.trim()) + '"' : 'Create your own exercise') + '</button></div></div>';
    }
    var g = U.dialog;
    if (g) {
      var body = '';
      if (g.type === 'yt') body = '<h2 class="disp">Watch on YouTube</h2><p style="margin:0">This opens YouTube in a new tab. Videos are made by other creators, so quality varies. Come back here when you\'re done, and your workout will be right where you left it.</p><label class="row" style="min-height:44px"><input type="checkbox" id="ytDont" style="width:22px;height:22px;accent-color:var(--accent)"> Don\'t show this again</label><div class="grid2"><button class="btn2" data-act="closeDialog">Cancel</button><a class="btn2" data-act="ytGo" href="' + 'https://www.youtube.com/results?search_query=' + encodeURIComponent(ytQuery(ex(cur().id).n)) + '" target="_blank" rel="noopener" style="background:var(--accent);color:var(--onAccent);border-color:var(--accent);font-weight:700">Open YouTube</a></div>';
      if (g.type === 'always') body = '<h2 class="disp">Always use this instead?</h2><p style="margin:0">You\'ve swapped <b>' + esc(ex(g.from).n) + '</b> for <b>' + esc(ex(g.to).n) + '</b> twice in a row. Use it in this spot from now on?</p><div class="grid2"><button class="btn2" data-act="closeDialog">Just today</button><button class="btn2" data-act="alwaysYes" style="background:var(--accent);color:var(--onAccent);border-color:var(--accent)">Always</button></div>';
      if (g.type === 'leave') body = '<h2 class="disp">Pause this workout?</h2><p style="margin:0">Your sets are saved. You can come back to it from the Home screen.</p><button class="btn" data-act="closeDialog">Keep going</button><button class="btn2" data-act="pauseExit">Save and exit</button><button class="btn2" data-act="finishNow">Finish workout now</button><button class="btn2 danger" data-act="askDiscard">Discard this workout</button>';
      if (g.type === 'discard') body = '<h2 class="disp">Discard this workout?</h2><p style="margin:0">The sets you logged today will be deleted.</p><div class="grid2"><button class="btn2" data-act="closeDialog">Cancel</button><button class="btn2 danger" data-act="discard">Discard</button></div>';
      if (g.type === 'health') body = '<h2 class="disp">Check with a doctor first</h2><p style="margin:0">Based on your answers, it\'s a good idea to get the OK from a doctor before starting a new exercise program. You can still see your plan.</p><button class="btn" data-act="healthOk">I understand, continue</button>';
      if (g.type === 'restart') body = '<h2 class="disp">Restart your plan?</h2><p style="margin:0">You\'ll go back to Week 1, Day 1 of the same plan. Your history and personal bests stay.</p><div class="grid2"><button class="btn2" data-act="closeDialog">Cancel</button><button class="btn2" data-act="doRestart" style="background:var(--accent);color:var(--onAccent);border-color:var(--accent)">Restart</button></div>';
      if (g.type === 'act') {
        var ax = U.ax, opts = cActs().length ? cActs().slice() : ['walk', 'run', 'bike', 'other'];
        if (opts.indexOf(ax.act) < 0) opts.push(ax.act);
        body = '<h2 class="disp">' + (ax.id ? 'Edit activity' : 'Log activity') + '</h2>' +
          (opts.length > 1 ? '<div class="chips">' + opts.map(function (a) { return '<button class="chip' + (ax.act === a ? ' on' : '') + '" data-act="axAct" data-v="' + a + '" aria-pressed="' + (ax.act === a) + '">' + esc(a === 'other' ? 'Other' : E.CARDIO[a].label) + '</button>'; }).join('') + '</div>' : '') +
          '<div class="field"><label for="axDist">Distance (' + du() + ')</label><input id="axDist" data-ax="dist" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Optional" value="' + esc(ax.dist) + '"></div>' +
          '<div class="grid2"><div class="field"><label for="axMin">Time: minutes</label><input id="axMin" data-ax="min" type="number" inputmode="numeric" min="0" placeholder="Optional" value="' + esc(ax.min) + '"></div><div class="field"><label for="axSec">Seconds</label><input id="axSec" data-ax="sec" type="number" inputmode="numeric" min="0" max="59" placeholder="0" value="' + esc(ax.sec) + '"></div></div>' +
          '<span class="small" style="font-weight:700;color:var(--accent);min-height:18px" id="axPace">' + esc(axPreview()) + '</span>' +
          '<div class="field"><label for="axDate">Date</label><input id="axDate" data-ax="d" type="date" max="' + today() + '" value="' + esc(ax.d) + '"></div>' +
          '<span class="small" style="font-weight:600">How did it feel? (optional)</span><div class="seg" role="group" aria-label="How did it feel">' + [['easy', 'Easy'], ['solid', 'Solid'], ['grind', 'Grind']].map(function (o) { return '<button data-act="axFeel" data-v="' + o[0] + '" class="' + (ax.feel === o[0] ? 'on' : '') + '" aria-pressed="' + (ax.feel === o[0]) + '" style="flex:1">' + o[1] + '</button>'; }).join('') + '</div>' +
          '<button class="btn" data-act="axSave" id="axSave"' + (axValid() ? '' : ' disabled') + '>Save</button>' +
          '<div class="grid2"><button class="btn2" data-act="closeDialog">Cancel</button>' + (ax.id ? '<button class="btn2 danger" data-act="axDel">' + (ax.del ? 'Tap again to delete' : 'Delete') + '</button>' : '<span></span>') + '</div>';
      }
      if (g.type === 'cardio') body = '<h2 class="disp">Log cardio</h2><span class="small" style="font-weight:600">How long?</span><div class="chips">' + [15, 20, 30, 45, 60].map(function (m) { return '<button class="chip' + (U.cMin === m ? ' on' : '') + '" data-act="cMin" data-v="' + m + '" aria-pressed="' + (U.cMin === m) + '">' + m + ' min</button>'; }).join('') + '</div>' +
        '<span class="small" style="font-weight:600">What did you do?</span><div class="chips">' + ['Walk', 'Bike', 'Run', 'Swim', 'Other'].map(function (m) { return '<button class="chip' + (U.cType === m ? ' on' : '') + '" data-act="cType" data-v="' + m + '" aria-pressed="' + (U.cType === m) + '">' + m + '</button>'; }).join('') + '</div>' +
        '<div class="grid2"><button class="btn2" data-act="closeDialog">Cancel</button><button class="btn2" data-act="cSave" style="background:var(--accent);color:var(--onAccent);border-color:var(--accent)">Save</button></div>';
      if (g.type === 'quick') body = '<h2 class="disp">Quick add</h2><span class="small muted">Enter what\'s on the label or your best guess.</span>' +
        '<div class="field"><label for="qa_n">What was it? (optional)</label><input id="qa_n" type="text" placeholder="For example: Coffee shop muffin"></div>' +
        '<div class="grid2">' + (track() !== 'protein' ? '<div class="field"><label for="qa_k">Calories</label><input id="qa_k" type="number" inputmode="numeric"></div>' : '') + '<div class="field"><label for="qa_p">Protein (g)</label><input id="qa_p" type="number" inputmode="decimal"></div></div>' +
        '<div class="grid2"><button class="btn2" data-act="closeDialog">Cancel</button><button class="btn2" data-act="qaSave" style="background:var(--accent);color:var(--onAccent);border-color:var(--accent)">Add</button></div>';
      if (g.type === 'newMeals') body = '<h2 class="disp">Make a new meal plan?</h2><p style="margin:0">You\'ll get a fresh set of meals with the same preferences. Your food history stays.</p><div class="grid2"><button class="btn2" data-act="closeDialog">Cancel</button><button class="btn2" data-act="doNewMeals" style="background:var(--accent);color:var(--onAccent);border-color:var(--accent)">New plan</button></div>';
      if (g.type === 'createEx') {
        var cx = U.cx, ok = cx.n.trim() && cx.grp && cx.kind;
        body = '<h2 class="disp">Create an exercise</h2>' +
          '<div class="field"><label for="cx_n">Name</label><input id="cx_n" data-cx="n" type="text" value="' + esc(cx.n) + '" placeholder="For example: Hammer Strength incline press"></div>' +
          '<span class="small" style="font-weight:600">What does it work?</span><div class="chips">' + CX_GROUPS.map(function (gp) { return '<button class="chip' + (cx.grp === gp[0] ? ' on' : '') + '" data-act="cxGrp" data-v="' + gp[0] + '" aria-pressed="' + (cx.grp === gp[0]) + '" style="min-height:40px;padding:6px 12px">' + gp[1] + '</button>'; }).join('') + '</div>' +
          '<span class="small" style="font-weight:600">What kind?</span><div class="chips">' + CX_KINDS.map(function (kd) { return '<button class="chip' + (cx.kind === kd[0] ? ' on' : '') + '" data-act="cxKind" data-v="' + kd[0] + '" aria-pressed="' + (cx.kind === kd[0]) + '" style="min-height:40px;padding:6px 12px">' + kd[1] + '</button>'; }).join('') + '</div>' +
          '<div class="row">' + (cx.photo ? '<img src="' + cx.photo + '" alt="Your photo" style="width:72px;height:48px;object-fit:cover;border-radius:8px">' : '') + '<label class="btn2" style="flex:1;cursor:pointer">' + (cx.photo ? 'Change photo' : 'Add a photo (optional)') + '<input id="cxPhoto" type="file" accept="image/*" style="position:absolute;width:1px;height:1px;opacity:0"></label></div>' +
          '<div class="grid2"><button class="btn2" data-act="closeDialog">Cancel</button><button class="btn2" data-act="cxSave"' + (ok ? '' : ' disabled style="opacity:.5"') + ' style="background:var(--accent);color:var(--onAccent);border-color:var(--accent);font-weight:700">Add to workout</button></div>';
      }
      if (g.type === 'keepEx') {
        var kx = ex(g.id), dn = D.plan.days[D.session.dayIdx].name;
        body = '<h2 class="disp">Keep it in your plan?</h2><p style="margin:0"><b>' + esc(kx.n) + '</b> is in today\'s workout. Do you want it in <b>' + esc(dn) + '</b> from now on?</p>' +
          '<button class="choice" data-act="keepAdd"><b>Add it to ' + esc(dn) + '</b><span>Every time this workout comes up, as an extra exercise</span></button>' +
          '<button class="choice" data-act="keepReplace"><b>Replace an exercise</b><span>It takes another exercise\'s spot from now on</span></button>' +
          '<button class="btn2" data-act="closeDialog">Just today</button>';
      }
      if (g.type === 'replaceEx') {
        var rx = ex(g.id);
        body = '<h2 class="disp">Which one does it replace?</h2><span class="small muted">' + esc(rx.n) + ' takes its spot in ' + esc(D.plan.days[D.session.dayIdx].name) + ' from now on.</span>' +
          D.session.items.filter(function (x) { return !x.added && !x.filler && x.id !== g.id && x.key.indexOf('|done') < 0; }).map(function (x) { return exRow(x.origId, esc(rangeText(ex(x.origId), x.prm)), 'doReplace', x.key); }).join('') +
          '<button class="btn2" data-act="closeDialog">Cancel</button>';
      }
      if (g.type === 'effortLast') body = '<h2 class="disp">How was that last set?</h2><button class="choice" data-act="effLast" data-v="easy"><b>Easy</b><span>Reps came fast, more left in the tank</span></button><button class="choice" data-act="effLast" data-v="solid"><b>Solid</b><span>Challenging but smooth</span></button><button class="choice" data-act="effLast" data-v="grind"><b>Grind</b><span>The last reps were slow and tough</span></button>';
      if (g.type === 'reset') body = '<h2 class="disp">Reset everything?</h2><p style="margin:0">This deletes your plan, workout history, personal bests and settings from this phone. It can\'t be undone. Copy a backup first if you might want it back.</p><div class="grid2"><button class="btn2" data-act="closeDialog">Cancel</button><button class="btn2 danger" data-act="doReset">Reset</button></div>';
      if (g.type === 'welcome') body = '<h2 class="disp">Welcome back!</h2><p style="margin:0">It\'s been ' + (g.gap >= 14 ? Math.round(g.gap / 7) + ' weeks' : g.gap + ' days') + ' since your last workout. How do you want to start?</p>' +
        '<button class="choice" data-act="wb" data-v="ease"><b>Ease back in</b><span>Same plan, weights about ' + Math.round((1 - E.easeFactor(g.gap)) * 100) + '% lighter, then build back up</span></button>' +
        '<button class="choice" data-act="wb" data-v="restart"><b>Restart this plan</b><span>Same plan from Week 1</span></button>' +
        '<button class="choice" data-act="wb" data-v="new"><b>Make a new plan</b><span>Answer the setup questions again</span></button>';
      h += '<div class="shade center"' + (g.type === 'health' || g.type === 'welcome' || g.type === 'effortLast' ? '' : ' data-act="closeDialog"') + '><div class="dialog" data-stop="1" role="dialog" aria-modal="true">' + body + '</div></div>';
    }
    if (U.toast) h += '<div class="toast" role="status">' + esc(U.toast) + '</div>';
    return h;
  }
  var CX_GROUPS = [['hpush', 'Chest'], ['hpull', 'Back'], ['vpush', 'Shoulders'], ['squat', 'Quads'], ['hinge', 'Glutes and hamstrings'], ['bi', 'Biceps'], ['tri', 'Triceps'], ['core', 'Core'], ['calf', 'Calves']];
  var CX_KINDS = [['machine', 'Machine'], ['cable', 'Cable'], ['free', 'Free weights'], ['bw', 'Bodyweight']];
  function addToWorkout(id) {
    var s = D.session, x = ex(id);
    var prm = E.params(x, D.profile, x.p), pf = E.prefill(x, prm, D.hist, D.profile, activeEase());
    var item = { key: s.name + '|add|' + id, p: x.p, id: id, origId: id, added: true, alts: E.eligible(x.p, s.loc, D.profile).map(function (y) { return y.id; }).filter(function (y) { return y !== id; }), prm: prm, sets: pf.sets.map(function (y) { return { w: y.w, r: y.r, done: false }; }), tag: pf.tag, kind: pf.kind, swapped: false };
    s.items.splice(s.ex + 1, 0, item);
    s.ex += 1; s.restEnd = 0; U.frame = 0; U.sheet = null;
    save();
    U.dialog = { type: 'keepEx', id: id };
  }
  function shrinkPhoto(file, done) {
    var rd = new FileReader();
    rd.onload = function () {
      var im = new Image();
      im.onload = function () {
        var cv = document.createElement('canvas'); cv.width = 480; cv.height = 320;
        var r = Math.max(480 / im.width, 320 / im.height), w = im.width * r, h = im.height * r;
        cv.getContext('2d').drawImage(im, (480 - w) / 2, (320 - h) / 2, w, h);
        try { done(cv.toDataURL('image/jpeg', 0.72)); } catch (e) { done(null); }
      };
      im.onerror = function () { done(null); };
      im.src = rd.result;
    };
    rd.readAsDataURL(file);
  }
  function equipName(e) {
    var n = { bb: 'Barbell', db: 'Dumbbells', mach: 'Machine', cable: 'Cable', bw: 'Bodyweight', band: 'Resistance band', bar: 'Pull-up bar', dip: 'Dip bars', kb: 'Kettlebell', bench: 'Bench' };
    return e.e.map(function (x) { return n[x]; }).join(' + ');
  }

  // ---------- render ----------
  var lastRoute = '';
  function render() {
    migrate();
    document.body.className = D.theme === 'classic' ? 'classic' : '';
    try { document.querySelector('meta[name=theme-color]').setAttribute('content', D.theme === 'classic' ? '#F5F7F8' : '#0E1525'); } catch (e) {}
    var app = document.getElementById('app');
    var routeKey = U.route + '|' + U.tab + '|' + U.step;
    var sc = app.querySelector('.page, .wscroll');
    var keep = sc && routeKey === lastRoute ? sc.scrollTop : 0;
    var focusId = document.activeElement && document.activeElement.id;
    var html;
    if (U.route === 'workout' && !D.session) U.route = 'tabs';
    if (U.route === 'install') html = scrInstall();
    else if (U.route === 'setup') html = scrSetup();
    else if (U.route === 'reveal') html = scrReveal();
    else if (U.route === 'settings') html = scrSettings();
    else if (U.route === 'goals') html = scrGoals();
    else if (U.route === 'personalize') html = scrPersonalize();
    else if (U.route === 'nsetup') html = scrNSetup();
    else if (U.route === 'grocery') html = scrGrocery();
    else if (U.route === 'history') html = scrHistory();
    else if (U.route === 'preview') html = scrPreview();
    else if (U.route === 'workout') html = scrWorkout();
    else if (U.route === 'finish') html = scrFinish();
    else html = scrTabs();
    // Update banner sits above the screen (pushes it down) and is hidden during a workout.
    app.innerHTML = (U.upd && !D.session ? '<button class="updbar" data-act="swUpdate">Update ready, tap to refresh</button>' : '') + html + overlays();
    var sc2 = app.querySelector('.page, .wscroll');
    if (sc2) sc2.scrollTop = keep;
    if (focusId) { var f = document.getElementById(focusId); if (f && f.tagName === 'INPUT') { f.focus(); try { var v = f.value; f.value = ''; f.value = v; } catch (e) {} } }
    lastRoute = routeKey;
  }

  function checkWelcome() {
    if (U.route !== 'tabs' || D.session || !D.log.length || U.dialog || !lifts()) return;
    var last = D.log[D.log.length - 1].d, gap = E.daysBetween(last, today());
    if (gap >= 21 && D.wbSeen !== last) U.dialog = { type: 'welcome', gap: gap, last: last };
  }

  // ---------- events ----------
  document.addEventListener('input', function (e) {
    var f = e.target.getAttribute && e.target.getAttribute('data-f');
    if (f && U.draft) {
      U.draft[f] = e.target.value;
      var btn = document.getElementById('sNext'); if (btn) btn.disabled = !stepReady(U.draft, U.step);
      if (f === 'age') { var a = aboutValid(U.draft); var shown = !!document.querySelector('.page .warn'); if (a.young !== shown) render(); }
    }
  });
  document.addEventListener('input', function (e) {
    var axk = e.target.getAttribute && e.target.getAttribute('data-ax');
    if (axk && U.ax) { U.ax[axk] = e.target.value; var pc = document.getElementById('axPace'); if (pc) pc.textContent = axPreview(); var sb2 = document.getElementById('axSave'); if (sb2) sb2.disabled = !axValid(); }
    var gk = e.target.getAttribute && e.target.getAttribute('data-goal');
    if (gk) { var gp = gk.split(':'), gg = goalsOf(gp[0])[gp[1]], gv = +e.target.value; if (gg && gv > 0) { gg.target = Math.round(gv * 10) / 10; gg.touched = true; var gs = document.getElementById('gs_' + gp[0] + '_' + gp[1]); if (gs) gs.textContent = goalText(gp[1], gg); goalChanged(gp[0]); } }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'fq') { U.fq = e.target.value; U.fsel = null; render(); }
    if (e.target.id === 'axq') { U.axq = e.target.value; render(); }
    var cxf = e.target.getAttribute && e.target.getAttribute('data-cx');
    if (cxf && U.cx) { U.cx[cxf] = e.target.value; var sb = document.querySelector('[data-act=cxSave]'); if (sb) { var okk = U.cx.n.trim() && U.cx.grp && U.cx.kind; sb.disabled = !okk; sb.style.opacity = okk ? '' : '.5'; } }
    var nf = e.target.getAttribute && e.target.getAttribute('data-nf');
    if (nf && U.ndraft) U.ndraft[nf] = e.target.value;
  });
  document.addEventListener('change', function (e) {
    var id = e.target.id;
    if (id === 'cxPhoto' && e.target.files && e.target.files[0]) { shrinkPhoto(e.target.files[0], function (u) { if (u) { U.cx.photo = u; render(); } else toast('That photo couldn\'t be used'); }); }
    if (id === 'nDateIn' && e.target.value) { U.nDate = e.target.value > today() ? today() : e.target.value; render(); }
    if (id === 'restSel') { D.profile.restOverride = +e.target.value; save(); toast('Rest timer saved'); }
    if (id === 'progEx') { U.progEx = e.target.value; render(); }
    if (id === 'ytDont') U.ytCheck = e.target.checked;
  });
  document.addEventListener('click', function (e) {
    unlockAudio();
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    if ((act === 'closeSheet' || act === 'closeDialog') && el.classList.contains('shade') && e.target.closest('[data-stop]')) return;
    var d = U.draft, p = D.profile, s = D.session;
    switch (act) {
      case 'pwaInstall': if (U.bip) { var bp = U.bip; U.bip = null; bp.prompt(); bp.userChoice.then(function (r) { if (r.outcome === 'accepted') toast('Installed. Open it from your Home Screen'); }, function () {}); } break;
      case 'swUpdate': if (U.upd && !D.session) { U.reloading = true; U.upd.postMessage('skipWaiting'); } return;
      case 'installDone': D.installSeen = true; save(); U.route = 'setup'; U.step = 0; U.mode = 'first'; U.draft = newDraft(); break;
      case 'theme': D.theme = v; save(); break;
      case 'sBack': U.step = Math.max(0, U.step - 1); break;
      case 'cancelNew': U.route = U.mode === 'addWeights' ? 'settings' : 'tabs'; U.draft = null; break;
      case 'sAct': var ai0 = d.acts.indexOf(v); if (ai0 >= 0) d.acts.splice(ai0, 1); else d.acts.push(v); d.acts = orderActs(d.acts);
        if (v !== 'weights' && ai0 < 0 && d.goals[v] === undefined) d.goals[v] = newGoal(v, 'dist', 'week', d.cexp || d.exp, d.units); break;
      case 'sCexp': d.cexp = v; d.acts.forEach(function (x) { var g = d.goals[x]; if (g && !g.touched) g.target = E.goalSuggest(x, g.m, g.per, v, d.units); }); break;
      case 'sGoal': d.goal = v; break;
      case 'sExp': d.exp = v; if (!d.cexp) d.acts.forEach(function (x) { var g = d.goals[x]; if (g && !g.touched) g.target = E.goalSuggest(x, g.m, g.per, v, d.units); }); break;
      case 'sDays': if (d.days !== +v) { d.days = +v; d.wd = E.SPLITS[+v].wd.slice(); } break;
      case 'sWd': if (!toggleDay(d.wd, +v, d.days)) return; break;
      case 'pWd': if (!toggleDay(U.wdDraft, +v, p.days)) return; break;
      case 'pWdSave': p.wd = U.wdDraft.slice().sort(); D.plan.wd = p.wd.slice(); save(); toast('Training days saved'); return;
      case 'sLen': d.length = +v; break;
      case 'sLoc': d.loc = v; break;
      case 'sSex': d.sex = v; break;
      case 'sUnits':
        if (d.units !== v) {
          if (v === 'kg') { if (d.weight) d.weight = String(Math.round(d.weight * 0.4536)); if (d.ft) d.cm = String(Math.round(((+d.ft) * 12 + (+d.inch || 0)) * 2.54)); }
          else { if (d.weight) d.weight = String(Math.round(d.weight / 0.4536)); if (d.cm) { var inch = Math.round(d.cm / 2.54); d.ft = String(Math.floor(inch / 12)); d.inch = String(inch % 12); } }
          d.units = v;
          Object.keys(d.goals).forEach(function (x) { var g = d.goals[x]; if (g && g.m === 'dist') { g.target = g.touched ? Math.max(1, Math.round(g.target * (v === 'kg' ? 1.609 : 1 / 1.609))) : E.goalSuggest(x, 'dist', g.per, d.cexp || d.exp, v); g.unit = E.distUnit(v); } });
        }
        break;
      case 'sHealth': var parts = v.split(':'); d.health[parts[0]] = parts[1]; break;
      case 'sNext':
        if (!stepReady(d, U.step)) return;
        if (U.step < setupKeys(d).length - 1) { U.step++; break; }
        var wasAdd = U.mode === 'addWeights';
        finishSetup();
        if (D.profile.healthFlag && !wasAdd) U.dialog = { type: 'health' };
        break;
      case 'healthOk': U.dialog = null; break;
      case 'openDay': U.openDay = U.openDay === +v ? -1 : +v; break;
      case 'revealDone': U.route = 'tabs'; U.tab = 'home'; U.draft = null; break;
      case 'personalize': U.back = U.route; U.route = 'personalize'; U.wdDraft = null; break;
      case 'closePersonalize': U.route = U.back || 'tabs'; break;
      case 'pChip':
        var fv = v.split(':'), arr = p[fv[0]] = p[fv[0]] || [], ix = arr.indexOf(fv[1]);
        if (ix >= 0) arr.splice(ix, 1); else arr.push(fv[1]);
        save(); break;
      case 'pSet': var kv = v.split(':'); p[kv[0]] = kv[1]; save(); break;
      case 'pFin': p.finisher = v === '1'; save(); break;
      case 'logCardio': case 'logAct': U.ax = { act: (v && E.CARDIO[v]) ? v : (cActs()[0] || 'walk'), dist: '', min: '', sec: '', d: today(), feel: '' }; U.dialog = { type: 'act' }; break;
      case 'editAct': var ce = D.cardio.filter(function (x) { return x.id === v; })[0]; if (!ce) return; var cs0 = secsOf(ce);
        U.ax = { id: ce.id, act: ce.act, type: ce.type, dist: ce.dist ? String(ce.dist) : '', min: cs0 ? String(Math.floor(cs0 / 60)) : '', sec: cs0 % 60 ? String(cs0 % 60) : '', d: ce.d, feel: ce.feel || '' }; U.dialog = { type: 'act' }; break;
      case 'axAct': U.ax.act = v; break;
      case 'axFeel': U.ax.feel = U.ax.feel === v ? '' : v; break;
      case 'axSave': saveAct(); return;
      case 'kAdd': var kq = v.split(':'); D.kcalAdd[kq[0]] = +kq[1]; save(); toast('Added to that day\'s target'); break;
      case 'kUndo': delete D.kcalAdd[v]; save(); break;
      case 'axDel': if (!U.ax.del) { U.ax.del = true; break; } D.cardio = D.cardio.filter(function (x) { return x.id !== U.ax.id; }); U.dialog = null; save(); toast('Deleted'); return;
      case 'goals': U.back = U.route; U.route = 'goals'; break;
      case 'closeGoals': U.route = U.back && U.back !== 'goals' ? U.back : 'tabs'; break;
      case 'gOn': case 'gM': case 'gP': case 'gStep':
        var gq = v.split(':'), gw = gq[0], ga = gq[1], gx = gq[2], G = goalsOf(gw), cx0 = goalCtx(gw);
        if (act === 'gOn') G[ga] = gx === '1' ? (G[ga] || newGoal(ga, 'dist', 'week', cx0.exp, cx0.u)) : null;
        else if (!G[ga]) return;
        else if (act === 'gM' || act === 'gP') { if (act === 'gM') G[ga].m = gx; else G[ga].per = gx; G[ga].target = E.goalSuggest(ga, G[ga].m, G[ga].per, cx0.exp || 'beginner', cx0.u); G[ga].unit = E.distUnit(cx0.u); G[ga].touched = false; }
        else { var stp = G[ga].m === 'time' ? 15 : G[ga].m === 'dist' && G[ga].per === 'month' ? 5 : 1; G[ga].target = Math.max(1, Math.round((G[ga].target + (+gx) * stp) * 10) / 10); G[ga].touched = true; }
        goalChanged(gw); break;
      case 'actTog':
        var A0 = acts().slice(), wasOn = A0.indexOf(v) >= 0;
        if (wasOn) {
          if (A0.length === 1) { toast('Keep at least one thing to train'); return; }
          if (v === 'weights' && D.session) { toast('Finish or end your workout first'); return; }
          A0.splice(A0.indexOf(v), 1); p.acts = A0;
          toast(v === 'weights' ? 'Weights is off. Your plan and history are kept.' : E.CARDIO[v].label + ' is off. Your logs are kept.');
        } else if (v === 'weights') {
          if (!D.plan || !p.length || !p.days || !p.exp || !hasOpt(GOAL_OPTS, p.goal)) { U.route = 'setup'; U.mode = 'addWeights'; U.step = 0; U.draft = newDraft(); break; }
          p.acts = orderActs(A0.concat(['weights'])); toast('Weights is on. Your plan is back.');
        } else {
          p.acts = orderActs(A0.concat([v]));
          if (D.goals[v] === undefined) D.goals[v] = newGoal(v, 'dist', 'week', p.cexp || p.exp, p.units);
          toast(E.CARDIO[v].label + ' added. ' + goalText(v, D.goals[v]) + '. Change it in Activity goals.');
        }
        if (U.tab === 'workouts' && !lifts()) U.tab = 'home';
        p.cMinWk = E.cardioMinWk(D.goals, p.acts); save(); break;
      case 'cMin': U.cMin = +v; break;
      case 'cType': U.cType = v; break;
      case 'cSave': D.cardio.push({ d: today(), min: U.cMin, type: U.cType }); if (D.cardio.length > 400) D.cardio = D.cardio.slice(-400); U.dialog = null; save(); toast('Logged ' + U.cMin + ' min ' + U.cType.toLowerCase()); return;
      case 'startTimer': stageTimer(+v); return;
      case 'stopTimer': s.timerEnd = 0; save(); break;
      case 'check': s.checks = s.checks || {}; s.checks[v] = !s.checks[v]; save(); break;
      case 'warmDone': s.warmDone = true; s.stage = 'lift'; s.timerEnd = 0; s.readyAt = Date.now(); U.frame = 0; save(); break;
      case 'warmSkip': s.stage = 'lift'; s.timerEnd = 0; s.readyAt = Date.now(); U.frame = 0; save(); break;
      case 'finStart': var fpa = finPlan(); s.fin.phase = 'work'; s.fin.end = Date.now() + fpa.work * 1000; save(); break;
      case 'finPause': s.fin.was = s.fin.phase; s.fin.left = Math.max(1, Math.ceil((s.fin.end - Date.now()) / 1000)); s.fin.phase = 'paused'; save(); break;
      case 'finResume': s.fin.phase = s.fin.was || 'work'; s.fin.end = Date.now() + s.fin.left * 1000; save(); break;
      case 'finSkip': s.stage = 'cool'; s.fin = null; save(); break;
      case 'coolDone': s.coolDone = true; finishWorkout(); return;
      case 'coolSkip': finishWorkout(); return;
      case 'tab': U.tab = v; U.route = 'tabs'; break;
      case 'settings': U.route = 'settings'; U.exportText = ''; U.importOpen = false; break;
      case 'closeSettings': U.route = 'tabs'; break;
      case 'todayLoc': U.todayLoc = v; break;
      case 'preview': U.pDay = +v; U.pLoc = U.todayLoc || p.loc; U.route = 'preview'; break;
      case 'pLoc': U.pLoc = v; U.todayLoc = v; break;
      case 'closePreview': U.route = 'tabs'; break;
      case 'start': startWorkout(U.pDay, U.pLoc); break;
      case 'resume': U.route = 'workout'; U.frame = 0; break;
      case 'flip': U.frame = 1 - U.frame; break;
      case 'w-': editSet('w', -1); return;
      case 'w+': editSet('w', 1); return;
      case 'r-': editSet('r', -1); return;
      case 'r+': editSet('r', 1); return;
      case 'log': logSet(); return;
      case 'undo': var it0 = cur(); revertEffort(it0, +v); it0.sets[+v].e = ''; it0.sets[+v].done = false; if (s.lastSet && s.items[s.lastSet.ex] === it0 && s.lastSet.i === +v) s.lastSet = null; updateCarry(it0); save(); toast('Set ' + (+v + 1) + ' reopened'); return;
      case 'effort': applyEffort(v); return;
      case 'keepSet': keepSet(); return;
      case 'keepItem': keepItem(); return;
      case 'effLast': U.dialog = null; applyEffort(v); afterLift(); return;
      case 'rest': s.restEnd += (+v) * 1000; if (+v > 0) s.restTotal = Math.max(s.restTotal, Math.ceil((s.restEnd - Date.now()) / 1000)); if (s.restEnd <= Date.now()) { endRest(); return; } save(); break;
      case 'skipRest': endRest(); return;
      case 'goEx': s.ex = +v; if (s.restEnd) s.readyAt = Date.now(); s.restEnd = 0; U.sheet = null; U.frame = 0; save(); break;
      case 'sheet': U.sheet = v; break;
      case 'closeSheet': U.sheet = null; break;
      case 'swapTo': doSwap(v); return;
      case 'yt': U.dialog = { type: 'yt' }; U.ytCheck = false; break;
      case 'ytGo': if (U.ytCheck) { D.ytSkip = true; save(); } U.dialog = null; setTimeout(render, 0); return;
      case 'alwaysYes': D.prefs[U.dialog.lk] = U.dialog.to; save(); var nm = ex(U.dialog.to).n; U.dialog = null; toast('Saved. ' + nm + ' is now part of your plan'); return;
      case 'closeDialog': U.dialog = null; break;
      case 'leave': U.dialog = { type: 'leave' }; break;
      case 'pauseExit': U.dialog = null; s.restEnd = 0; save(); U.route = 'tabs'; U.tab = 'home'; break;
      case 'finishNow': U.dialog = null; finishWorkout(); return;
      case 'askDiscard': U.dialog = { type: 'discard' }; break;
      case 'discard': U.dialog = null; D.session = null; save(); U.route = 'tabs'; U.tab = 'home'; toast('Workout discarded'); return;
      case 'feel': D.log[U.finishIdx].feel = v; save(); break;
      case 'finishDone': U.route = 'tabs'; U.tab = 'home'; break;
      case 'extendPlan': D.plan.weeks += 8; save(); break;
      case 'newPlan': U.route = 'setup'; U.mode = 'new'; U.step = 0; U.draft = newDraft(); U.dialog = null; break;
      case 'askRestart': U.dialog = { type: 'restart' }; break;
      case 'doRestart': D.plan.start = today(); D.plan.next = 0; D.ease = null; U.dialog = null; save(); U.route = 'tabs'; U.tab = 'home'; toast('Plan restarted at Week 1'); return;
      case 'askReset': U.dialog = { type: 'reset' }; break;
      case 'doReset': var th = D.theme; D = blank(); D.theme = th; D.installSeen = true; save(); U.dialog = null; U.route = 'setup'; U.mode = 'first'; U.step = 0; U.draft = newDraft(); break;
      case 'export': U.exportText = JSON.stringify(D); U.importOpen = false; break;
      case 'copyExport':
        var box = document.getElementById('exportBox');
        try { navigator.clipboard.writeText(U.exportText).then(function () { toast('Backup copied'); }, function () { box.select(); toast('Select all and copy the text above'); }); }
        catch (x) { box.select(); toast('Select all and copy the text above'); }
        return;
      case 'import': U.importOpen = true; U.exportText = ''; break;
      case 'doImport':
        try {
          var data = JSON.parse(document.getElementById('importBox').value);
          if (!data || !data.profile || !data.hist || !(data.plan || (data.profile.acts && data.profile.acts.indexOf('weights') < 0))) throw new Error('bad');
          D = Object.assign(blank(), data); migrate(); D.session = null; Object.keys(D.custom || {}).forEach(function (k) { E.register(D.custom[k]); }); save(); U.importOpen = false; U.route = 'tabs'; U.tab = 'home'; toast('Backup restored');
        } catch (x) { toast('That doesn\'t look like a backup from this app'); }
        return;
      case 'bwShow': D.showBW = v === '1'; save(); break;
      case 'nSetup': U.nBack = U.route; U.route = 'nsetup'; U.nstep = 0; U.ndraft = newNDraft(); break;
      case 'nsBack': if (U.nstep > 0) U.nstep--; else U.route = U.nBack === 'settings' ? 'settings' : 'tabs'; break;
      case 'nsExit': U.route = U.nBack === 'settings' ? 'settings' : 'tabs'; break;
      case 'nutriShow': D.hideNutri = v === '0'; save(); break;
      case 'nsDiet': U.ndraft.diet = v; break;
      case 'nsAll': var al = U.ndraft.allergies, ai = al.indexOf(v); if (ai >= 0) al.splice(ai, 1); else al.push(v); break;
      case 'nsMeals': U.ndraft.meals = +v; break;
      case 'nsSnack': U.ndraft.snack = v === '1'; break;
      case 'nsCook': U.ndraft.cook = v; break;
      case 'nsBudget': U.ndraft.budget = v; break;
      case 'nsTrack': U.ndraft.track = v; break;
      case 'nsNext':
        if (!nReady(U.ndraft, U.nstep)) return;
        if (U.nstep < NSTEPS - 1) { U.nstep++; break; }
        var nd = U.ndraft, old = D.nprof;
        D.nprof = { diet: nd.diet, allergies: nd.allergies.slice(), avoid: String(nd.avoid || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean), meals: nd.meals, snack: nd.snack, cook: nd.cook, budget: nd.budget, track: nd.track };
        var same = old && ['diet', 'meals', 'snack', 'cook', 'budget'].every(function (k) { return old[k] === D.nprof[k]; }) && old.allergies.join() === D.nprof.allergies.join() && old.avoid.join() === D.nprof.avoid.join();
        if (!same || !D.mplan) D.mplan = N.makePlan(D.nprof, (Date.now() % 1000000) + 1);
        save(); U.route = 'tabs'; U.tab = 'nutrition'; U.nView = 'day'; U.nDate = today();
        toast(same ? 'Preferences saved' : 'Your weekly meal plan is ready'); return;
      case 'nView': U.nView = v; if (v === 'month') U.nMonth = U.nDate.slice(0, 7); break;
      case 'nDay': var nd2 = E.addDays(U.nDate, +v); if (nd2 <= today()) U.nDate = nd2; break;
      case 'nWeek': var nw = E.addDays(U.nDate, +v); U.nDate = nw > today() ? today() : nw; break;
      case 'nMonth': U.nMonth = v; break;
      case 'openDay': U.nDate = v; U.nView = 'day'; break;
      case 'chipF': var cp = v.split('|'); U.chip = U.chip || {}; U.chip[cp[0]] = +cp[1]; break;
      case 'ate': var ap = v.split('|'), am = mealsFor(ap[0]).filter(function (m) { return m.key === ap[1]; })[0];
        if (am && am.rid && !mealEntry(ap[0], ap[1])) { logMeal(ap[0], am, (U.chip && U.chip[ap[0] + ap[1]]) || 1); toast('Logged ' + N.RC[am.rid].n); return; } break;
      case 'skipMeal': var sp = v.split('|'); if (!mealEntry(sp[0], sp[1])) addEntry(sp[0], { t: 'skip', slot: sp[1] }); break;
      case 'unlog': var up = v.split('|'); D.food[up[0]] = entries(up[0]).filter(function (e) { return !((e.t === 'meal' || e.t === 'skip') && e.slot === up[1]); }); save(); break;
      case 'rmEntry': var rp = v.split('|'); D.food[rp[0]] = entries(rp[0]).filter(function (e, i) { return i !== +rp[1]; }); save(); break;
      case 'addFood': var fp2 = v.split('|'); U.nAddDate = fp2[0]; U.nAddSlot = fp2[1] || ''; U.sheet = 'addFood'; U.fq = ''; U.fsel = null; U.fserv = 1; break;
      case 'fPick': U.fsel = U.fsel === v ? null : v; U.fserv = 1; break;
      case 'fServ': U.fserv = +v; break;
      case 'fAdd':
        var fe = N.foodEntry(U.fsel, U.fserv || 1);
        if (U.nAddSlot) { fe.slot2 = U.nAddSlot; }
        addEntry(U.nAddDate, fe);
        if (U.nAddSlot && !mealEntry(U.nAddDate, U.nAddSlot)) addEntry(U.nAddDate, { t: 'skip', slot: U.nAddSlot, other: true });
        U.sheet = null; toast('Added ' + fe.name); return;
      case 'quickAdd': U.sheet = null; U.dialog = { type: 'quick', ds: v || U.nDate }; break;
      case 'qaSave':
        var qk = parseFloat((document.getElementById('qa_k') || {}).value) || 0, qp = parseFloat((document.getElementById('qa_p') || {}).value) || 0, qn = ((document.getElementById('qa_n') || {}).value || '').trim();
        if (!qk && !qp) { toast('Enter calories or protein'); return; }
        addEntry(U.dialog.ds, { t: 'quick', name: qn || 'Quick add', k: Math.round(qk), p: Math.round(qp * 10) / 10 }); U.dialog = null; toast('Added'); return;
      case 'recipe': var rp2 = v.split('|'), rm = mealsFor(rp2[0]).filter(function (m) { return m.key === rp2[1]; })[0]; if (rm && rm.rid) { U.rec = { rid: rm.rid, mult: rm.mult }; U.sheet = 'recipe'; } break;
      case 'swapMeal': U.swapKey = v; U.sheet = 'swapMeal'; break;
      case 'swapTo2':
        var tm = mealsFor(U.nDate).filter(function (m) { return m.key === U.swapKey; })[0];
        var pool = D.mplan.pools[U.swapKey]; pool[tm && tm.pos != null ? tm.pos : 0] = v; save(); U.sheet = null; toast('Swapped in your weekly plan'); return;
      case 'askNewMeals': U.dialog = { type: 'newMeals' }; break;
      case 'doNewMeals': D.mplan = N.makePlan(D.nprof, (Date.now() % 1000000) + 7); D.groc = null; save(); U.dialog = null; toast('New meal plan ready'); return;
      case 'grocery': U.route = 'grocery'; break;
      case 'history': U.route = 'history'; U.hMonth = today().slice(0, 7); U.hDay = null; break;
      case 'closeHistory': U.route = 'tabs'; U.tab = 'progress'; break;
      case 'hMonth': U.hMonth = v; U.hDay = null; break;
      case 'hDay': U.hDay = U.hDay === v ? null : v; break;
      case 'addEx': U.sheet = 'addEx'; U.axq = ''; break;
      case 'axPick': addToWorkout(v); break;
      case 'cxStart': U.cx = { n: (U.axq || '').trim(), grp: '', kind: '', photo: null }; U.sheet = null; U.dialog = { type: 'createEx' }; break;
      case 'cxGrp': U.cx.grp = v; break;
      case 'cxKind': U.cx.kind = v; break;
      case 'cxSave':
        var c0 = U.cx; if (!(c0.n.trim() && c0.grp && c0.kind)) return;
        var kd = { machine: [['mach'], 10, 50], cable: [['cable'], 5, 30], free: [['db'], 5, 20], bw: [['bw'], 0, 0] }[c0.kind];
        var nid = 'c_' + Date.now().toString(36);
        var nx = { id: nid, n: c0.n.trim().slice(0, 60), p: c0.grp, e: kd[0], lv: 1, j: [], s: kd[1], st: kd[2], each: false, cmp: ['squat', 'hinge', 'hpush', 'vpush', 'hpull', 'vpull'].indexOf(c0.grp) >= 0 && c0.kind !== 'bw', sec: false, how: [], custom: true, kind: c0.kind, photo: c0.photo || null };
        D.custom[nid] = nx; E.register(nx); U.dialog = null; addToWorkout(nid); break;
      case 'keepAdd': var kd2 = D.plan.days[D.session.dayIdx]; kd2.slots.push({ p: ex(U.dialog.id).p, v: 0, id: U.dialog.id }); var kn = kd2.name; U.dialog = null; save(); toast('Added to ' + kn + ' from now on'); return;
      case 'keepReplace': U.dialog = { type: 'replaceEx', id: U.dialog.id }; break;
      case 'doReplace': D.prefs[v + '|' + D.session.loc] = U.dialog.id; var rn = ex(U.dialog.id).n; U.dialog = null; save(); toast(rn + ' takes that spot from now on'); return;
      case 'closeGrocery': U.route = 'tabs'; U.tab = 'nutrition'; break;
      case 'grocCheck': D.groc.checked[v] = !D.groc.checked[v]; save(); break;
      case 'copyGroc': var gt = grocText(); try { navigator.clipboard.writeText(gt).then(function () { toast('List copied'); }, function () { toast('Copying isn\'t allowed here'); }); } catch (x) { toast('Copying isn\'t allowed here'); } return;
      case 'hideBW': D.showBW = false; save(); toast('Body weight hidden. Turn it back on in Settings'); return;
      case 'saveBW':
        var bv = parseFloat((document.getElementById('bwIn') || {}).value);
        if (!(bv > 20 && bv < 1000)) { toast('Enter your weight in ' + units()); return; }
        D.bw = D.bw.filter(function (x) { return x.d !== today(); }); D.bw.push({ d: today(), w: bv }); save(); toast('Saved'); return;
      case 'wb':
        D.wbSeen = U.dialog.last;
        if (v === 'ease') { D.ease = { factor: E.easeFactor(U.dialog.gap), done: {}, until: E.addDays(today(), 21) }; U.dialog = null; save(); toast('Easing back in: weights start lighter'); return; }
        if (v === 'restart') { D.plan.start = today(); D.plan.next = 0; U.dialog = null; save(); toast('Plan restarted at Week 1'); return; }
        U.dialog = null; save(); U.route = 'setup'; U.mode = 'new'; U.step = 1; U.draft = newDraft(); break;
    }
    if (U.route === 'tabs') checkWelcome();
    render();
  });

  // ---------- timers ----------
  setInterval(function () {
    var s = D.session;
    if (!s || U.route !== 'workout') return;
    if (s.stage === 'fin') {
      finTick();
      var f = s.fin, ft = document.getElementById('ftimer');
      if (f && ft && (f.phase === 'work' || f.phase === 'easy')) ft.textContent = fmtT(Math.max(0, Math.ceil((f.end - Date.now()) / 1000)));
    }
    if ((s.stage === 'warm' || s.stage === 'cool') && s.timerEnd) {
      var sl = Math.ceil((s.timerEnd - Date.now()) / 1000);
      if (sl <= 0) { s.timerEnd = 0; beep(); try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {} save(); render(); toast('Time\'s up'); return; }
      var st = document.getElementById('stimer'); if (st) st.textContent = fmtT(sl);
    }
    if (s.restEnd) {
      var left = Math.ceil((s.restEnd - Date.now()) / 1000);
      if (left <= 0) { endRest(); return; }
      var t = document.getElementById('timer'); if (t) t.textContent = fmtT(left);
      var b = document.getElementById('restbar'); if (b) b.style.width = Math.round(left / Math.max(1, s.restTotal) * 100) + '%';
    }
    var el = document.getElementById('elapsed'); if (el) el.textContent = fmtT((Date.now() - s.started) / 1000) + ' elapsed';
  }, 250);
  setInterval(function () {
    var s = D.session;
    if (!s || U.route !== 'workout' || (s.stage && s.stage !== 'lift') || s.restEnd || U.sheet || U.dialog || reduceMotion()) return;
    U.frame = 1 - U.frame;
    var im = document.getElementById('photo'), c = document.getElementById('photoC'), it = cur();
    if (im) { im.src = img(it.id, U.frame); im.alt = ex(it.id).n + ', ' + (U.frame ? 'end' : 'start') + ' position'; }
    if (c) c.textContent = U.frame ? 'End' : 'Start';
  }, 1400);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && D.session && D.session.restEnd && Date.now() >= D.session.restEnd) endRest(); });

  // ---------- version (from sw.js) ----------
  function askVersion(w) {
    if (!w || !window.MessageChannel) return;
    var ch = new MessageChannel();
    ch.port1.onmessage = function (e) { if (e.data && e.data.version) { U.ver = e.data.version; render(); } };
    try { w.postMessage('version', [ch.port2]); } catch (e) {}
  }
  function verLine() {
    var t = U.ver ? 'Version ' + U.ver : (U.swOff ? 'Version: preview (offline mode off here)' : 'Version: checking…');
    if (U.upd) t += ' · update ready';
    return '<p class="small muted" style="margin:0;text-align:center">' + esc(t) + '</p>';
  }

  // ---------- offline mode and updates ----------
  // Android: Chrome offers an install prompt; keep it for the Install app button.
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); U.bip = e; render(); });
  window.addEventListener('appinstalled', function () { U.bip = null; render(); });
  var topLevel = true; try { topLevel = window.top === window; } catch (e) { topLevel = false; }
  if (!('serviceWorker' in navigator) || !topLevel) U.swOff = true;
  if ('serviceWorker' in navigator && topLevel) {
    var waitFor = function (w) { if (!w) return; if (w.state === 'installed') { U.upd = w; render(); } else w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) { U.upd = w; render(); } }); };
    navigator.serviceWorker.ready.then(function (reg) { askVersion(reg.active); });
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      if (reg.waiting && navigator.serviceWorker.controller) waitFor(reg.waiting);
      reg.addEventListener('updatefound', function () { if (navigator.serviceWorker.controller) waitFor(reg.installing); });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(function () {}); });
    }).catch(function () {});
    // Reload only after the user tapped the banner, and never during a workout.
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (U.reloading && !D.session) location.reload(); });
  }

  window.__app = { D: function () { return D; }, U: U, render: render, setData: function (x) { D = Object.assign(blank(), x); migrate(); save(); }, E: E };
  checkWelcome();
  render();
})();
