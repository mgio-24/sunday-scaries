/* Sidebar shell: page switching, my-team highlight, team panel, playoff machine. Runs after app.js. */
(function () {
  'use strict';
  const D = window.SCARIES;
  if (!D) return;
  const $ = id => document.getElementById(id);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const T = D.teams, S = D.standings, O = D.odds, M = D.meta, N = D.notes || {};
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = x => (Math.round(x * 10) / 10).toFixed(1);
  const pct = x => (x >= 99.5 && x < 100 ? '>99' : x > 0 && x < 0.5 ? '<1' : Math.round(x)) + '%';
  const rec = t => `${S[t].W}-${S[t].L}${S[t].T ? '-' + S[t].T : ''}`;
  // reuse the exact team colors app.js painted
  const COL = {};
  $$('[data-team]').forEach(el => { const m = el.querySelector('.mark'); if (m) COL[el.dataset.team] = m.style.getPropertyValue('--tc'); });
  const team = t => `<span class="team" data-team="${t}"><i class="mark" style="--tc:${COL[t]}" aria-hidden="true"></i><span>${esc(T[t].name)}</span></span>`;
  const store = { get: () => { try { return localStorage.getItem('scaries-team') || ''; } catch (e) { return ''; } }, set: v => { try { localStorage.setItem('scaries-team', v); } catch (e) { /* private mode */ } } };
  let mine = T[store.get()] ? store.get() : '';

  /* ---------- pages ---------- */
  const views = $$('.view');
  const side = $('side'), scrim = $('scrim'), menu = $('menu');
  const closeMenu = () => { side.classList.remove('open'); scrim.hidden = true; menu.setAttribute('aria-expanded', 'false'); };
  menu.addEventListener('click', () => { side.classList.add('open'); scrim.hidden = false; menu.setAttribute('aria-expanded', 'true'); });
  scrim.addEventListener('click', closeMenu);
  // tapping the page you are already on fires no hashchange, so close the phone menu on any link tap
  side.addEventListener('click', e => { if (e.target.closest('a')) closeMenu(); });
  function show() {
    const id = location.hash.slice(1);
    const view = views.find(v => v.id === id) || $('home');
    views.forEach(v => v.classList.remove('on', 'enter'));
    view.classList.add('on', 'enter');
    setTimeout(() => view.classList.remove('enter'), 900);
    $$('[data-view]').forEach(a => a.dataset.view === view.id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    closeMenu(); closeDrawer();
    window.scrollTo(0, 0);
    if (view.id === 'race') window.dispatchEvent(new Event('resize'));
  }
  window.addEventListener('hashchange', show);

  /* ---------- badges + stamp ---------- */
  $('b-clinch').textContent = D.clinch ? D.clinch.alive : '';
  $('b-clinch').title = 'Teams still fighting for a spot';
  $('side-stamp').textContent = `Next update ${M.nextUpdate}`;

  /* ---------- my team ---------- */
  const sel = $('myteam');
  Object.keys(T).sort((a, b) => T[a].name.localeCompare(T[b].name)).forEach(t => sel.add(new Option(T[t].name, t)));
  sel.value = mine;
  function paintMine() {
    $$('.mine').filter(el => !el.closest('#now')).forEach(el => el.classList.remove('mine'));
    if (!mine) return;
    $$(`main [data-team="${mine}"]`).forEach(el => { const row = el.closest('tr, .brow, .cl-row, .fixture, .slot, .path, .seedline'); if (row) row.classList.add('mine'); });
    $$(`[data-rung="${mine}"]`).forEach(el => el.classList.add('mine'));
  }
  function reachable() { $$('main [data-team]').forEach(el => { if (!el.closest('button')) { el.tabIndex = 0; el.setAttribute('role', 'button'); } }); }
  // the "All paths" tab uses the same plain wording as the team panel
  function drawPaths() {
    if (!oneWeekLeft) return;
    $('paths-title').hidden = true;
    $('clinch-note').textContent = 'Ties on record go to total points.';
    $('clinch-paths').innerHTML = seeds.map(t => pathHTML(t, true)).filter(Boolean).join('');
  }
  function setMine(t) { mine = t; store.set(t); sel.value = t; drawNow(); drawPaths(); paintMine(); reachable(); }
  sel.addEventListener('change', () => setMine(sel.value));

  /* ---------- path to the playoffs ---------- */
  // Every way this week's games can go. Same rules as the clinching page: record first, then total points.
  const WK = D.matchups;
  const oneWeekLeft = WK.length > 0 && WK[0].w === M.regWeeks && WK[0].w > M.lastComplete && !WK.some(m => m.live);
  const winnerOf = (mask, k) => String((mask >> k) & 1 ? WK[k].away.t : WK[k].home.t);
  function place(t, mask, K) {
    const w = {}; Object.keys(S).forEach(x => { w[x] = S[x].W + S[x].T / 2; });
    WK.forEach((g, k) => { w[winnerOf(mask, k)] += 1; });
    const others = Object.keys(S).filter(x => x !== t);
    const above = others.filter(x => w[x] > w[t]).length, tied = others.filter(x => w[x] === w[t]);
    if (above >= K) return { s: 'out' };
    if (above + tied.length < K) return { s: 'in' };
    const slots = K - above, grp = tied.concat(t).sort((a, b) => S[b].PF - S[a].PF), pos = grp.indexOf(t);
    return pos < slots ? { s: 'ahead', m: S[t].PF - S[grp[slots]].PF, rival: grp[slots] }
      : { s: 'behind', m: S[grp[slots - 1]].PF - S[t].PF, rival: grp[slots - 1] };
  }
  // smallest sets of results that are enough on their own
  function routesFor(t, K) {
    const n = WK.length, all = [...Array(1 << n).keys()], res = all.map(m => place(t, m, K));
    const sure = res.map(r => r.s === 'in' || r.s === 'ahead');
    const byPoints = !sure.some(Boolean);
    const ok = byPoints ? res.map(r => r.s !== 'out') : sure;
    if (res.every(r => r.s === 'in')) return { state: 'in' };
    if (!ok.some(Boolean)) return { state: 'out' };
    const matches = (care, val) => all.filter(m => (m & care) === val);
    const primes = [];
    for (let care = 0; care < (1 << n); care++) for (let val = care; ; val = (val - 1) & care) {
      if (matches(care, val).every(m => ok[m])) {
        let prime = true;
        for (let k = 0; k < n; k++) if (care & (1 << k)) { const c = care & ~(1 << k); if (matches(c, val & c).every(m => ok[m])) { prime = false; break; } }
        if (prime) primes.push({ care, val });
      }
      if (!val) break;
    }
    const lits = p => WK.map((g, k) => ({ k, away: (p.val >> k) & 1, on: (p.care >> k) & 1 })).filter(x => x.on);
    const prob = p => lits(p).reduce((a, l) => a * (l.away ? 100 - WK[l.k].pHome : WK[l.k].pHome) / 100, 1);
    primes.sort((a, b) => prob(b) - prob(a));
    const key = l => l.k + ':' + l.away;
    const must = lits(primes[0]).filter(l => primes.every(p => lits(p).some(x => key(x) === key(l))));
    const mustKeys = new Set(must.map(key));
    const routes = primes.map(p => {
      const hit = matches(p.care, p.val).map(m => res[m]);
      const tie = hit.filter(r => r.s === (byPoints ? 'behind' : 'ahead')).sort((a, b) => byPoints ? b.m - a.m : a.m - b.m)[0];
      return { care: p.care, val: p.val, extra: lits(p).filter(l => !mustKeys.has(key(l))), tie };
    });
    // outcomes that miss on current points but can still be won by outscoring someone this week
    const backup = byPoints ? null : res.filter(r => r.s === 'behind').sort((a, b) => a.m - b.m)[0];
    return { state: 'open', byPoints, must, routes, backup };
  }
  // Plain English, one idea per line: the answer first, then exactly what has to happen.
  const winLine = l => {
    const g = WK[l.k], win = String(l.away ? g.away.t : g.home.t), lose = String(l.away ? g.home.t : g.away.t);
    return { win, lose, text: `${esc(T[win].name)} beats ${esc(T[lose].name)}` };
  };
  const reqs = (lits, t) => `<ul class="reqs">${lits.map(l => { const x = winLine(l); return `<li><i class="mark" style="--tc:${COL[x.win]}" aria-hidden="true"></i><span>${x.win === t ? `<b>${x.text}</b>` : x.text}</span></li>`; }).join('')}</ul>`;
  // the drive to the playoffs: the ball sits at the team's odds, the gold end zone means they're there
  function field(p, bye) {
    const goal = bye ? 'BYE' : 'IN';
    const at = p >= 99.5 ? 'calc(100% - 19px)' : `clamp(15px, calc((100% - 38px) * ${p / 100}), calc(100% - 53px))`;
    return `<div class="field" style="--at:${at}" role="img" aria-label="${pct(p)} chance of ${bye ? 'a week off' : 'making the playoffs'}">
      <i class="gain"></i><span class="zone">${goal}</span>
      <svg viewBox="0 0 30 19" aria-hidden="true"><ellipse cx="15" cy="9.5" rx="14" ry="8.5" fill="#9A5B34" stroke="#EDE7DB" stroke-width="1.2"/><path d="M9 9.5h12M12 7v5M15 7v5M18 7v5" stroke="#EDE7DB" stroke-width="1.2"/></svg></div>`;
  }
  function pathHTML(t, onPage) {
    if (!oneWeekLeft) {
      const card = $$('#clinch-paths .path').find(x => x.querySelector(`[data-team="${t}"]`));
      return card ? `<div class="road"><h3>Path to the playoffs</h3>${card.querySelector('table').outerHTML}</div>` : '';
    }
    const you = t === mine, name = esc(T[t].name), them = you ? 'you' : 'them';
    const open = bye => {
      const p = bye ? O[t].bye : O[t].playoffs;
      return `<div class="road" style="--tc:${COL[t]}">${onPage ? `<h3>${team(t)}<b class="big">${pct(p)}</b></h3>` : ''}${field(p, bye)}`;
    };
    let r = routesFor(t, M.playoffTeams), bye = false;
    if (r.state === 'out') return '';
    if (r.state === 'in') {
      r = routesFor(t, 2); bye = true;
      if (r.state !== 'open') return `${open(true)}<p class="answer">${r.state === 'in' ? `${you ? 'You have' : name + ' has'} the week off locked up (must be nice).` : `${you ? 'You are' : name + ' is'} in, with no week off.`}</p></div>`;
    }
    const gets = bye ? (you ? 'You get the week off' : `${name} gets the week off`) : (you ? 'You are in' : `${name} is in`);
    const choices = r.routes.filter(x => x.extra.length);
    const solo = !choices.length;
    const shown = (solo ? r.routes.slice(0, 1) : choices).slice(0, 3);
    const n = r.must.length;
    const free = solo && !n;
    const need = x => r.byPoints ? Math.floor(x.m) + 1 : Math.max(1, Math.ceil(x.m));
    // the points tiebreak, said as who has to do what
    const catchLine = x => !x ? '' : r.byPoints
      ? `<p class="catch">${you ? 'You' : 'They'} also need to outscore ${esc(T[x.rival].name)} by ${need(x)}+ points.</p>`
      : `<p class="catch">Catch: ${esc(T[x.rival].name)} can't outscore ${them} by ${need(x)}+ points.</p>`;
    let answer;
    if (free) answer = `${gets} no matter who wins${shown[0].tie ? `, unless ${esc(T[shown[0].tie.rival].name)} outscores ${them} by ${need(shown[0].tie)}+ points` : ''}.`;
    else if (solo && n === 1) { const x = winLine(r.must[0]); answer = x.win === t ? `${gets} with a win over ${esc(T[x.lose].name)}.` : `${gets} if ${x.text}.`; }
    else if (solo) answer = `${gets} if ${n === 2 ? 'both of these happen' : `all ${n} of these happen`}.`;
    else if (!n) answer = `${gets} if ${shown.length === 2 ? 'either one' : 'any one'} of these happens.`;
    else answer = `${gets} if ${n === 1 ? 'this happens' : 'these happen'}, plus one of the options below.`;
    const tryBtn = x => `<button type="button" class="try" data-care="${x.care}" data-val="${x.val}">Try it</button>`;
    const same = !solo && shown.every(x => x.tie && shown[0].tie && x.tie.rival === shown[0].tie.rival && need(x.tie) === need(shown[0].tie));
    let body = '';
    if (!free) {
      if (n && !(solo && n === 1)) body += reqs(r.must, t);
      if (solo) body += catchLine(shown[0].tie) + tryBtn(shown[0]);
      else body += `<ol class="routes">${shown.map(x => `<li>${reqs(x.extra, t)}${same ? '' : catchLine(x.tie)}${tryBtn(x)}</li>`).join('')}</ol>${same ? catchLine(shown[0].tie) : ''}`;
      if (r.backup) body += `<p class="backup">A big scoring week could also sneak ${them} in.</p>`;
    }
    return `${open(bye)}<p class="answer">${answer}</p>${body}</div>`;
  }

  /* ---------- the voice ---------- */
  function quip(t, status) {
    const p = O[t].playoffs;
    if (/No\. 1 seed|bye$/.test(status) && /Clinched/.test(status) && !/still/.test(status)) return `${status} (must be nice)`;
    if (/still playing/.test(status)) return 'In the playoffs.';
    if (/All but/.test(status)) return 'Basically in (don\'t jinx it)';
    if (/Eliminated/.test(status) || p === 0) return 'Eliminated. Next year is the year (lol)';
    if (/Clinched/.test(status)) return status;
    if (p >= 40) return `${pct(p)} to make it. Sweating, respectfully.`;
    if (p >= 10) return `${pct(p)} to make it. So you're saying there's a chance.`;
    if (p >= 1) return `${pct(p)} to make it. Light a candle.`;
    return `${pct(p)} to make it. Mathematically alive (lol)`;
  }
  /* ---------- home: overview ---------- */
  const mk = t => `<i class="mark" style="--tc:${COL[t]}" aria-hidden="true"></i>`;
  const nm = t => esc(T[t].name);
  const seeds = Object.keys(S).sort((a, b) => (S[b].W + S[b].T / 2) - (S[a].W + S[a].T / 2) || S[b].PF - S[a].PF);
  const gameOf = t => D.matchups.find(x => String(x.home.t) === t || String(x.away.t) === t);
  const side_ = (g, t) => { const home = String(g.home.t) === t; return { opp: String(home ? g.away.t : g.home.t), p: home ? g.pHome : 100 - g.pHome }; };
  const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  const form = t => `<span class="form" aria-label="Last five: ${S[t].weekly.slice(-5).map(w => w.r).join(' ')}">${S[t].weekly.slice(-5).map(w => `<i class="${w.r === 'W' ? 'won' : 'lost'}" title="Week ${w.w}: ${w.r === 'W' ? 'beat' : 'lost to'} ${nm(w.opp)}, ${f1(w.pts)} to ${f1(w.oppPts)}">${w.r}</i>`).join('')}</span>`;
  const head = (title, href, link) => `<header><h2>${title}</h2><a href="#${href}">${link}</a></header>`;

  function myStrip() {
    if (!mine) return `<button type="button" class="me empty" data-focus="myteam"><b>Pick your team</b><span>Your record, odds and matchup show up here.</span></button>`;
    const g = gameOf(mine), v = g && side_(g, mine), seed = seeds.indexOf(mine) + 1;
    return `<button type="button" class="me" data-open="${mine}" style="--tc:${COL[mine]}">
      <span class="me-name">${mk(mine)}<span><b>${nm(mine)}</b><small>${ord(seed)} place${/^L[3-9]/.test(S[mine].streak) ? `, ${S[mine].streak.slice(1)} straight L's (it's fine)` : /^W[3-9]/.test(S[mine].streak) ? `, ${S[mine].streak.slice(1)} straight W's (insufferable)` : ''}</small></span></span>
      <span class="me-stat"><small>Record</small><b>${rec(mine)}</b></span>
      <span class="me-stat"><small>Playoff odds</small><b>${pct(O[mine].playoffs)}</b></span>
      ${v ? `<span class="me-game"><span><small>vs ${nm(v.opp)}</small><b>${v.p}% to win</b></span><span class="split"><i style="width:${v.p}%;background:${COL[mine]}"></i><i style="width:${100 - v.p}%;background:${COL[v.opp]}"></i></span></span>` : ''}
    </button>`;
  }

  function drawNow() {
    const rows = seeds.map((t, i) => `<button type="button" class="ov-row ${t === mine ? 'mine' : ''} ${i === M.playoffTeams - 1 ? 'cut' : ''}" data-open="${t}">
      <span class="sd">${i + 1}</span><span class="who">${mk(t)}<span>${nm(t)}</span></span><span class="num">${rec(t)}</span>${form(t)}<span class="num odds-n">${pct(O[t].playoffs)}</span></button>`).join('');
    const games = D.matchups.map(g => {
      const h = String(g.home.t), a = String(g.away.t);
      const line = (t, p) => `<span class="gline ${p >= 50 ? 'fav' : ''}"><span class="who">${mk(t)}<span>${nm(t)}</span></span><b>${p}%</b></span>`;
      return `<button type="button" class="ov-game ${h === mine || a === mine ? 'mine' : ''}" data-go="slate">${line(h, g.pHome)}${line(a, 100 - g.pHome)}</button>`;
    }).join('');
    const power = D.rankings.slice(0, 5).map(r => { const t = String(r.id); return `<button type="button" class="ov-line ${t === mine ? 'mine' : ''}" data-open="${t}"><span class="sd">${r.rank}</span><span class="who">${mk(t)}<span>${nm(t)}</span></span><span class="mv ${r.move > 0 ? 'w' : r.move < 0 ? 'l' : ''}">${r.move > 0 ? '+' + r.move : r.move < 0 ? r.move : ''}</span></button>`; }).join('');
    const bubble = Object.keys(O).filter(t => O[t].playoffs >= 0.05 && O[t].playoffs < 97).sort((a, b) => O[b].playoffs - O[a].playoffs)
      .map(t => `<button type="button" class="ov-odds ${t === mine ? 'mine' : ''}" data-open="${t}"><span class="who">${mk(t)}<span>${nm(t)}</span></span><b>${pct(O[t].playoffs)}</b><span class="track"><i style="width:${Math.max(1, O[t].playoffs)}%;background:${COL[t]}"></i></span></button>`).join('');
    const A = D.awards;
    const award = (label, who, fig, bad) => `<button type="button" class="ov-award" data-go="awards"><span><small>${label}</small>${who}</span><b class="${bad ? 'l' : ''}">${fig}</b></button>`;
    $('now').innerHTML = `${myStrip()}
      <div class="ov">
        <section class="panel">${head('Standings', 'standings', 'Full table')}
          <div class="ov-cols" aria-hidden="true"><span></span><span>Team</span><span>Record</span><span>Last 5</span><span>Odds</span></div>${rows}</section>
        <section class="panel">${head(`Week ${M.matchupWeek} matchups`, 'slate', 'Previews')}${games}</section>
      </div>
      <div class="ov three">
        <section class="panel">${head('Power rankings', 'rankings', 'All 12')}${power}</section>
        <section class="panel race-panel">${head('Playoff race', 'clinch', 'Scenarios')}<p class="panel-sub">Tap a team to see how they get in.</p>${bubble}</section>
        ${A && A.week ? `<section class="panel">${head(`Week ${A.week} awards`, 'awards', 'All awards')}
          ${award('High score', nm(String(A.high.t)), f1(A.high.pts))}
          ${award('Low score (yikes)', nm(String(A.low.t)), f1(A.low.pts), true)}
          ${award('Player of the week', esc(A.mvp.name), f1(A.mvp.pts))}
          ${award('Dud of the week (we saw that)', esc(A.dud.name), f1(A.dud.pts), true)}
          ${award('Left on the bench (ouch)', nm(String(A.mostLeft.t)), f1(A.mostLeft.left), true)}</section>` : ''}
      </div>`;
  }
  $('now').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.go) location.hash = b.dataset.go;
    else if (b.dataset.open) openDrawer(b.dataset.open);
    else { if (window.matchMedia('(max-width: 56rem)').matches) menu.click(); sel.focus(); }
  });

  /* ---------- team panel ---------- */
  const drawer = $('drawer');
  let opener = null;
  function closeDrawer() { if (!drawer.hidden) { drawer.hidden = true; if (opener && opener.isConnected) opener.focus({ preventScroll: true }); } }
  function openDrawer(t) {
    const s = S[t], r = D.rankings.find(x => String(x.id) === t), mvp = D.mvp[t];
    const max = Math.max(...s.weekly.map(w => w.pts));
    const g = gameOf(t), v = g && side_(g, t);
    const blurb = ((N.rankBlurbs || {})[M.lastComplete] || {})[t];
    const row = $$('#clinch-status .cl-row').find(x => x.querySelector(`[data-team="${t}"]`));
    const status = row ? row.querySelector('.cl-st').textContent : '';
    if (drawer.hidden) opener = document.activeElement;
    const player = (label, p, fig, bad) => `<p class="pline"><span><small>${label}</small>${esc(p.name)}</span><b class="${bad ? 'l' : ''}">${fig}</b></p>`;
    drawer.innerHTML = `<header><div><h2 id="dr-name"><i class="mark" style="--tc:${COL[t]}"></i>${nm(t)}</h2>${status ? `<p class="status">${esc(quip(t, status))}</p>` : ''}</div>
        <button type="button" class="close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>
      ${pathHTML(t)}
      <dl class="stats"><div><dt>Record</dt><dd>${rec(t)}</dd></div><div><dt>Power rank</dt><dd>${r.rank}</dd></div><div><dt>Playoff odds</dt><dd>${pct(O[t].playoffs)}</dd></div>
      <div><dt>Points a game</dt><dd>${f1(s.avg)}</dd></div><div><dt>Left on bench</dt><dd>${Math.round(s.left)}</dd></div><div><dt>Blown wins</dt><dd>${s.blown.length}</dd></div></dl>
      ${v ? `<div><h3>This week</h3><p class="pline"><span class="who">${mk(v.opp)}<span>${nm(v.opp)}</span></span><b>${v.p}% to win</b></p><span class="split"><i style="width:${v.p}%;background:${COL[t]}"></i><i style="width:${100 - v.p}%;background:${COL[v.opp]}"></i></span></div>` : ''}
      <div><h3>Season</h3>
        <div class="weeks" style="--tc:${COL[t]}">${s.weekly.map((w, i) => `<button type="button" data-wk="${i}" class="${w.r === 'W' ? 'won' : 'lost'}" aria-label="Week ${w.w}, ${w.r === 'W' ? 'won' : 'lost'}, ${f1(w.pts)}"><span><i style="height:${Math.max(8, w.pts / max * 100)}%"></i></span><small>${w.r}</small></button>`).join('')}</div>
        <p class="readout" aria-live="polite"></p></div>
      ${mvp ? `<div><h3>Players</h3>${player('Top scorer', mvp.mvp, f1(mvp.mvp.pts))}${mvp.bust.name !== mvp.mvp.name ? player('Furthest under projection', mvp.bust, f1(mvp.bust.vsProj), true) : ''}</div>` : ''}
      ${blurb ? `<div><h3>After Week ${M.lastComplete}</h3><p>${esc(blurb)}</p></div>` : ''}
      ${mine === t ? '' : '<button type="button" class="mineset">Set as my team</button>'}`;
    const bars = $$('.weeks button', drawer);
    const read = i => {
      const w = s.weekly[i];
      bars.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
      drawer.querySelector('.readout').innerHTML = `<span>Week ${w.w}, ${w.r === 'W' ? 'beat' : 'lost to'} ${nm(w.opp)}</span><b>${f1(w.pts)} to ${f1(w.oppPts)}</b>`;
    };
    bars.forEach((b, i) => ['click', 'mouseenter', 'focus'].forEach(ev => b.addEventListener(ev, () => read(i))));
    read(s.weekly.length - 1);
    drawer.scrollTop = 0;
    drawer.hidden = false;
    drawer.querySelector('.close').addEventListener('click', closeDrawer);
    const set = drawer.querySelector('.mineset');
    if (set) set.addEventListener('click', e => { e.stopPropagation(); setMine(t); openDrawer(t); });
    drawer.querySelector('.close').focus({ preventScroll: true });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); closeMenu(); } });
  document.addEventListener('keydown', e => {
    const el = e.target.closest && e.target.closest('main [data-team][role=button]');
    if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDrawer(el.dataset.team); }
  });
  $('view').addEventListener('click', e => {
    if (e.target.closest('button, a, summary, select')) return;
    const el = e.target.closest('[data-team]');
    const rung = e.target.closest('[data-rung] h3');
    if (el) openDrawer(el.dataset.team); else if (rung) openDrawer(rung.closest('[data-rung]').dataset.rung);
    else closeDrawer();
  });

  // "Try it" loads that scenario into the playoff machine, from the panel or the page
  document.addEventListener('click', e => {
    const b = e.target.closest('.try'); if (!b) return;
    e.stopPropagation();
    const care = +b.dataset.care, val = +b.dataset.val;
    picks = fav().map((p, k) => (care & (1 << k)) ? winnerOf(val, k) : p);
    drawMachine();
    closeDrawer();
    location.hash = 'clinch';
    setTimeout(() => document.querySelector('[data-tab=machine]').click(), 0);
  }, true);

  /* ---------- this week: key players ---------- */
  $$('#games .fixture').forEach((card, i) => {
    const m = D.matchups[i];
    const col = s => `<div><b>${esc(T[s.t].name)}</b>${(s.top || []).map(p => `<p>${esc(p[0])} <span>${f1(p[3])}</span></p>`).join('')}</div>`;
    const box = document.createElement('div');
    box.className = 'fx-top'; box.hidden = true; box.innerHTML = col(m.home) + col(m.away);
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'fx-more'; btn.textContent = 'Show key players'; btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', () => { box.hidden = !box.hidden; btn.textContent = box.hidden ? 'Show key players' : 'Hide key players'; btn.setAttribute('aria-expanded', String(!box.hidden)); });
    card.append(btn, box);
  });

  /* ---------- clinching tabs ---------- */
  const tabs = $$('[data-tab]');
  tabs.forEach(b => b.addEventListener('click', () => {
    tabs.forEach(x => x.setAttribute('aria-selected', String(x === b)));
    $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== b.dataset.tab; });
  }));

  /* ---------- playoff machine ---------- */
  const games = D.matchups.filter(m => m.w > M.lastComplete);
  const fav = () => games.map(m => String(m.pHome >= 50 ? m.home.t : m.away.t));
  let picks = fav();
  function drawMachine() {
    const box = $('machine');
    if (!games.length) { box.innerHTML = '<p class="dim">No games left to pick. Seeds are set.</p>'; return; }
    // same seeding rule as the clinching math: record, then total points (this week's projections added)
    const pf = {}, w = {};
    Object.keys(S).forEach(t => { pf[t] = S[t].PF; w[t] = S[t].W + 0.5 * S[t].T; });
    games.forEach((m, i) => {
      [m.home, m.away].forEach(s => { pf[s.t] += m.live ? s.projFinal : s.proj; });
      w[picks[i]] += 1;
    });
    const order = Object.keys(S).sort((a, b) => w[b] - w[a] || pf[b] - pf[a]);
    const P = M.playoffTeams;
    box.innerHTML = `<div class="machine"><div><h3>Pick winners, play god</h3>${games.map((m, i) => `<div class="pickgame">${[m.home.t, m.away.t].map(t => `<button type="button" data-g="${i}" data-w="${t}" aria-pressed="${picks[i] === String(t)}"><i class="mark" style="--tc:${COL[t]}"></i><span>${esc(T[t].name)}</span></button>`).join('')}</div>`).join('')}
      <button type="button" class="reset">Undo my chaos</button></div>
      <div><h3>Resulting seeds</h3>${order.map((t, i) => {
        const wins = Math.floor(w[t]), losses = S[t].L + (games.some((m, g) => (String(m.home.t) === t || String(m.away.t) === t) && picks[g] !== t) ? 1 : 0);
        return `<div class="seedline ${i >= P ? 'out' : ''} ${i === P - 1 ? 'cut' : ''}"><span class="sd">${i + 1}</span>${team(t)}<span class="shift ${seeds.indexOf(t) > i ? 'w' : seeds.indexOf(t) < i ? 'l' : ''}" title="Change from current place">${seeds.indexOf(t) > i ? '+' + (seeds.indexOf(t) - i) : seeds.indexOf(t) < i ? seeds.indexOf(t) - i : ''}</span><span class="rec">${wins}-${losses}</span><span class="tag">${i < 2 ? 'Bye' : i < P ? 'In' : 'Out'}</span></div>`;
      }).join('')}<p class="fine">Ties go to projected points.${M.regWeeks > games[0].w ? ' This week only.' : ''}</p></div></div>`;
    paintMine(); reachable();
  }
  $('machine').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    if (b.classList.contains('reset')) picks = fav(); else picks[+b.dataset.g] = b.dataset.w;
    drawMachine();
  });

  // re-apply the highlight after app.js redraws a sorted table
  $('stand').addEventListener('click', () => setTimeout(() => { paintMine(); reachable(); }, 0));

  drawNow(); drawMachine(); drawPaths(); paintMine(); reachable();
  // whole status row opens the team, not just the name
  $$('#clinch-status .cl-row').forEach(row => row.addEventListener('click', e => { if (!e.target.closest('[data-team]')) { e.stopPropagation(); openDrawer(row.querySelector('[data-team]').dataset.team); } }));
  show();
})();
