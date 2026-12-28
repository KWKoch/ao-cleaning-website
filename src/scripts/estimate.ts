import { MAX_PHOTOS, parseEstimate, type Errors } from '../lib/booking/request';
import { findService } from '../lib/booking/services';
import { go } from './go';
import { clearError, showErrors } from './form-errors';

const form = document.querySelector<HTMLFormElement>('#estimate')!;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const service = form.querySelector<HTMLInputElement>('[name=service]')!;
const picker = form.querySelector<HTMLInputElement>('[type=file]')!;
const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!;
const generalTip = $('photo-tip').textContent!;
const photos: File[] = [];

function showService() {
  form.querySelectorAll<HTMLFieldSetElement>('fieldset[data-service]').forEach((set) => {
    set.hidden = set.disabled = set.dataset.service !== service.value;
  });
  const chosen = findService(service.value);
  const tip = chosen?.photoTip;
  submit.textContent = !chosen ? 'Continue' : chosen.visit ? 'Next: pick a time' : 'Send my details';
  $('photo-tip').textContent = tip ? `Up to ${MAX_PHOTOS}. ${tip}` : generalTip;
}

/** Makes a photo small enough to send, and drops hidden data like its location. */
async function shrink(file: File): Promise<File> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.82));
  if (!blob) throw new Error('No picture');
  return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
}

function photoError(message = '') {
  $('photo-error').textContent = message;
  $('photo-error').hidden = !message;
}

function showPhotos() {
  $('previews').querySelectorAll('img').forEach((img) => URL.revokeObjectURL(img.src));
  $('previews').replaceChildren(...photos.map((photo, i) => {
    const item = document.createElement('li');
    item.appendChild(Object.assign(new Image(), { src: URL.createObjectURL(photo), alt: `Photo ${i + 1}` }));
    const remove = Object.assign(document.createElement('button'), { type: 'button', textContent: '×' });
    remove.setAttribute('aria-label', `Remove photo ${i + 1}`);
    remove.addEventListener('click', () => {
      photos.splice(photos.indexOf(photo), 1);
      photoError();
      showPhotos();
      picker.focus();
    });
    item.appendChild(remove);
    return item;
  }));
  $('photo-status').textContent = photos.length ? `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} added.` : '';
  $('add').hidden = photos.length >= MAX_PHOTOS;
}

let adding: Promise<void> = Promise.resolve();
async function addPhotos(files: File[]) {
  photoError();
  $('photo-status').textContent = 'Getting your photos ready…';
  const room = MAX_PHOTOS - photos.length;
  let unread = 0;
  for (const file of files.slice(0, room)) {
    try {
      photos.push(await shrink(file));
    } catch {
      unread++;
    }
  }
  showPhotos();
  if (unread) photoError(`${unread === 1 ? 'One file' : `${unread} files`} couldn’t be opened as a photo. Try a JPG or PNG.`);
  else if (files.length > room) photoError(`You can send ${MAX_PHOTOS} photos, so we kept the first ones.`);
}
picker.addEventListener('change', () => {
  const files = [...picker.files!];
  picker.value = ''; // so the same photo can be picked again
  adding = adding.then(() => addPhotos(files));
});

form.addEventListener('input', (e) => {
  const target = e.target as HTMLInputElement;
  if (target === picker) return;
  clearError(form, target);
  if (target === service) showService();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  submit.disabled = true;
  await adding;
  const data = new FormData(form);
  photos.forEach((photo) => data.append('photos', photo));
  let errors: Errors;
  try {
    const checked = await parseEstimate(data);
    if (checked.ok) {
      const res = await fetch('/api/estimate', { method: 'POST', body: data });
      const answer = await res.json() as { url?: string; errors?: Errors };
      if (answer.url) {
        go(answer.url);
        return;
      }
      errors = answer.errors!;
    } else errors = checked.errors;
  } catch {
    errors = { form: 'Your request didn’t go through. Please try again, or call us.' };
  }
  submit.disabled = false;
  showErrors(form, errors);
});

// The browser may refill the form, or bring this page back as it was left.
window.addEventListener('pageshow', () => {
  submit.disabled = false;
  showService();
});
