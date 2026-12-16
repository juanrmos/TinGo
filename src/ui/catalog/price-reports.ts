import type { PublicAccount } from '../../infrastructure/http/auth-client';
import { AuthClientError } from '../../infrastructure/http/auth-client';
import { createPriceReportClient } from '../../infrastructure/http/price-report-client';
import type { PriceContext, PriceReport, PriceReportIntent, PriceReviewIntent } from '../../application/catalog/price-report-service';
import { placePath } from '../../domain/navigation/place-links';
import type { WorkspaceLanguage } from '../settings/workspace-language';
import type { Alerts } from '../feedback/alerts';
import type { WorkspaceMessageKey, WorkspaceMessageParameters } from '../../i18n/workspace-messages';
import { chargingUnitMessage, priceKindMessage } from '../../i18n/workspace-labels';
import { setSidebarActionCount } from '../shared/status-badge';

const staleReasons = { unavailable: 'workspaceReportsStaleUnavailable', association_changed: 'workspaceReportsStaleAssociation', new_revision: 'workspaceReportsStaleRevision' } as const;

export function bindPriceReports(surface: HTMLElement, language: WorkspaceLanguage, alerts: Alerts, accessChanged: () => void) {
  const root = surface.querySelector<HTMLElement>('#price-reports');
  if (!root) return {setAccount(_account: PublicAccount | null) {},close() {},destroy() {}};
  const owner = root.dataset.reportMode === 'owner', client = createPriceReportClient(), events = new AbortController();
  const find = <T extends HTMLElement>(id: string) => root.querySelector<T>('#'+id)!;
  const status = find('price-report-status'), list = find('price-report-list');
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
    if (owner) language.set(find('price-report-submit'), intent ? 'workspaceReportsRetrySame' : 'workspaceReportsSend');
  }
  function close() {
    generation++; accountId = null; cursor = null; context = null; intent = null; reviewIntent = null; busy = false;
    root!.hidden = true; root!.setAttribute('aria-busy','false'); list.replaceChildren(); language.clear(status);
    if (owner) { compose.hidden = true; find('price-report-prices').replaceChildren(); language.clear(find('price-report-place')); language.clear(find('price-report-base')); find<HTMLFormElement>('price-report-send').reset(); }
    next.hidden = true;
  }
  async function run(action: (valid: () => boolean) => Promise<void>) {
    if (busy || destroyed || !accountId) return;
    const current = ++generation, valid = () => !destroyed && generation === current;
    busy = true; alerts.clearErrors(); language.clear(status); root!.setAttribute('aria-busy','true'); controls();
    try { await action(valid); }
    catch (cause) {
      if (!valid()) return;
      const code = cause instanceof AuthClientError ? cause.code : 'temporarily_unavailable';
      language.clear(status);
      if (['session_required','password_change_required','forbidden'].includes(code)) { close(); accessChanged(); return; }
      if (['stale_public_base','conflict','not_found'].includes(code)) {
        intent = null; reviewIntent = null; context = null; if (owner) compose.hidden = true;
        alerts.error('workspaceReportsErrorChanged');
      } else if (code === 'invalid_input') {
        intent = null; reviewIntent = null; alerts.error('workspaceReportsErrorInvalid');
      } else if (code === 'quota_exceeded') alerts.error('workspaceReportsErrorQuota');
      else alerts.error('workspaceReportsErrorUnconfirmed');
    } finally {
      if (valid()) { busy = false; root!.setAttribute('aria-busy','false'); controls(); }
    }
  }
  function text(tag: string, key: WorkspaceMessageKey, parameters?: WorkspaceMessageParameters) { const node = document.createElement(tag); language.set(node, key, parameters); return node; }
  function plain(tag: string, value: string) { const node = document.createElement(tag); node.textContent = value; return node; }
  function drawReports(rows: PriceReport[]) {
    list.replaceChildren();
    for (const report of rows) {
      const row = document.createElement('li'); row.dataset.reportId = report.id;
      const title = report.name === null ? text('h3', 'workspaceReportsPageUnavailable') : plain('h3', report.name);
      row.append(title,
        text('p', 'workspaceReportsSummary', { status: { message: report.status === 'changed' ? 'workspaceReportsPricesChanged' : 'workspaceReportsPricesUnchanged' }, state: { message: report.state === 'pending' ? 'workspaceReportsStatePending' : 'workspaceReportsStateClosed' } }),
        text('p', 'workspaceReportsDetails', { reportedAt: { utc: report.createdAt }, inspected: report.baseHeadVersion, current: report.currentHeadVersion ?? { message: 'workspaceReportsUnavailable' } }),
        text('p', 'workspaceReportsReceipt', { id: report.id }));
      if (report.publicId) { const link = text('a', 'workspaceReportsViewPage') as HTMLAnchorElement; link.href = placePath(report.publicId,'en'); row.append(link); }
      if (report.staleReason) row.append(text('p', 'workspaceReportsOutdated', { reason: { message: staleReasons[report.staleReason] } }));
      if (report.followupRequestId) row.append(text('p', 'workspaceReportsLinkedDraft', { id: report.followupRequestId }));
      if (!owner && report.state === 'pending') {
        const form = document.createElement('form'), select = document.createElement('select'), draft = document.createElement('input');
        language.attribute(select, 'aria-label', 'workspaceReportsReviewOutcome');
        for (const [value, label] of [['acknowledged', 'workspaceReportsOutcomeAcknowledge'], ['dismissed', 'workspaceReportsOutcomeDismiss'], ['proposal_created', 'workspaceReportsOutcomeLink']] as const) {
          const option = document.createElement('option'); option.value = value; language.set(option, label);
          option.disabled = value === 'proposal_created' && report.staleReason !== null; select.append(option);
        }
        language.attribute(draft, 'placeholder', 'workspaceReportsDraftId'); language.attribute(draft, 'aria-label', 'workspaceReportsDraftId'); draft.maxLength = 36;
        draft.pattern = '[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}'; draft.hidden = true;
        select.addEventListener('change',() => { draft.hidden = select.value !== 'proposal_created'; draft.required = !draft.hidden; });
        const submit = document.createElement('button'); submit.type = 'submit'; language.set(submit, 'workspaceReportsSaveReview');
        form.append(select,draft,submit);
        row.append(text('p', 'workspaceReportsLinkHelp'),form);
        form.addEventListener('submit',event => {
          event.preventDefault();
          if (busy || intent || reviewIntent && reviewIntent.reportId !== report.id) return;
          reviewIntent ??= {reportId:report.id,value:{id:crypto.randomUUID(),version:report.version,outcome:select.value as PriceReviewIntent['outcome'],followupRequestId:select.value === 'proposal_created' ? draft.value.trim() : null}};
          select.disabled = true; draft.disabled = true;
          void run(async valid => {
            const result = await client.review(report.id,reviewIntent!.value);
            if (!valid()) return;
            reviewIntent = null; await history(valid);
            if (valid()) alerts.success('workspaceReportsReviewSaved', { id: result.id, state: { message: result.state === 'pending' ? 'workspaceReportsStatePending' : 'workspaceReportsStateClosed' } });
          }).then(() => { if (row.isConnected && reviewIntent?.reportId === report.id) { select.disabled = true; draft.disabled = true; language.set(submit, 'workspaceReportsRetryReview'); } });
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
    if (!owner && (filter?.value ?? 'pending') === 'pending' && after === null) setSidebarActionCount(surface, 'a[href="#price-reports"]', page.items.length);
    if (page.items.length) language.set(status, cursor ? 'workspaceReportsShownMore' : 'workspaceReportsShown', { count: page.items.length });
    else language.set(status, 'workspaceReportsNone');
  }
  function refresh(after: string | null = null) {
    if (intent || reviewIntent) { alerts.warning('workspaceReportsRetryFirst'); return; }
    void run(valid => history(valid,after));
  }
  // Item names are user-entered translations: choose the one matching the language in use, never translate it.
  function drawContext(c: PriceContext) {
    language.set(find('price-report-base'), 'workspaceReportsBase', { version: c.baseHeadVersion });
    const prices = find('price-report-prices'); prices.replaceChildren();
    const locale = language.locale();
    for (const item of c.items) {
      const row = document.createElement('li');
      const name = item.texts.find(t => t.locale === locale)?.name ?? item.texts[0]?.name;
      row.append(name === undefined ? text('strong', 'workspaceReportsItemFallback') : plain('strong', name));
      if (!item.quotes.length) row.append(text('p', 'workspaceReportsNoQuote'));
      for (const q of item.quotes) {
        const audience = q.audience[locale] ?? q.audience.es ?? q.audience.en;
        const amount: WorkspaceMessageParameters['amount'] = q.min === null ? { message: 'workspaceReportsAskRate' } : `${q.currency ?? ''} ${q.min}${q.max !== null ? '–'+q.max : ''}`;
        const kind = priceKindMessage[q.kind], unit = chargingUnitMessage[q.unit];
        row.append(text('p', audience ? 'workspaceReportsQuoteWithAudience' : 'workspaceReportsQuote', {
          kind: kind ? { message: kind } : q.kind, amount, unit: unit ? { message: unit } : q.unit, ...(audience ? { audience } : {})
        }), text('p', 'workspaceReportsQuoteDates', {
          checked: q.checkedOn ? { utcDay: q.checkedOn } : { message: 'workspaceReportsNotRecorded' },
          from: q.validFrom ? { utcDay: q.validFrom } : { message: 'workspaceReportsNotSpecified' },
          until: q.validUntil ? { utcDay: q.validUntil } : { message: 'workspaceReportsNotSpecified' }
        }));
      }
      prices.append(row);
    }
    if (!c.items.length) prices.append(text('li', 'workspaceReportsNoPrices'));
  }
  find('price-report-refresh').addEventListener('click',() => refresh(),{signal:events.signal});
  next.addEventListener('click',() => refresh(cursor),{signal:events.signal});
  filter?.addEventListener('change',() => refresh(),{signal:events.signal});
  if (owner) {
    const unsubscribe = language.subscribe(() => { if (context && !compose.hidden) drawContext(context); });
    events.signal.addEventListener('abort', unsubscribe);
    surface.addEventListener('price-report-open',event => {
      if (!accountId || busy || typeof (event as CustomEvent).detail !== 'string') return;
      if (intent) { alerts.warning('workspaceReportsRetryFirstReport'); return; }
      compose.hidden = true; context = null;
      void run(async valid => {
        const c = await client.context((event as CustomEvent<string>).detail);
        if (!valid()) return;
        context = c; compose.hidden = false; find<HTMLFormElement>('price-report-send').reset();
        find('price-report-place').textContent = c.name;
        drawContext(c);
        language.clear(status); find('price-report-place').focus();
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
        if (valid()) alerts.success('workspaceReportsReceived', { id: result.id });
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
