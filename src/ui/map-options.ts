// Native disclosure keeps secondary controls reachable without a second modal.
export function bindMapOptions(root: HTMLElement, signal: AbortSignal) {
  const options = root.querySelector<HTMLDetailsElement>('#map-options')!;
  const panel = root.querySelector<HTMLElement>('.map-heading')!;
  function close(restoreFocus = false): void {
    options.open = false;
    panel.scrollTop = 0;
    if (restoreFocus) options.querySelector<HTMLElement>('summary')!.focus({ preventScroll: true });
  }
  root.querySelector('#close-map-options')!.addEventListener('click', () => close(true), { signal });
  options.addEventListener('toggle', () => {
    if (!options.open) panel.scrollTop = 0;
  }, { signal });
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !options.open || !panel.contains(document.activeElement)) return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  }, { signal });
  return { close };
}
