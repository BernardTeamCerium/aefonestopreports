'use strict';
/* Advisors — a directory of every advisor and manager site, plus one page per person:
   work by month, traffic, social engagement, Google rankings and upcoming schedule.
   The client can see all of it except communication lines not marked as shared. Uses helpers from app.js at call time.

   Extra fields kept on each agent / manager (all optional):
     work:     [{ month: 'YYYY-MM', area, text, status, requested }]   requested = the advisor asked for it
     videos:   [{ title, url, date: 'YYYY-MM-DD' or '' }]
     rankings: [{ keyword, month: 'YYYY-MM', position }]
     schedule: [{ date: 'YYYY-MM-DD' or '', area, text, done }]
     posts:    [{ date, platform, text, url, status, reach, engagement }]
     comms:    [{ date, from: 'us' | 'advisor', channel, text, open, shared }]
     social:   { from, to, source, published, connected, rows: [{ platform, posts, impressions, likes, comments, shares, reach }] }
               totals for the whole period, as the posting tool reported them; empty figures are not zeros
   state.data.company holds the client's own account in the same shape, plus monthly.googleViews.
   comms are private: the server sends the client login only the lines marked shared. */

const WORK_AREAS = ['Website', 'SEO', 'Content & social', 'Google profile', 'Reviews', 'Other'];
const WORK_STATUS = { done: 'Done', doing: 'In progress', waiting: 'Waiting' };
const WORK_BADGE = { done: 'active', doing: 'building', waiting: 'waiting' };

const POST_STATUS = { published: 'Published', partial: 'Partly published', scheduled: 'Scheduled', approved: 'Approved', review: 'With advisor', draft: 'Draft' };
const POST_BADGE = { published: 'active', approved: 'active', partial: 'waiting', review: 'waiting' };
const POST_PLACES = ['LinkedIn', 'Facebook', 'Instagram', 'YouTube', 'Google profile', 'All accounts'];
const CHANNELS = ['Email', 'Call', 'Meeting', 'Text'];

const people = () => [
  ...state.data.agents.map(x => ({ x, manager: false, url: x.websiteUrl, role: x.title })),
  ...state.data.managers.map(x => ({ x, manager: true, url: x.pageUrl, role: x.region })),
].sort((a, b) => a.x.name.localeCompare(b.x.name));
const pad2 = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const dayLabel = d => { if (!d) return 'Date to be set'; const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
const inMonth = (list, m) => (list || []).filter(i => (i.date || '').slice(0, 7) === m).sort((a, b) => b.date.localeCompare(a.date));
const blankNum = v => v === undefined || v === null || v === '';
// Month totals from the post lines, only once those lines carry results. A few posts noted by hand are not a total.
function fromPosts(x, m, key) {
  const live = inMonth(x.posts, m).filter(p => p.status === 'published');
  if (!live.some(p => !blankNum(p.reach) || !blankNum(p.engagement))) return null;
  if (key === 'posts') return live.length;
  const nums = live.map(p => p[key]).filter(v => !blankNum(v));
  return nums.length ? nums.reduce((a, v) => a + num(v), 0) : null;
}
// A figure nobody has entered shows as a dash, never as zero. A typed month total wins over the post lines.
const entered = (x, m, key) => { const v = ((x.monthly || {})[m] || {})[key]; return !blankNum(v) ? num(v) : ['posts', 'reach', 'engagement'].includes(key) ? fromPosts(x, m, key) : null; };
// Report figures arrive after the month ends, so a month with none yet shows the newest earlier one, named.
const latestFigure = (x, m, key) => { const mm = Object.keys(x.monthly || {}).filter(k => k <= m && entered(x, k, key) !== null).sort().pop(); return mm ? { month: mm, value: entered(x, mm, key) } : null; };
const latestVisitors = (x, m) => latestFigure(x, m, 'visitors');
const scoreCard = (label, x, m, key) => { const s = latestFigure(x, m, key); return s ? kpi(label, fmt(s.value), `out of 100${s.month !== m ? `, ${monthLabel(s.month)}` : ''}`) : kpi(label, '—'); };
// One post sent to several accounts is stored once per account; show it as one line that names them all.
const mergePosts = rows => [...rows.reduce((map, p) => {
  const k = [p.date, p.text, p.status].join('|'), g = map.get(k);
  if (!g) map.set(k, { ...p, places: { [p.platform]: 1 } }); else { g.places[p.platform] = (g.places[p.platform] || 0) + 1; g.url = g.url || p.url; }
  return map;
}, new Map()).values()].map(g => ({ ...g, platform: Object.entries(g.places).map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', ') }));
const orDash = v => (v === null ? '—' : fmt(v));
const workIn = (x, m) => (x.work || []).filter(w => w.month === m);
const byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999');
const upcoming = x => (x.schedule || []).filter(s => !s.done && (!s.date || s.date >= today())).sort(byDate);
const overdue = x => (x.schedule || []).filter(s => !s.done && s.date && s.date < today()).sort(byDate);
const workBadge = s => `<span class="badge ${WORK_BADGE[s] || 'building'}">${WORK_STATUS[s] || WORK_STATUS.doing}</span>`;

