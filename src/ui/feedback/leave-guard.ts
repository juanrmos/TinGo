// A workspace task leaves through its hidden "back" button, which runs the task's unsaved-changes guard.
// The guard may answer immediately (nothing to lose) or ask the user first; asking is asynchronous, so a
// task that is waiting marks its button and reports the outcome once, letting navigation resume or stay.
export const leaveSettled = 'workspace-leave-settled';
const pending = 'leavePending';

export function guardLeave(button: HTMLElement, guard: () => true | Promise<boolean>, leave: () => void) {
  const answer = guard();
  if (answer === true) { leave(); return; }
  button.dataset[pending] = 'true';
  void answer.then((left) => {
    if (left) leave();
    delete button.dataset[pending];
    button.dispatchEvent(new CustomEvent<{ left: boolean }>(leaveSettled, { detail: { left } }));
  });
}

export const isLeavePending = (button: HTMLElement) => button.dataset[pending] === 'true';

// Resolves with whether the task was left, once the guard that is currently asking has been answered.
export function whenLeaveSettled(button: HTMLElement) {
  return new Promise<boolean>((resolve) => {
    button.addEventListener(leaveSettled, (event) => resolve((event as CustomEvent<{ left: boolean }>).detail.left), { once: true });
  });
}
