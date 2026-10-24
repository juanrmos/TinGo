import type { PublicAccount } from '../../infrastructure/http/auth-client';
import { AuthClientError } from '../../infrastructure/http/auth-client';
import { createPriceReportClient } from '../../infrastructure/http/price-report-client';
import type { PriceContext, PriceReport, PriceReportIntent, PriceReviewIntent } from '../../application/catalog/price-report-service';
import { placePath } from '../../domain/navigation/place-links';

export function bindPriceReports(surface: HTMLElement, accessChanged: () => void) {
  const root = surface.querySelector<HTMLElement>('#price-reports');
  if (!root) return {setAccount(_account: PublicAccount | null) {},close() {},destroy() {}};
  const owner = root.dataset.reportMode === 'owner', client = createPriceReportClient(), events = new AbortController();
  const find = <T extends HTMLElement>(id: string) => root.querySelector<T>('#'+id)!;
  const status = find('price-report-status'), error = find('price-report-error'), list = find('price-report-list');
  const compose = find('price-report-compose'), filter = find<HTMLSelectElement>('price-report-state');
  const next = find<HTMLButtonElement>('price-report-next');
  let accountId: string | null = null, cursor: string | null = null, context: PriceContext | null = null;
  let intent: PriceReportIntent | null = null, reviewIntent: {reportId:string; value:PriceReviewIntent} | null = null;
  let generation = 0, busy = false, destroyed = false;
  function controls() {
    root!.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement>('button,input,select').forEach(c => { c.disabled = busy; });
    if (intent) {
      find<HTMLSelectElement>('price-report-choice').disabled = true;
      find<HTMLInputElement>('price-report-confirm').disabled = true;
      find<HTMLButtonElement>('price-report-cancel').disabled = true;
    }
    if (owner) find('price-report-submit').textContent = intent ? 'Retry same report' : 'Send report';
  }
  function close() {
    generation++; accountId = null; cursor = null; context = null; intent = null; reviewIntent = null; busy = false;
    root!.hidden = true; root!.setAttribute('aria-busy','false'); list.replaceChildren(); status.textContent = ''; error.textContent = '';
    if (owner) { compose.hidden = true; find('price-report-prices').replaceChildren(); find('price-report-place').textContent = ''; find('price-report-base').textContent = ''; find<HTMLFormElement>('price-report-send').reset(); }
    next.hidden = true;
  }
  async function run(action: (valid: () => boolean) => Promise<void>) {
    if (busy || destroyed || !accountId) return;
    const current = ++generation, valid = () => !destroyed && generation === current;
    busy = true; error.textContent = ''; status.textContent = 'Please wait…'; root!.setAttribute('aria-busy','true'); controls();
    try { await action(valid); }
    catch (cause) {
      if (!valid()) return;
      const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
      status.textContent = '';
      if (['session_required','password_change_required','forbidden'].includes(code)) { close(); accessChanged(); return; }
      if (['stale_public_base','conflict','not_found'].includes(code)) {
        intent = null; reviewIntent = null; context = null; if (owner) compose.hidden = true;
        error.textContent = 'Access, publication or report state changed. Refresh and review the current information before trying again.';
      } else if (code === 'invalid_input') {
        intent = null; reviewIntent = null; error.textContent = 'Check the fields and refresh if the report list changed, then try again.';
      } else if (code === 'quota_exceeded') error.textContent = 'You reached the limit of 20 reports per hour. Wait before retrying this same report.';
      else error.textContent = 'The operation could not be confirmed. Retry the same report or review; do not create a replacement.';
    } finally {
      if (valid()) { busy = false; root!.setAttribute('aria-busy','false'); controls(); }
    }
  }
  function text(tag: string, value: string) { const node = document.createElement(tag); node.textContent = value; return node; }
  function drawReports(rows: PriceReport[]) {
    list.replaceChildren();
    for (const report of rows) {
      const row = document.createElement('li'); row.dataset.reportId = report.id;
      row.append(text('h3',report.name ?? 'Public page unavailable'),text('p',`${report.status === 'changed' ? 'Prices changed' : 'Prices unchanged'} · ${report.state}`),
        text('p',`Reported ${new Date(report.createdAt).toISOString()} · inspected revision ${report.baseHeadVersion} · current revision ${report.currentHeadVersion ?? 'unavailable'}`),text('p',`Receipt: ${report.id}`));
      if (report.publicId) { const link = document.createElement('a'); link.href = placePath(report.publicId,'en'); link.textContent = 'View current public page'; row.append(link); }
      if (report.staleReason) row.append(text('p','Outdated reference: '+({unavailable:'page unavailable',association_changed:'business association changed',new_revision:'newer publication'}[report.staleReason])+'. This report does not confirm the current prices.'));
      if (report.followupRequestId) row.append(text('p','Linked draft: '+report.followupRequestId));
      if (!owner && report.state === 'pending') {
        const form = document.createElement('form'), select = document.createElement('select'), draft = document.createElement('input');
        select.setAttribute('aria-label','Review outcome');
        for (const [value,label] of [['acknowledged','Acknowledge as owner information'],['dismissed','Dismiss report'],['proposal_created','Link a draft proposal']]) {
          const option = document.createElement('option'); option.value = value; option.textContent = label;
          option.disabled = value === 'proposal_created' && report.staleReason !== null; select.append(option);
        }
        draft.placeholder = 'Draft request ID'; draft.setAttribute('aria-label','Draft request ID'); draft.maxLength = 36;
        draft.pattern = '[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}'; draft.hidden = true;
        select.addEventListener('change',() => { draft.hidden = select.value !== 'proposal_created'; draft.required = !draft.hidden; });
        const submit = document.createElement('button'); submit.type = 'submit'; submit.textContent = 'Save review';
        form.append(select,draft,submit);
        row.append(text('p','To link a proposal, first prepare a draft for this place in Catalog content. Enter its request ID here. Linking neither submits nor approves it.'),form);
        form.addEventListener('submit',event => {
          event.preventDefault();
          if (busy || intent || reviewIntent && reviewIntent.reportId !== report.id) return;
          reviewIntent ??= {reportId:report.id,value:{id:crypto.randomUUID(),version:report.version,outcome:select.value as PriceReviewIntent['outcome'],followupRequestId:select.value === 'proposal_created' ? draft.value.trim() : null}};
          select.disabled = true; draft.disabled = true;
          void run(async valid => {
            const result = await client.review(report.id,reviewIntent!.value);
            if (!valid()) return;
            reviewIntent = null; await history(valid); if (valid()) status.textContent = `Review saved. Report ${result.id} is ${result.state}. Public prices were not changed.`;
          }).then(() => { if (row.isConnected && reviewIntent?.reportId === report.id) { select.disabled = true; draft.disabled = true; submit.textContent = 'Retry same review'; } });
        });
      }
      list.append(row);
    }
  }
  async function history(valid: () => boolean, after: string | null = null) {
    list.replaceChildren(); next.hidden = true;
    const page = await client.list(!owner,filter?.value as 'pending'|'closed' ?? 'pending',after);
    if (!valid()) return;
    drawReports(page.items); cursor = page.nextCursor; next.hidden = !cursor;
    status.textContent = page.items.length ? `${page.items.length} reports shown.${cursor ? ' More reports are available.' : ''}` : 'No reports in this view.';
  }
  function refresh(after: string | null = null) {
    if (intent || reviewIntent) { error.textContent = 'Retry the unconfirmed operation before refreshing.'; return; }
    void run(valid => history(valid,after));
  }
  find('price-report-refresh').addEventListener('click',() => refresh(),{signal:events.signal});
  next.addEventListener('click',() => refresh(cursor),{signal:events.signal});
  filter?.addEventListener('change',() => refresh(),{signal:events.signal});
  if (owner) {
    surface.addEventListener('price-report-open',event => {
      if (!accountId || busy || typeof (event as CustomEvent).detail !== 'string') return;
      if (intent) { error.textContent = 'Retry your unconfirmed report before starting another.'; return; }
      compose.hidden = true; context = null;
      void run(async valid => {
        const c = await client.context((event as CustomEvent<string>).detail);
        if (!valid()) return;
        context = c; compose.hidden = false; find<HTMLFormElement>('price-report-send').reset();
        find('price-report-place').textContent = c.name;
        find('price-report-base').textContent = `Published revision ${c.baseHeadVersion}. Review these reference prices before reporting.`;
        const prices = find('price-report-prices'); prices.replaceChildren();
        for (const item of c.items) {
          const row = document.createElement('li'); row.append(text('strong',item.texts.find(t=>t.locale==='en')?.name ?? item.texts[0]?.name ?? 'Price item'));
          if (!item.quotes.length) row.append(text('p','No published price quote. Confirm the rate directly.'));
          for (const q of item.quotes) {
            const amount = q.min === null ? 'Ask for a rate' : `${q.currency ?? ''} ${q.min}${q.max !== null ? '–'+q.max : ''}`;
            row.append(text('p',`${q.kind}: ${amount} · ${q.unit}${q.audience.en || q.audience.es ? ' · '+(q.audience.en ?? q.audience.es) : ''}`),
              text('p',`Checked: ${q.checkedOn ?? 'not recorded'} · valid from: ${q.validFrom ?? 'not specified'} · valid until: ${q.validUntil ?? 'not specified'}`));
          }
          prices.append(row);
        }
        if (!c.items.length) prices.append(text('li','No itemized prices are currently published.'));
        status.textContent = ''; find('price-report-place').focus();
      });
    },{signal:events.signal});
    find('price-report-cancel').addEventListener('click',() => { if (!busy && !intent) { context = null; compose.hidden = true; } },{signal:events.signal});
    find<HTMLFormElement>('price-report-send').addEventListener('submit',event => {
      event.preventDefault(); if (!context || busy) return;
      intent ??= {id:crypto.randomUUID(),businessId:context.businessId,placeId:context.placeId,baseRevisionId:context.baseRevisionId,
        baseHeadVersion:context.baseHeadVersion,status:find<HTMLSelectElement>('price-report-choice').value as 'changed'|'unchanged'};
      void run(async valid => {
        const result = await client.create(intent!);
        if (!valid()) return;
        intent = null; context = null; compose.hidden = true; await history(valid);
        if (valid()) status.textContent = `Report received: ${result.id}. Staff will review it. Public prices were not changed.`;
      });
    },{signal:events.signal});
  }
  return {
    setAccount(account: PublicAccount | null) {
      if (!account || account.passwordChangeRequired || (owner ? account.role !== 'business_owner' : !['administrator','operator'].includes(account.role))) { close(); return; }
      root.hidden = false;
      if (accountId !== account.id) { accountId = account.id; refresh(); }
    },close,destroy() { destroyed = true; close(); events.abort(); }
  };
}
