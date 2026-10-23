import type { Translator } from '../../i18n/messages';
import { RESOURCE_TIMEOUT_MS } from '../../config/recovery';

export function bindPlacePhoto(root: HTMLElement, text: Translator) {
  const image = root.querySelector<HTMLImageElement>('.detail-photo img');
  const feedback = root.querySelector<HTMLElement>('[data-photo-feedback]');
  const retry = root.querySelector<HTMLButtonElement>('[data-retry-photo]');
  if (!image || !feedback || !retry) return { destroy() {} };
  const events = new AbortController();
  const source = image.getAttribute('src')!;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let pending = false;
  function watchDeadline(): void {
    clearTimeout(deadline);
    deadline = setTimeout(() => {
      pending = false;
      image!.removeAttribute('src');
      render(true);
    }, RESOURCE_TIMEOUT_MS);
  }
  function render(failed: boolean): void {
    image!.hidden = failed;
    feedback!.hidden = !failed && !pending;
    feedback!.querySelector('p')!.textContent = text(pending ? 'photoLoading' : 'photoUnavailable');
    retry!.hidden = !failed && !pending;
    retry!.setAttribute('aria-disabled', String(pending));
    retry!.setAttribute('aria-busy', String(pending));
    retry!.textContent = text('retryPhoto');
  }
  image.addEventListener('error', () => {
    if (!image.hasAttribute('src')) return;
    clearTimeout(deadline); pending = false; render(true);
  }, { signal: events.signal });
  image.addEventListener('load', () => {
    if (!image.hasAttribute('src') || image.naturalWidth === 0) return;
    clearTimeout(deadline);
    const focusedRetry = document.activeElement === retry;
    pending = false; render(false);
    if (focusedRetry) root.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, { signal: events.signal });
  retry.addEventListener('click', () => {
    if (pending) return;
    pending = true;
    render(true);
    watchDeadline();
    // Reuse the source and normal HTTP cache; no cache-busting, fallback image or polling.
    image.removeAttribute('src');
    image.src = source;
  }, { signal: events.signal });
  if (image.complete) render(image.naturalWidth === 0);
  else watchDeadline();
  return { destroy() { events.abort(); clearTimeout(deadline); } };
}
