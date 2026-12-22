'use strict';
/* Business Overview — admin only. The API refuses this data to the client login.
   Uses helpers from app.js at call time (state, api, kpi, chart, openModal, …). */

const BIZ_COLORS = ['#ff5500', '#2f80ed', '#7a7a7a'];
const money = (n, cents) => (n == null ? '—' : Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 }));
const count = n => (n == null ? '—' : fmt(n));

const bizRevenue = m => {
  const known = m.streams.filter(s => s.amount != null);
  return known.length ? sumBy(known, s => s.amount) : null;
};
// Profit is only meaningful when both sides of the month are fully recorded.
const bizComplete = m => !m.partial && bizRevenue(m) != null && m.expenses != null;
const bizNet = m => (bizComplete(m) ? bizRevenue(m) - m.expenses : null);
const bizCpl = m => (m.adSpend != null && m.internalLeads ? m.adSpend / m.internalLeads : null);
const nextMonth = ym => { const [y, mo] = ym.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };

function bizAttention(months) {
  const out = [];
  const now = new Date();
  const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const have = new Set(months.map(m => m.month));
  const missing = [];
  for (let m = months[0].month; m < current; m = nextMonth(m)) if (!have.has(m)) missing.push(monthLabel(m, true));
  if (missing.length) out.push(`<strong>No figures entered:</strong> ${missing.join(', ')}.`);
  const partial = months.filter(m => !bizComplete(m));
  if (partial.length) out.push(`<strong>Incomplete, left out of profit totals:</strong> ${partial.map(m => monthLabel(m.month, true)).join(', ')}.`);
  months.filter(m => m.leads != null && m.internalLeads != null && m.leads > m.internalLeads).forEach(m =>
    out.push(`<strong>${monthLabel(m.month, true)}:</strong> the client report shows ${fmt(m.leads)} leads, but internal tracking shows ${fmt(m.internalLeads)} (${fmt(m.leads - m.internalLeads)} fewer).`));
  months.filter(m => m.leads && m.qualified === 0).forEach(m => out.push(`<strong>${monthLabel(m.month, true)}:</strong> ${fmt(m.leads)} leads and none recorded as qualified.`));
  return out;
}

