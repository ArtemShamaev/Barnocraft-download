'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const BC=require('./load');
require('../js/save');
const {B,World,Realms,Inventory,Portal,Player}=BC;

test('the first Nether portal has dry roads, guards, treasure and a sealed roof',()=>{
  const w=new World(88,'HELL_FOREST'),a=w.portals[0],y=Portal.floor(a,w.seed,w.dimension);
  for(const [dx,dz] of [[1,0],[0,1]]){
    for(let i=3;i<27;i++){
      assert.ok(BC.SOLID[w.get(a.x+i*dx,y,a.z+i*dz)]);
      assert.equal(w.get(a.x+i*dx,y+1,a.z+i*dz),B.AIR);
    }
    assert.equal(w.get(a.x+34*dx,y+1,a.z+34*dz),B.CHEST);
  }
  assert.equal(w.get(a.x+9,BC.LAVA_LEVEL,a.z+10),B.HELL_LAVA);
  assert.equal(w.get(a.x,127,a.z),B.BEDROCK);
  const p=new Player();p.respawn(w);w.updateHellMobs(.1,[p]);
  assert.ok(w.hellMobs.some(m=>m.kind==='BLAZE'));
  assert.ok(w.hellMobs.some(m=>m.kind==='PIGLIN'));
  const inv=new Inventory();
  w.moveChestItem(a.x,y+1,a.z+34,1,inv,0,true,false);
  w.moveChestItem(a.x+34,y+1,a.z,1,inv,1,true,false);
  const restored=World.restore(w.snapshot());
  assert.equal(restored.chestAt(a.x,y+1,a.z+34).slots[1].item,null);
  assert.equal(restored.hellMobs.length,w.hellMobs.length);
  for(const id of ['BLAZE_POWDER','BLAZE_POWDER',...Array(4).fill('ENDER_EYE')]){
    inv.fillRecipe(BC.recipeBook.findIndex(r=>r.result===id));
    assert.ok(inv.craftFromGrid());
  }
  assert.equal(inv.count('ENDER_EYE'),4);
  const home=new World(88),s=Realms.hall(home);
  assert.equal(Portal.touching(home,{...s,y:s.y+1}),null);
  for(const [x,y,z] of Realms.frames(home))
    Realms.useFrame(home,{x,y,z},inv,inv.slots.findIndex(slot=>slot.item==='ENDER_EYE'),false);
  assert.equal(inv.count('ENDER_EYE'),0);
  assert.equal(Portal.touching(World.restore(home.snapshot()),{...s,y:s.y+1}).to,'END');
});

test('obsidian gates work on either axis, survive reload and extinguish when broken',()=>{
  for (const side of [true,false]){
    const home=new World(301),w=new World(301,'HELL_FOREST');
    const base={x:304,y:90,z:240,side};
    const {rim,inside}=Realms.frameCells(base);
    for(const cell of rim)home.set(...cell,B.OBSIDIAN);
    Realms.light(home,{x:rim[0][0],y:rim[0][1],z:rim[0][2]});
    const [x,y,z]=inside[0],src=Portal.touching(home,{x:x+.5,y:y+.01,z:z+.5});
    assert.ok(src.id);
    const arrival=Realms.arrival(w,src);
    const p=new Player();p.position=arrival;
    assert.equal(p.collides(w),false);
    assert.equal(w.links[0].x,458);
    assert.equal(w.links[0].z,310);
    const copy=World.restore(home.snapshot());
    const back=Realms.arrival(copy,w.links[0]);
    assert.ok(Math.abs(back.x-base.x)<4);
    copy.set(...rim[2],B.AIR);
    assert.equal(copy.links.length,0);
    assert.equal(copy.get(...inside[0]),B.AIR);
  }
});

test('an arrow breaks a crystal, victory unlocks both portals and survives reload',()=>{
  const w=new World(33,'END'),p=new Player(),inv=new Inventory();
  p.respawn(w);
  assert.equal(p.collides(w),false);
  assert.equal(w.get(480,0,320),B.AIR);
  assert.equal(w.get(480,64,320),B.BEDROCK);
  assert.equal(w.get(543,64,320),B.AIR);
  const c=Realms.crystal(Realms.pillars[0]);
  w.mods.launch('player',{...c,z:c.z+3},{x:0,y:0,z:-1},30,6);
  w.mods.tick(.1,p);
  assert.equal(w.boss.crystals,1022);
  assert.equal(w.mods.projectiles.length,0);
  w.boss.clock=16;
  w.boss.hp=7;
  const d=Realms.dragon(w);
  assert.ok(w.attackHellMob({...d,z:d.z+4},{x:0,y:0,z:-1},5,inv,7,p));
  assert.equal(w.boss.hp,0);
  const copy=World.restore(w.snapshot());
  assert.equal(copy.boss.hp,0);
  assert.equal(copy.get(480,68,320),B.DRAGON_EGG);
  assert.equal(Portal.touching(copy,{x:481,y:65,z:320}).to,'SURFACE');
  const gate=Portal.touching(copy,{x:480,y:65,z:286});
  p.position=Realms.arrival(copy,gate);
  assert.ok(p.position.x>600);
  assert.equal(p.collides(copy),false);
  assert.equal(Portal.touching(copy,{x:608,y:66,z:330}).local.z,288.5);
});

