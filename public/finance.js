'use strict';
/* Finances — admin only. The API refuses this data to the client login.
   Every line is one amount: income, an expense, or a payout to a partner.
   Uses helpers from app.js and business.js at call time.

   entry: { id, month: 'YYYY-MM', type, party, what, category, amount, status, paidDate, link, noSplit }
   amount null means "not known yet": it is listed but never counted as zero. */

const FIN_TYPES = { income: 'Income', expense: 'Expense', payout: 'Payout' };
const FIN_STATUS = { paid: 'Confirmed paid', check: 'To confirm', open: 'Not paid yet' };
const FIN_BADGE = { paid: 'active', check: 'waiting', open: 'building' };
const FIN_CATEGORIES = ['Advertising', 'Team', 'Software', 'Printing', 'Travel & video', 'Other'];

const cents = n => Math.round(n * 100) / 100;
// Adds up the known amounts. Null when nothing is recorded, so a blank never reads as $0.
const finSum = list => { const known = list.filter(e => e.amount != null); return known.length ? cents(sumBy(known, e => e.amount)) : null; };
const finOf = (list, type) => list.filter(e => e.type === type);

function finTotals(entries, mode) {
  const counted = entries.filter(e => e.status === 'paid' || (mode !== 'confirmed' && e.status === 'check'));
  const income = finSum(finOf(counted, 'income')), expense = finSum(finOf(counted, 'expense')), payout = finSum(finOf(counted, 'payout'));
  const profit = income == null ? null : cents(income - (expense || 0));
  return { counted, income, expense, payout, profit, left: profit == null ? null : cents(profit - (payout || 0)) };
}

