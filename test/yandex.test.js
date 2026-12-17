'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {Inventory} = require('./load');

async function mock() {
  const events = {}, calls = [];
  let callbacks;
  const sdk = {
    features: {
      LoadingAPI:{ ready:()=>calls.push('ready') },
      GameplayAPI:{ start:()=>calls.push('start'), stop:()=>calls.push('stop') }
    },
    on(name,cb) { events[name]=cb; },
    adv: {
      showFullscreenAdv(o) { calls.push('full'); callbacks=o.callbacks; },
      showRewardedVideo(o) { calls.push('video'); callbacks=o.callbacks; }
    }
  };
  const BC = { Inventory, game:{show(){}}, suspendAudio:value=>calls.push(value?'mute':'unmute') };
  const storage = new Map();
  const context = {
    BC, console, YaGames:{init:async()=>sdk},
    localStorage:{ getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v) },
    document:{hidden:false,addEventListener(){}},window:{addEventListener(){}}
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/yandex.js'),'utf8'),context);
  await BC.yandex.ready();
  return {api:BC.yandex,calls,events,ad:()=>callbacks};
}

test('overlapping platform and ad pauses never resume early',async()=>{
  const {api,calls,events,ad}=await mock();
  api.playing(true);
  api.interstitial();
  api.interstitial();
  events.game_api_pause();
  ad().onClose(true);
  assert.equal(api.paused,true);
  events.game_api_resume();
  assert.equal(api.paused,false);
  assert.deepEqual(calls,['ready','start','mute','stop','full','unmute','start']);
});

test('reward needs a verified callback and survives a full backpack',async()=>{
  const {api,ad}=await mock();
  api.reward(); ad().onClose(); ad().onRewarded();
  api.reward(); ad().onError();
  assert.equal(api.cases,0);
  api.reward(); ad().onRewarded(); ad().onRewarded(); ad().onClose();
  assert.equal(api.cases,1);
  const inv = new Inventory();
  inv.add('WOOD_SWORD',35);
  api.claim(inv);
  assert.equal(api.cases,1);
  assert.equal(inv.count('IRON_INGOT'),0);
  inv.take('WOOD_SWORD',2);
  api.claim(inv); api.claim(inv);
  assert.equal(api.cases,0);
  assert.equal(inv.count('IRON_INGOT'),3);
  assert.equal(inv.count('BREAD'),4);
  assert.equal(inv.count('TORCH'),8);
});
