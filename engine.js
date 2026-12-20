// Plan generator, exercise picking, progression and targets.
// Pure functions only, so they can be tested without a browser.
var ENG = (function () {
  var LIBR = (typeof LIB !== 'undefined') ? LIB : [];
  var BY_ID = {};
  LIBR.forEach(function (x, i) { x.ix = i; BY_ID[x.id] = x; });

  var PAT = { squat: 'Squat', hinge: 'Hip hinge', lunge: 'Lunge', hpush: 'Chest press', vpush: 'Shoulder press', hpull: 'Row', vpull: 'Pull-down', core: 'Core', tri: 'Triceps', bi: 'Biceps', delt: 'Side delts', rear: 'Rear delts', calf: 'Calves' };
  var FALLBACK = { vpull: 'hpull', vpush: 'hpush' };
  var GYM_EQUIP = ['bw', 'bb', 'db', 'mach', 'cable', 'bar', 'dip', 'kb', 'band', 'bench'];
  var FOCUS = { chest: ['hpush'], back: ['hpull', 'vpull'], shoulders: ['vpush', 'delt', 'rear'], arms: ['bi', 'tri'], legs: ['squat', 'lunge', 'calf'], glutes: ['hinge', 'lunge'], core: ['core'] };
  var JOINTS = { knees: 'knee', 'lower back': 'back', shoulders: 'shoulder', wrists: 'wrist' };

  function T(name, list) { return { name: name, slots: list.map(function (s) { return { p: s[0], v: s[1] }; }) }; }
  function shift(t, name) { return { name: name, slots: t.slots.map(function (s) { return { p: s.p, v: s.v + 1 }; }) }; }
  var FB_A = T('Full body A', [['squat', 0], ['hpush', 0], ['hpull', 0], ['lunge', 0], ['core', 0], ['delt', 0], ['bi', 0]]);
  var FB_B = T('Full body B', [['hinge', 0], ['vpush', 0], ['vpull', 0], ['squat', 1], ['core', 1], ['tri', 0], ['calf', 0]]);
  var FB_C = T('Full body C', [['hinge', 2], ['hpush', 1], ['vpull', 1], ['lunge', 1], ['core', 2], ['rear', 0], ['bi', 1]]);
  var UA = T('Upper body A', [['hpush', 0], ['hpull', 0], ['vpush', 0], ['vpull', 0], ['tri', 0], ['bi', 0], ['delt', 0]]);
  var LA = T('Lower body A', [['squat', 0], ['hinge', 0], ['lunge', 0], ['calf', 0], ['core', 0], ['hinge', 3]]);
  var UB = T('Upper body B', [['vpull', 1], ['hpush', 1], ['hpull', 1], ['vpush', 1], ['delt', 0], ['rear', 0], ['bi', 1]]);
  var LB = T('Lower body B', [['hinge', 2], ['squat', 1], ['lunge', 1], ['calf', 1], ['core', 1], ['hinge', 1]]);
  var PUSH = T('Push', [['hpush', 0], ['vpush', 0], ['hpush', 1], ['delt', 0], ['tri', 0], ['tri', 1], ['core', 0]]);
  var PULL = T('Pull', [['vpull', 0], ['hpull', 0], ['hpull', 1], ['rear', 0], ['bi', 0], ['bi', 1], ['core', 1]]);
  var LEGS = T('Legs', [['squat', 0], ['hinge', 0], ['lunge', 0], ['calf', 0], ['hinge', 2], ['core', 2]]);
  var SPLITS = {
    2: { name: 'Full body, 2 days', days: [FB_A, FB_B], wd: [1, 4] },
    3: { name: 'Full body, 3 days', days: [FB_A, FB_B, FB_C], wd: [1, 3, 5] },
    4: { name: 'Upper / lower, 4 days', days: [UA, LA, UB, LB], wd: [1, 2, 4, 5] },
    5: { name: 'Push / pull / legs + upper / lower', days: [PUSH, PULL, LEGS, UB, LB], wd: [1, 2, 3, 5, 6] },
    6: { name: 'Push / pull / legs, twice a week', days: [PUSH, PULL, LEGS, shift(PUSH, 'Push 2'), shift(PULL, 'Pull 2'), shift(LEGS, 'Legs 2')], wd: [1, 2, 3, 4, 5, 6] }
  };
  var SLOTS_BY_LEN = { 30: 4, 45: 5, 60: 6, 75: 7 };
  var CORE_DAYS = { 2: [0, 1], 3: [0, 1, 2], 4: [0, 1, 3], 5: [0, 2, 4], 6: [1, 3, 5] };
  var GOALS = {
    muscle: { label: 'Build muscle', main: [3, 8, 12], acc: [3, 8, 12], rest: [90, 75] },
    fatloss: { label: 'Lose fat', main: [3, 10, 15], acc: [3, 10, 15], rest: [60, 60] },
    strength: { label: 'Get stronger', main: [4, 4, 6], acc: [3, 8, 12], rest: [150, 90] },
    general: { label: 'General fitness', main: [3, 8, 12], acc: [3, 8, 12], rest: [75, 60] },
    race: { label: 'Train for a race or distance', main: [3, 8, 12], acc: [3, 8, 12], rest: [75, 60] }
  };

  // ---------- dates ----------
  function ds(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return ds(d); }
  function weekStart(s) { var d = parse(s); var wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return ds(d); }

  // ---------- plan ----------
  function generatePlan(profile, today) {
    var sp = SPLITS[profile.days] || SPLITS[3];
    var wd = (profile.wd && profile.wd.length === sp.days.length) ? profile.wd.slice().sort() : sp.wd.slice();
    // Direct core work on 2-3 days a week, spread out (most guidance: 2-3 focused core sessions weekly).
    var coreDays = CORE_DAYS[sp.days.length] || [0, 1];
    var k = 0;
    var days = sp.days.map(function (d, i) {
      var slots = d.slots.filter(function (s) { return s.p !== 'core'; });
      if (coreDays.indexOf(i) >= 0) slots.push({ p: 'core', v: k++ });
      return { name: d.name, slots: slots };
    });
    return { split: sp.name, days: days, wd: wd, start: today || ds(), weeks: 8, next: 0 };
  }

  function equipFor(loc, profile) {
    if (loc === 'gym') return GYM_EQUIP;
    return ['bw'].concat(profile.homeEquip || []);
  }
  function rank(x, loc) {
    var e = x.e[0];
    if (loc === 'gym') return { bw: 3, band: 2, kb: 1 }[e] || 0;
    return { bw: 2, band: 1 }[e] || 0;
  }
  function eligible(p, loc, profile) {
    var eq = equipFor(loc, profile);
    var bad = (profile.injuries || []).map(function (k) { return JOINTS[k]; });
    var avoid = profile.avoid || [];
    var list = LIBR.filter(function (x) {
      return x.p === p && x.e.every(function (e) { return eq.indexOf(e) >= 0; }) &&
        !x.j.some(function (j) { return bad.indexOf(j) >= 0; }) && avoid.indexOf(x.id) < 0;
    });
    var beginner = profile.exp === 'beginner';
    if (beginner && list.some(function (x) { return x.lv === 1; })) list = list.filter(function (x) { return x.lv === 1; });
    return list.sort(function (a, b) { return (rank(a, loc) - rank(b, loc)) || (a.ix - b.ix); });
  }
  function params(ex, profile, p) {
    var g = GOALS[profile.goal] || GOALS.general;
    var base = ex.cmp ? g.main : g.acc;
    var sets = base[0], lo = base[1], hi = base[2];
    if (ex.sec) { lo = 20; hi = 45; }
    else if (!(ex.s > 0)) { lo = Math.max(lo, 8); hi = Math.max(hi, 15); }
    if (profile.exp === 'beginner') sets = Math.min(sets, 3);
    if (profile.exp === 'advanced' && ex.cmp && !ex.sec && ex.s > 0) {
      sets += 1;
      if (profile.goal === 'strength') { lo = 3; hi = 5; }
    }
    var focus = profile.focus || [];
    if (focus.some(function (f) { return (FOCUS[f] || []).indexOf(p) >= 0; })) sets += 1;
    var rest = profile.restOverride || (ex.cmp ? g.rest[0] : g.rest[1]);
    return { sets: sets, lo: lo, hi: hi, rest: rest };
  }
  // Fill each slot of a day with an exercise for this location.
  function buildDay(plan, dayIdx, loc, profile, prefs, feel) {
    var day = plan.days[dayIdx % plan.days.length];
    // Lifting time left after the warm-up, cool-down and any cardio finisher.
    var budget = (profile.length || 45) * 60 - 600 - (finisherOn(profile) ? finisher(profile, loc).secs + 60 : 0);
    var used = {}, out = [], spent = 0, skipped = 0, fullBudget = budget;
    // Core is protected: pick it first and reserve its time so the time fitting never cuts it.
    var coreIdx = -1, coreItem = null;
    for (var ci = 0; ci < day.slots.length; ci++) if (day.slots[ci].p === 'core') { coreIdx = ci; break; }
    if (coreIdx >= 0) {
      var cc = eligible('core', loc, profile);
      if (cc.length) {
        var ckey = day.name + '|' + coreIdx, cpref = prefs && prefs[ckey + '|' + loc];
        var cx = cpref && BY_ID[cpref], ceq = equipFor(loc, profile);
        var cpick = (cpref && cc.filter(function (x) { return x.id === cpref; })[0]) || (cx && (profile.avoid || []).indexOf(cx.id) < 0 && cx.e.every(function (q) { return ceq.indexOf(q) >= 0; }) ? cx : null) || cc[day.slots[coreIdx].v % cc.length];
        var cprm = params(cpick, profile, 'core');
        used[cpick.id] = 1; budget -= exSecs(cprm);
        coreItem = { key: ckey, p: 'core', id: cpick.id, alts: cc.filter(function (x) { return x.id !== cpick.id; }).map(function (x) { return x.id; }), prm: cprm };
      }
    }
    function fits(prm) { return out.length < 3 || spent + exSecs(prm) <= budget * 1.08; }
    var eq = equipFor(loc, profile), avoid = profile.avoid || [];
    function usable(x) { return x && !used[x.id] && avoid.indexOf(x.id) < 0 && x.e.every(function (q) { return eq.indexOf(q) >= 0; }); }
    function add(key, p, pick, cands, filler) {
      var prm = params(pick, profile, p);
      used[pick.id] = 1; spent += exSecs(prm);
      var o = { key: key, p: p, id: pick.id, alts: cands.filter(function (x) { return x.id !== pick.id; }).map(function (x) { return x.id; }), prm: prm };
      if (filler) o.filler = true;
      out.push(o);
    }
    for (var i = 0; i < day.slots.length; i++) {
      var s = day.slots[i], key = day.name + '|' + i, p = s.p, v = s.v;
      if (p === 'core') continue;
      if (s.id) { // an exercise the person added to this day
        var mine = BY_ID[s.id];
        if (usable(mine) && fits(params(mine, profile, mine.p))) add(key, mine.p, mine, [mine].concat(eligible(mine.p, loc, profile)), false);
        continue;
      }
      var cands = eligible(p, loc, profile);
      if (!cands.length && FALLBACK[p]) { p = FALLBACK[p]; v = v + 1; cands = eligible(p, loc, profile); }
      var free = cands.filter(function (x) { return !used[x.id]; });
      if (!free.length) { skipped++; continue; }
      var pref = prefs && prefs[key + '|' + loc];
      var pick = pref ? (free.filter(function (x) { return x.id === pref; })[0] || (usable(BY_ID[pref]) ? BY_ID[pref] : null)) : null;
      if (!pick) { var want = cands[v % cands.length]; pick = used[want.id] ? free[v % free.length] : want; }
      if (!fits(params(pick, profile, p))) break;
      add(key, p, pick, cands, false);
    }
    // Slots that need equipment the person doesn't have get other work they can do, if there's time.
    var extra = ['lunge', 'hinge', 'squat', 'hpull', 'hpush', 'vpush'];
    for (var k = 0; k < extra.length && skipped > 0; k++) {
      var c2 = eligible(extra[k], loc, profile).filter(function (x) { return !used[x.id]; });
      if (!c2.length || !fits(params(c2[0], profile, extra[k]))) continue;
      add(day.name + '|x' + extra[k], extra[k], c2[0], eligible(extra[k], loc, profile), true);
      skipped--;
    }
    if (coreItem) out.push(coreItem);
    // Time to spare (often after shorter rests): first one extra set on the main lifts, then an extra exercise.
    function used2() { return out.reduce(function (a, x) { return a + exSecs(x.prm); }, 0); }
    var cap = profile.exp === 'beginner' ? 4 : 5;
    out.forEach(function (x) {
      var setSecs = 35 + x.prm.rest;
      if (BY_ID[x.id].cmp && x.prm.sets < cap && used2() + setSecs <= fullBudget) { x.prm.sets += 1; x.prm.extra = true; }
    });
    var focusP = [];
    (profile.focus || []).forEach(function (f) { (FOCUS[f] || []).forEach(function (q) { focusP.push(q); }); });
    var extraP = focusP.concat(['delt', 'bi', 'tri', 'rear', 'calf']);
    var added = 0;
    for (var q = 0; q < extraP.length && added < 2; q++) {
      if (out.some(function (x) { return x.p === extraP[q]; })) continue;
      var c3 = eligible(extraP[q], loc, profile).filter(function (x) { return !used[x.id]; });
      if (!c3.length) continue;
      var prm3 = params(c3[0], profile, extraP[q]);
      if (used2() + exSecs(prm3) > fullBudget) continue;
      used[c3[0].id] = 1; added++;
      var o3 = { key: day.name + '|e' + extraP[q], p: extraP[q], id: c3[0].id, alts: eligible(extraP[q], loc, profile).filter(function (x) { return x.id !== c3[0].id; }).map(function (x) { return x.id; }), prm: prm3, extraEx: true };
      out.splice(coreItem ? out.length - 1 : out.length, 0, o3);
    }
    // Short sessions: trim to 3 sets and shorter rests so the minimum 3 exercises still fit.
    var limit = fullBudget * 1.08;
    function total() { return out.reduce(function (a, x) { return a + exSecs(x.prm); }, 0); }
    // Last 3 felt hard: one fewer set on the extra exercises (not the main lifts), and 15 seconds more rest where it fits the time.
    if (feel === 'hard') {
      var before = total();
      out.forEach(function (x) { x.prm.feelHard = true; if (!BY_ID[x.id].cmp && x.p !== 'core' && x.prm.sets > 2) x.prm.sets -= 1; });
      var room = Math.max(fullBudget, before);
      out.forEach(function (x) { if (total() + x.prm.sets * 15 <= room) x.prm.restAdd = 15; });
    }
    // Last 3 felt easy: one more set on the main lifts, if it fits the time.
    if (feel === 'easy') out.forEach(function (x) {
      if (BY_ID[x.id].cmp && x.p !== 'core' && x.prm.sets < cap && total() + 35 + x.prm.rest <= fullBudget) { x.prm.sets += 1; x.prm.feelEasy = true; }
    });
    if (total() > limit && !profile.restOverride) {
      out.forEach(function (x) { if (x.prm.sets > 3) { x.prm.sets = 3; x.prm.trimmed = true; } });
      [[120, 75], [90, 60]].forEach(function (cap) {
        if (total() <= limit) return;
        out.forEach(function (x) { var c = BY_ID[x.id].cmp ? cap[0] : cap[1]; if (x.prm.rest > c) { x.prm.rest = c; x.prm.trimmed = true; } });
      });
    }
    return out;
  }

  function exSecs(prm) { return prm.sets * (35 + prm.rest + (prm.restAdd || 0)); }

  // ---------- warm-up, finisher, cool-down ----------
  function finisherOn(p) { return p.finisher === undefined ? p.goal === 'fatloss' : !!p.finisher; }
  function finisher(p, loc) {
    var lvl = p.exp === 'beginner' ? [6, 20, 40] : p.exp === 'advanced' ? [10, 40, 20] : [8, 30, 30];
    var machine = { bike: 'bike', rower: 'rower', treadmill: 'treadmill' }[p.machine] || 'bike, rower or treadmill';
    var moves = loc === 'gym' ? ['Hard on the ' + machine] : ['Jumping jacks', 'Mountain climbers', 'Bodyweight squats', 'High knees'];
    return { rounds: lvl[0], work: lvl[1], rest: lvl[2], moves: moves, secs: lvl[0] * (lvl[1] + lvl[2]), easy: loc === 'gym' ? 'Easy pace on the ' + machine : 'Walk in place and breathe' };
  }
  function isLower(day) { var l = 0, u = 0; day.slots.forEach(function (s) { if (['squat', 'hinge', 'lunge', 'calf'].indexOf(s.p) >= 0) l++; else if (s.p !== 'core') u++; }); return l > u ? 'lower' : u > l ? 'upper' : 'full'; }
  var WARM = {
    lower: ['Leg swings, 10 each leg', 'Bodyweight squats, 10', 'Hip circles, 10 each way', 'Walking lunges, 5 each leg'],
    upper: ['Arm circles, 10 each way', 'Arm swings across the chest, 15', 'Easy push-ups, 5 to 8', 'Cat-cow, 8'],
    full: ['Arm circles, 10 each way', 'Leg swings, 10 each leg', 'Bodyweight squats, 10', 'Easy push-ups, 5 to 8']
  };
  var COOL = {
    lower: ['Standing quad stretch', 'Hamstring stretch', 'Hip flexor stretch', 'Calf stretch'],
    upper: ['Chest stretch in a doorway', 'Cross-body shoulder stretch', 'Overhead triceps stretch', 'Child\'s pose'],
    full: ['Standing quad stretch', 'Hamstring stretch', 'Chest stretch in a doorway', 'Child\'s pose']
  };
  function warmup(plan, dayIdx, loc) {
    var k = isLower(plan.days[dayIdx % plan.days.length]);
    return { cardio: loc === 'gym' ? '3 minutes easy on a bike, rower or treadmill' : '3 minutes marching or jogging in place, then jumping jacks', moves: WARM[k], secs: 180 };
  }
  function cooldown(plan, dayIdx, loc) {
    var k = isLower(plan.days[dayIdx % plan.days.length]);
    return { cardio: loc === 'gym' ? '2 minutes slow walk or easy bike to bring your heart rate down' : '2 minutes slow walking around the room', moves: COOL[k], secs: 120 };
  }
  function totalMins(items, p, loc) {
    var t = 600 + items.reduce(function (a, x) { return a + exSecs(x.prm); }, 0) + (finisherOn(p) ? finisher(p, loc).secs + 60 : 0);
    return Math.max(15, Math.round(t / 60 / 5) * 5);
  }
  function cardioWeek(log, cardio, today) {
    var ws = weekStart(today), m = 0;
    (log || []).forEach(function (l) { if (l.d >= ws && l.d <= today) m += l.cardioMin || 0; });
    (cardio || []).forEach(function (c) { if (c.d >= ws && c.d <= today) m += c.min; });
    return m;
  }

  // ---------- weights ----------
  var KG_STEP = { 2.5: 1, 5: 2.5, 10: 5 };
  function stepOf(ex, units) { if (!(ex.s > 0)) return 0; return units === 'kg' ? KG_STEP[ex.s] || 2.5 : ex.s; }
  function roundTo(w, step) { if (!step) return w; return Math.max(step, Math.round(w / step) * step); }
  function startOf(ex, profile) {
    var step = stepOf(ex, profile.units);
    var w = ex.st * ({ intermediate: 1.5, advanced: 2 }[profile.exp] || 1) * (profile.sex === 'female' ? 0.7 : profile.sex === 'other' ? 0.85 : 1);
    if (profile.units === 'kg') w = w * 0.4536;
    return roundTo(w, step);
  }
  function unitLabel(ex, units) { return ex.s > 0 ? units + (ex.each ? ' each' : '') : ''; }
  function fmtW(w) { return Number.isInteger(w) ? String(w) : String(Math.round(w * 100) / 100); }

  function lastSummary(ex, hist) {
    var h = hist[ex.id];
    if (!h || !h.length) return 'no history yet';
    var last = h[h.length - 1].sets;
    if (ex.s > 0) return fmtW(last[0].w) + ' × ' + last.map(function (s) { return s.r; }).join(', ');
    return last.map(function (s) { return s.r; }).join(', ') + (ex.sec ? ' sec' : ' reps');
  }
  function missed(sets, lo) { return sets.some(function (s) { return s.r < lo; }); }

  // What to pre-fill today, following double progression.
  // noEffort: the plain double-progression result, ignoring Easy/Grind taps (used for "Keep planned").
  function prefill(ex, prm, hist, profile, ease, noEffort) {
    var step = stepOf(ex, profile.units);
    var weighted = ex.s > 0;
    var h = hist[ex.id] || [];
    var sets = [], tag = '', kind = '';
    var i;
    if (!h.length) {
      var w0 = weighted ? startOf(ex, profile) : null;
      for (i = 0; i < prm.sets; i++) sets.push({ w: w0, r: prm.lo });
      if (weighted) { tag = 'First time: set a weight where the last rep feels hard'; kind = 'first'; }
    } else {
      var last = h[h.length - 1].sets;
      var allTop = last.length >= prm.sets && last.every(function (s) { return s.r >= prm.hi; });
      var stall = h.length >= 3 && h.slice(-3).every(function (x) { return missed(x.sets, prm.lo); });
      // Two sessions in a row with a grind and without hitting the top reps (not counting a session that already dropped).
      var tough2 = !noEffort && h.length >= 2 && h.slice(-2).every(function (x) {
        return x.k !== 'drop' && x.sets.some(function (st) { return st.e === 'grind'; }) && !(x.sets.length >= prm.sets && x.sets.every(function (st) { return st.r >= prm.hi; }));
      });
      var steps = allTop ? (noEffort ? 1 : bumpSteps(last)) : 0;
      if (allTop && steps === 0) {
        kind = 'hold';
        for (i = 0; i < prm.sets; i++) { var hs = last[Math.min(i, last.length - 1)]; sets.push({ w: weighted ? hs.w : null, r: hs.r }); }
        tag = 'Hit the reps, but it was a grind. Same weight to own it.';
      } else if (allTop) {
        kind = 'bump';
        var easyAll = steps === 2 ? ', every set felt easy' : ', you earned it';
        if (weighted) {
          var topW = Math.max.apply(null, last.map(function (st) { return st.w || 0; }));
          var nw = roundTo(topW + step * steps, step);
          for (i = 0; i < prm.sets; i++) sets.push({ w: nw, r: prm.lo });
          tag = '↑ +' + fmtW(step * steps) + ' ' + profile.units + easyAll;
        } else {
          var add = (ex.sec ? 5 : 1) * steps;
          for (i = 0; i < prm.sets; i++) sets.push({ w: null, r: (last[Math.min(i, last.length - 1)].r) + add });
          tag = '+' + add + (ex.sec ? ' sec' : add === 1 ? ' rep' : ' reps') + easyAll;
        }
      } else if (tough2 && weighted) {
        kind = 'drop';
        var dw = roundTo(last[0].w * 0.95, step);
        if (dw >= last[0].w) dw = Math.max(0, last[0].w - step);
        for (i = 0; i < prm.sets; i++) sets.push({ w: dw, r: prm.lo });
        tag = 'Two tough sessions in a row: −5% to build back up';
      } else if (stall && weighted) {
        kind = 'reset';
        var rw = roundTo(last[0].w * 0.9, step);
        for (i = 0; i < prm.sets; i++) sets.push({ w: rw, r: prm.lo });
        tag = 'Reset −10% to build back up';
      } else {
        for (i = 0; i < prm.sets; i++) {
          var src = last[Math.min(i, last.length - 1)];
          sets.push({ w: weighted ? src.w : null, r: src.r });
        }
      }
    }
    // Changes driven by Easy/Grind taps also carry the plain plan, so the person can keep it.
    var effortKind = !noEffort && (kind === 'hold' || kind === 'drop' || (kind === 'bump' && steps === 2)) ? kind : '';
    if (ease && !(ease.done || {})[ex.id]) {
      kind = 'ease';
      tag = 'Easing back in: lighter today';
      sets = sets.map(function (s) {
        return weighted ? { w: roundTo(s.w * ease.factor, step), r: s.r } : { w: null, r: Math.max(prm.lo, Math.round(s.r * ease.factor)) };
      });
    }
    var res = { sets: sets, tag: tag, kind: kind };
    if (effortKind) { res.effort = effortKind; res.planned = prefill(ex, prm, hist, profile, ease, true).sets; }
    return res;
  }
  // How many steps to add after hitting the top of the range: 0 if the last set was a grind, 2 if every set was easy.
  function bumpSteps(sets) {
    if (!sets.length) return 1;
    if (sets[sets.length - 1].e === 'grind') return 0;
    return sets.every(function (st) { return st.e === 'easy'; }) ? 2 : 1;
  }
  // Same muscles: same movement pattern, or a shared main muscle.
  function sameMuscles(a, b) {
    if (!a || !b) return false;
    if (a.p === b.p) return true;
    return (a.mus || []).some(function (m) { return (b.mus || []).indexOf(m) >= 0; });
  }
  // The workout-feel trend from the last 3 ratings: 'hard', 'easy' or ''.
  function feelTrend(log) {
    var f = log.slice(-3).map(function (l) { return l.feel; });
    if (f.length < 3) return '';
    if (f.every(function (x) { return x === 'Hard'; })) return 'hard';
    if (f.every(function (x) { return x === 'Easy'; })) return 'easy';
    return '';
  }
  function earnedBump(prm, logged) {
    return logged.length >= prm.sets && logged.every(function (s) { return s.r >= prm.hi; });
  }
  function score(ex, s) { return ex.s > 0 ? s.w * (1 + s.r / 30) : s.r; }
  function best(ex, sets) { var b = null; sets.forEach(function (s) { if (!b || score(ex, s) > score(ex, b)) b = s; }); return b; }
  function bestEver(ex, hist) {
    var h = hist[ex.id] || [], b = null;
    h.forEach(function (x) { var s = best(ex, x.sets); if (s && (!b || score(ex, s) > score(ex, b))) b = s; });
    return b;
  }

  // ---------- nutrition targets ----------
  function targets(p) {
    if (!p.weight || !p.height || !p.age) return null;
    var kg = p.units === 'kg' ? p.weight : p.weight * 0.4536;
    var cm = p.units === 'kg' ? p.height : p.height * 2.54;
    var sAdj = p.sex === 'male' ? 5 : p.sex === 'female' ? -161 : -78;
    var bmr = 10 * kg + 6.25 * cm - 5 * p.age + sAdj;
    var lifts = !p.acts || p.acts.indexOf('weights') >= 0;
    var act = { desk: 1.3, feet: 1.45, physical: 1.6 }[p.activity || 'desk'] + (lifts ? (p.days || 3) * 0.03 : 0) + Math.min(0.2, (p.cMinWk || 0) * 0.0006);
    var tdee = bmr * act;
    var fast = p.pace === 'faster';
    var adj = { fatloss: fast ? -0.22 : -0.15, muscle: fast ? 0.12 : 0.08, strength: 0.05, general: 0, race: 0 }[p.goal] || 0;
    var floor = p.sex === 'male' ? 1500 : p.sex === 'female' ? 1200 : 1350;
    var cal = Math.max(floor, Math.round(tdee * (1 + adj) / 10) * 10);
    var lb = kg / 0.4536;
    var protein = Math.min(220, Math.round(lb * (p.goal === 'general' ? 0.7 : 0.8) / 5) * 5);
    return { cal: cal, protein: protein, train: cal + 100, rest: Math.max(floor, cal - 100), floored: cal === floor };
  }

  // ---------- running, biking, walking ----------
  var CARDIO = {
    run: { label: 'Running', noun: 'run', verb: 'Run', mpu: 10, met: 9, easy: [3, 5] },
    bike: { label: 'Biking', noun: 'ride', verb: 'Bike', mpu: 4, met: 7, easy: [10, 16] },
    walk: { label: 'Walking', noun: 'walk', verb: 'Walk', mpu: 18, met: 3.5, easy: [2, 3] },
    other: { label: 'Other cardio', noun: 'session', verb: 'Cardio', mpu: 0, met: 5, easy: [0, 0] }
  };
  var CACTS = ['run', 'bike', 'walk'];
  // Weekly starting goals by experience: [beginner, intermediate, advanced]. Distance in miles; km = x1.6.
  var GOAL_BASE = {
    run: { dist: [8, 15, 25], time: [90, 150, 240], count: [3, 4, 5] },
    bike: { dist: [30, 60, 100], time: [120, 180, 300], count: [3, 3, 4] },
    walk: { dist: [10, 15, 20], time: [150, 210, 300], count: [4, 5, 6] }
  };
  function goalSuggest(act, m, per, exp, units) {
    var i = exp === 'advanced' ? 2 : exp === 'intermediate' ? 1 : 0;
    var v = GOAL_BASE[act][m][i];
    if (m === 'dist' && units === 'kg') v = Math.round(v * 1.6);
    if (per === 'month') v = m === 'count' ? v * 4 : Math.round(v * 4.3 / (m === 'time' ? 15 : 1)) * (m === 'time' ? 15 : 1);
    return v;
  }
  function distUnit(units) { return units === 'kg' ? 'km' : 'mi'; }
  // Which kind of cardio an older entry was ("Walk", "Bike"...).
  function actOf(c) {
    if (c.act) return c.act;
    var t = (c.type || '').toLowerCase();
    return t === 'run' || t === 'jog' ? 'run' : t === 'bike' ? 'bike' : t === 'walk' ? 'walk' : 'other';
  }
  function entryVal(c, m) { return m === 'dist' ? (c.dist || 0) : m === 'time' ? (c.secs != null ? c.secs / 60 : (c.min || 0)) : 1; }
  function periodOf(per, day) {
    if (per === 'month') { var p = day.split('-'); var dim = new Date(+p[0], +p[1], 0).getDate(); return [day.slice(0, 8) + '01', day.slice(0, 8) + String(dim).padStart(2, '0')]; }
    var s = weekStart(day); return [s, addDays(s, 6)];
  }
  function inRange(c, r) { return c.d >= r[0] && c.d <= r[1]; }
  // Where a goal stands today: how much is done, what pace keeps it on track, and what it takes to catch up.
  function goalStatus(goal, act, cardio, today) {
    var r = periodOf(goal.per, today);
    var mine = (cardio || []).filter(function (c) { return actOf(c) === act; });
    var done = mine.filter(function (c) { return inRange(c, r) && c.d <= today; }).reduce(function (a, c) { return a + entryVal(c, goal.m); }, 0);
    var total = daysBetween(r[0], r[1]) + 1, elapsed = daysBetween(r[0], today) + 1, left = total - elapsed;
    var expected = goal.target * elapsed / total;
    var state = done >= goal.target ? 'done' : done >= expected * 0.9 ? 'ontrack' : 'behind';
    // Typical sessions a week over the last 4 weeks (at least 2), to say what each session needs.
    var recent = mine.filter(function (c) { return c.d > addDays(today, -28) && c.d <= today; }).length;
    var perWk = Math.max(2, recent / 4);
    var sessLeft = Math.max(1, Math.round(perWk * (left + 1) / 7));
    var remain = Math.max(0, goal.target - done);
    return { done: done, target: goal.target, start: r[0], end: r[1], daysLeft: left, expected: expected, state: state, behindBy: Math.max(0, expected - done), remain: remain, perSession: remain / sessLeft, sessLeft: sessLeft, pct: Math.min(1, goal.target ? done / goal.target : 0), expPct: Math.min(1, elapsed / total) };
  }
  // The last n weeks or months of a goal, oldest first.
  function goalHistory(goal, act, cardio, today, n) {
    var out = [], day = today;
    for (var i = 0; i < n; i++) {
      var r = periodOf(goal.per, day);
      var v = (cardio || []).filter(function (c) { return actOf(c) === act && inRange(c, r); }).reduce(function (a, c) { return a + entryVal(c, goal.m); }, 0);
      out.unshift({ start: r[0], end: r[1], v: v, hit: v >= goal.target });
      day = addDays(r[0], -1);
    }
    return out;
  }
  // Rough weekly cardio minutes from goals, used to nudge daily activity in the calorie target.
  function cardioMinWk(goals, acts) {
    var m = 0;
    (acts || []).forEach(function (a) {
      var g = goals && goals[a]; if (!g || !CARDIO[a]) return;
      var wk = g.per === 'month' ? g.target / 4.3 : g.target;
      m += g.m === 'time' ? wk : g.m === 'dist' ? wk * CARDIO[a].mpu / (g.unit === 'km' ? 1.6 : 1) : wk * 30;
    });
    return Math.round(m);
  }
  // Estimated calories burned: by distance for running and walking, by time and speed for biking.
  function burnKcal(c, kg, units) {
    var a = actOf(c), mins = c.secs != null ? c.secs / 60 : (c.min || 0), km = (c.dist || 0) * (units === 'kg' ? 1 : 1.609);
    if ((a === 'run' || a === 'walk') && km > 0) return Math.round(kg * km * (a === 'run' ? 1.0 : 0.55));
    var met = CARDIO[a].met;
    if (a === 'bike' && km > 0 && mins > 0) { var kmh = km / (mins / 60); met = kmh < 16 ? 4 : kmh < 19 ? 6.8 : kmh < 22 ? 8 : kmh < 26 ? 10 : 12; }
    return Math.round(met * kg * mins / 60);
  }

  // ---------- progress helpers ----------
  function streakWeeks(dates, today) {
    var weeks = {};
    dates.forEach(function (d) { weeks[weekStart(d)] = 1; });
    var w = weekStart(today), n = 0;
    if (!weeks[w]) w = addDays(w, -7);
    while (weeks[w]) { n++; w = addDays(w, -7); }
    return n;
  }
  function easeFactor(gap) { return gap > 56 ? 0.8 : 0.85; }

  return {
    register: function (x) { x.ix = 9000 + Object.keys(BY_ID).length; BY_ID[x.id] = x; },
    LIB: LIBR, BY_ID: BY_ID, PAT: PAT, GOALS: GOALS, SPLITS: SPLITS, FOCUS: FOCUS,
    ds: ds, parse: parse, daysBetween: daysBetween, addDays: addDays, weekStart: weekStart,
    generatePlan: generatePlan, buildDay: buildDay, eligible: eligible, params: params,
    stepOf: stepOf, roundTo: roundTo, unitLabel: unitLabel, fmtW: fmtW, lastSummary: lastSummary,
    prefill: prefill, earnedBump: earnedBump, bumpSteps: bumpSteps, sameMuscles: sameMuscles, feelTrend: feelTrend, best: best, bestEver: bestEver, score: score,
    targets: targets, streakWeeks: streakWeeks, easeFactor: easeFactor,
    CARDIO: CARDIO, CACTS: CACTS, goalSuggest: goalSuggest, distUnit: distUnit, actOf: actOf, entryVal: entryVal, periodOf: periodOf, goalStatus: goalStatus, goalHistory: goalHistory, cardioMinWk: cardioMinWk, burnKcal: burnKcal,
    finisherOn: finisherOn, finisher: finisher, warmup: warmup, cooldown: cooldown, totalMins: totalMins, cardioWeek: cardioWeek, exSecs: exSecs
  };
})();
if (typeof module !== 'undefined') module.exports = ENG;
