'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const BC=require('./load');
const {B,World,Inventory,Industry,makeSlot}=BC;

function factory(t){
  if(!Industry.enabled)Industry.toggle();
  t.after(()=>{if(Industry.enabled)Industry.toggle();});
  const w=new World(88);
  const put=(x,y,b,z=200)=>assert.ok(w.set(200+x,90+y,z,b));
  const at=(x,y)=>w.industry.at({x:200+x,y:90+y,z:200});
  const load=(x,y,id,n=1)=>{
    const inv=new Inventory();inv.add(id,n);
    w.industry.transfer(at(x,y),inv,0);
    assert.equal(inv.count(id),0);
  };
  return {w,put,at,load};
}

test('industry is opt-in and turning it off preserves a partially processed stack',t=>{
  assert.equal(Industry.enabled,false);
  const inv=new Inventory();inv.resizeGrid(3);inv.add('IRON_INGOT',3);
  const recipe=BC.recipeBook.findIndex(r=>r.result==='POWER_CABLE');
  inv.fillRecipe(recipe);assert.equal(inv.craftPreview(),null);
  const {w,put,at,load}=factory(t);
  inv.fillRecipe(recipe);assert.equal(inv.craftPreview(),'POWER_CABLE');
  put(0,0,B.GENERATOR);put(1,0,B.CRUSHER);
  load(0,0,'COAL');load(1,0,'IRON',3);w.updateFurnaces(1);
  assert.equal(at(1,0).progress,4);
  Industry.toggle();
  const off=World.restore(w.snapshot());
  assert.equal(off.industry.enabled,false);
  assert.equal(off.set(220,90,200,B.BATTERY),false);
  off.updateFurnaces(10);
  assert.equal(off.industry.at(at(1,0)).progress,4);
  Industry.toggle();
  const on=World.restore(off.snapshot());
  on.updateFurnaces(2);
  assert.deepEqual(on.industry.at(at(1,0)).output,makeSlot('IRON_DUST',2));
  assert.equal(on.industry.at(at(1,0)).input.count,2);
});

test('automated chest, crusher, smelter and output chest double ore with no manual transfers',t=>{
  const {w,put,at,load}=factory(t);
  put(0,0,B.GENERATOR);put(1,0,B.POWER_CABLE);put(2,0,B.CRUSHER);
  put(2,-1,B.ELECTRIC_FURNACE);put(2,-2,B.CHEST);put(2,1,B.CHEST);
  load(0,0,'COAL');
  const input=w.chestAt(202,91,200),output=w.chestAt(202,88,200);
  input.slots[0]=makeSlot('GOLD',3);
  w.updateFurnaces(25);
  assert.equal(input.slots[0].count,0);
  assert.deepEqual(output.slots[0],makeSlot('GOLD_INGOT',6));
  assert.equal(at(0,0).charge+at(0,0).burn,160-3*12-6*8);
});

test('a split network keeps energy in the battery and stops after it drains',t=>{
  const {w,put,at,load}=factory(t);
  put(0,0,B.WATER_WHEEL);put(-1,0,B.WATER);put(1,0,B.POWER_CABLE);
  put(2,0,B.BATTERY);put(3,0,B.METAL_PRESS);
  w.updateFurnaces(3);assert.equal(at(2,0).charge,12);
  put(1,0,B.AIR);load(3,0,'IRON_INGOT',2);w.updateFurnaces(10);
  assert.deepEqual(at(3,0).output,makeSlot('IRON_PLATE',1));
  assert.equal(at(3,0).progress,2);assert.equal(at(2,0).charge,0);
  put(1,0,B.POWER_CABLE);w.updateFurnaces(2);
  assert.deepEqual(at(3,0).output,makeSlot('IRON_PLATE',2));
  put(-1,0,B.AIR);w.updateFurnaces(1);
  assert.equal(at(0,0).active,false);
});

test('belts move stacks one unit at a time, wait for an empty output and preserve tools',t=>{
  const {w,put,load,at}=factory(t);
  put(0,0,B.CHEST);put(1,0,B.CONVEYOR);put(2,0,B.CONVEYOR);put(3,0,B.CHEST);
  put(1,-1,B.GENERATOR);load(1,-1,'COAL');
  for(const x of [201,202])w.orientation(x,90,200,1);
  const a=w.chestAt(200,90,200),b=w.chestAt(203,90,200);
  a.slots[0]=makeSlot('IRON_AXE',1,21);a.slots[1]=makeSlot('COAL',6);
  b.slots.fill(makeSlot('DIRT',64));
  w.updateFurnaces(10);
  assert.equal(at(2,0).output.item,'COAL');
  assert.equal(a.slots[1].count,4);
  b.slots[1]=BC.EMPTY_SLOT;
  w.updateFurnaces(15);
  assert.deepEqual(b.slots[1],makeSlot('COAL',6));
  assert.deepEqual(a.slots[0],makeSlot('IRON_AXE',1,21));
});

