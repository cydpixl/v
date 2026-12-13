import {assetURL} from './config.js';
import twemoji from '@twemoji/api';
import {renderMessageMarkdown} from './message-markdown.mjs';
import {sizedEmojiPattern, decodeSizedEmoji} from './emoji-size.js';

const expressionLinks = new Map();
export function setExpressionLinks(links) {
  for (const [id, url] of Object.entries(links || {})) expressionLinks.set(id, {url, expires: Date.now() + 3 * 3600000});
}
export const expressionURL = id => expressionLinks.get(id)?.expires > Date.now() ? expressionLinks.get(id).url : '';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
export const time = stamp => new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'}).format(stamp);
export const date = stamp => new Intl.DateTimeFormat(undefined, {month: 'long', day: 'numeric', year: 'numeric'}).format(stamp);
export function dayLabel(stamp) {
  const d = new Date(stamp), today = new Date(), yesterday = new Date(Date.now() - 864e5);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date(stamp);
}
export function shortTime(stamp) {
  if (!stamp) return '';
  const d = new Date(stamp), now = new Date();
  if (d.toDateString() === now.toDateString()) return time(stamp);
  if (now - d < 6 * 864e5) return new Intl.DateTimeFormat(undefined, {weekday: 'short'}).format(d);
  return new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric'}).format(d);
}
export const bytes = n => n > 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.ceil(n / 1024)) + ' KB';
export const initials = name => String(name || '?').split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase();
export const presenceOf = user => !user ? 'offline' : user.status === 'invisible' || user.presence === 'invisible' || !(Date.now() - (user.last_seen || 0) < 95000) ? 'offline' : user.presence || user.status || 'online';
export const online = user => presenceOf(user) !== 'offline';
export function safeURL(url) {
  if (typeof url !== 'string' || !url.trim()) return '';
  try {const u = new URL(url, location.origin); return ['https:', 'http:', 'data:', 'blob:'].includes(u.protocol) ? u.href : '';} catch {return '';}
}
const hue = name => [...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
export function avatar(user, size = 'md', {presence = true} = {}) {
  const name = user?.name || user?.handle || 'User', src = safeURL(user?.avatar);
  return `<span class="avatar ${size}" style="--hue:${hue(name)}">${src ? `<img src="${escape(src)}" alt="" loading="lazy" draggable="false">` : `<span>${escape(initials(name))}</span>`}${presence ? `<i class="presence ${presenceOf(user)}"></i>` : ''}</span>`;
}
export function mediaError(error) {
  return ({
    NotAllowedError: 'Permission was denied. Allow access in your browser’s site settings and try again.',
    NotFoundError: 'No matching camera or microphone is connected.',
    NotReadableError: 'Your device is busy in another application.',
    OverconstrainedError: 'That quality or device is unavailable. Try a lower setting.'
  })[error?.name] || error?.message || 'Media could not be started.';
}

// Messages from removed features (songs, shop items, films) still render as a readable card.
const legacy = {'vela-song': 'Shared a song', 'vela-live-music': 'Shared what they were listening to', 'vela-shop': 'Shared an item', 'vela-film': 'Shared a film'};
export function legacyKind(text) {
  const match = String(text || '').match(/^\[\[(vela-(?:song|live-music|shop|film)):/);
  return match ? legacy[match[1]] : '';
}
export function messageHTML(text) {
  const kind = legacyKind(text);
  if (kind) return `<span class="legacy-card">${escape(kind)}</span>`;
  return renderMessageMarkdown(text)
    .replace(/&lt;:([a-zA-Z0-9_]{2,32}):([a-zA-Z0-9-]+)&gt;/g, (full, name, id) => expressionURL(id) ? `<img class="custom-emoji" src="${escape(expressionURL(id))}" alt=":${escape(name)}:" title=":${escape(name)}:">` : full)
    .replace(sizedEmojiPattern(), (full, size, encoded) => {
      const info = decodeSizedEmoji(size, encoded);
      if (!info) return full;
      const url = info.id ? expressionURL(info.id) : '';
      const content = info.id ? url ? `<img class="custom-emoji" src="${escape(url)}" alt=":${escape(info.name)}:">` : escape(':' + info.name + ':') : escape(info.original);
      return `<span class="sized-emoji" style="--emoji-size:${info.size}px">${content}</span>`;
    });
}
export function previewText(text = '', attachment) {
  const kind = legacyKind(text);
  if (kind) return kind;
  const clean = String(text || '').replace(/<:([a-zA-Z0-9_]+):[^>]+>/g, ':$1:').replace(/\[\[vela-emoji:[^\]]*\]\]/g, '🙂').replace(/[*_~`>|]/g, '').trim();
  if (clean) return clean;
  if (!attachment) return '';
  if (attachment.kind === 'files') return attachment.files.length + ' attachments';
  if (attachment.kind === 'gif') return 'GIF';
  if (attachment.kind === 'sticker') return 'Sticker';
  const type = attachment.type || '';
  return type.startsWith('image/') ? 'Photo' : type.startsWith('video/') ? 'Video' : type.startsWith('audio/') ? 'Voice message' : attachment.name || 'Attachment';
}
export function renderEmoji(element) {
  twemoji.parse(element, {callback: code => assetURL('emoji/') + code + '.svg', className: 'emoji', attributes: () => ({loading: 'lazy', draggable: 'false'})});
  for (const message of element.querySelectorAll('.message-text')) {
    const clone = message.cloneNode(true);
    const count = clone.querySelectorAll('img.emoji,img.custom-emoji').length;
    clone.querySelectorAll('img.emoji,img.custom-emoji,br').forEach(n => n.remove());
    message.classList.toggle('jumbo', !message.querySelector('.sized-emoji') && !clone.textContent.trim() && count > 0 && count <= 3);
  }
}