function viewBusiness(el) {
  const months = (state.business && state.business.months) || [];
  const head = `<div class="page-head"><div><h2>Business Overview</h2>
    <p class="muted">Only One Stop admins can see this page.${state.business.asOf ? ` Source figures as of ${esc(state.business.asOf)}.` : ''}</p></div>
    <div class="toolbar">${months.length ? `<select id="biz-month" aria-label="Month">${months.slice().reverse().map(m => `<option value="${m.month}">${monthLabel(m.month)}</option>`).join('')}</select>` : ''}
      <button class="btn btn-primary" id="biz-add">+ Add month</button></div></div>`;
  if (!months.length) {
    el.innerHTML = `${head}<div class="card empty">No business figures yet. Add a month, or import a file under Manage Data.</div>`;
    $('#biz-add').onclick = () => editBusinessMonth(null);
    return;
  }

  if (!months.some(m => m.month === state.businessMonth)) state.businessMonth = months[months.length - 1].month;
  const i = months.findIndex(m => m.month === state.businessMonth);
  const cur = months[i], prev = months[i - 1];
  const adjacent = prev && nextMonth(prev.month) === cur.month;
  const change = fn => (adjacent && fn(cur) != null && fn(prev) != null ? delta(fn(cur), fn(prev)) : '');
  const full = months.filter(bizComplete);
  const rev = sumBy(full, bizRevenue), exp = sumBy(full, m => m.expenses);
  const revenue = bizRevenue(cur), net = bizNet(cur), cpl = bizCpl(cur);
  const attention = bizAttention(months);
  const t = totals(state.month);
  const streams = [...new Set(months.flatMap(m => m.streams.map(s => s.name)))];

  el.innerHTML = `${head}
    <h3>${monthLabel(cur.month)}</h3>
    <div class="kpis">
      ${kpi('Revenue', money(revenue), cur.partial ? 'partial: some income not recorded' : change(m => (m.partial ? null : bizRevenue(m))))}
      ${kpi('Expenses', money(cur.expenses), cur.expenses == null ? 'not recorded' : 'recorded costs')}
      ${kpi('Profit before split', money(net), net == null ? 'needs a complete month' : change(bizNet))}
      ${kpi('Leads delivered', count(cur.internalLeads ?? cur.leads), change(m => m.internalLeads ?? m.leads), 'navy')}
      ${kpi('Ad cost per lead', money(cpl, true), cpl == null ? 'ad spend not recorded' : 'actual ad spend ÷ leads', 'navy')}
      ${kpi('Qualified leads', count(cur.qualified), cur.qualified != null && cur.leads ? `${(cur.qualified / cur.leads * 100).toFixed(1)}% of reported leads` : '', 'navy')}
    </div>
    ${cur.note ? `<p class="muted">${esc(cur.note)}</p>` : ''}
    <div class="grid-2">
      <div class="card"><h3>Revenue by month</h3><div class="chart-box"><canvas id="b-rev"></canvas></div></div>
      <div class="card"><h3>Leads delivered by month</h3><div class="chart-box"><canvas id="b-leads"></canvas></div></div>
    </div>
    <div class="grid-2" style="margin-top:1.25rem">
      <div class="card"><h3>Needs attention</h3>${attention.length ? `<ul class="attention">${attention.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="muted">Nothing to flag.</p>'}</div>
      <div class="card"><h3>Website delivery</h3>
        <div class="kpis" style="margin:.75rem 0 0">
          ${kpi('Agent sites live', fmt(t.active))}
          ${kpi('In progress', fmt(t.building))}
          ${kpi('Manager pages live', fmt(t.mgrActive))}
        </div></div>
    </div>
    <div class="card" style="margin-top:1.25rem"><h3>Month by month</h3>
      <div class="table-wrap"><table><thead><tr><th>Month</th><th class="num">Revenue</th><th class="num">Expenses</th><th class="num">Profit</th><th class="num">Campaign billed</th><th class="num">Actual ad spend</th><th class="num">Leads reported</th><th class="num">Leads internal</th><th class="num">Qualified</th><th></th></tr></thead>
      <tbody>${months.slice().reverse().map(m => `<tr><td>${monthLabel(m.month, true)}${bizComplete(m) ? '' : ' <span class="muted">(partial)</span>'}</td>
        <td class="num">${money(bizRevenue(m))}</td><td class="num">${money(m.expenses)}</td><td class="num">${money(bizNet(m))}</td><td class="num">${money(m.billed)}</td><td class="num">${money(m.adSpend)}</td>
        <td class="num">${count(m.leads)}</td><td class="num">${count(m.internalLeads)}</td><td class="num">${count(m.qualified)}</td>
        <td><button class="btn btn-sm" data-biz="${m.month}">Edit</button></td></tr>`).join('')}</tbody>
      <tfoot><tr><td>${full.length} complete months</td><td class="num">${money(rev)}</td><td class="num">${money(exp)}</td><td class="num">${money(rev - exp)}</td><td colspan="6"></td></tr></tfoot></table></div>
    </div>`;

  $('#biz-month').value = cur.month;
  $('#biz-month').onchange = e => { state.businessMonth = e.target.value; route(); };
  $('#biz-add').onclick = () => editBusinessMonth(null);
  el.querySelectorAll('[data-biz]').forEach(b => b.onclick = () => editBusinessMonth(b.dataset.biz));

  const labels = months.map(m => monthLabel(m.month, true) + (bizComplete(m) ? '' : ' *'));
  const grid = { color: '#e2e7ee' };
  const bar = { maxBarThickness: 36, borderRadius: 4, borderColor: '#fff', borderWidth: { top: 2 } };
  chart('b-rev', { type: 'bar', data: { labels, datasets: streams.map((name, k) => ({ ...bar, label: name, backgroundColor: BIZ_COLORS[Math.min(k, 2)], stack: 's',
    data: months.map(m => { const s = m.streams.find(x => x.name === name); return s ? s.amount : null; }) })) },
    options: { interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${money(c.raw)}` } }, subtitle: { display: months.some(m => !bizComplete(m)), text: '* partial month', align: 'end' } },
      scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, grid, ticks: { callback: v => `$${v / 1000}k` } } } } });
  const withLeads = months.filter(m => (m.internalLeads ?? m.leads) != null);
  chart('b-leads', { type: 'bar', data: { labels: withLeads.map(m => monthLabel(m.month, true)), datasets: [{ ...bar, label: 'Leads', backgroundColor: '#2f80ed', data: withLeads.map(m => m.internalLeads ?? m.leads) }] },
    options: { plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid } } } });
}

