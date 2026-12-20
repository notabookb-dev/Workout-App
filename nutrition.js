// Weekly meal plan, portions, swaps, grocery list and food logging helpers.
// Pure functions only, so they can be tested without a browser.
var NUT = (function () {
  var FD = {}, RC = {};
  (typeof FOODS !== 'undefined' ? FOODS : []).forEach(function (f) { FD[f.id] = f; f.al = f.a ? f.a.split(',') : []; });
  (typeof RECIPES !== 'undefined' ? RECIPES : []).forEach(function (r) {
    RC[r.id] = r;
    var k = 0, p = 0, al = {}, an = {};
    r.ing.forEach(function (x) { var f = FD[x[0]]; k += f.k * x[1] / 100; p += f.p * x[1] / 100; f.al.forEach(function (a) { al[a] = 1; }); if (f.an) an[f.an] = 1; });
    r.k = Math.round(k); r.p = Math.round(p); r.al = al; r.an = an;
  });
  var DIETS = [['any', 'Anything'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan'], ['pescatarian', 'Pescatarian'], ['halal', 'Halal'], ['kosher', 'Kosher']];
  var ALLERGENS = [['nuts', 'Nuts and peanuts'], ['dairy', 'Dairy'], ['gluten', 'Gluten'], ['egg', 'Eggs'], ['shellfish', 'Shellfish'], ['fish', 'Fish'], ['soy', 'Soy']];
  var COOK = { grab: 1, simple: 2, love: 3 };
  var COST = { cheap: 1, middle: 2, any: 3 };
  var SECTIONS = [['produce', 'Produce'], ['meat', 'Meat and fish'], ['dairy', 'Dairy and eggs'], ['grains', 'Bread, grains and pasta'], ['canned', 'Canned and jarred'], ['frozen', 'Frozen'], ['pantry', 'Pantry']];

  function fits(r, np) {
    var an = r.an;
    var d = np.diet || 'any';
    if (d === 'vegan' && (an.meat || an.fish || an.shellfish || an.dairy || an.egg || an.honey)) return false;
    if (d === 'vegetarian' && (an.meat || an.fish || an.shellfish)) return false;
    if (d === 'pescatarian' && an.meat) return false;
    if (d === 'kosher' && (an.shellfish || (an.meat && an.dairy))) return false;
    if ((np.allergies || []).some(function (a) { return r.al[a]; })) return false;
    var words = (np.avoid || []).map(function (w) { return w.toLowerCase().trim().replace(/(es|s)$/, ''); }).filter(function (w) { return w.length > 2; });
    if (words.length && r.ing.some(function (x) { var n = FD[x[0]].n.toLowerCase(); return words.some(function (w) { return n.indexOf(w) >= 0; }); })) return false;
    return true;
  }
  function score(r, np) {
    var s = 0;
    var c = COOK[np.cook] || 2, b = COST[np.budget] || 2;
    if (r.c > c) s += 2.5 * (r.c - c);
    if (r.$ > b) s += 1.5 * (r.$ - b);
    s -= (r.p * 4 / Math.max(1, r.k)) * 4; // favor protein-dense meals
    return s;
  }
  function slotsFor(np) {
    var n = np.meals || 3, sn = np.snack !== false;
    var list = n === 2 ? [['l', 'Meal 1', 'l', 0.5], ['d', 'Meal 2', 'd', 0.5]]
      : n === 4 ? [['b', 'Breakfast', 'b', 0.22], ['l', 'Lunch', 'l', 0.26], ['a', 'Afternoon meal', 'l', 0.22], ['d', 'Dinner', 'd', 0.30]]
        : [['b', 'Breakfast', 'b', 0.28], ['l', 'Lunch', 'l', 0.36], ['d', 'Dinner', 'd', 0.36]];
    var snackShare = sn ? 0.12 : 0;
    var out = list.map(function (x) { return { key: x[0], label: x[1], type: x[2], share: x[3] * (1 - snackShare) }; });
    if (sn) out.splice(out.length - 1, 0, { key: 's', label: 'Snack', type: 's', share: snackShare });
    return out;
  }
  var POOL = { b: 2, l: 3, a: 2, d: 3, s: 2 };
  function rng(seed) { var x = seed % 2147483647; if (x <= 0) x += 2147483646; return function () { x = x * 16807 % 2147483647; return (x - 1) / 2147483646; }; }
  function candidates(type, np) { return RECIPES.filter(function (r) { return r.t.indexOf(type) >= 0 && fits(r, np); }); }
  function makePlan(np, seed) {
    seed = seed || 12345;
    var rand = rng(seed), used = {}, pools = {};
    slotsFor(np).forEach(function (sl) {
      var c = candidates(sl.type, np).map(function (r) { return { r: r, s: score(r, np) + rand() * 2.5 }; }).sort(function (a, b) { return a.s - b.s; });
      var fresh = c.filter(function (x) { return !used[x.r.id]; });
      var pick = fresh.slice(0, POOL[sl.key]);
      if (pick.length < POOL[sl.key]) pick = pick.concat(c.filter(function (x) { return pick.indexOf(x) < 0; }).slice(0, POOL[sl.key] - pick.length));
      pools[sl.key] = pick.map(function (x) { used[x.r.id] = 1; return x.r.id; });
    });
    return { pools: pools, seed: seed };
  }
  function weekdayIdx(dateStr) { var p = dateStr.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2]); return (d.getDay() + 6) % 7; }
  function q(x) { return Math.round(x * 4) / 4; }
  function dayMeals(plan, np, dateStr, kcal) {
    var i = weekdayIdx(dateStr);
    return slotsFor(np).map(function (sl) {
      var pool = (plan.pools[sl.key] || []).filter(function (id) { return RC[id]; });
      if (!pool.length) return { key: sl.key, label: sl.label, rid: null };
      var j = sl.key === 'b' || sl.key === 's' ? i % pool.length : sl.key === 'a' ? (i + 1) % pool.length : Math.floor(i / 2) % pool.length;
      var r = RC[pool[j]];
      var mult = Math.min(2.5, Math.max(0.5, q(kcal * sl.share / r.k)));
      return { key: sl.key, label: sl.label, rid: r.id, pos: j, mult: mult, k: Math.round(r.k * mult), p: Math.round(r.p * mult) };
    });
  }
  function swapOptions(plan, np, key, n) {
    var sl = slotsFor(np).filter(function (s) { return s.key === key; })[0];
    var inPool = [].concat.apply([], Object.keys(plan.pools).map(function (k) { return plan.pools[k]; }));
    return candidates(sl.type, np).filter(function (r) { return inPool.indexOf(r.id) < 0; }).sort(function (a, b) { return score(a, np) - score(b, np); }).slice(0, n || 5);
  }
  function grocery(plan, np, weekStart, kcalFor) {
    var tot = {}, p = weekStart.split('-');
    for (var i = 0; i < 7; i++) {
      var d = new Date(+p[0], +p[1] - 1, +p[2] + i);
      var ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      dayMeals(plan, np, ds, kcalFor(ds)).forEach(function (m) {
        if (!m.rid) return;
        RC[m.rid].ing.forEach(function (x) { tot[x[0]] = (tot[x[0]] || 0) + x[1] * m.mult; });
      });
    }
    return SECTIONS.map(function (s) {
      return { key: s[0], name: s[1], items: Object.keys(tot).filter(function (id) { return FD[id].sec === s[0]; }).map(function (id) { return { id: id, g: tot[id], pan: !!FD[id].pan }; }).sort(function (a, b) { return FD[a.id].n < FD[b.id].n ? -1 : 1; }) };
    }).filter(function (s) { return s.items.length; });
  }

  // ---------- amounts ----------
  function frac(x) {
    var w = Math.floor(x + 1e-9), r = Math.round((x - w) * 4) / 4;
    if (r === 1) { w++; r = 0; }
    var f = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' }[r];
    return (w ? String(w) : '') + f || '0';
  }
  function weight(g, units, grocery) {
    if (units === 'kg') { if (grocery && g >= 1000) return (Math.round(g / 100) / 10) + ' kg'; return Math.max(5, Math.round(g / 5) * 5) + ' g'; }
    var oz = g / 28.35;
    if (grocery && oz >= 16) return (Math.round(oz / 16 * 10) / 10) + ' lb';
    return (grocery ? Math.max(1, Math.ceil(oz)) : Math.max(0.5, Math.round(oz * 2) / 2)) + ' oz';
  }
  function amount(id, g, units, grocery) {
    var f = FD[id], m = f.m;
    if (grocery) {
      if (f.gc) { var cn = Math.max(1, Math.ceil(g / f.gc[1] - 0.15)); return cn + ' ' + (cn === 1 ? f.gc[0] : f.gc[2]); }
      if (f.gw) return weight(g, units, true);
      if (f.gd) { var dry = Math.max(0.5, Math.round(g / m[1] / f.gd * 2) / 2); return 'about ' + frac(dry) + ' ' + (dry <= 1 ? 'cup' : 'cups') + ' dry'; }
      if (f.gp) return weight(g * f.gp, units, true) + ' dry';
    }
    if (m) {
      var n = g / m[1];
      var counted = ['tbsp', 'tsp', 'cup', 'scoop'].indexOf(m[0]) < 0;
      if (grocery && counted) { var c = Math.max(1, Math.ceil(n - 0.15)); return c + ' ' + (c === 1 ? m[0] : m[2]); }
      if (grocery && m[0] === 'cup') { var cu = Math.max(0.5, Math.round(n * 2) / 2); return 'about ' + frac(cu) + ' ' + (cu <= 1 ? 'cup' : 'cups'); }
      var v = counted ? Math.max(0.5, Math.round(n * 2) / 2) : Math.max(0.25, Math.round(n * 4) / 4);
      return frac(v) + ' ' + (v <= 1 ? m[0] : m[2]);
    }
    return weight(g, units, grocery);
  }
  function lines(rid, mult, units) {
    return RC[rid].ing.map(function (x) { return { amt: amount(x[0], x[1] * mult, units, false), name: FD[x[0]].n }; });
  }
  function search(qs) {
    qs = (qs || '').toLowerCase().trim();
    if (!qs) return [];
    var words = qs.split(/\s+/);
    return FOODS.filter(function (f) { var n = f.n.toLowerCase(); return words.every(function (w) { return n.indexOf(w) >= 0; }); })
      .sort(function (a, b) { var as = a.n.toLowerCase().indexOf(qs) === 0 ? 0 : 1, bs = b.n.toLowerCase().indexOf(qs) === 0 ? 0 : 1; return as - bs || a.n.length - b.n.length; }).slice(0, 25);
  }
  function foodEntry(id, servings) {
    var f = FD[id], g = f.s[1] * servings;
    return { t: 'food', fid: id, name: f.n, serv: servings, g: Math.round(g), k: Math.round(f.k * g / 100), p: Math.round(f.p * g / 100 * 10) / 10 };
  }
  function totals(entries) {
    var k = 0, p = 0;
    (entries || []).forEach(function (e) { if (e.t !== 'skip') { k += e.k || 0; p += e.p || 0; } });
    return { k: Math.round(k), p: Math.round(p) };
  }

  return { FD: FD, RC: RC, DIETS: DIETS, ALLERGENS: ALLERGENS, fits: fits, slotsFor: slotsFor, makePlan: makePlan, dayMeals: dayMeals, swapOptions: swapOptions, grocery: grocery, amount: amount, lines: lines, search: search, foodEntry: foodEntry, totals: totals, frac: frac, candidates: candidates };
})();
if (typeof module !== 'undefined') module.exports = NUT;