test('save export, import and slot deletion include all three dimensions',async()=>{
  const store=BC.SaveStore.memory(), dims=Object.keys(BC.DIMENSIONS).map(d=>new World(74,d).snapshot());
  dims[2].boss.hp=77;
  await store.saveUniverse(1,dims,dims[0],{x:1,y:45,z:2,health:20,hunger:19,selected:0,yaw:0,pitch:0},Inventory.emptySnapshot(),'Миры');
  const file=await store.exportSlot(1);
  const slot=await store.importFile(file.blob);
  assert.equal((await store.loadDimension(slot,'END')).world.boss.hp,77);
  await store.delete(slot);
  assert.equal(await store.hasDimension(slot,'END'),false);
});

test('seeded villages are spread out and residents walk, flee and persist',()=>{
  const w=new World(12345), s=w.villages[0];
  assert.deepEqual(new World(12345).villages,w.villages);
  assert.notDeepEqual(new World(12346).villages[0],s);
  assert.ok(w.villages.every(a=>Math.hypot(a.x-w.width/2,a.z-w.depth/2)>=56));
  assert.ok(new Set(w.villages.map(a=>JSON.stringify(a.plots))).size>3);
  w.dayTime=.4;
  const v=w.residents[0],start={...v};
  const from={x:v.x,y:v.y+1,z:v.z+.9};
  assert.equal(BC.Villages.target(w,from,{x:0,y:0,z:-1}),v);
  for(let i=0;i<24;i++)BC.Villages.update(w,s,.1);
  assert.ok(Math.hypot(v.x-start.x,v.z-start.z)>1);
  BC.Villages.hurt(w,v,3,from);
  BC.Villages.update(w,from,.1);
  assert.ok(v.fear>0&&v.health===17);
  const restore=World.restore(w.snapshot());
  assert.deepEqual(restore.residents[0],v);
  BC.Villages.hurt(w,v,20,from);
  assert.ok(!World.restore(w.snapshot()).residents.some(a=>a.id===v.id));
});

test('both axes of the underground crossing and the surface staircase are passable',()=>{
  for(const seed of [1,2,3,5,8,88,12345]){
    const w=new World(seed),{x,y,z}=Realms.hall(w),e=Realms.entrance(w);
    const check=(i,h,j)=>{
      assert.ok(BC.SOLID[w.get(x+i,y+h,z+j)],'missing floor '+[seed,i,h,j]);
      for(const d of [1,2])assert.equal(w.get(x+i,y+h+d,z+j),B.AIR,'blocked '+[seed,i,h,j]);
    };
    for(let j=3;j<=21+e.rise;j++)check(0,BC.clamp(j-18,0,e.rise),j);
    for(let i=-12;i<=19;i++)check(i,0,14);
    assert.equal(w.get(x+12,y+2,z+9),B.BOOKSHELF);
    assert.equal(w.get(x+20,y+1,z+14),B.CHEST);
    assert.deepEqual(Realms.hall(World.restore(w.snapshot())),{x,y,z});
  }
});

test('eye flies without a block target, drops, and still fits a frame',()=>{
  const w=new World(88),p=new Player(),inv=new Inventory(),a=Realms.hall(w);
  p.respawn(w);inv.add('ENDER_EYE',2);
  const from={...p.position,y:p.position.y+1.6};
  Realms.throwItem(w,p,inv,0,from,{x:0,y:1,z:0});
  assert.equal(inv.count('ENDER_EYE'),1);
  const eye=w.throws[0];
  eye.survives=true;
  assert.ok(Math.abs(Math.hypot(eye.goal.x-from.x,eye.goal.z-from.z)-48)<.01);
  w.mods.tick(.1,p);
  assert.ok(eye.x>from.x);
  for(let i=0;i<120;i++)w.mods.tick(.1,p);
  assert.equal(w.throws.length,0);
  assert.ok(w.drops.some(d=>d.item==='ENDER_EYE'));
  Realms.throwItem(w,p,inv,0,{x:a.x+.5,y:a.y+1.5,z:a.z+4.5},{x:0,y:0,z:-1});
  assert.equal(w.get(a.x,a.y+1,a.z+2),B.FILLED_FRAME);
  assert.equal(w.throws.length,0);
  assert.equal(inv.count('ENDER_EYE'),0);
});