function advisorMonths() {
  const set = new Set([today().slice(0, 7)]);
  people().forEach(({ x }) => { Object.keys(x.monthly || {}).forEach(m => set.add(m)); (x.work || []).forEach(w => set.add(w.month)); [...(x.posts || []), ...(x.comms || [])].forEach(i => set.add((i.date || '').slice(0, 7))); });
  return [...set].filter(m => /^\d{4}-\d{2}$/.test(m)).sort();
}
// Latest position per keyword, with the reading before it for comparison.
function latestRankings(x) {
  const by = {};
  (x.rankings || []).forEach(r => (by[r.keyword] = by[r.keyword] || []).push(r));
  return Object.entries(by).map(([keyword, list]) => {
    const [cur, prev] = list.sort((a, b) => b.month.localeCompare(a.month));
    return { keyword, month: cur.month, position: cur.position, change: prev ? prev.position - cur.position : null };
  }).sort((a, b) => a.position - b.position);
}

function viewAdvisors(el) {
  const months = advisorMonths();
  if (!months.includes(state.advisorMonth)) {
    const now = today().slice(0, 7);
    state.advisorMonth = months.filter(m => m <= now).pop();
  }
  const id = decodeURIComponent((location.hash.match(/^#\/advisors\/(.+)$/) || [])[1] || '');
  const person = id && people().find(p => p.x.id === id);
  if (person) advisorPage(el, person, months); else advisorList(el, months);
  $('#adv-month').onchange = e => { state.advisorMonth = e.target.value; route(); };
}
const advisorMonthPicker = months => `<select id="adv-month" aria-label="Month">${months.slice().reverse().map(m => `<option value="${m}" ${m === state.advisorMonth ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>`;

/* ---------- directory ---------- */
function advisorList(el, months) {
  const m = state.advisorMonth;
  const all = people();
  const items = all.flatMap(p => workIn(p.x, m));
  const next = all.flatMap(p => upcoming(p.x).map(s => ({ ...s, p }))).sort(byDate);
  const late = isAdmin() ? all.flatMap(p => overdue(p.x).map(s => ({ ...s, p }))).sort(byDate) : [];
  const open = isAdmin() ? all.flatMap(p => (p.x.comms || []).filter(c => c.open).map(c => ({ ...c, p }))).sort((a, b) => b.date.localeCompare(a.date)) : [];
  const anyRank = all.some(p => (p.x.rankings || []).length);
  const scheduleRows = (list, cls = '') => list.map(s => `<tr><td class="${cls}">${dayLabel(s.date)}</td><td><a href="#/advisors/${encodeURIComponent(s.p.x.id)}">${esc(s.p.x.name)}</a></td><td>${esc(s.area)}</td><td>${esc(s.text)}</td></tr>`).join('');
  el.innerHTML = `
    <div class="page-head"><div><h2>Advisors</h2><p class="muted">Every site we manage, what we are working on, and what is coming next</p></div>
      <div class="toolbar">${advisorMonthPicker(months)}${isAdmin() ? '<button class="btn btn-primary" id="adv-bulk">+ Add work or schedule</button>' : ''}</div></div>
    <div class="kpis">
      ${kpi('Sites live', fmt(all.filter(p => p.x.status === 'active').length), `of ${fmt(all.length)} advisors and managers`)}
      ${kpi('Work items', fmt(items.length), monthLabel(m))}
      ${kpi('Waiting', fmt(items.filter(w => w.status === 'waiting').length), 'for approval or information')}
      ${kpi('Coming up', fmt(next.length), 'scheduled items')}
    </div>
    ${open.length ? `<div class="card admin-only"><h3>Waiting on us (only admins see this list)</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Advisor</th><th>What they need</th></tr></thead><tbody>${open.map(c => `<tr><td class="nowrap">${dayLabel(c.date)}</td><td><a href="#/advisors/${encodeURIComponent(c.p.x.id)}">${esc(c.p.x.name)}</a></td><td>${esc(c.text)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
    <div class="card">
      <div class="page-head" style="margin-bottom:.75rem"><h3 style="margin:0">All advisors · ${monthLabel(m)}</h3><input id="adv-search" placeholder="Search advisors…" aria-label="Search advisors" style="width:auto;margin:0;min-width:200px"></div>
      <div class="table-wrap"><table id="adv-tbl"><thead><tr><th>Advisor</th><th>Site</th><th>Working on</th><th class="num">Visitors</th><th class="num">Posts</th><th class="num">Impressions</th>${anyRank ? '<th class="num">Best Google rank</th>' : ''}<th class="num">Website health</th><th class="num">AI search</th><th>Next up</th></tr></thead>
      <tbody>${all.map(p => {
        const w = workIn(p.x, m), n = upcoming(p.x)[0], r = latestRankings(p.x)[0], seen = latestVisitors(p.x, m), pub = entered(p.x, m, 'posts');
        const last = w.length ? null : (p.x.work || []).filter(i => i.month < m).sort((a, b) => b.month.localeCompare(a.month))[0];
        return `<tr data-name="${esc(p.x.name.toLowerCase())}"><td><a href="#/advisors/${encodeURIComponent(p.x.id)}"><strong>${esc(p.x.name)}</strong></a><div class="stage">${esc(p.role)}</div></td>
          <td>${statusBadge(p.x.status)}<div class="stage">${linkOrText(p.url, (p.url || '').replace(/^https?:\/\/(www\.)?|\/$/g, ''))}</div></td>
          <td>${w.length ? `${esc(w[0].text)}${w.length > 1 ? `<div class="stage">+ ${w.length - 1} more</div>` : ''}` : last ? `<span class="muted">${esc(last.text)}</span><div class="stage">Last entry: ${monthLabel(last.month)}</div>` : '—'}</td>
          <td class="num">${seen ? fmt(seen.value) : '—'}${seen && seen.month !== m ? `<div class="stage">${monthLabel(seen.month, true)}</div>` : ''}</td><td class="num">${pub !== null ? fmt(pub) : fmt(inMonth(p.x.posts, m).length)}<div class="stage">${pub !== null ? 'published' : inMonth(p.x.posts, m).length ? 'prepared' : ''}</div></td><td class="num">${orDash(socialSum(p.x, 'impressions'))}${socialSum(p.x, 'impressions') !== null ? `<div class="stage">${socialPeriod(p.x.social)}</div>` : ''}</td>${anyRank ? `<td class="num">${r ? '#' + fmt(r.position) : '—'}</td>` : ''}${['siteHealth', 'aiScore'].map(k => { const s = latestFigure(p.x, m, k); return `<td class="num">${s ? fmt(s.value) : '—'}</td>`; }).join('')}
          <td>${n ? `${esc(n.text)}<div class="stage">${dayLabel(n.date)}</div>` : '—'}</td></tr>`;
      }).join('') || '<tr><td colspan="10" class="empty">No advisors yet</td></tr>'}</tbody></table></div>
    </div>
    ${late.length ? `<div class="card admin-only"><h3>Past due (only admins see this list)</h3><div class="table-wrap"><table><tbody>${scheduleRows(late, 'error')}</tbody></table></div></div>` : ''}
    <div class="card"><h3>Upcoming schedule</h3>${next.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Advisor</th><th>Area</th><th>What</th></tr></thead><tbody>${scheduleRows(next)}</tbody></table></div>` : '<p class="muted">Nothing scheduled yet.</p>'}</div>`;
  $('#adv-search').oninput = e => { const q = e.target.value.toLowerCase(); el.querySelectorAll('#adv-tbl tr[data-name]').forEach(tr => { tr.hidden = !tr.dataset.name.includes(q); }); };
  if (isAdmin()) $('#adv-bulk').onclick = bulkAdd;
}

/* ---------- one advisor ---------- */
const socialPeriod = s => { const [a, b] = [s.from, s.to].map(d => monthLabel(d.slice(0, 7), true)); return a === b ? a : `${a} to ${b}`; };
const socialSum = (x, key) => sumKnown(((x.social || {}).rows || []).map(r => (blankNum(r[key]) ? null : num(r[key]))));
function socialCard(x) {
  const s = x.social;
  if (!s) return '';
  const keys = [['posts', 'Posts measured'], ['impressions', 'Impressions'], ['reach', 'People reached'], ['likes', 'Likes'], ['comments', 'Comments'], ['shares', 'Shares']];
  const cell = v => (blankNum(v) ? '—' : fmt(num(v)));
  return `<div class="card"><h3>Social results · ${socialPeriod(s)}</h3>
    ${s.connected === false ? '<p class="muted">The company social accounts are not connected to our posting tool yet, so there are no results to show.</p>'
    : (s.rows || []).length ? `<div class="table-wrap"><table><thead><tr><th>Where</th>${keys.map(([, l]) => `<th class="num">${l}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => `<tr><td>${esc(r.platform)}</td>${keys.map(([k]) => `<td class="num">${cell(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    : `<p class="muted">${esc(s.source)} published ${fmt(num(s.published))} posts but returned no results for this account.</p>`}
    ${s.connected === false ? '' : `<p class="muted">Reported by ${esc(s.source)}, which measured only part of what was published. A dash means not reported, not zero.</p>`}</div>`;
}

/* ---------- the client's own company page ---------- */
function viewCompany(el) {
  const x = state.data.company || (state.data.company = { id: 'c-client', name: state.data.settings.clientName || 'Allied Elite Financial', pageUrl: '', status: 'active', monthly: {} });
  const months = [...new Set([...advisorMonths(), ...Object.keys(x.monthly || {}), ...(x.work || []).map(w => w.month), ...(x.posts || []).map(p => p.date.slice(0, 7))])].sort();
  if (!months.includes(state.advisorMonth)) state.advisorMonth = months.filter(m => m <= today().slice(0, 7)).pop();
  advisorPage(el, { x, manager: true, company: true, url: x.pageUrl, role: 'Company account' }, months);
  $('#adv-month').onchange = e => { state.advisorMonth = e.target.value; route(); };
}
// Everyone in the program, added up, for the company page.
function programBlock(m) {
  const all = people().map(p => p.x), withSocial = all.filter(x => x.social), traffic = Object.keys(Object.assign({}, ...all.map(x => x.monthly || {}))).filter(mm => mm <= m && known(all, mm, 'visitors') !== null).sort().pop();
  const published = known(all, m, 'posts');
  return `<h3 style="margin-top:1.5rem">All advisors together · ${monthLabel(m)}</h3>
    <div class="kpis">
      ${kpi('Sites live', fmt(all.filter(x => x.status === 'active').length), `of ${fmt(all.length)} advisors and managers`)}
      ${kpi('Website visitors', orDash(traffic ? known(all, traffic, 'visitors') : null), traffic && traffic !== m ? `${monthLabel(traffic)}, latest count` : '')}
      ${kpi('Posts published', orDash(published), 'across every account we post to')}
      ${kpi('Leads', orDash(known(all, m, 'leads')))}
    </div>
    ${withSocial.length ? `<div class="card"><h3>Social posting by advisor · ${socialPeriod(withSocial[0].social)}</h3><div class="table-wrap"><table><thead><tr><th>Advisor</th><th class="num">Published</th><th class="num">Impressions</th><th class="num">Comments</th></tr></thead>
      <tbody>${withSocial.sort((a, b) => num(b.social.published) - num(a.social.published)).map(x => `<tr><td><a href="#/advisors/${encodeURIComponent(x.id)}">${esc(x.name)}</a></td><td class="num">${fmt(num(x.social.published))}</td><td class="num">${orDash(socialSum(x, 'impressions'))}</td><td class="num">${orDash(socialSum(x, 'comments'))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td><td class="num">${fmt(sumBy(withSocial, x => num(x.social.published)))}</td><td class="num">${orDash(sumKnown(withSocial.map(x => socialSum(x, 'impressions'))))}</td><td class="num">${orDash(sumKnown(withSocial.map(x => socialSum(x, 'comments'))))}</td></tr></tfoot></table></div>
      <p class="muted">Published counts each account a post went to. Impressions include Google profile views. A dash means not reported, not zero.</p></div>` : ''}`;
}
const COMPANY_FIELDS = ['visitors', 'googleViews', 'leads'];
function editCompany(x) {
  openModal(`<h2>${esc(x.name)}</h2><div class="form-grid"><label>Website<input name="pageUrl" placeholder="https://…" value="${esc(x.pageUrl)}"></label><label>Status<select name="status">${statusOptions(x.status)}</select></label></div>
    <div class="section-title"><h3>Monthly analytics</h3><button type="button" class="btn btn-sm" id="add-month">+ Add month</button></div>
    <div class="table-wrap"><table class="sub-table"><thead><tr><th>Month</th><th>Website visitors</th><th>Google profile views</th><th>Leads</th><th></th></tr></thead><tbody id="months">${monthlyRows(x.monthly, COMPANY_FIELDS)}</tbody></table></div>
    <div class="modal-actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="save">Save</button></div>`, async () => {
    Object.assign(x, { pageUrl: modalForm.pageUrl.value.trim(), status: modalForm.status.value, monthly: readMonthly($('#months'), COMPANY_FIELDS) });
    await save(`${x.name} updated`);
  });
  $('#add-month').onclick = () => $('#months').insertAdjacentHTML('afterbegin', monthlyRow(nextMonthFor($('#months')), {}, COMPANY_FIELDS));
}

function advisorPage(el, p, months) {
  const { x, manager, company } = p;
  const m = state.advisorMonth;
  const prev = months[months.indexOf(m) - 1];
  const stat = (label, key, cls) => {
    const cur = entered(x, m, key), was = prev ? entered(x, prev, key) : null;
    return kpi(label, orDash(cur), cur !== null && was !== null ? delta(cur, was) : '', cls);
  };
  const seen = latestVisitors(x, m), made = inMonth(x.posts, m), waiting = made.filter(i => i.status !== 'published').length, published = entered(x, m, 'posts');
  const views = company ? Object.keys(x.monthly || {}).filter(mm => mm <= m && entered(x, mm, 'googleViews') !== null).sort().pop() : null;
  const lineStats = (x.posts || []).some(i => !blankNum(i.reach) || !blankNum(i.engagement));
  const work = workIn(x, m), next = upcoming(x), late = isAdmin() ? overdue(x) : [], ranks = latestRankings(x), videos = x.videos || [];
  const statMonths = Object.keys(x.monthly || {}).sort();
  const has = key => statMonths.some(mm => entered(x, mm, key) !== null);
  const older = [...new Set((x.work || []).map(w => w.month))].filter(mm => mm !== m).sort().reverse();
  const workList = list => `<ul class="work">${WORK_AREAS.concat([...new Set(list.map(w => w.area))].filter(a => !WORK_AREAS.includes(a))).flatMap(area => list.filter(w => w.area === area)).map(w => `<li><div><span class="muted">${esc(w.area)}</span><br>${esc(w.text)}${w.requested ? '<br><span class="asked">Requested by advisor</span>' : ''}</div>${workBadge(w.status)}</li>`).join('')}</ul>`;
  // Newest month first: the chosen month open, the rest folded away.
  const lines = (key, title, heads, row, none) => {
    const list = x[key] || [], cur = inMonth(list, m), fold = key === 'posts' && !lineStats ? mergePosts : rows => rows;
    const table = rows => `<div class="table-wrap"><table class="lines"><thead><tr>${heads}</tr></thead><tbody>${fold(rows).map(row).join('')}</tbody></table></div>`;
    const rest = [...new Set(list.map(i => (i.date || '').slice(0, 7)))].filter(mm => mm && mm !== m).sort().reverse();
    // Printed pages leave out private lines, so a card with nothing shared is left out too.
    return `<div class="card lines-card ${key === 'comms' && !list.some(i => i.shared) ? 'admin-only' : ''}"><div class="page-head"><h3>${title}</h3>${isAdmin() ? `<button class="btn btn-sm" data-edit="${key}">Edit</button>` : ''}</div>
      ${cur.length ? table(cur) : `<p class="muted">${none} in ${monthLabel(m)}.</p>`}
      ${rest.map(mm => `<details><summary>${monthLabel(mm)} · ${fold(inMonth(list, mm)).length}</summary>${table(inMonth(list, mm))}</details>`).join('')}</div>`;
  };
  const postLines = lines('posts', `Posts · ${monthLabel(m)}`, `<th>Date</th><th>Post</th><th>Status</th>${lineStats ? '<th class="num">Reached</th><th class="num">Engagement</th>' : ''}`, i => `<tr><td class="nowrap">${dayLabel(i.date)}</td><td>${linkOrText(i.url, i.text)}<div class="stage">${esc(i.platform)}</div></td><td><span class="badge ${POST_BADGE[i.status] || 'building'}">${POST_STATUS[i.status] || POST_STATUS.draft}</span></td>${lineStats ? `<td class="num">${blankNum(i.reach) ? '—' : fmt(i.reach)}</td><td class="num">${blankNum(i.engagement) ? '—' : fmt(i.engagement)}</td>` : ''}</tr>`, 'No posts recorded');
  const commLines = isAdmin() || (x.comms || []).length ? lines('comms', `Communication · ${monthLabel(m)}`, `<th>Date</th><th>From</th><th>What was said</th>${isAdmin() ? '<th class="admin-only">Seen by</th>' : ''}`, i => `<tr class="${i.shared ? '' : 'admin-only'}"><td class="nowrap">${dayLabel(i.date)}</td><td class="nowrap">${i.from === 'us' ? 'One Stop' : 'Advisor'}<div class="stage">${esc(i.channel)}</div></td><td>${esc(i.text)}${isAdmin() && i.open ? '<br><span class="asked admin-only">Waiting on us</span>' : ''}</td>${isAdmin() ? `<td class="nowrap admin-only">${i.shared ? 'You and AEF' : 'Only you'}</td>` : ''}</tr>`, 'Nothing recorded') : '';
  el.innerHTML = `
    ${company ? '' : '<p style="margin-top:0"><a href="#/advisors">← All advisors</a></p>'}
    <div class="page-head"><div><h2>${esc(x.name)}</h2><p class="muted">${esc(p.role)} · ${linkOrText(p.url)}</p><p style="margin-top:.4rem">${statusBadge(x.status)} <span class="stage">${esc(x.stage)}</span></p></div>
      <div class="toolbar">${advisorMonthPicker(months)}<button class="btn" id="adv-print">Print / PDF</button>
      ${isAdmin() ? '<button class="btn" id="adv-stats">Edit site & stats</button><button class="btn btn-primary" id="adv-plan">Edit work, videos & schedule</button>' : ''}</div></div>
    <h3>${company ? 'Company account' : 'Traffic and posts'} · ${monthLabel(m)}</h3>
    <div class="kpis">
      ${seen && seen.month !== m ? kpi('Website visitors', fmt(seen.value), `${monthLabel(seen.month)}, latest count`) : stat('Website visitors', 'visitors')}${company ? kpi('Google profile views', orDash(views ? entered(x, views, 'googleViews') : null), views && views !== m ? `${monthLabel(views)}, latest count` : '') : has('pageViews') ? stat('Page views', 'pageViews') : ''}${stat('Leads', 'leads')}
      ${published !== null ? kpi('Posts published', fmt(published), waiting ? `${fmt(waiting)} more prepared` : '') : kpi('Posts prepared', fmt(made.length), 'publishing not confirmed')}
      ${company ? '' : scoreCard('Website health', x, m, 'siteHealth') + scoreCard('AI search score', x, m, 'aiScore')}
      ${!manager && has('reach') ? stat('People reached', 'reach') : ''}${!manager && has('engagement') ? stat('Engagement', 'engagement') : ''}
    </div>
    ${!manager && has('engagement') ? '<p class="muted">Engagement is likes, comments, shares and clicks on social posts.</p>' : ''}
    ${socialCard(x)}
    ${company ? programBlock(m) : ''}
    ${manager && !(x.posts || []).length && !isAdmin() ? '' : postLines}
    ${commLines}
    <div class="grid-2">
      <div class="card"><h3>What we worked on · ${monthLabel(m)}</h3>${work.length ? workList(work) : '<p class="muted">No work entered for this month.</p>'}</div>
      <div class="card"><h3>Upcoming schedule</h3>
        ${late.length ? `<ul class="work">${late.map(s => `<li><div><span class="error">Past due · ${dayLabel(s.date)}</span><br>${esc(s.text)}</div></li>`).join('')}</ul>` : ''}
        ${next.length ? `<ul class="work">${next.map(s => `<li><div><span class="muted">${dayLabel(s.date)} · ${esc(s.area)}</span><br>${esc(s.text)}</div></li>`).join('')}</ul>` : '<p class="muted">Nothing scheduled yet.</p>'}</div>
      ${videos.length || isAdmin() ? `<div class="card"><h3>Videos</h3>${videos.length ? `<ul class="work">${videos.map(v => `<li><div>${linkOrText(v.url, v.title)}${v.date ? `<br><span class="muted">${dayLabel(v.date)}</span>` : ''}</div></li>`).join('')}</ul>` : '<p class="muted">No video links yet. Add Dropbox links with the edit button above.</p>'}</div>` : ''}
      <div class="card"><h3>Google rankings</h3>${ranks.length ? `<div class="table-wrap"><table><thead><tr><th>Search term</th><th class="num">Position</th><th class="num">Change</th><th>Checked</th></tr></thead><tbody>${ranks.map(r => `<tr><td>${esc(r.keyword)}</td><td class="num">#${fmt(r.position)}</td><td class="num">${r.change === null ? '—' : r.change > 0 ? `<span class="up">▲ ${r.change}</span>` : r.change < 0 ? `<span class="down">▼ ${-r.change}</span>` : 'No change'}</td><td>${monthLabel(r.month, true)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No rankings entered yet.</p>'}</div>
      ${manager ? '' : `<div class="card"><h3>Social accounts</h3>${(x.socials || []).length ? `<div class="table-wrap"><table><thead><tr><th>Platform</th><th class="num">Followers</th></tr></thead><tbody>${x.socials.map(s => `<tr><td>${linkOrText(s.url, s.platform)}</td><td class="num">${num(s.followers) ? fmt(s.followers) : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No social accounts managed yet.</p>'}</div>`}
      ${company && has('googleViews') ? '<div class="card"><h3>Google profile views by month</h3><div class="chart-box"><canvas id="c-adv-google"></canvas></div></div>' : ''}
      ${has('visitors') ? '<div class="card"><h3>Visitors by month</h3><div class="chart-box"><canvas id="c-adv-traffic"></canvas></div></div>' : ''}
      ${!manager && has('engagement') ? '<div class="card"><h3>Engagement by month</h3><div class="chart-box"><canvas id="c-adv-eng"></canvas></div></div>' : ''}
    </div>
    ${older.length ? `<div class="card" style="margin-top:1.25rem"><h3>Work in other months</h3>${older.map(mm => `<details><summary>${monthLabel(mm)} · ${workIn(x, mm).length} item${workIn(x, mm).length === 1 ? '' : 's'}</summary>${workList(workIn(x, mm))}</details>`).join('')}</div>` : ''}`;
  const bars = (id, key, color) => chart(id, { type: 'bar', data: { labels: statMonths.map(mm => monthLabel(mm, true)), datasets: [{ data: statMonths.map(mm => entered(x, mm, key)), backgroundColor: color, maxBarThickness: 48 }] }, options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } } });
  bars('c-adv-traffic', 'visitors', '#2f80ed');
  bars('c-adv-eng', 'engagement', '#ff5500');
  bars('c-adv-google', 'googleViews', '#2f80ed');
  $('#adv-print').onclick = () => window.print();
  if (isAdmin()) {
    $('#adv-stats').onclick = () => (company ? editCompany(x) : (manager ? editManager : editAgent)(x.id));
    $('#adv-plan').onclick = () => editPlan(x);
    el.querySelectorAll('[data-edit]').forEach(b => { b.onclick = () => editPlan(x, b.dataset.edit); });
  }
}

/* ---------- admin editors ---------- */
const optionsFor = (list, cur) => (cur && !list.includes(cur) ? [...list, cur] : list).map(v => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('');
const workStatusOptions = cur => Object.entries(WORK_STATUS).map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('');
const rmCell = '<td><button type="button" class="btn btn-sm btn-danger" data-rm aria-label="Remove row">✕</button></td>';
const planRows = {
  work: w => `<tr><td><input type="month" name="month" value="${esc(w.month)}" required></td><td><select name="area">${optionsFor(WORK_AREAS, w.area)}</select></td><td><input name="text" value="${esc(w.text)}" required style="min-width:220px"></td><td><select name="status">${workStatusOptions(w.status || 'doing')}</select></td><td><input type="checkbox" name="requested" aria-label="Advisor asked for this" ${w.requested ? 'checked' : ''}></td>${rmCell}</tr>`,
  videos: v => `<tr><td><input name="title" value="${esc(v.title)}" placeholder="e.g. 60 second promo" required style="min-width:180px"></td><td><input type="url" name="url" value="${esc(v.url)}" placeholder="https://www.dropbox.com/…" pattern="https?://.*" required style="min-width:260px"></td><td><input type="date" name="date" value="${esc(v.date)}"></td>${rmCell}</tr>`,
  rankings: r => `<tr><td><input name="keyword" value="${esc(r.keyword)}" placeholder="e.g. retirement planning tampa" required style="min-width:220px"></td><td><input type="month" name="month" value="${esc(r.month)}" required></td><td><input type="number" min="1" name="position" value="${esc(r.position)}" required style="width:90px"></td>${rmCell}</tr>`,
  schedule: s => `<tr><td><input type="date" name="date" value="${esc(s.date)}"></td><td><select name="area">${optionsFor(WORK_AREAS, s.area)}</select></td><td><input name="text" value="${esc(s.text)}" required style="min-width:220px"></td><td><input type="checkbox" name="done" aria-label="Done" ${s.done ? 'checked' : ''}></td>${rmCell}</tr>`,
  posts: p => `<tr><td><input type="date" name="date" value="${esc(p.date)}" required></td><td><select name="platform">${optionsFor(POST_PLACES, p.platform)}</select></td><td><input name="text" value="${esc(p.text)}" placeholder="What the post is about" required style="min-width:220px"></td><td><input type="url" name="url" value="${esc(p.url)}" placeholder="https://…" pattern="https?://.*" style="min-width:160px"></td><td><select name="status">${Object.entries(POST_STATUS).map(([v, l]) => `<option value="${v}" ${v === (p.status || 'published') ? 'selected' : ''}>${l}</option>`).join('')}</select></td><td><input type="number" min="0" name="reach" value="${esc(p.reach)}" style="width:90px"></td><td><input type="number" min="0" name="engagement" value="${esc(p.engagement)}" style="width:90px"></td>${rmCell}</tr>`,
  comms: c => `<tr><td><input type="date" name="date" value="${esc(c.date)}" required></td><td><select name="from"><option value="advisor">Advisor</option><option value="us" ${c.from === 'us' ? 'selected' : ''}>One Stop</option></select></td><td><select name="channel">${optionsFor(CHANNELS, c.channel)}</select></td><td><input name="text" value="${esc(c.text)}" required style="min-width:280px"></td><td><input type="checkbox" name="open" aria-label="Waiting on us" ${c.open ? 'checked' : ''}></td><td><input type="checkbox" name="shared" aria-label="Show to AEF staff" ${c.shared ? 'checked' : ''}></td>${rmCell}</tr>`,
};
const newestFirst = list => [...(list || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
const lineEditors = {
  posts: { title: 'Posts', note: 'AEF staff can see everything entered here. Leave reach and engagement empty if unknown.', heads: ['Date', 'Where', 'Post', 'Link (optional)', 'Status', 'Reached', 'Engagement'],
    read: f => ({ date: f('date').value, platform: f('platform').value, text: f('text').value.trim(), url: f('url').value.trim(), status: f('status').value, reach: f('reach').value === '' ? null : num(f('reach').value), engagement: f('engagement').value === '' ? null : num(f('engagement').value) }) },
  comms: { title: 'Communication', note: 'Only you see these lines, unless you tick “Show AEF”. Never type passwords here.', heads: ['Date', 'From', 'How', 'What was said', 'Waiting on us', 'Show AEF'],
    read: f => ({ date: f('date').value, from: f('from').value, channel: f('channel').value, text: f('text').value.trim(), open: f('open').checked, shared: f('shared').checked }) },
};
const planSection = (key, title, heads, rows) => `<div class="section-title"><h3>${title}</h3><button type="button" class="btn btn-sm" data-add="${key}">+ Add</button></div>
    <div class="table-wrap"><table class="sub-table"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}<th></th></tr></thead><tbody id="plan-${key}">${rows.map(planRows[key]).join('')}</tbody></table></div>`;
const readPlan = (key, fn) => [...modalForm.querySelectorAll(`#plan-${key} tr`)].map(tr => fn(n => tr.querySelector(`[name=${n}]`)));
const wireAdd = blank => modalForm.querySelectorAll('[data-add]').forEach(b => { b.onclick = () => $(`#plan-${b.dataset.add}`).insertAdjacentHTML('afterbegin', planRows[b.dataset.add](blank[b.dataset.add])); });
function editPlan(x, only) {
  if (only) {
    const e = lineEditors[only];
    openModal(`<h2>${esc(x.name)}</h2><p class="muted">${e.note}</p>${planSection(only, e.title, e.heads, newestFirst(x[only]))}
      <div class="modal-actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="save">Save</button></div>`, async () => {
      x[only] = readPlan(only, e.read);
      await save(`${x.name} updated`);
    });
    return wireAdd({ [only]: { date: today() } });
  }
  const m = state.advisorMonth;
  openModal(`<h2>${esc(x.name)}</h2><p class="muted">The client can see everything entered here.</p>
    ${planSection('work', 'Work by month', ['Month', 'Area', 'What', 'Status', 'Advisor asked'], [...(x.work || [])].sort((a, b) => b.month.localeCompare(a.month)))}
    ${planSection('videos', 'Videos', ['Title', 'Dropbox link', 'Date (optional)'], x.videos || [])}
    ${planSection('rankings', 'Google rankings', ['Search term', 'Month', 'Position'], [...(x.rankings || [])].sort((a, b) => b.month.localeCompare(a.month)))}
    ${planSection('schedule', 'Upcoming schedule', ['Date (optional)', 'Area', 'What', 'Done'], [...(x.schedule || [])].sort(byDate))}
    <div class="modal-actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="save">Save</button></div>`, async () => {
    x.work = readPlan('work', f => ({ month: f('month').value, area: f('area').value, text: f('text').value.trim(), status: f('status').value, requested: f('requested').checked }));
    x.videos = readPlan('videos', f => ({ title: f('title').value.trim(), url: f('url').value.trim(), date: f('date').value }));
    x.rankings = readPlan('rankings', f => ({ keyword: f('keyword').value.trim(), month: f('month').value, position: num(f('position').value) }));
    x.schedule = readPlan('schedule', f => ({ date: f('date').value, area: f('area').value, text: f('text').value.trim(), done: f('done').checked }));
    await save(`${x.name} updated`);
  });
  wireAdd({ work: { month: m }, videos: {}, rankings: { month: m }, schedule: {} });
}

/* Add the same work item or scheduled item to several advisors at once. */
function bulkAdd() {
  openModal(`<h2>Add work or schedule</h2><p class="muted">Adds the same item to everyone you tick. The client can see it.</p>
    <div class="form-grid">
      <label>Type<select name="kind"><option value="work">Work for a month</option><option value="schedule">Upcoming, scheduled</option></select></label>
      <label data-for="work">Month<input type="month" name="month" value="${state.advisorMonth}" required></label>
      <label data-for="work">Status<select name="status">${workStatusOptions('doing')}</select></label>
      <label data-for="schedule" hidden>Date (optional)<input type="date" name="date"></label>
      <label>Area<select name="area">${optionsFor(WORK_AREAS)}</select></label>
    </div>
    <label>What<input name="text" required placeholder="e.g. Published 4 LinkedIn posts"></label>
    <div class="section-title"><h3>Advisors</h3><button type="button" class="btn btn-sm" id="tick-live">Tick all live sites</button></div>
    <div class="ticks">${people().map(p => `<label><input type="checkbox" name="who" value="${esc(p.x.id)}" data-status="${esc(p.x.status)}"> ${esc(p.x.name)}</label>`).join('')}</div>
    <p id="bulk-error" class="error" role="alert"></p>
    <div class="modal-actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="save">Add</button></div>`, async () => {
    const f = modalForm.elements;
    const ids = new Set([...modalForm.querySelectorAll('[name=who]:checked')].map(c => c.value));
    if (!ids.size) { $('#bulk-error').textContent = 'Tick at least one advisor.'; return true; }
    const kind = f.kind.value, base = { area: f.area.value, text: f.text.value.trim() };
    const item = kind === 'work' ? { month: f.month.value, ...base, status: f.status.value } : { date: f.date.value, ...base, done: false };
    people().filter(p => ids.has(p.x.id)).forEach(({ x }) => { x[kind] = [...(x[kind] || []), { ...item }]; });
    if (kind === 'work') state.advisorMonth = item.month;
    await save(`Added for ${ids.size} advisor${ids.size === 1 ? '' : 's'}`);
  });
  const f = modalForm.elements;
  f.kind.onchange = () => { modalForm.querySelectorAll('[data-for]').forEach(l => { l.hidden = l.dataset.for !== f.kind.value; }); f.month.required = f.kind.value === 'work'; };
  $('#tick-live').onclick = () => modalForm.querySelectorAll('[name=who]').forEach(c => { c.checked = c.dataset.status === 'active'; });
}
