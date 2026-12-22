// Bitrates are ceilings. The browser's congestion controller decides how much
// of each ceiling the network can carry right now.
export const QUALITY = {
  auto: {width: 3840, height: 2160, frameRate: 60, bitrate: 25_000_000},
  2160: {width: 3840, height: 2160, frameRate: 60, bitrate: 25_000_000},
  1440: {width: 2560, height: 1440, frameRate: 60, bitrate: 16_000_000},
  1080: {width: 1920, height: 1080, frameRate: 60, bitrate: 10_000_000},
  720: {width: 1280, height: 720, frameRate: 60, bitrate: 5_000_000},
  480: {width: 854, height: 480, frameRate: 30, bitrate: 2_000_000}
};
const CAMERA = 2_800_000;

export function audioLoss(previous, current) {
  const received = Number(current.packetsReceived) || 0, lost = Math.max(0, Number(current.packetsLost) || 0);
  if (!previous || received < previous.received || lost < previous.lost) return {received, lost, loss: 0};
  const missing = lost - previous.lost, total = received - previous.received + missing;
  return {received, lost, loss: total > 0 ? missing / total : 0};
}

// Never derive a ceiling from the measured bandwidth estimate: that estimate
// follows what is being sent, so each cut would justify the next one until the
// picture collapsed. Real trouble (loss or delay) trims cameras first.
export function senderEnvelope(kind, {peers = 1, reduced = false, screen = false, quality = 'auto', fps = 0} = {}) {
  if (kind === 'mic') return {maxBitrate: 96_000, priority: 'high', networkPriority: 'high'};
  if (kind === 'screenAudio') return {maxBitrate: 192_000, priority: 'medium', networkPriority: 'medium'};
  const share = Math.max(1, Math.sqrt(peers));
  if (kind === 'screen') {
    const q = QUALITY[quality] || QUALITY.auto;
    return {maxBitrate: Math.round(q.bitrate / share), maxFramerate: fps > 0 ? fps : q.frameRate, scaleResolutionDownBy: 1, priority: 'high', networkPriority: 'medium'};
  }
  // While a screen is shared, a camera is a small tile: leave the room to the screen.
  const ceiling = screen ? 700_000 : CAMERA;
  return {maxBitrate: Math.round(ceiling / share * (reduced ? .5 : 1)), maxFramerate: 30, scaleResolutionDownBy: screen || reduced ? 2 : 1, priority: screen ? 'very-low' : 'medium', networkPriority: 'low'};
}
// People pick a resolution to read what is on screen, so keep it and let the
// frame rate give way. Cameras balance the two.
export const degradation = kind => kind === 'screen' ? 'maintain-resolution' : 'balanced';
// VP9 keeps text far crisper than VP8 at the same bitrate and plays on every current browser.
export const screenCodec = codecs => (codecs || []).find(c => /video\/vp9/i.test(c.mimeType) && !/profile-id=[1-9]/.test(c.sdpFmtpLine || '')) || null;
