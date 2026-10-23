import type { Translator } from '../../i18n/messages';

export function bindPlaceShare(root: HTMLElement, target: () => { url: string; title: string } | null, text: Translator) {
  const button = root.querySelector<HTMLButtonElement>('[data-share-place]');
  const fallback = root.querySelector<HTMLElement>('[data-share-fallback]');
  const input = root.querySelector<HTMLInputElement>('[data-share-url]');
  const status = root.querySelector<HTMLElement>('[data-share-status]');
  if (!button || !fallback || !input || !status) throw new Error('Share controls are missing.');
  const events = new AbortController();
  let revision = 0;
  button.hidden = false;
  function reset(): void {
    revision++;
    fallback!.hidden = true; status!.textContent = ''; input!.value = '';
  }
  button.addEventListener('click', async () => {
    const value = target();
    if (!value) return;
    reset();
    const attempt = revision;
    // Always retain a selectable URL, including when sharing is cancelled or denied.
    input.value = value.url;
    fallback.hidden = false;
    try {
      if (navigator.share) await navigator.share(value);
      else {
        await navigator.clipboard.writeText(value.url);
        if (attempt === revision) status.textContent = text('linkCopied');
      }
    } catch (error) {
      if (attempt !== revision) return;
      if (error instanceof DOMException && error.name === 'AbortError') return;
      status.textContent = text('shareFallback');
      input.focus(); input.select();
    }
  }, { signal: events.signal });
  return { reset, destroy: () => events.abort() };
}
