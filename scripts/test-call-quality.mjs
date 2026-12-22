import assert from 'node:assert/strict';
import {audioLoss, senderEnvelope, degradation, screenCodec} from '../src/call-quality.mjs';
const lost = audioLoss({received: 1000, lost: 100}, {packetsReceived: 1100, packetsLost: 100});
assert.equal(lost.loss, 0, 'Old packet loss must not keep a recovered network degraded');
assert.equal(audioLoss(lost, {packetsReceived: 1190, packetsLost: 110}).loss, .1);
assert.equal(audioLoss(lost, {packetsReceived: 1, packetsLost: 0}).loss, 0, 'New RTP counters reset the sample');
assert.equal(senderEnvelope('mic', {reduced: true, screen: true}).maxBitrate, 96_000, 'Congestion must preserve the microphone');
// Regression: a low bandwidth estimate used to ratchet a 1440p share down to a thumbnail.
const share = senderEnvelope('screen', {quality: '1440', available: 300_000, reduced: true, screen: true});
assert.equal(share.scaleResolutionDownBy, 1);
assert.ok(share.maxBitrate >= 12_000_000, 'The share ceiling must not follow the bandwidth estimate');
assert.equal(degradation('screen'), 'maintain-resolution');
assert.ok(senderEnvelope('camera', {screen: true}).maxBitrate < 1_000_000, 'Cameras make room for a shared screen');
assert.ok(senderEnvelope('camera', {reduced: true}).maxBitrate < senderEnvelope('camera').maxBitrate);
assert.ok(senderEnvelope('camera', {peers: 4}).maxBitrate < senderEnvelope('camera').maxBitrate);
assert.equal(senderEnvelope('screen', {quality: '1080', fps: 15}).maxFramerate, 15);
assert.equal(screenCodec([{mimeType: 'video/VP8'}, {mimeType: 'video/VP9', sdpFmtpLine: 'profile-id=2'}, {mimeType: 'video/VP9', sdpFmtpLine: 'profile-id=0'}]).sdpFmtpLine, 'profile-id=0');
console.log('PASS call quality: loss samples, protected microphone, stable screen share ceiling, camera makes room.');