test('blocked output and full inventory cannot destroy or duplicate raw materials',t=>{
  const {w,put,at,load}=factory(t);
  put(0,0,B.GENERATOR);put(1,0,B.CRUSHER);
  load(0,0,'COAL');load(1,0,'IRON',3);
  const m=at(1,0),inv=new Inventory();m.output=makeSlot('IRON_DUST',63);
  inv.slots.fill(makeSlot('DIRT',64));w.updateFurnaces(6);
  assert.equal(m.progress,0);
  w.industry.transfer(m,inv,'output');
  assert.equal(m.output.count,63);
  put(1,0,B.AIR);
  assert.equal(w.drops.filter(d=>d.item==='IRON_DUST').length,63);
  assert.equal(w.drops.filter(d=>d.item==='IRON').length,3);
  assert.equal(at(1,0),undefined);
});

test('remote processing only accepts transfers to the machine under the crosshair',t=>{
  const {w,put,at}=factory(t);put(0,0,B.GENERATOR);put(1,0,B.GENERATOR);
  const inv=new Inventory();inv.add('COAL',2);
  const pose={x:200.5,y:89,z:203.5,yaw:0,pitch:0};
  const act=command=>BC.NetworkGameplay.execute(w,pose,inv,0,false,command);
  assert.equal(act({kind:'use'}).screen,'INDUSTRY');
  act({kind:'industry',x:201,y:90,z:200,value:0});
  assert.equal(inv.count('COAL'),2);
  act({kind:'industry',x:200,y:90,z:200,value:0});
  assert.equal(at(0,0).input.count,2);
  assert.equal(inv.count('COAL'),0);
});

test('miner skips placed ore, resumes drilling and extracts a natural vein only once',t=>{
  const {w,put,at,load}=factory(t);
  put(0,0,B.MINER);put(1,0,B.GENERATOR);put(0,1,B.CHEST);
  put(-4,-1,B.GOLD_ORE,196);
  const r=BC.REGION;
  w.region(197,196).blocks[(89*r+197%r)*r+196%r]=B.DEEP_IRON_ORE;
  load(1,0,'COAL');
  w.industry.tick(2);
  assert.equal(at(0,0).progress,8);
  assert.equal(at(0,0).cursor,1);
  const saved=w.snapshot();
  w.industry.restore(saved.industry);
  w.industry.tick(4.5);
  assert.equal(w.get(196,89,196),B.GOLD_ORE);
  assert.equal(w.get(197,89,196),B.AIR);
  assert.deepEqual(w.chestAt(200,91,200).slots[0],makeSlot('IRON',1));
  assert.ok(at(0,0).cursor>1);
});

test('overdrive trades power for speed and press converts coal to jet fuel',t=>{
  const {w,put,at,load}=factory(t);
  put(0,0,B.GENERATOR);put(1,0,B.METAL_PRESS);put(2,0,B.OVERDRIVE);
  load(0,0,'COAL');load(1,0,'COAL',2);
  w.industry.tick(1.25);
  assert.deepEqual(at(1,0).output,makeSlot('FUEL_CELL',2));
  assert.equal(at(0,0).charge,5);
  put(2,0,B.AIR);w.industry.tick(1.25);
  assert.equal(at(1,0).progress,5);
  w.industry.tick(1.25);assert.equal(at(1,0).output.count,4);
});

test('jetpack expends one capsule per five seconds of thrust and brakes without fuel',()=>{
  const p=new BC.Player(),inv=new Inventory();
  inv.add('FUEL_CELL',2);
  for(let i=0;i<100;i++)p.jetpack(inv,.05,true);
  assert.equal(inv.count('FUEL_CELL'),1);
  assert.ok(p.velocityY>0);
  p.jetpack(inv,.05,true);
  assert.equal(inv.count('FUEL_CELL'),0);
  p.velocityY=-22;p.jetpack(inv,.05,false);
  assert.equal(p.velocityY,-5);
});

test('a filtered conveyor separates fuel from mixed ore and retains cargo across filter changes',t=>{
  const {w,put,at,load}=factory(t);
  put(0,0,B.CHEST);put(1,0,B.CONVEYOR);put(2,0,B.METAL_PRESS);
  put(1,-1,B.GENERATOR);load(1,-1,'COAL');
  w.orientation(201,90,200,1);
  const c=w.chestAt(200,90,200),belt=at(1,0);
  c.slots[0]=makeSlot('GOLD',4);c.slots[1]=makeSlot('COAL',1);
  w.industry.transfer(belt,null,'filter');w.industry.tick(.25);
  assert.equal(belt.input.item,'COAL');
  w.industry.transfer(belt,null,'filter');
  w.industry.restore(w.industry.snapshot());
  assert.equal(at(1,0).filter,2);
  w.industry.tick(5);
  assert.equal(c.slots[0].count,4);
  assert.deepEqual(at(2,0).output,makeSlot('FUEL_CELL',2));
});
