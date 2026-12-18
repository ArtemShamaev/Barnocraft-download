/* A saved site describes the terrain and houses. Only doors, lights, loot and
 * player changes need persistent block edits. */
(() => {
'use strict';
const BC = globalThis.BC, { B } = BC;
const jobs = BC.jobs = [
  { title:'Фермер', color:0x9a652e, deals:[['WHEAT',18,'EMERALD',1],['WOOL',14,'EMERALD',1],['EMERALD',1,'BREAD',4],['EMERALD',1,'ARROW',10]] },
  { title:'Кузнец', color:0x404550, deals:[['COAL',16,'EMERALD',1],['IRON_INGOT',8,'EMERALD',1],['EMERALD',4,'IRON_PICKAXE',1],['EMERALD',10,'DIAMOND_SWORD',1]] },
  { title:'Библиотекарь', color:0xe9d9b8, deals:[['THREAD',18,'EMERALD',1],['EMERALD',1,'TORCH',16],['EMERALD',2,'BOOKSHELF',3],['EMERALD',3,'DIAMOND',1]] },
  { title:'Священник', color:0x754289, deals:[['ROTTEN_FLESH',16,'EMERALD',1],['GOLD_INGOT',4,'EMERALD',1],['EMERALD',4,'ENDER_PEARL',1],['EMERALD',2,'GLOWSTONE',3]] },
  { title:'Мясник', color:0x95443a, deals:[['MUTTON',6,'EMERALD',1],['COAL',16,'EMERALD',1],['EMERALD',1,'COOKED_MUTTON',4],['EMERALD',2,'IRON_AXE',1]] }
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
function plan(seed) {
  const rng=new BC.Rng(seed), plots=[];
  const kinds=['house','forge','library',rng.nextInt(2)?'tower':'house'];
  for(const sign of [-1,1]) for(const side of [-1,1]){
    const kind=kinds.splice(rng.nextInt(kinds.length),1)[0];
    plots.push([side*(7+rng.nextInt(3)),sign*(7+rng.nextInt(3)),-sign,kind]);
  }
  for(const side of [-1,1]) if(rng.nextInt(3))
    plots.push([side*18,rng.nextInt(2)?7:-7,0,rng.nextInt(2)?'tower':'house']);
  return plots.map(([i,j,f,k])=>[i,j,f||-Math.sign(j),k]);
}
function extent(site){return site.plots ? [site.plots.length>4?23:14,14] : [13,13];}

function build(w, site, set, init) {
  const {x,y,z} = site;
  const put = (a,b,c,block) => set(x+a,y+b,z+c,block);
  for (const [a,c,front,kind] of site.plots || houses) {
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
      const gable=site.plots && kind!=='tower';
      const level=gable?4-Math.abs(i):rise;
      put(a+i,height+1+level,c+j,stone || site.redRoof ? B.BRICKS : B.PLANKS);
      if(gable && Math.abs(j)===3)for(let k=1;k<=level;k++)
        put(a+i,height+k,c+j,k===2&&!i?B.GLASS:stone?B.COBBLE:B.LOG);
    }
    for(let i=-2;i<=2;i++) for(let j=4;j<=(site.plots?Math.abs(c)-1:4);j++) put(a+i,0,c+front*j,B.GRAVEL);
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
    if(site.stall===sign){
      for(let i=-2;i<=2;i++)for(let j=7;j<=11;j++){
        put(i,0,j*sign,B.PLANKS);
        if(Math.abs(i)===2&&(j===7||j===11))for(let h=1;h<=3;h++)put(i,h,j*sign,B.LOG);
        if(j===8&&Math.abs(i)<2)put(i,1,j*sign,i?B.PLANKS:B.WORKBENCH);
        put(i,4,j*sign,i%2?B.BRICKS:B.PLANKS);
      }
    }else for(let i=-2;i<=2;i++) for(let j=6;j<=(site.field||11);j++) {
      put(i,0,j*sign,i===0 ? B.WATER : B.FARMLAND);
      if(i) put(i,1,j*sign,B.CROP_3);
    }
    for (const t of [-1,1]) {
      put(sign*4,1,t*2,B.LOG); put(sign*4,2,t*2,B.LOG);
      if(init) put(sign*4,3,t*2,B.LANTERN);
    }
  }
}
function toggle(w,door,players){
  // Never swing a door through another occupant.
  return w.toggleDoor(door.x,door.y,door.z,{intersectsBounds:box=>
    [...players,...w.residents,...w.zombies].some(p=>box.intersects(p.x-.32,p.y,p.z-.32,p.x+.32,p.y+1.9,p.z+.32))});
}

// Villages have level streets. Search only their immediate neighbourhood,
// and replan on a blocked step instead of scanning the map every tick.
function pathTo(w,v,goalX,goalZ){
  const y=Math.floor(v.y),start={x:Math.floor(v.x)+.5,z:Math.floor(v.z)+.5};
  const queue=[start],seen=new Set([w.key(Math.floor(v.x),y,Math.floor(v.z))]);
  for(let n=0;n<queue.length&&n<960;n++){
    const current=queue[n],{x,z}=current;
    if(x===goalX&&z===goalZ){
      const path=[];
      for(let node=current;node;node=node.parent)path.push({x:node.x,z:node.z});
      return path.reverse();
    }
    for(const [a,b] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]){
      if(Math.abs(a-v.centerX)>23||Math.abs(b-v.centerZ)>14)continue;
      const i=Math.floor(a),j=Math.floor(b),key=w.key(i,y,j);
      if(seen.has(key))continue;
      seen.add(key);
      const floor=w.get(i,y-1,j);
      if(!BC.SOLID[floor]||floor===B.MAGMA)continue;
      if(w.get(i,y,j)!==B.DOOR&&!w.mobFits(a,v.y,b))continue;
      queue.push({x:a,z:b,parent:current});
    }
  }
  return [];
}
BC.Villages = {
  extent,
  generate(w) {
    const cx=w.width/2, cz=w.depth/2;
    const used = [...w.edits.keys()].map(k=>w.unkey(k));
    const rng=new BC.Rng(BC.mix(w.seed,7163));
    // Sample a ring around spawn, then scatter the other sites across the map.
    for(let n=0;n<12;n++){
      let best=null,score=Infinity;
      for(let t=0;t<48;t++){
        const angle=rng.nextInt(628)/100,d=60+rng.nextInt(42);
        const x=n?24+rng.nextInt(w.width-48):Math.round(cx+Math.sin(angle)*d);
        const z=n?24+rng.nextInt(w.depth-48):Math.round(cz+Math.cos(angle)*d);
        if(!w.inside(x-24,0,z-16)||!w.inside(x+24,0,z+16)||Math.hypot(x-cx,z-cz)<56||
           w.villages.some(s=>Math.hypot(x-s.x,z-s.z)<128)||
           used.some(([a,,b])=>Math.abs(a-x)<=24&&Math.abs(b-z)<=15)||
           w.portals.some(s=>Math.abs(s.x-x)<34&&Math.abs(s.z-z)<26)) continue;
        const y=BC.Terrain.height(w.seed,x,z);
        if(y>BC.HEIGHT-16||BC.Terrain.river(w.seed,x,z))continue;
        let slope=0;
        for(const i of [-16,0,16])for(const j of [-12,0,12])
          slope+=Math.abs(y-BC.Terrain.height(w.seed,x+i,z+j))+(BC.Terrain.river(w.seed,x+i,z+j)?8:0);
        if(slope<score){score=slope;best={x,y,z};}
      }
      if(!best)continue;
      const site={...best,plots:plan(BC.mix(w.seed,best.x,best.z)),redRoof:!!rng.nextInt(2),field:9+rng.nextInt(4),stall:BC.mix(w.seed,best.z,best.x)%3-1};
      w.villages.push(site);
      build(w, site, (a,b,c,block)=>{
        if ([B.DOOR,B.DOOR_TOP,B.CHEST,B.LANTERN,B.TORCH].includes(block))
          w.putEdit(w.key(a,b,c),a,c,block);
      },true);
    }
  },
  residents(sites) {
    return sites.flatMap(({x,y,z,plots})=>{
      const available=[...(plots||houses)];
      const primary=['house','forge','library'].map(kind=>available.splice(available.findIndex(p=>p[3]===kind),1)[0]);
      // Keep the first three ids stable across save versions.
      return primary.concat(plots?available:[]).map(([i,j,f,kind],index)=>{
        const job=index<3?index:kind==='tower'?3:4;
        const homeX=x+i+.5,homeZ=z+j+.5;
        return {id:'resident-'+x+'-'+z+'-'+index,x:homeX,y:y+1,z:homeZ+f*4,homeX,homeZ,
          centerX:x+.5,centerZ:z+.5,job,health:20,heading:f>0?0:Math.PI,wait:index+1,stride:0};
      });
    });
  },
  hurt(w,v,damage,source){
    if(!v)return false;
    v.health-=damage; w.flashHurt(v.id);
    v.fear=4; v.threat={x:source.x,z:source.z};v.wait=0;
    if(v.health<=0)w.residents.splice(w.residents.indexOf(v),1);
    return true;
  },
  update(w,player,dt) {
    dt=Math.min(.1,dt);
    const players=Array.isArray(player)?player:[player];
    for(const v of w.residents){
      const closest=players.reduce((a,b)=>BC.vec.dist2(a,v)<BC.vec.dist2(b,v)?a:b);
      const distance=Math.hypot(closest.x-v.x,closest.z-v.z);
      if(distance>56)continue;
      v.walking=false;
      if(w.mobFits(v.x,v.y-.05,v.z)){
        v.vy=Math.max(-9,(v.vy||0)-24*dt);
        const next=v.y+v.vy*dt;
        v.y=w.mobFits(v.x,next,v.z)?next:Math.floor(v.y);
        continue;
      }
      v.vy=0;
      const zombie=w.zombies.find(m=>BC.vec.dist2(m,v)<64);
      if(zombie){v.threat={x:zombie.x,z:zombie.z};v.fear=2;}
      v.fear=Math.max(0,(v.fear||0)-dt);
      const night=w.night();
      if(v.night!==night){v.path=null;v.night=night;if(night)v.wait=0;}
      if(v.opened){
        const {x,y,z}=v.opened;
        if(Math.hypot(v.x-x-.5,v.z-z-.5)>1.1){
          const door=w.doorAt(x,y,z);
          if(!door?.open||toggle(w,door,players))v.opened=null;
        }
      }
      let step=dt*1.8;
      if(v.fear){
        v.heading=Math.atan2(v.x-v.threat.x,v.z-v.threat.z);
        v.path=null;step=dt*3.8;
      }else if(!night&&distance<4){
        v.heading=Math.atan2(closest.x-v.x,closest.z-v.z);continue;
      }else{
        if((v.wait-=dt)>0)continue;
        if(!v.path?.length){
          if(night&&Math.hypot(v.x-v.homeX,v.z-v.homeZ)<.3)continue;
          const side=Math.sign(v.homeX-v.centerX);
          const x=night?v.homeX:v.centerX+side*(3+Math.floor(Math.random()*9));
          const z=night?v.homeZ:v.centerZ+Math.floor(Math.random()*3)-1;
          v.path=pathTo(w,v,x,z);
          if(!v.path.length){v.wait=2;continue;}
        }
        const target=v.path[0],dx=target.x-v.x,dz=target.z-v.z;
        const door=w.doorAt(Math.floor(target.x),Math.floor(v.y),Math.floor(target.z));
        if(door&&!door.open){
          if(!toggle(w,door,players))continue;
          v.opened={x:door.x,y:door.y,z:door.z};
        }
        step=Math.min(step,Math.hypot(dx,dz));
        v.heading=Math.atan2(dx,dz);
      }
      for(const turn of v.fear?[0,1.1,-1.1]:[0]){
        const x=v.x+Math.sin(v.heading+turn)*step,z=v.z+Math.cos(v.heading+turn)*step;
        if(w.mobFits(x,v.y,z)&&!w.mobFits(x,v.y-.08,z)){
          v.x=x;v.z=z;v.walking=true;v.stride+=step*6;break;
        }
      }
      if(!v.walking){v.path=null;v.wait=1;}
      else if(v.path?.length&&Math.hypot(v.path[0].x-v.x,v.path[0].z-v.z)<.01){
        v.path.shift();
        if(!v.path.length)v.wait=2+Math.random()*4;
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
      const [rx,rz]=extent(site);
      if(x+rx<ox || z+rz<oz || x-rx>=ox+BC.REGION || z-rz>=oz+BC.REGION) continue;
      for(let i=-rx;i<=rx;i++) for(let j=-rz;j<=rz;j++) {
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
  target(w,eye,dir,reach=BC.Player.REACH) {
    let found=null, limit=Math.min(reach,w.blockDistance(eye,dir,reach));
    for(const v of w.residents) {
      if(Math.hypot(v.x-eye.x,v.z-eye.z)>BC.Player.REACH+1) continue;
      const hit=new BC.Bounds(v.x-.37,v.y,v.z-.37,v.x+.37,v.y+1.92,v.z+.37).ray(eye,dir,limit);
      if(hit && hit.distance<=limit) { limit=hit.distance; found=v; }
    }
    return found;
  }
};
})();