test('pearl uses swept collision, consumes one and lands in free space',()=>{
  const w=World.flat(),p=new Player(),inv=new Inventory();p.respawn(w);
  inv.add('ENDER_PEARL',2);
  const start={...p.position,y:p.position.y+1.6};
  Realms.throwItem(w,p,inv,0,start,{x:1,y:0,z:0});
  assert.equal(inv.count('ENDER_PEARL'),1);
  for(let i=0;i<20;i++)w.mods.tick(.1,p);
  assert.equal(p.health,15);assert.ok(p.position.x>start.x+4);
  assert.equal(p.collides(w),false);assert.equal(w.throws.length,0);
});

test('fortress bridges join the towers and bastion ramps lead to the upper loot',()=>{
  const w=new World(17,'HELL_FOREST'),s=w.portals[0],y=Portal.floor(s,w.seed,w.dimension);
  const at=(x,h,z)=>w.get(s.x+x,y+h,s.z+z);
  // Walk from the landing, including one-block jumps with head clearance.
  const queue=[[0,0,3]], visited=new Set(['0,0,3']);
  for(const [x,h,z] of queue){
    for(const [i,j] of [[x-1,z],[x+1,z],[x,z-1],[x,z+1]])for(const k of [h,h+1,h-1]){
      const key=[i,k,j].join(',');
      if(i< -34||i>52||j< -16||j>60||k<0||k>12||visited.has(key))continue;
      if(!BC.SOLID[at(i,k,j)]||at(i,k+1,j)!==B.AIR||at(i,k+2,j)!==B.AIR)continue;
      if(k>h&&at(x,h+3,z)!==B.AIR||k<h&&at(i,k+3,j)!==B.AIR)continue;
      queue.push([i,k,j]);visited.add(key);
    }
  }
  for(const point of [[0,0,33],[-25,0,30],[-25,0,52],[0,0,53],[15,0,30],
                      [-20,10,36],[33,0,0],[33,5,-12]]){
    assert.ok(visited.has(point.join(',')),'unreachable '+point);
  }
  assert.equal(at(-25,1,53),B.CHEST);
  assert.equal(at(0,1,30),B.HELL_LAVA);
  for(let h=1;h<=5;h++){
    assert.equal(at(33,h,-6-h),B.BLACKSTONE);
    assert.equal(at(33,h+1,-6-h),B.AIR);
  }
  assert.equal(at(33,6,-13),B.CHEST);
  assert.equal(at(35,-1,8),B.BLACKSTONE);
  assert.equal(at(30,BC.LAVA_LEVEL-y,8),B.HELL_LAVA);
});

test('a pre-update save keeps the old village and portal at the original elevation',()=>{
  const data=new World(88).snapshot();
  data.realmVersion=1;delete data.hallY;delete data.residents;
  data.villages=[{x:320,y:18,z:240}];
  const w=World.restore(data),a=Realms.hall(w);
  assert.equal(a.y,BC.Terrain.height(w.seed,a.x,a.z));
  assert.equal(w.get(311,19,247),B.WORKBENCH);
  assert.equal(w.get(325,19,247),B.FURNACE);
  assert.equal(w.residents.length,3);
  assert.deepEqual(Realms.hall(World.restore(w.snapshot())),a);
});

test('villagers go through their doors at night and return outdoors by day',()=>{
  const w=new World(12345),s=w.villages[0],player={x:s.x+13,y:s.y+1,z:s.z+12};
  const residents=w.residents.slice(0,s.plots.length);
  assert.equal(new Set(w.residents.map(v=>v.job)).size,5);
  for(const job of BC.jobs)for(const [a,,b] of job.deals)assert.ok(BC.Items.has(a)&&BC.Items.has(b));
  w.setDayTime(.8);
  for(let i=0;i<100;i++)BC.Villages.update(w,player,.1);
  for(const v of residents)assert.ok(Math.hypot(v.x-v.homeX,v.z-v.homeZ)<.3);
  assert.ok([...w.doors.values()].every(d=>!d.open));
  w.setDayTime(.45);
  for(let i=0;i<150;i++)BC.Villages.update(w,player,.1);
  for(const v of residents)assert.ok(Math.abs(v.z-v.homeZ)>3);
});