const BIZ_FIELDS = [['expenses', 'Total expenses ($)'], ['billed', 'Campaign billed to client ($)'], ['adSpend', 'Actual ad spend ($)'], ['leads', 'Leads on client report'],
  ['internalLeads', 'Leads in internal tracking'], ['qualified', 'Qualified leads'], ['recruitSpend', 'Recruiting ad spend ($)'], ['recruitLeads', 'Recruiting leads']];

function editBusinessMonth(ym) {
  const months = state.business.months;
  const existing = months.find(m => m.month === ym);
  const last = months[months.length - 1];
  const m = existing || { month: last ? nextMonth(last.month) : new Date().toISOString().slice(0, 7), streams: last ? last.streams.map(s => ({ name: s.name, amount: null })) : [{ name: '', amount: null }], partial: false, note: '' };
  const row = (s = { name: '', amount: null }) => `<tr><td><input name="sname" placeholder="Company or service" value="${esc(s.name)}"></td><td><input type="number" step="0.01" name="samount" value="${s.amount ?? ''}"></td><td><button type="button" class="btn btn-sm btn-danger" data-rm>✕</button></td></tr>`;
  openModal(`
    <h2>${existing ? `Edit ${monthLabel(ym)}` : 'Add month'}</h2>
    <p class="muted">Leave a box empty if you don't have the number. Empty is not counted as zero.</p>
    <div class="form-grid"><label>Month<input type="month" name="month" required value="${m.month}" ${existing ? 'readonly' : ''}></label></div>
    <div class="section-title"><h3>Revenue</h3><button type="button" class="btn btn-sm" id="biz-stream">+ Add line</button></div>
    <div class="table-wrap"><table class="sub-table"><thead><tr><th>Source</th><th>Amount ($)</th><th></th></tr></thead><tbody id="biz-streams">${m.streams.map(row).join('')}</tbody></table></div>
    <div class="form-grid">${BIZ_FIELDS.map(([k, l]) => `<label>${l}<input type="number" min="0" step="${l.includes('$') ? '0.01' : '1'}" name="${k}" value="${m[k] ?? ''}"></label>`).join('')}
      <label>Month complete?<select name="partial"><option value="">Complete</option><option value="1" ${m.partial ? 'selected' : ''}>Partial: figures missing</option></select></label></div>
    <label>Note<input name="note" maxlength="1000" value="${esc(m.note)}"></label>
    <div class="modal-actions">
      ${existing ? '<button class="btn btn-danger" value="delete" formnovalidate style="margin-right:auto">Delete month</button>' : ''}
      <button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="save">Save</button></div>`, async action => {
    if (action === 'delete') {
      if (!confirm(`Delete ${monthLabel(ym)}?`)) return true;
      return saveBusiness(months.filter(x => x.month !== ym), 'Month deleted');
    }
    const f = modalForm;
    const opt = v => (v === '' ? null : num(v));
    if (!existing && months.some(x => x.month === f.month.value)) { alert('That month already exists. Use Edit instead.'); return true; }
    const next = { month: f.month.value, partial: Boolean(f.partial.value), note: f.note.value.trim(),
      streams: [...$('#biz-streams').querySelectorAll('tr')].map(tr => ({ name: tr.querySelector('[name=sname]').value.trim(), amount: opt(tr.querySelector('[name=samount]').value) })).filter(s => s.name) };
    BIZ_FIELDS.forEach(([k]) => { next[k] = opt(f[k].value); });
    state.businessMonth = next.month;
    return saveBusiness([...months.filter(x => x.month !== next.month), next], `${monthLabel(next.month)} saved`);
  });
  $('#biz-stream').onclick = () => $('#biz-streams').insertAdjacentHTML('beforeend', row());
}

// Returns true (keep the form open) if saving failed, so typed figures aren't lost.
async function saveBusiness(months, message) {
  try {
    state.business = await api('/api/business', { method: 'PUT', body: JSON.stringify({ ...state.business, months }) });
    route(); toast(message);
    return false;
  } catch (err) {
    alert('Save failed: ' + err.message);
    if (err.status === 401) { modal.close(); showLogin(); }
    return true;
  }
}
