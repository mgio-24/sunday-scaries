/* Sunday Scaries War Room: renders every section from window.SCARIES (data.js). */
(function () {
  'use strict';
  const D = window.SCARIES;
  const $ = id => document.getElementById(id);
  if (!D) { $('headline').textContent = 'The league data did not load. Refresh the page to try again.'; return; }

  const T = D.teams, S = D.standings, M = D.meta, N = D.notes || {}, O = D.odds;
  const L = M.lastComplete, MW = M.matchupWeek;
  const order = D.rankings.map(r => String(r.id));
  const live = D.matchups.some(m => m.live);

  // ---------- helpers ----------
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = x => (Math.round(x * 10) / 10).toFixed(1);
  const pct = x => (x >= 99.5 && x < 100 ? '>99' : x > 0 && x < 0.5 ? '<1' : Math.round(x)) + '%';
  const rec = t => `${S[t].W}-${S[t].L}${S[t].T ? '-' + S[t].T : ''}`;
  const nm = t => esc(T[t]?.name ?? t);

  // team identity: muted colors that sit well on black
  const PAL = ['#D9705F', '#D9A55B', '#8CC7A0', '#7FA8D9', '#A99BE0', '#D98FB5', '#6FC1B8', '#D98B5B', '#A8C97A', '#B9A1D9', '#A3AFBB', '#C9788F'];
  const COL = {}; Object.keys(T).sort((a, b) => a - b).forEach((t, i) => { COL[t] = PAL[i % PAL.length]; });
  const mark = t => `<i class="mark" style="--tc:${COL[t]}" aria-hidden="true"></i>`;
  const team = t => `<span class="team">${mark(t)}<span>${nm(t)}</span></span>`;


  // ---------- clinching scenarios ----------
  // Works out every way the rest of the regular season can go from the standings, then sorts each team into
  // in / out / points-tiebreak per result. Ties on record go to total points, the same rule ESPN seeds by.
  (function clinching() {
    const box = $('clinch-paths');
    if (!box) return;
    const SHORT = { 1: 'I Be Tuten', 3: 'Brown and Downs', 4: 'BIG MON', 5: 'Dingle', 6: '119 MPH', 7: 'Nabers', 8: 'National Freak League', 9: 'Brian Griffin Team', 10: 'Bigdong', 11: 'Derek Miller', 12: 'Fun', 13: 'Fibbers' };
    const sn = t => esc(SHORT[t] || T[t].name);
    const ids = Object.keys(S).sort((a, b) => a - b), n = ids.length, ix = {};
    ids.forEach((t, i) => { ix[t] = i; });
    const P = M.playoffTeams, REG = M.regWeeks;
    const base = ids.map(t => S[t].W + 0.5 * S[t].T), pf = ids.map(t => S[t].PF);
    const games = [], openWeeks = [];
    let mw = null, inProgress = false;

    if (D.matchups.length && D.matchups[0].w > L) {
      mw = D.matchups[0].w;
      D.matchups.forEach(m => {
        const h = ix[m.home.t], a = ix[m.away.t];
        if (m.live) { pf[h] += m.home.projFinal; pf[a] += m.away.projFinal; inProgress = true; }
        const lead = m.home.live >= m.away.live ? m.home : m.away, trail = lead === m.home ? m.away : m.home;
        const decided = m.live && lead.live > trail.live && trail.live + 2 * trail.remaining < lead.live;
        if (decided) base[ix[lead.t]] += 1;
        else games.push({ w: mw, h, a });
      });
    }
    const known = {};
    (D.remaining || []).forEach(([w, h, a]) => { (known[w] = known[w] || []).push([h, a]); });
    for (let w = (mw || L) + 1; w <= REG; w++) {
      if (known[w]) known[w].forEach(([h, a]) => games.push({ w, h: ix[h], a: ix[a] }));
      else openWeeks.push(w);
    }

    const combos = [];
    for (let m = 0; m < (1 << n); m++) { let c = 0, x = m; while (x) { c += x & 1; x >>= 1; } if (c === n / 2) combos.push(m); }
    const G = games.length, OW = openWeeks.length, NL = G + OW * n;
    const total = Math.pow(2, G) * Math.pow(combos.length, OW);
    const sub = $('clinch-sub'), note = $('clinch-note');
    if (!G && !OW) {
      sub.textContent = 'The regular season is over. Seeds are set.';
      box.innerHTML = ''; $('paths-title').hidden = true;
    }
    if (total > 250000) {
      sub.textContent = `Clinching scenarios show up once two weeks are left. Week ${REG} is the last week of the regular season.`;
      $('paths-title').hidden = true; $('clinch-status').innerHTML = ''; note.textContent = '';
      return;
    }

    const each = cb => {
      const w = new Float64Array(n), lit = new Uint8Array(NL), gN = Math.pow(2, G);
      for (let s = 0; s < total; s++) {
        let r = s;
        for (let i = 0; i < n; i++) w[i] = base[i];
        const gm = r % gN; r = Math.floor(r / gN);
        for (let k = 0; k < G; k++) { const away = (gm >> k) & 1; lit[k] = away ? 0 : 1; w[away ? games[k].a : games[k].h] += 1; }
        for (let o = 0; o < OW; o++) {
          const m = combos[r % combos.length]; r = Math.floor(r / combos.length);
          for (let i = 0; i < n; i++) { const b = (m >> i) & 1; lit[G + o * n + i] = b; if (b) w[i] += 1; }
        }
        cb(w, lit);
      }
    };
    // 0 sure in, 1 sure out, 2 tied at the cut and ahead on points, 3 tied and behind
    const cls = (i, w, K) => {
      let above = 0; const tied = [];
      for (let j = 0; j < n; j++) if (j !== i) { if (w[j] > w[i]) above++; else if (w[j] === w[i]) tied.push(j); }
      if (above >= K) return [1, 0];
      if (above + tied.length < K) return [0, 0];
      const slots = K - above, grp = tied.concat([i]).sort((a, b) => pf[b] - pf[a]), pos = grp.indexOf(i);
      return pos < slots ? [2, pf[i] - pf[grp[slots]]] : [3, pf[grp[slots - 1]] - pf[i]];
    };
    // each team's own remaining results, earliest first
    const own = ids.map((t, i) => {
      const o = [];
      games.forEach((g, k) => { if (g.h === i || g.a === i) o.push({ li: k, inv: g.a === i, w: g.w, opp: g.h === i ? g.a : g.h }); });
      openWeeks.forEach((w, oi) => o.push({ li: G + oi * n + i, inv: false, w, opp: null }));
      return o.sort((a, b) => a.w - b.w);
    });
    const Ks = [P, 2, 1];
    const agg = ids.map((t, i) => Ks.map(() => Array.from({ length: 1 << own[i].length }, () =>
      ({ c: [0, 0, 0, 0], tw: Infinity, tl: Infinity, mt: new Uint8Array(NL).fill(1), mf: new Uint8Array(NL).fill(1), nt: new Float64Array(NL), tt: new Float64Array(NL), res: [0, 0, 0, 0], rtw: Infinity, rtl: Infinity }))));
    const cellOf = (i, lit) => own[i].reduce((c, o, j) => c | ((o.inv ? 1 - lit[o.li] : lit[o.li]) << j), 0);

    each((w, lit) => {
      for (let i = 0; i < n; i++) {
        const cell = cellOf(i, lit);
        for (let k = 0; k < Ks.length; k++) {
          const [c, mg] = cls(i, w, Ks[k]), a = agg[i][k][cell];
          a.c[c]++;
          if (c === 2) a.tw = Math.min(a.tw, mg);
          if (c === 3) a.tl = Math.min(a.tl, mg);
          for (let l = 0; l < NL; l++) if (lit[l]) { a.tt[l]++; if (c !== 1) a.nt[l]++; }
          if (c !== 1) for (let l = 0; l < NL; l++) { if (!lit[l]) a.mt[l] = 0; else a.mf[l] = 0; }
        }
      }
    });
    // what each team needs from everyone else, per cell
    const ownSet = own.map(o => new Set(o.map(x => x.li)));
    agg.forEach((byK, i) => byK.forEach(cells => cells.forEach(a => {
      a.need = []; a.help = [];
      const live = a.c[0] + a.c[2] + a.c[3], all = live + a.c[1];
      if (a.c[1] && live) {
        for (let l = 0; l < NL; l++) if (!ownSet[i].has(l) && (a.mt[l] || a.mf[l])) a.need.push([l, a.mt[l] ? 1 : 0]);
        if (!a.need.length) {
          const gaps = [];
          for (let l = 0; l < NL; l++) {
            if (ownSet[i].has(l) || !a.tt[l] || a.tt[l] === all) continue;
            const g = a.nt[l] / a.tt[l] - (live - a.nt[l]) / (all - a.tt[l]);
            if (Math.abs(g) >= 0.12) gaps.push([l, g > 0 ? 1 : 0, Math.abs(g)]);
          }
          a.help = gaps.sort((x, y) => y[2] - x[2]).slice(0, 3);
        }
      }
    })));
    if (agg.some(byK => byK.some(cells => cells.some(a => a.need.length)))) {
      each((w, lit) => {
        for (let i = 0; i < n; i++) {
          const cell = cellOf(i, lit);
          for (let k = 0; k < Ks.length; k++) {
            const a = agg[i][k][cell];
            if (!a.need.length || !a.need.every(([l, v]) => lit[l] === v)) continue;
            const [c, mg] = cls(i, w, Ks[k]); a.res[c]++;
            if (c === 2) a.rtw = Math.min(a.rtw, mg);
            if (c === 3) a.rtl = Math.min(a.rtl, mg);
          }
        }
      });
    }

    const sum = (i, k) => agg[i][k].reduce((s, a) => s.map((x, j) => x + a.c[j]), [0, 0, 0, 0]);
    const state = (i, k) => { const s = sum(i, k), live = s[0] + s[2] + s[3];
      return !live ? 'out' : (!s[1] && !s[2] && !s[3]) ? 'in' : (!s[1] && !s[3]) ? 'almost' : 'open'; };
    const wk = w => `Wk ${w}`;
    const litText = ([l, v]) => {
      if (l < G) { const g = games[l], win = v ? g.h : g.a, lose = v ? g.a : g.h; return `${sn(ids[win])} beats ${sn(ids[lose])} (${wk(g.w)})`; }
      const o = Math.floor((l - G) / n), t = ids[(l - G) % n];
      return `${sn(t)} ${v ? 'wins' : 'loses'} ${wk(openWeeks[o])}`;
    };
    const tieTxt = (tw, tl, ahead) => {
      const m = ahead ? tw : tl, r = Math.round(m);
      if (m < 2) return 'A tie at the cut goes to total points, and that is dead even right now.';
      return ahead ? `Any tie at the cut goes to total points, where they lead by ${r}.` : `A tie at the cut goes to total points, where they can trail by ${r}.`;
    };
    const cellHTML = a => {
      const live = a.c[0] + a.c[2] + a.c[3];
      const tie = a.c[2] || a.c[3] ? tieTxt(a.tw, a.tl, !a.c[3]) : '';
      if (!live) return `<td class="sc out"><b>Out</b></td>`;
      if (!a.c[1] && !a.c[2] && !a.c[3]) return `<td class="sc in"><b>In</b></td>`;
      if (!a.c[1] && !a.c[3]) return `<td class="sc in"><b>In on points</b><span>${tie}</span></td>`;
      if (!a.c[1]) return `<td class="sc maybe"><b>Points tiebreak</b><span>${tie}</span></td>`;
      const need = a.need.slice(0, 4).map(litText), more = a.need.length > 4 ? `, plus ${a.need.length - 4} more` : '';
      if (a.need.length && !a.res[1]) {
        if (!a.res[2] && !a.res[3]) return `<td class="sc maybe"><b>In if</b><span>${need.join(', ')}${more}.</span></td>`;
        if (!a.res[3]) return `<td class="sc maybe"><b>In if</b><span>${need.join(', ')}${more}. ${tieTxt(a.rtw, 0, true)}</span></td>`;
        return `<td class="sc maybe"><b>Long shot</b><span>Needs ${need.join(', ')}${more}, then a points tiebreak. ${tieTxt(0, a.rtl, false)}</span></td>`;
      }
      if (a.need.length) return `<td class="sc maybe"><b>Needs help</b><span>Needs ${need.join(', ')}${more}, and more after that.</span></td>`;
      const help = a.help.map(litText), share = live / (live + a.c[1]);
      const lead = share >= 0.75 ? ['Likely in', 'In most of the ways the other games can go.'] : share <= 0.25 ? ['Long shot', 'Out in most of the ways the other games can go.'] : ['Needs help', 'No one result settles it.'];
      return `<td class="sc maybe"><b>${lead[0]}</b><span>${lead[1]}${help.length ? ` Root for ${help.join(', ')}.` : ''}</span></td>`;
    };
    const ownLabel = (o, win) => o.opp !== null ? (win ? `Beats ${sn(ids[o.opp])}` : `Loses to ${sn(ids[o.opp])}`) + ` <em>${wk(o.w)}</em>` : `${win ? 'Wins' : 'Loses'} <em>${wk(o.w)}</em>`;
    const QUESTION = ['Playoff spot', 'First-round bye', 'No. 1 seed'];

    // status list
    const st = ids.map((t, i) => {
      const p = state(i, 0), b = state(i, 1), f = state(i, 2);
      let txt, cls_, grp;
      if (f === 'in') { txt = 'Clinched the No. 1 seed'; cls_ = 'gold'; grp = 0; }
      else if (b === 'in') { txt = 'Clinched a first-round bye'; cls_ = 'gold'; grp = 0; }
      else if (p === 'in') { txt = b === 'out' ? 'Clinched a playoff spot' : 'Clinched, still playing for a bye'; cls_ = 'w'; grp = 1; }
      else if (p === 'almost') { txt = 'All but clinched'; cls_ = 'w'; grp = 1; }
      else if (p === 'open') { txt = `Alive, ${pct(O[t].playoffs)} to make it`; cls_ = ''; grp = 2; }
      else { txt = 'Eliminated'; cls_ = 'l'; grp = 3; }
      return { t, i, txt, cls_, grp, k: p === 'in' || p === 'almost' ? (b === 'open' ? 1 : f === 'open' ? 2 : null) : p === 'open' ? 0 : null };
    }).sort((x, y) => x.grp - y.grp || base[y.i] - base[x.i] || pf[y.i] - pf[x.i]);
    const GROUPS = ['Clinched', 'Clinched', 'Alive', 'Eliminated'];
    $('clinch-status').innerHTML = st.map((r, j) => `${j === 0 || GROUPS[st[j - 1].grp] !== GROUPS[r.grp] ? `<h3 class="cl-group">${GROUPS[r.grp]}</h3>` : ''}
      <div class="cl-row">${team(r.t)}<span class="rec">${rec(r.t)}</span><span class="cl-st ${r.cls_}">${r.txt}</span></div>`).join('');

    // paths for every team with something still open
    const blocks = st.filter(r => r.k !== null).map(r => {
      const i = r.i, k = r.k, o = own[i], cells = agg[i][k];
      if (!o.length) return `<article class="path"><header>${team(r.t)}<span class="rec">${rec(r.t)}</span></header><p class="q">${QUESTION[k]}</p>${'<table class="sgrid"><tbody><tr>' + cellHTML(cells[0]) + '</tr></tbody></table>'}</article>`;
      let body;
      if (o.length === 1) {
        body = `<tbody>${[1, 0].map(win => `<tr><th scope="row">${ownLabel(o[0], win)}</th>${cellHTML(cells[win])}</tr>`).join('')}</tbody>`;
      } else {
        const head = `<thead><tr><td></td>${[1, 0].map(win => `<th scope="col">${ownLabel(o[1], win)}</th>`).join('')}</tr></thead>`;
        body = head + `<tbody>${[1, 0].map(w0 => `<tr><th scope="row">${ownLabel(o[0], w0)}</th>${[1, 0].map(w1 => cellHTML(cells[w0 | (w1 << 1)])).join('')}</tr>`).join('')}</tbody>`;
      }
      return `<article class="path"><header>${team(r.t)}<span class="rec">${rec(r.t)}</span></header><p class="q">${QUESTION[k]}${k === 0 ? `, ${pct(O[r.t].playoffs)} in our simulation` : ''}</p><div class="table-wrap"><table class="sgrid">${body}</table></div></article>`;
    });
    $('paths-title').hidden = !blocks.length;
    box.innerHTML = blocks.join('') || '<p class="dim">Nothing left to decide. Every playoff spot and seed race is settled.</p>';

    const left = [...new Set(games.map(g => g.w).concat(openWeeks))].sort((a, b) => a - b);
    if (left.length) sub.textContent = `Every way ${left.length > 1 ? `Weeks ${left.join(' and ')}` : `Week ${left[0]}`} can go, worked out from the standings. Top ${P} make it and the top 2 get a bye. Ties on record go to total points, same as ESPN.`;
    note.textContent = [
      inProgress ? 'Total points use projected finals for games still being played. A game counts as decided once the trailing team could not catch up even doubling its remaining projection.' : '',
      OW ? `Week ${openWeeks.join(', ')} matchups load with the next update, so every result that week is treated as open. In and Out still hold either way.` : '',
      'A points tiebreak can still flip on that week’s scores.'
    ].filter(Boolean).join(' ');
    D.clinch = { locked: st.filter(r => r.grp < 2).length, alive: st.filter(r => r.grp === 2).length, out: st.filter(r => r.grp === 3).length };
  })();

  // ---------- cover ----------
  const shownWeek = M.phase === 'final' ? L : (MW || L);
  const phaseWord = { preview: 'preview', live: 'in progress', final: 'is final', update: 'update' }[M.phase] || '';
  $('issue').textContent = `Week ${shownWeek} ${phaseWord}`;
  $('headline').textContent = N.headline || '';
  $('stamp').innerHTML = `Updated <b>${esc(M.generated)}</b>. Next update ${esc(M.nextUpdate)}.`;

  const top = order[0];
  const raceLeader = Object.keys(S).sort((a, b) => S[b].PF - S[a].PF)[0];
  const closest = D.matchups.slice().sort((a, b) => Math.abs(a.pHome - 50) - Math.abs(b.pHome - 50))[0];
  const mgr = Object.keys(S).sort((a, b) => (S[b].blown.length - S[a].blown.length) || (S[b].left - S[a].left));
  const items = [
    ['#rankings', 'Power rankings', `${T[top].name} on top after Week ${L}`],
    ['#slate', 'This week', closest ? `Closest call: ${T[closest.home.t].name} vs ${T[closest.away.t].name}` : 'No games this week'],
    ...(D.clinch ? [['#clinch', 'Clinching scenarios', `${D.clinch.locked} clinched, ${D.clinch.alive} alive, ${D.clinch.out} out`]] : []),
    ['#race', 'Points race', `${T[raceLeader].name} leads with ${Math.round(S[raceLeader].PF)}`],
    ['#awards', 'Awards', D.records?.highScore ? `Season high is ${f1(D.records.highScore.pts)}, by ${T[D.records.highScore.t].name}` : 'The best and worst so far'],
    ['#managers', 'Manager report', `Flag on ${T[mgr[0]].name}`],
    ['#playoffs', 'Playoff picture', `First team out: ${T[D.bracket.firstOut].name}`]];
  $('contents').innerHTML = items.map(([h, t, x]) => `<li><a href="${h}"><span class="t">${t}</span><span class="x">${esc(x)}</span><span class="go" aria-hidden="true">→</span></a></li>`).join('');

  // ---------- slate ----------
  const prev = (N.previews || {})[MW] || {};
  $('slate-title').textContent = `Week ${MW} ${live ? 'live' : 'slate'}`;
  $('slate-sub').textContent = live ? 'Live scores. Win odds account for who still has players to go.' : 'ESPN projections for the lineups as they are set now. The win odds are ours.';
  $('games').innerHTML = D.matchups.map(m => {
    const fav = m.pHome >= 50 ? m.home.t : m.away.t;
    const row = s => `<div class="fx-row ${s.t === fav ? 'fav' : ''}">${team(String(s.t))}<span class="pts">${f1(live ? s.live : s.proj)}</span></div>`;
    const alerts = [m.home, m.away].flatMap(s => s.alerts.map(a => `${T[s.t].name} is starting ${a}`));
    const note = prev[`${m.home.t}-${m.away.t}`];
    return `<article class="fixture">${row(m.home)}${row(m.away)}
      <div class="odds"><span>${m.pHome}%</span><span class="bar" aria-hidden="true"><i style="width:${m.pHome}%;background:${COL[m.home.t]}"></i><i style="width:${100 - m.pHome}%;background:${COL[m.away.t]}"></i></span><span>${100 - m.pHome}%</span></div>
      ${live ? `<p class="fx-meta">Projected finish ${f1(m.home.projFinal)} to ${f1(m.away.projFinal)}</p>` : ''}
      ${alerts.length ? `<p class="fx-alert">${alerts.map(esc).join('. ')}.</p>` : ''}
      ${note ? `<p class="fx-note">${esc(note)}</p>` : ''}</article>`;
  }).join('') || '<p class="dim">No games scheduled this week.</p>';

  // ---------- power rankings ----------
  const blurbs = (N.rankBlurbs || {})[L] || {};
  $('rank-sub').textContent = `After Week ${L}. Weighted toward how teams are playing right now, so record alone won't save you. Arrows compare to the last rankings.`;
  const maxPts = Math.max(...Object.values(S).flatMap(x => x.weekly.map(w => w.pts)));
  $('ladder').innerHTML = D.rankings.map((r, i) => {
    const t = String(r.id), s = S[t];
    const mv = r.move > 0 ? `<span class="move up">Up ${r.move}</span>` : r.move < 0 ? `<span class="move down">Down ${-r.move}</span>` : `<span class="move">No change</span>`;
    const spark = s.weekly.map(w => `<i class="${w.rank <= 3 ? 'hot' : ''}" style="height:${Math.max(10, w.pts / maxPts * 100)}%" title="Week ${w.w}: ${f1(w.pts)}, ${w.rank} of 12"></i>`).join('');
    return `<li class="rung" style="--tc:${COL[t]};--i:${i}">
      <span class="no" aria-label="Rank ${r.rank}">${r.rank}</span>
      <div class="body"><h3>${mark(t)}${nm(t)}</h3>
        <p class="facts"><span><b>${rec(t)}</b> record</span><span><b>${s.apW}-${s.apL}</b> all-play</span><span><b>${f1(s.l3)}</b> a week, last three</span><span><b>${pct(O[t].playoffs)}</b> playoff odds</span></p>
        ${blurbs[t] ? `<p class="blurb">${esc(blurbs[t])}</p>` : ''}</div>
      <div class="side">${mv}<div class="spark" role="img" aria-label="Weekly scores, taller is better">${spark}</div></div></li>`;
  }).join('');

  // ---------- points race ----------
  let raceOn = null;
  function race() {
    const box = $('racebox'), svg = $('racesvg');
    const W = Math.max(280, Math.round(box.clientWidth)), H = W < 560 ? 260 : 380, ml = 40, mr = 8, mt = 10, mb = 30;
    const weeks = S[order[0]].weekly.map(w => w.w);
    const series = order.map(t => { let c = 0; return { t, pts: [0, ...S[t].weekly.map(w => (c += w.pts))] }; });
    const max = Math.ceil(Math.max(...series.map(s => s.pts[s.pts.length - 1])) / 100) * 100 || 100;
    const x = i => ml + i / Math.max(1, weeks.length) * (W - ml - mr), y = v => mt + (1 - v / max) * (H - mt - mb);
    let g = '';
    for (let v = 0; v <= max; v += 100) g += `<line class="gl" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${ml - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    g += `<text class="ax" x="${x(0)}" y="${H - 8}">Start</text>`;
    weeks.forEach((w, i) => { g += `<text class="ax" x="${x(i + 1)}" y="${H - 8}" text-anchor="${i === weeks.length - 1 ? 'end' : 'middle'}">${W < 560 ? '' : 'Week '}${w}</text>`; });
    const lines = series.slice().reverse().map(s =>
      `<path class="ln" data-t="${s.t}" stroke="${COL[s.t]}" d="${s.pts.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ')}"/>` +
      `<circle class="dot" data-t="${s.t}" cx="${x(s.pts.length - 1)}" cy="${y(s.pts[s.pts.length - 1])}" r="3.5" fill="${COL[s.t]}"/>`).join('');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = g + lines;
    const byTotal = series.slice().sort((a, b) => b.pts[b.pts.length - 1] - a.pts[a.pts.length - 1]);
    $('legend').innerHTML = byTotal.map(s => `<button type="button" aria-pressed="false" data-t="${s.t}" style="--tc:${COL[s.t]}">${mark(s.t)}${nm(s.t)} <span class="dim num">${Math.round(s.pts[s.pts.length - 1])}</span></button>`).join('');
    paint();
  }
  function paint() {
    const box = $('racebox'), svg = $('racesvg');
    box.classList.toggle('focus', !!raceOn);
    box.querySelectorAll('[data-t]').forEach(el => {
      const hit = el.dataset.t === raceOn;
      if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', String(hit)); else el.classList.toggle('on', hit);
    });
    if (raceOn) { svg.appendChild(svg.querySelector(`path[data-t="${raceOn}"]`)); svg.appendChild(svg.querySelector(`circle[data-t="${raceOn}"]`)); }
  }
  const pick = t => { raceOn = raceOn === t ? null : t; paint(); };
  $('legend').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (b) pick(b.dataset.t); });
  $('racesvg').addEventListener('click', e => { const p = e.target.closest('[data-t]'); if (p) pick(p.dataset.t); });
  race();
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(race, 150); });

  // ---------- standings ----------
  const cols = [
    ['Team', t => T[t].name, 'team'], ['Record', t => S[t].W + S[t].T * .5 + S[t].PF / 1e5, 'rec'], ['PF', t => S[t].PF], ['PA', t => S[t].PA],
    ['All-play', t => S[t].apW, 'ap'], ['Expected wins', t => S[t].expW], ['Luck', t => S[t].luck, 'luck'], ['Streak', t => S[t].streak, 'text'],
    ['Division', t => T[t].div, 'text'], ['Playoff odds', t => O[t].playoffs, 'pct']];
  let sortBy = 1, dir = -1;
  const cell = (c, t) => {
    const v = c[1](t);
    switch (c[2]) {
      case 'team': return team(t);
      case 'rec': return rec(t);
      case 'ap': return `${S[t].apW}-${S[t].apL}`;
      case 'luck': return `<span class="${v > .25 ? 'w' : v < -.25 ? 'l' : ''}">${v > 0 ? '+' : ''}${f1(v)}</span>`;
      case 'pct': return pct(v);
      case 'text': return esc(v);
      default: return f1(v);
    }
  };
  function drawStand() {
    const rows = Object.keys(S).sort((a, b) => { const va = cols[sortBy][1](a), vb = cols[sortBy][1](b); return (typeof va === 'string' ? va.localeCompare(vb) : va - vb) * dir; });
    const cutOn = sortBy === 1 && dir < 0;
    $('stand').innerHTML = `<thead><tr>${cols.map((c, i) => `<th scope="col" ${i === sortBy ? `aria-sort="${dir < 0 ? 'descending' : 'ascending'}"` : ''}><button type="button" data-i="${i}">${c[0]}${i === sortBy ? (dir < 0 ? ' ↓' : ' ↑') : ''}</button></th>`).join('')}</tr></thead>
      <tbody>${rows.map((t, i) => `<tr class="${cutOn && i === M.playoffTeams - 1 ? 'cut' : ''}">${cols.map(c => `<td>${cell(c, t)}</td>`).join('')}</tr>`).join('')}</tbody>`;
    $('cutnote').textContent = cutOn ? `The gold line is the playoff cut. Top ${M.playoffTeams} get in, ties broken by points scored.` : 'Sort by record to see the playoff cut.';
  }
  $('stand').addEventListener('click', e => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    const i = +b.dataset.i;
    if (i === sortBy) dir = -dir; else { sortBy = i; dir = cols[i][2] === 'text' || cols[i][2] === 'team' ? 1 : -1; }
    drawStand();
  });
  drawStand();

  // weekly heat: warm gold for top-six weeks, cool slate for bottom-six
  const heat = r => { const d = (6.5 - r) / 5.5; const c = d > 0 ? 'var(--gold)' : '#6E7B8F'; return `color-mix(in srgb, ${c} ${Math.round(6 + Math.abs(d) * 30)}%, transparent)`; };
  const weeks = S[order[0]].weekly.map(w => w.w);
  $('heat').innerHTML = `<thead><tr><th scope="col">Team</th>${weeks.map(w => `<th scope="col">Week ${w}</th>`).join('')}<th scope="col">Average</th><th scope="col">Swing</th></tr></thead><tbody>` +
    order.map(t => `<tr><td>${team(t)}</td>${S[t].weekly.map(w => `<td class="cell" style="background:${heat(w.rank)}" title="${w.r === 'W' ? 'Beat' : 'Lost to'} ${nm(w.opp)}, ${f1(w.oppPts)}. Finished ${w.rank} of 12.">${f1(w.pts)}<span class="res ${w.r === 'W' ? 'w' : 'l'}">${w.r}</span></td>`).join('')}<td>${f1(S[t].avg)}</td><td class="dim">±${f1(S[t].sd)}</td></tr>`).join('') + '</tbody>';

  // ---------- awards ----------
  const A = D.awards, R = D.records;
  const honor = (bad, label, fig, who, why) => `<div class="honor ${bad ? 'bad' : ''}"><dt>${label}</dt><dd class="fig">${fig}</dd><dd class="who">${who}</dd>${why ? `<dd class="why">${why}</dd>` : ''}</div>`;
  const pl = p => `${esc(p.name)} <span class="dim" style="font-family:var(--sans);font-size:.8125rem">${esc(p.pos)}, ${nm(p.t)}</span>`;
  const vs = g => `${nm(g.winner)} over ${nm(g.loser)}, ${f1(g.wpts)} to ${f1(g.lpts)}`;
  if (A && A.week) {
    $('awards-title').textContent = `Week ${A.week} awards`;
    $('aw').innerHTML = [
      honor(0, 'High score', f1(A.high.pts), team(A.high.t)),
      honor(1, 'Low score', f1(A.low.pts), team(A.low.t)),
      honor(0, 'Player of the week', f1(A.mvp.pts), pl(A.mvp), `ESPN projected ${f1(A.mvp.proj)}`),
      honor(1, 'Dud of the week', f1(A.dud.pts), pl(A.dud), `Projected ${f1(A.dud.proj)} and started anyway`),
      honor(0, 'Biggest blowout', '+' + f1(A.blowout.margin), vs(A.blowout)),
      honor(0, 'Closest game', f1(A.closest.margin), vs(A.closest)),
      honor(0, 'Bench hero', f1(A.benchHero.pts), pl(A.benchHero), 'Every point of it on the bench'),
      honor(1, 'Most left on the bench', f1(A.mostLeft.left), team(A.mostLeft.t), 'Points the best lineup would have added')].join('');
  }
  if (R && R.highScore) {
    $('fame').innerHTML = [
      honor(0, 'Highest score', f1(R.highScore.pts), team(R.highScore.t), `Week ${R.highScore.w}`),
      honor(0, 'Best player game', f1(R.bestPlayer.pts), pl(R.bestPlayer), `Week ${R.bestPlayer.w}`),
      honor(0, 'Biggest blowout', '+' + f1(R.blowout.margin), vs(R.blowout), `Week ${R.blowout.w}`),
      honor(0, 'Saddest loss', f1(R.saddestLoss.pts), team(R.saddestLoss.t), `Still lost to ${nm(R.saddestLoss.opp)} in Week ${R.saddestLoss.w}`)].join('');
    $('shame').innerHTML = [
      honor(1, 'Lowest score', f1(R.lowScore.pts), team(R.lowScore.t), `Week ${R.lowScore.w}`),
      honor(1, 'Worst starter', f1(R.worstStarter.pts), pl(R.worstStarter), `Week ${R.worstStarter.w}, projected ${f1(R.worstStarter.proj)}`),
      honor(1, 'Ugliest win', f1(R.ugliestWin.pts), team(R.ugliestWin.t), `Somehow beat ${nm(R.ugliestWin.opp)} in Week ${R.ugliestWin.w}`),
      honor(1, 'Most left on the bench', f1(R.mostLeft.left), team(R.mostLeft.t), `Week ${R.mostLeft.w}`)].join('');
  }

  // ---------- manager report ----------
  const wst = mgr[0], nb = S[wst].blown.length;
  $('worst').innerHTML = `<svg viewBox="0 0 48 60" aria-hidden="true"><rect x="4" y="2" width="3" height="56" rx="1.5" fill="var(--faint)"/><path d="M7 4 L44 8 L36 19 L44 30 L7 32 Z" fill="var(--gold)"/></svg>
    <div><p class="kicker">Flag on the play. Worst manager in the league.</p><h3>${nm(wst)}</h3>
    <p><b>${nb} blown win${nb === 1 ? '' : 's'}</b>, in Week${nb === 1 ? '' : 's'} ${S[wst].blown.join(', ')}. With the best lineup every week this team would be <b>${S[wst].W + nb}-${S[wst].L - nb}</b> instead of ${rec(wst)}.</p></div>`;
  const maxLeft = Math.max(...Object.values(S).map(s => s.left));
  const effs = Object.values(S).map(s => s.eff);
  $('benchbars').innerHTML = `<h3>Points left on the bench</h3>` + Object.keys(S).sort((a, b) => S[b].left - S[a].left).map(t =>
    `<div class="brow">${team(t)}<span class="track"><i style="width:${S[t].left / maxLeft * 100}%;background:${COL[t]}"></i></span><span class="v"><b>${f1(S[t].left)}</b> left${S[t].blown.length ? `, <span class="l">${S[t].blown.length} blown</span>` : ''}</span></div>`).join('') +
    `<p class="key">Lineup efficiency is points scored divided by the best possible. Best in the league: ${f1(Math.max(...effs))}%. Worst: ${f1(Math.min(...effs))}%.</p>`;

  // ---------- playoffs ----------
  const B = D.bracket, sd = B.seeds;
  $('po-sub').textContent = `Our best guess at the bracket if the rest of the season goes the way the simulation expects. Top ${M.playoffTeams} get in, and the top 2 skip the first round.`;
  const slot = (seed, t) => `<div class="slot"><span class="sd">${seed}</span>${team(t)}<span class="p">${pct(O[t].playoffs)}</span></div>`;
  const tbd = txt => `<div class="slot"><span class="sd"></span><span class="tbd">${txt}</span><span></span></div>`;
  $('bracket').innerHTML = `
    <div class="round"><h4>Quarterfinals</h4><div class="tie">${slot(4, sd[3])}${slot(5, sd[4])}</div><div class="tie">${slot(3, sd[2])}${slot(6, sd[5])}</div></div>
    <div class="round"><h4>Semifinals</h4><div class="tie">${slot(1, sd[0])}${tbd('Winner of 4 vs 5')}</div><div class="tie">${slot(2, sd[1])}${tbd('Winner of 3 vs 6')}</div></div>
    <div class="round"><h4>Championship</h4><div class="tie">${tbd('Semifinal winner')}${tbd('Semifinal winner')}</div></div>`;
  $('bubble').innerHTML = `First team out is ${nm(B.firstOut)}, at ${pct(O[B.firstOut].playoffs)}. The percentage beside each team is its playoff odds.`;
  $('oddsbars').innerHTML = `<h3>Playoff and bye odds</h3>` + Object.keys(O).sort((a, b) => O[b].playoffs - O[a].playoffs || O[b].bye - O[a].bye).map(t =>
    `<div class="brow">${team(t)}<span class="track"><i style="width:${O[t].playoffs}%;background:color-mix(in srgb, ${COL[t]} 40%, transparent)"></i><i style="width:${O[t].bye}%;background:${COL[t]}"></i></span><span class="v"><b>${pct(O[t].playoffs)}</b> in, ${pct(O[t].bye)} bye</span></div>`).join('') +
    `<p class="key"><span><i style="background:var(--paper)"></i>Bye odds</span><span><i style="background:color-mix(in srgb, var(--paper) 40%, transparent)"></i>Playoff odds</span></p>`;

  // ---------- players ----------
  $('leaders').innerHTML = `<thead><tr><th scope="col">Player</th><th scope="col">Pos</th><th scope="col">Points</th><th scope="col">vs projection</th></tr></thead><tbody>` +
    D.leaders.map(p => `<tr><td><span class="team">${mark(String(p.t))}<span>${esc(p.name)}</span></span></td><td>${esc(p.pos)}</td><td>${f1(p.pts)}</td><td class="${p.vsProj >= 0 ? 'w' : 'l'}">${p.vsProj > 0 ? '+' : ''}${f1(p.vsProj)}</td></tr>`).join('') + '</tbody>';
  $('mvps').innerHTML = `<thead><tr><th scope="col">Team</th><th scope="col">MVP</th><th scope="col">Letdown, vs projection</th></tr></thead><tbody>` +
    order.map(t => { const m = D.mvp[t]; return m ? `<tr><td>${team(t)}</td><td>${esc(m.mvp.name)} <span class="dim">${f1(m.mvp.pts)}</span></td><td>${esc(m.bust.name)} <span class="l">${f1(m.bust.vsProj)}</span></td></tr>` : ''; }).join('') + '</tbody>';
  const P = ['QB', 'RB', 'WR', 'TE', 'K', 'DST'];
  $('posrank').innerHTML = `<thead><tr><th scope="col">Team</th>${P.map(p => `<th scope="col">${p}</th>`).join('')}</tr></thead><tbody>` +
    order.map(t => `<tr><td>${team(t)}</td>${P.map(p => `<td class="cell" style="background:${heat(D.posRank[t][p])}">#${D.posRank[t][p]}<br><span class="dim" style="font-weight:400;font-size:.75rem">${Math.round(D.posPts[t][p])}</span></td>`).join('')}</tr>`).join('') + '</tbody>';

  $('foot-upd').textContent = `Data from ESPN, last pulled ${M.generated}. The site refreshes Thursday, Friday, Sunday, Monday and Tuesday mornings.`;
})();
