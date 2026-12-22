import {icon} from '../ui/icons.js';
import {escape as e, safeURL, bytes} from '../util.js';
import {sizeOf} from './media-cache.js';

// Attachments are referenced by file id. The markup never contains a signed
// address, so it stays identical between renders and pictures never reload.
export const attachmentsOf = a => !a ? [] : a.kind === 'files' ? a.files || [] : [a];
export const isImage = a => !a.kind && !!a.type?.startsWith('image/'), isVideo = a => !a.kind && !!a.type?.startsWith('video/');
export const isMedia = a => isImage(a) || isVideo(a);
export const extension = name => (String(name || '').match(/\.([a-z\d]{1,6})$/i)?.[1] || 'file').toUpperCase();
export const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

const shapes = new Map();
// The reserved space is decided once, so a picture that loads later can't jump the page.
function shape(a) {
  if (!shapes.has(a.id)) {const s = a.width && a.height ? [a.width, a.height] : sizeOf(a.id); shapes.set(a.id, s ? Math.max(.5, Math.min(2.6, s[0] / s[1])).toFixed(3) : '');}
  return shapes.get(a.id);
}
const poster = a => a.poster ? `<img class="ready" src="${e(a.poster)}" alt="">` : `<video data-fid="${e(a.id)}" preload="metadata" muted playsinline tabindex="-1"></video>`;

export function mediaHTML(attachment) {
  const list = attachmentsOf(attachment);
  if (!list.length) return '';
  let html = '';
  for (const a of list.filter(a => a.kind)) {
    const src = e(safeURL(a.url) || '');
    if (['gif', 'sticker', 'emoji'].includes(a.kind)) html += `<button class="media-single ${a.kind}" data-media data-src="${src}" data-name="${e(a.name || 'GIF')}"><img src="${src}" alt="${e(a.name || '')}" loading="lazy" referrerpolicy="no-referrer"></button>`;
    else html += `<div class="file-card">${icon('sparkles', 22)}<span><strong>Vela bot</strong><small>${e(a.title || a.name || 'Bot message')}</small></span></div>`;
  }
  const media = list.filter(isMedia), shown = media.slice(0, 5), extra = media.length - shown.length;
  if (media.length) html += `<div class="media-grid n${shown.length}">${shown.map((a, i) => {
    const video = isVideo(a), ratio = shown.length === 1 ? shape(a) : '', style = ratio ? ` style="aspect-ratio:${ratio};--r:${ratio}"` : '';
    const data = `data-media data-file="${e(a.id)}" data-name="${e(a.name)}"${video ? ' data-video="1"' : ''}`;
    if (video && shown.length === 1) return `<div class="media-cell video-cell"${style}><video data-fid="${e(a.id)}" ${a.poster ? `poster="${e(a.poster)}"` : ''} controls playsinline preload="${a.poster ? 'none' : 'metadata'}"></video><button class="media-expand icon-btn" ${data} aria-label="Open video">${icon('expand', 16)}</button></div>`;
    return `<button class="media-cell ${video ? '' : 'waiting'}" ${data} aria-label="Open ${e(a.name)}"${style}>${video ? poster(a) + `<span class="play-badge">${icon('play', 18)}</span>` : `<img data-fid="${e(a.id)}" alt="${e(a.name)}" draggable="false">`}${i === shown.length - 1 && extra > 0 ? `<span class="more-overlay">+${extra}</span>` : ''}</button>`;
  }).join('')}${media.slice(5).map(a => `<span hidden data-media data-file="${e(a.id)}" data-name="${e(a.name)}"${isVideo(a) ? ' data-video="1"' : ''}></span>`).join('')}</div>`;
  for (const a of list.filter(a => !a.kind && !isMedia(a))) {
    if (a.type?.startsWith('audio/')) html += `<div class="audio-card">${icon('audio', 20)}<div><small>${e(a.name)}</small><audio data-fid="${e(a.id)}" controls preload="none"></audio></div></div>`;
    else html += fileCard(a);
  }
  return html;
}
export const fileCard = (a, note = '') => `<button type="button" class="file-card" data-download="${e(a.id)}" data-name="${e(a.name)}"><span class="file-icon">${icon(/pdf|text|document/.test(a.type || '') ? 'doc' : 'file', 20)}<i>${e(extension(a.name).slice(0, 4))}</i></span><span><strong>${e(a.name)}</strong><small>${[bytes(a.size || 0), note].filter(Boolean).join(' · ')}</small></span>${icon('download', 18)}</button>`;
