import type { Errors } from '../lib/booking/request';

const clear = (input: Element) => {
  input.removeAttribute('aria-invalid');
  if (input.nextElementSibling?.classList.contains('field-error')) input.nextElementSibling.remove();
};

/** Shows each problem under its field, and the rest beside the send button. */
export function showErrors(form: HTMLFormElement, errors: Errors) {
  form.querySelectorAll('[aria-invalid]').forEach(clear);
  const loose: string[] = [];
  for (const [name, message] of Object.entries(errors)) {
    const input = form.querySelector<HTMLElement>(`:is(input:not([type=hidden], [type=checkbox], [type=radio]), select, textarea)[name="${name}"]:enabled`);
    if (!input) {
      loose.push(message);
      continue;
    }
    input.setAttribute('aria-invalid', 'true');
    input.insertAdjacentElement('afterend', Object.assign(document.createElement('span'), { className: 'field-error', textContent: message }));
  }
  const problem = form.querySelector<HTMLElement>('#problem')!;
  problem.hidden = !Object.keys(errors).length;
  problem.textContent = loose.join(' ') || 'Some answers are missing or need a fix.';
  form.querySelector<HTMLElement>('[aria-invalid]')?.focus();
}

/** Takes a problem away once its field changes, and the summary with the last one. */
export function clearError(form: HTMLFormElement, input: Element) {
  clear(input);
  if (!form.querySelector('[aria-invalid]')) form.querySelector<HTMLElement>('#problem')!.hidden = true;
}
