/* A saved site describes the terrain and houses. Only doors, lights, loot and
 * player changes need persistent block edits. */
(() => {
'use strict';
const BC = globalThis.BC, { B } = BC;
const jobs = BC.jobs = [
  { title:'Фермер', color:0x9a652e, deals:[['WHEAT',18,'EMERALD',1],['WOOL',14,'EMERALD',1],['EMERALD',1,'BREAD',4],['EMERALD',1,'ARROW',10]] },
  { title:'Кузнец', color:0x404550, deals:[['COAL',16,'EMERALD',1],['IRON_INGOT',8,'EMERALD',1],['EMERALD',4,'IRON_PICKAXE',1],['EMERALD',10,'DIAMOND_SWORD',1]] },
  { title:'Библиотекарь', color:0xe9d9b8, deals:[['THREAD',18,'EMERALD',1],['EMERALD',1,'TORCH',16],['EMERALD',2,'BOOKSHELF',3],['EMERALD',3,'DIAMOND',1]] }
];
BC.trade = (inv, deal) => {
  const [pay, cost, item, amount] = deal, trial = new BC.Inventory();
  trial.restore(inv.snapshot());
  if (!trial.take(pay,cost)) return 'Не хватает: ' + BC.item(pay).title;
  if (trial.add(item,amount)) return 'Нет места в инвентаре';
  inv.slots = trial.slots;
  BC.sound?.('pickup');
  return 'Получено: ' + BC.item(item).title + ' × ' + amount;
};

const houses = [[-7,7,-1,'house'], [7,7,-1,'forge'], [-7,-7,1,'library'], [7,-7,1,'tower']];
const radius = 13;
function build(w, site, set, init) {
  const {x,y,z} = site;
  const put = (a,b,c,block) => set(x+a,y+b,z+c,block);
  for (const [a,c,front,kind] of houses) {
    const stone = kind === 'tower' || kind === 'forge', height = kind === 'tower' ? 7 : 4;
    for (let i=-3;i<=3;i++) for (let j=-3;j<=3;j++) {
      const wall = Math.abs(i) === 3 || Math.abs(j) === 3;
      put(a+i,0,c+j,stone ? B.COBBLE : B.PLANKS);
      if (wall) for (let h=1;h<=height;h++) {
        const corner = Math.abs(i) === 3 && Math.abs(j) === 3;
        const window = (h===2 || h===5) && (i===0 || j===0);
        put(a+i,h,c+j,corner ? B.LOG : window ? B.GLASS : stone ? B.COBBLE : B.PLANKS);
      }
    }
    for (let i=-4;i<=4;i++) for(let j=-4;j<=4;j++) {
      const rise = 4 - Math.max(Math.abs(i),Math.abs(j));
      put(a+i,height+1+rise,c+j,stone ? B.BRICKS : B.PLANKS);
    }
    for(let i=-2;i<=2;i++) put(a+i,0,c+front*4,B.GRAVEL);
    if (kind === 'library') for(let i=-2;i<=2;i++) for(let h=1;h<=2;h++) put(a+i,h,c-front*2,B.BOOKSHELF);
    put(a-2,1,c,kind === 'forge' ? B.FURNACE : B.WORKBENCH);
    if (kind === 'forge') for(let h=1;h<=9;h++) put(a-2,h,c+2,B.COBBLE);
    if (init) {
      const door = { x:x+a,y:y+1,z:z+c+front*3, facing:front===1?2:0,open:false };
      w.doors.set(w.key(door.x,door.y,door.z),door);
      put(a,1,c+front*3,B.DOOR); put(a,2,c+front*3,B.DOOR_TOP);
      put(a,1,c-front*2+(kind==='library'?1:0),B.TORCH);
      if (kind !== 'tower') {
        put(a+2,1,c,B.CHEST);
        const slots = new Array(27).fill(BC.EMPTY_SLOT);
        const loot = kind==='forge' ? [['IRON_INGOT',3],['STONE_PICKAXE',1],['COAL',5]]
          : kind==='house' ? [['BREAD',4],['EMERALD',2],['WOOD',4]] : [['BOOKSHELF',3],['THREAD',6],['TORCH',8]];
        loot.forEach(([id,count],i) => { slots[3+i*8] = BC.makeSlot(id,count); });
        w.chests.set(w.key(x+a+2,y+1,z+c),{slots,opened:false,deathCache:false});
      }
    }
  }
  // Well, irrigated wheat plots and lights along the crossroads.
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
    put(i,1,j,i===0 && j===0 ? B.WATER : B.COBBLE);
    if(i && j) { put(i,2,j,B.LOG); put(i,3,j,B.LOG); }
    put(i,4,j,B.PLANKS);
  }
  for(const sign of [-1,1]) {
    for(let i=-2;i<=2;i++) for(let j=6;j<=11;j++) {
      put(i,0,j*sign,i===0 ? B.WATER : B.FARMLAND);
      if(i) put(i,1,j*sign,B.CROP_3);
    }
    for (const t of [-1,1]) {
      put(sign*4,1,t*2,B.LOG); put(sign*4,2,t*2,B.LOG);
      if(init) put(sign*4,3,t*2,B.LANTERN);
    }
  }
}
BC.Villages = {
  generate(w) {
    const cx=w.width/2, cz=w.depth/2;
    const used = [...w.edits.keys()].map(k=>w.unkey(k));
    for (const [dx,dz] of [[0,-24],[-68,45],[100,80],[190,-135],[-170,-155],[-220,160],[290,170]]) {
      const x=cx+dx,z=cz+dz;
      if (!w.inside(x-16,0,z-16) || !w.inside(x+16,0,z+16)) continue;
      if (used.some(([a,,b])=>Math.abs(a-x)<=radius && Math.abs(b-z)<=radius)
          || w.portals.some(s=>Math.abs(s.x-x)<21 && Math.abs(s.z-z)<21)) continue;
      const y = Math.max(BC.WATER_LEVEL+1,BC.Terrain.height(w.seed,x,z));
      const site={x,y,z};
      w.villages.push(site);
      build(w, site, (a,b,c,block)=>{
        if ([B.DOOR,B.DOOR_TOP,B.CHEST,B.LANTERN,B.TORCH].includes(block))
          w.putEdit(w.key(a,b,c),a,c,block);
      },true);
    }
  },
  residents(sites) {
    return sites.flatMap(({x,y,z}) => [[-2,3],[3,1],[-3,-1]].map(([i,j],job)=>({x:x+i+.5,y:y+1,z:z+j+.5,homeZ:z+j+.5,job,dir:job===0?-1:1,wait:4+job})));
  },
  update(w,player,dt) {
    for (const v of w.residents) {
      const distance = Math.hypot(player.x-v.x, player.z-v.z);
      if (distance > 38) continue;
      const x = Math.floor(v.x), z = Math.floor(v.z);
      const solid = (y,b) => BC.SOLID[w.get(x,y,b)];
      if (v.y>1 && !solid(v.y-1,z)) { v.y--; continue; }
      if (solid(v.y,z) && v.y < BC.HEIGHT-2) { v.y++; continue; }
      v.walking = false;
      if (distance < 5 || (v.wait-=dt)>0) continue;
      const next = v.z + v.dir * .82 * dt;
      const front = Math.floor(next + v.dir * .32);
      if (Math.abs(next-v.homeZ)>2 || !solid(v.y-1,front) || solid(v.y,front) || solid(v.y+1,front)) {
        v.dir *= -1; v.wait = 2+v.job;
      } else {
        v.walking = true; v.z = next;
      }
    }
  },
  nearest(w,p) {
    const dist = s=>Math.hypot(s.x-p.x,s.z-p.z);
    return w.villages.reduce((best,s)=>!best || dist(s)<dist(best)?s:best,null);
  },
  apply(w,region) {
    const {ox,oz}=region;
    for(const site of w.villages) {
      const {x,y,z}=site;
      if(x+radius<ox || z+radius<oz || x-radius>=ox+BC.REGION || z-radius>=oz+BC.REGION) continue;
      for(let i=-radius;i<=radius;i++) for(let j=-radius;j<=radius;j++) {
        const a=x+i-ox, b=z+j-oz;
        if(!region.inside(a,0,b)) continue;
        const old = region.groundHeight(a,b);
        for(let h=Math.min(old,y);h<=Math.max(y+12,old+10);h++)
          region.set(a,h,b,h<y?B.STONE:h>y?B.AIR:Math.abs(j)<=1 || Math.abs(i)===3 ? B.GRAVEL : B.GRASS);
        region.ground[a*BC.REGION+b]=y;
      }
      build(w,site,(a,h,b,block)=>region.set(a-ox,h,b-oz,block),false);
    }
  },
  target(w,eye,dir) {
    let found=null, limit=Math.min(BC.Player.REACH,w.blockDistance(eye,dir,BC.Player.REACH));
    for(const v of w.residents) {
      if(Math.hypot(v.x-eye.x,v.z-eye.z)>BC.Player.REACH+1) continue;
      const hit=new BC.Bounds(v.x-.37,v.y,v.z-.37,v.x+.37,v.y+1.92,v.z+.37).ray(eye,dir,limit);
      if(hit && hit.distance<=limit) { limit=hit.distance; found=v; }
    }
    return found;
  }
};
})();