function viewFinance(el) {
  const { entries, partners } = state.finance;
  const months = [...new Set(entries.map(e => e.month))].sort();
  if (state.financeMonth !== 'all' && !months.includes(state.financeMonth)) state.financeMonth = 'all';
  const mode = state.financeMode;
  const shown = entries.filter(e => state.financeMonth === 'all' || e.month === state.financeMonth);
  const t = finTotals(shown, mode);
  const toConfirm = shown.filter(e => e.status === 'check');
  const unpaid = finSum(finOf(shown, 'income').filter(e => e.status === 'open'));
  const bills = finSum(shown.filter(e => e.type !== 'income' && e.status === 'open'));
  const part = type => {
    const list = finOf(t.counted, type), ok = finSum(list.filter(e => e.status === 'paid')), rest = finSum(list.filter(e => e.status === 'check'));
    return !list.length ? 'nothing recorded' : rest == null ? 'all confirmed' : `${money(ok ?? 0)} confirmed · ${money(rest)} to confirm`;
  };
  const splitBase = finTotals(shown.filter(e => !e.noSplit), mode).profit;
  const cats = [...new Set(finOf(t.counted, 'expense').map(e => e.category))].map(c => ({ c, total: finSum(finOf(t.counted, 'expense').filter(e => e.category === c)) })).sort((a, b) => b.total - a.total);
  const rows = [...shown].sort((a, b) => b.month.localeCompare(a.month) || Object.keys(FIN_TYPES).indexOf(a.type) - Object.keys(FIN_TYPES).indexOf(b.type));

  el.innerHTML = `
    <div class="page-head"><div><h2>Finances</h2><p class="muted">Private. Only the One Stop admin login can open this page.</p></div>
      <div class="toolbar">
        <select id="fin-month" aria-label="Month"><option value="all">All months</option>${months.slice().reverse().map(m => `<option value="${m}" ${m === state.financeMonth ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>
        <select id="fin-mode" aria-label="What to count"><option value="all">Count everything recorded</option><option value="confirmed" ${mode === 'confirmed' ? 'selected' : ''}>Count confirmed only</option></select>
        <button class="btn" id="fin-partners">Partner split</button><button class="btn btn-primary" id="fin-add">+ Add line</button></div></div>
    ${state.finance.note ? `<p class="muted">${esc(state.finance.note)}</p>` : ''}
    ${toConfirm.length ? `<div class="notice"><strong>${fmt(toConfirm.length)} line${toConfirm.length === 1 ? '' : 's'} still to confirm</strong> against an invoice or bank statement. ${mode === 'confirmed' ? 'They are left out of the totals below.' : 'They are counted in the totals below.'}</div>` : ''}
    <div class="kpis">
      ${kpi('Money in', money(t.income), part('income'))}
      ${kpi('Expenses', money(t.expense), part('expense'))}
      ${kpi('Profit before split', money(t.profit), 'money in − expenses')}
      ${kpi('Paid out', money(t.payout), part('payout'), 'navy')}
      ${kpi('Left after payouts', money(t.left), 'on paper, not a bank balance', 'navy')}
      ${kpi('Not paid yet', money(unpaid, true), `owed to us${bills == null ? '' : ` · we owe ${money(bills, true)}`}`, 'navy')}
    </div>
    <div class="grid-2">
      <div class="card"><h3>Partner split</h3>${partners.length ? `<div class="table-wrap"><table><thead><tr><th>Partner</th><th class="num">Share</th><th class="num">Share of profit</th><th class="num">Payouts recorded</th><th class="num">Difference</th></tr></thead>
        <tbody>${partners.map(p => {
          const share = splitBase == null ? null : cents(splitBase * p.share / 100), paid = finSum(finOf(t.counted, 'payout').filter(e => e.party === p.name));
          return `<tr><td>${esc(p.name)}</td><td class="num">${p.share}%</td><td class="num">${money(share, true)}</td><td class="num">${money(paid, true)}</td><td class="num">${share == null ? '—' : money(cents(share - (paid || 0)), true)}</td></tr>`;
        }).join('')}</tbody></table></div><p class="muted">The difference is not a bill: it also includes payouts that were made but not entered here yet.</p>` : '<p class="muted">No partners set.</p>'}</div>
      <div class="card"><h3>Expenses by category</h3>${cats.length ? `<div class="table-wrap"><table><tbody>${cats.map(x => `<tr><td>${esc(x.c || 'Other')}</td><td class="num">${money(x.total, true)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No expenses recorded.</p>'}</div>
    </div>
    <div class="card" style="margin-top:1.25rem"><h3>Month by month</h3><div class="table-wrap"><table id="fin-months"><thead><tr><th>Month</th><th class="num">Money in</th><th class="num">Expenses</th><th class="num">Profit</th><th class="num">Paid out</th><th class="num">Left</th></tr></thead>
      <tbody>${months.slice().reverse().map(m => { const x = finTotals(entries.filter(e => e.month === m), mode); return `<tr><td>${monthLabel(m)}</td>${[x.income, x.expense, x.profit, x.payout, x.left].map(v => `<td class="num">${money(v, true)}</td>`).join('')}</tr>`; }).join('') || '<tr><td colspan="6" class="empty">Nothing entered yet</td></tr>'}</tbody></table></div></div>
    <div class="card"><h3>All lines · ${state.financeMonth === 'all' ? 'all months' : monthLabel(state.financeMonth)}</h3><div class="table-wrap"><table id="fin-lines"><thead><tr><th>Month</th><th>Type</th><th>Who</th><th>What</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows.map(e => `<tr><td style="white-space:nowrap">${monthLabel(e.month, true)}</td><td>${FIN_TYPES[e.type]}</td><td>${esc(e.party) || '—'}</td>
        <td>${esc(e.what)}${safeUrl(e.link) ? ` · ${linkOrText(e.link, 'Open file')}` : ''}<div class="stage">${[e.type === 'expense' ? esc(e.category) : '', e.noSplit ? 'not in partner split' : ''].filter(Boolean).join(' · ')}</div></td>
        <td class="num">${money(e.amount, true)}</td><td><span class="badge ${FIN_BADGE[e.status]}">${FIN_STATUS[e.status]}</span>${e.paidDate ? `<div class="stage">${dayLabel(e.paidDate)}</div>` : ''}</td>
        <td><button class="btn btn-sm" data-fin="${esc(e.id)}">Edit</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nothing entered yet</td></tr>'}</tbody></table></div></div>
    <p class="muted">The figures on Business Overview are typed in separately and do not change when you edit this page.</p>`;

  $('#fin-month').onchange = e => { state.financeMonth = e.target.value; route(); };
  $('#fin-mode').onchange = e => { state.financeMode = e.target.value; route(); };
  $('#fin-add').onclick = () => editFinance(null);
  $('#fin-partners').onclick = editPartners;
  el.querySelectorAll('[data-fin]').forEach(b => { b.onclick = () => editFinance(b.dataset.fin); });
}

function editFinance(id) {
  const { entries, partners } = state.finance;
  const existing = entries.find(e => e.id === id);
  const e = existing || { id: uid('f'), month: state.financeMonth === 'all' ? today().slice(0, 7) : state.financeMonth, type: 'expense', category: 'Other', amount: null, status: 'check' };
  const pick = (map, cur) => Object.entries(map).map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('');
  openModal(`<h2>${existing ? 'Edit line' : 'Add line'}</h2>
    <div class="form-grid">
      <label>Type<select name="type">${pick(FIN_TYPES, e.type)}</select></label>
      <label>Month it belongs to<input type="month" name="month" value="${esc(e.month)}" required></label>
      <label>Who<input name="party" value="${esc(e.party)}" list="fin-who" placeholder="Client, vendor or partner"></label>
      <label>Amount ($, leave empty if not known)<input type="number" min="0" step="0.01" name="amount" value="${e.amount ?? ''}"></label>
      <label>Status<select name="status">${pick(FIN_STATUS, e.status)}</select></label>
      <label>Date paid (optional)<input type="date" name="paidDate" value="${esc(e.paidDate)}"></label>
      <label>Expense category<select name="category">${optionsFor(FIN_CATEGORIES, e.category)}</select></label>
      <label>Link to invoice or receipt<input type="url" name="link" value="${esc(e.link)}" placeholder="https://…"></label>
    </div>
    <datalist id="fin-who">${[...new Set([...partners.map(p => p.name), ...entries.map(x => x.party)])].filter(Boolean).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <label>What<input name="what" value="${esc(e.what)}" required placeholder="e.g. Invoice number, or what was bought"></label>
    <label class="check"><input type="checkbox" name="noSplit" ${e.noSplit ? 'checked' : ''}> Leave out of the partner split</label>
    <p class="muted">Do not type account or card numbers here.</p>
    <div class="modal-actions">${existing ? '<button class="btn btn-danger" value="delete" formnovalidate style="margin-right:auto">Delete line</button>' : ''}
      <button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="save">Save</button></div>`, async action => {
    if (action === 'delete') {
      if (!confirm('Delete this line?')) return true;
      return saveFinance({ entries: entries.filter(x => x.id !== e.id) }, 'Line deleted');
    }
    const f = modalForm.elements;
    const next = { id: e.id, noSplit: f.noSplit.checked, amount: f.amount.value === '' ? null : num(f.amount.value) };
    ['type', 'month', 'party', 'status', 'paidDate', 'category', 'link', 'what'].forEach(k => { next[k] = f[k].value.trim(); });
    return saveFinance({ entries: existing ? entries.map(x => (x.id === e.id ? next : x)) : [...entries, next] }, 'Saved');
  });
}

function editPartners() {
  const row = (p = {}) => `<tr><td><input name="pname" value="${esc(p.name)}" placeholder="Name"></td><td><input type="number" min="0" max="100" step="0.01" name="pshare" value="${p.share ?? ''}"></td><td><button type="button" class="btn btn-sm btn-danger" data-rm aria-label="Remove partner">✕</button></td></tr>`;
  openModal(`<h2>Partner split</h2><p class="muted">Each partner's share of the profit after expenses. Use the same name on their payouts.</p>
    <div class="table-wrap"><table class="sub-table"><thead><tr><th>Partner</th><th>Share (%)</th><th></th></tr></thead><tbody id="fin-ptn">${state.finance.partners.map(row).join('')}</tbody></table></div>
    <button type="button" class="btn btn-sm" id="fin-ptn-add">+ Add partner</button><p id="fin-ptn-error" class="error" role="alert"></p>
    <div class="modal-actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="save">Save</button></div>`, async () => {
    const partners = [...modalForm.querySelectorAll('#fin-ptn tr')].map(tr => ({ name: tr.querySelector('[name=pname]').value.trim(), share: num(tr.querySelector('[name=pshare]').value) })).filter(p => p.name);
    if (partners.length && Math.abs(sumBy(partners, p => p.share) - 100) > 0.01) { $('#fin-ptn-error').textContent = 'The shares must add up to 100%.'; return true; }
    return saveFinance({ partners }, 'Partner split saved');
  });
  $('#fin-ptn-add').onclick = () => $('#fin-ptn').insertAdjacentHTML('beforeend', row());
}

// Returns true (keep the form open) if saving failed, so typed figures aren't lost.
async function saveFinance(patch, message) {
  try {
    state.finance = await api('/api/finance', { method: 'PUT', body: JSON.stringify({ ...state.finance, ...patch }) });
    route(); toast(message);
    return false;
  } catch (err) {
    alert('Save failed: ' + err.message);
    if (err.status === 401) { modal.close(); showLogin(); }
    return true;
  }
}
