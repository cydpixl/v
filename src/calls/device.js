// One place that answers "what kind of screen is this?" for the call interface.
const phoneQuery = matchMedia('(max-width: 760px), (max-height: 500px) and (pointer: coarse)');
export const isPhone = () => phoneQuery.matches;
export const isLandscape = () => innerWidth > innerHeight;
export const isTouch = () => matchMedia('(pointer: coarse)').matches;
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const canShareScreen = () => !!navigator.mediaDevices?.getDisplayMedia && !(isTouch() && (isPhone() || isApple()));
export const clock = s => {s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');};
