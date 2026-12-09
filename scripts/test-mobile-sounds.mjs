import assert from 'node:assert/strict';
import {mobileCue,unlockMobileSounds} from '../src/mobile-sounds.mjs';
const started=[],peaks=[];
class TestContext{
 state='suspended';currentTime=42;destination={};
 async resume(){this.state='running';}
 createOscillator(){return {frequency:{},connect(){},disconnect(){},start(at){started.push([this.frequency.value,at]);},stop(){this.onended?.();}};}
 createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(v){peaks.push(v);}},connect(){},disconnect(){}};}
}
globalThis.window={AudioContext:TestContext};
assert.equal(mobileCue('call_ringing'),null);
unlockMobileSounds();
assert.equal(mobileCue('missing'),null);
const call=mobileCue('call_ringing',{repeat:true,volume:()=>.5});
assert.equal(started.length,5);
assert.ok(started.every((item,index)=>!index||item[1]>started[index-1][1]));
assert.ok(peaks.every(value=>value<=.1));
call.pause();
mobileCue('message1',{volume:()=>0});
assert.equal(started.length,5);
mobileCue('send',{volume:()=>1});
assert.equal(started.length,7);
console.log('Mobile cues unlock after interaction, use timed notes, honor mute/volume, and stop looping.');
