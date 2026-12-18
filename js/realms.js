/* Realm coordinates are in WEB blocks. Keep HELL_FOREST as the on-disk id. */
(() => {
'use strict';
const {B,noise,WIDTH,DEPTH,REGION} = BC;
const X=WIDTH/2, Z=DEPTH/2, Y=64, tau=Math.PI*2;
const pillars=Array.from({length:10},(_,i)=>({
  x:X+Math.round(24*Math.cos(i*tau/10)),z:Z+Math.round(24*Math.sin(i*tau/10)),
  y:Y+10+(i*7)%17,r:2+i%2
}));
const islands=[{x:X,z:Z,r:46,y:Y}];
for(let i=-3;i<=3;i++) for(let j=-2;j<=2;j++) {
  if(i||j) islands.push({x:X+i*128,z:Z+j*128,r:26+(i*i+j*j)%9,y:Y+(i+2*j)%6});
}
const city=islands.find(s=>s.x===X+128 && s.z===Z);
const gate={x:X,z:Z-34,y:Y};
function local(r,x,z,d) {
  return x+d>=r.ox && x-d<r.ox+REGION && z+d>=r.oz && z-d<r.oz+REGION;
}
function endHeight(seed,x,z) {
  const i=Math.round((x-X)/128), j=Math.round((z-Z)/128);
  const a=islands.find(s=>s.x===X+i*128 && s.z===Z+j*128);
  if (!a) return -1;
  const d=Math.hypot(x-a.x,z-a.z);
  if (d<a.r-8) return a.y;
  if (d>a.r+7 || d>a.r+noise(seed,x/9,z/9)*7) return -1;
  return a.y-Math.max(0,Math.floor((d-a.r+8)*.46));
}
function endTerrain(r,seed) {
  const put=(x,y,z,b)=>r.set(x-r.ox,y,z-r.oz,b);
  r.ground.fill(-1);
  for(const a of islands) {
    if(!local(r,a.x,a.z,a.r+8)) continue;
    for(let i=0;i<REGION;i++) for(let j=0;j<REGION;j++){
      const x=r.ox+i,z=r.oz+j, d=Math.hypot(x-a.x,z-a.z);
      if(d>a.r+7) continue;
      const h=endHeight(seed,x,z);
      if(h<0) continue;
      r.ground[i*REGION+j]=h;
      const depth=Math.max(2,Math.floor((a.r-d)*.48+6+noise(seed+1,x/6,z/6)*5));
      for(let y=h-depth;y<=h;y++)r.set(i,y,j,B.END_STONE);
      if(a!==islands[0] && d>14 && (x*131+z*193+seed)%71===0) {
        for(let l=1;l<5;l++)put(x,h+l,z,B.PURPUR);
        put(x+1,h+3,z,B.PURPUR);put(x+1,h+4,z,B.GLOWSTONE);
      }
    }
    if(a===islands[0]) continue;
    // Outer city with a spiral staircase, two balconies and a sky bridge.
    const build=(i,y,j,b)=>put(a.x+i,a.y+y,a.z+j,b);
    for(let y=1;y<=17;y++) {
      for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++) {
        const edge=Math.max(Math.abs(i),Math.abs(j));
        if(edge===3 && (Math.abs(i)===3 && Math.abs(j)===3 || y%5===0 || y===17))
          build(i,y,j,y===17?B.GLOWSTONE:B.PURPUR);
        if(y===16)build(i,y,j,B.END_STONE);
      }
      const t=y-1;
      const i=t<4?t-2:t<8?2:t<12?10-t:-2, j=t<4?-2:t<8?t-6:t<12?2:14-t;
      if(y<16)build(i,y,j,B.PURPUR);
      if(y===16)build(i,y,j,B.AIR);
      if(y===8||y===16)for(let k=-4;k<=4;k++)for(const n of [-4,4]){
        build(k,y,n,B.PURPUR);build(n,y,k,B.PURPUR);
      }
    }
    for(let i=4;i<=13;i++)for(let j=-1;j<=1;j++)build(i,16,j,B.PURPUR);
    for(let i=11;i<=16;i++)for(let j=-3;j<=3;j++)build(i,16,j,B.END_STONE);
    for(let y=1;y<=16;y++)build(14,y,0,B.PURPUR);
  }
  if(!local(r,X,Z,48))return;
  for(const p of pillars) for(let i=-p.r;i<=p.r;i++)for(let j=-p.r;j<=p.r;j++){
    if(i*i+j*j>p.r*p.r+.5)continue;
    for(let h=Y;h<=p.y;h++)put(p.x+i,h,p.z+j,B.OBSIDIAN);
    if(!i&&!j)put(p.x,p.y,p.z,B.BEDROCK);
  }
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    put(X+i,Y,Z+36+j,B.OBSIDIAN);
    put(X+i,Y,Z+j,B.BEDROCK);
    if(Math.max(Math.abs(i),Math.abs(j))===2 && i && j)put(X+i,Y+1,Z+j,B.BEDROCK);
  }
  for(let y=1;y<=3;y++)put(X,Y+y,Z,B.BEDROCK);
  for(const p of [gate,{...city,z:city.z+10}])for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
    put(p.x+i,p.y,p.z+j,B.OBSIDIAN);
}

function netherBiome(seed,x,z){
  const u=noise(seed^912,x/54,z/54),v=noise(seed^738,x/54,z/54);
  return Math.abs(u)+Math.abs(v)<.43 ? 0 : u>0 ? (v>0?1:2) : (v>0?3:4);
}
function nether(r,seed) {
  const random=new BC.Rng(BC.mix(seed,r.ox,r.oz));
  for(let i=0;i<REGION;i++)for(let j=0;j<REGION;j++){
    const x=r.ox+i,z=r.oz+j, h=BC.HellTerrain.height(seed,x,z), type=netherBiome(seed,x,z);
    r.ground[i*REGION+j]=h;
    const roof=78+Math.round(noise(seed+9,x/25,z/25)*16+noise(seed,x/9,z/9)*6);
    const rock=type===4?B.HELL_BASALT:B.HELL_STONE;
    const cap=[rock,B.HELL_SOIL,B.WARPED_LEAVES,B.SOUL_SAND,B.HELL_BASALT][type];
    const set=(y,b)=>r.set(i,y,j,b);
    set(0,B.BEDROCK);
    for(let y=1;y<h;y++){
      // One roll per cell keeps trees and pillars in existing worlds stable.
      const roll=random.nextInt(98);
      if(rock===B.HELL_BASALT)set(y,y<h-2&&((y>>2)+type)%3===0?B.BLACKSTONE:rock);
      else set(y,roll===0?B.QUARTZ_ORE:roll===1?B.NETHER_GOLD_ORE:rock);
    }
    set(h,cap);
    for(let y=h+1;y<=BC.LAVA_LEVEL;y++)set(y,B.HELL_LAVA);
    for(let y=roof;y<127;y++)set(y,rock);
    set(127,B.BEDROCK);
    if(random.nextInt(90)===0)for(let y=1;y<=3;y++)set(roof-y,B.GLOWSTONE);
    if(noise(seed+71,x/13,z/13)>.72)for(let y=h+1;y<roof;y++)set(y,B.HELL_BASALT);
    else if(random.nextInt(620)===0)for(let y=h+1;y<roof;y++)set(y,B.HELL_LAVA);
    else if(type===4){
      const size=random.nextInt(7);
      if(size<2)set(h,B.MAGMA);
      else if(size>4)for(let y=h+1;y<h+size;y++)set(y,rock);
    }
  }
  for(let i=4;i<REGION-4;i+=8)for(let j=4;j<REGION-4;j+=8){
    const x=i+random.nextInt(4),z=j+random.nextInt(4),type=netherBiome(seed,x+r.ox,z+r.oz);
    const h=r.groundHeight(x,z), top=h+5+random.nextInt(6);
    if(type!==1 && type!==2 || h<=BC.LAVA_LEVEL || x>=REGION-3 || z>=REGION-3)continue;
    for(let y=h+1;y<=top;y++)r.set(x,y,z,type===1?B.HELL_LOG:B.WARPED_LOG);
    for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)for(let y=-2;y<=1;y++){
      if(a*a+b*b>10||!a&&!b&&y<=0)continue;
      r.set(x+a,top+y,z+b,random.nextInt(25)===0?B.GLOWSTONE:type===1?B.HELL_LEAVES:B.WARPED_LEAVES);
    }
  }
  // Roads share a landing but have separate footprints and elevations.
  const s=BC.Portal.sites(seed,WIDTH,DEPTH)[0],floor=BC.Portal.floor(s,seed,'HELL_FOREST');
  if(!local(r,s.x,s.z,65))return;
  const brick=B.NETHER_BRICK,black=B.BLACKSTONE,trim=B.POLISHED_BLACKSTONE;
  function put(x,h,z,b){
    r.set(s.x+x-r.ox,floor+h,s.z+z-r.oz,b);
  }
  function column(x,z,lo,hi,b){
    for(let h=lo;h<=hi;h++)put(x,h,z,b);
  }
  // Carve only this region's part of the lava basin. Leave the roof intact.
  for(let i=0;i<REGION;i++)for(let j=0;j<REGION;j++){
    const x=r.ox+i-s.x,z=r.oz+j-s.z;
    if(!((z>=6&&z<=62&&x>=-38&&x<=21)||(x>=6&&x<=56&&Math.abs(z)<=19)))continue;
    for(let y=BC.LAVA_LEVEL-3;y<=floor+21;y++)r.set(i,y,j,y<=BC.LAVA_LEVEL?B.HELL_LAVA:B.AIR);
    r.ground[i*REGION+j]=BC.LAVA_LEVEL;
  }
  function bridge(x,z,dx,dz,length,wall,covered){
    for(let t=0;t<=length;t++)for(let u=-2;u<=2;u++){
      const i=x+t*dx+u*dz,j=z+t*dz+u*dx,edge=Math.abs(u)===2;
      const pier=t%8;
      column(i,j,pier===0||pier===1?-20:pier===2||pier===7?-2:-1,edge?1:0,wall);
      if(covered)put(i,5,j,wall);
      if(edge && t%4===0){
        column(i,j,2,covered?4:2,wall);
        put(i,3,j,t%8===0?B.GLOWSTONE:wall);
      }
    }
  }
  for(let i=-5;i<=5;i++)for(let j=-4;j<=6;j++){
    column(i,j,1,16,B.AIR);
    column(i,j,-3,0,B.HELL_BASALT);
  }
  bridge(0,6,0,1,50,brick,false);
  bridge(-32,30,1,0,47,brick,true);
  bridge(-25,30,0,1,24,brick,false);
  bridge(-25,53,1,0,25,brick,true);
  // Crossings open into vaulted halls. The side towers have stairs to the roof.
  function tower(cx,cz,radius,height,stairs){
    for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++){
      const x=cx+i,z=cz+j,a=Math.abs(i),b=Math.abs(j);
      const edge=Math.max(a,b)===radius,pillar=Math.min(a,b)>=radius-1;
      column(x,z,pillar?-20:-2,0,brick);
      column(x,z,1,height+2,B.AIR);
      if(edge){
        for(let h=1;h<=height;h++){
          if(Math.min(a,b)<=1&&h<=4)continue;
          if(!pillar&&h>=3&&h<height-1&&((i+j)&1))continue;
          put(x,h,z,brick);
        }
        put(x,height+1,z,brick);
        if((i+j)%2===0)put(x,height+2,z,brick);
      }
      if(pillar){
        column(x,z,1,height+1,brick);
        if(a===radius-1&&b===radius-1)put(x,4,z,B.GLOWSTONE);
      }
      if(!stairs||i!==radius-2||j<radius-4)put(x,height,z,brick);
      if(!edge&&(i===0||j===0)&&Math.abs(i+j)===3)put(x,height-1,z,B.GLOWSTONE);
    }
    if(stairs)for(let h=1;h<=height;h++){
      const z=cz+radius-1-height+h;
      column(cx+radius-2,z,1,h,brick);
      column(cx+radius-2,z,h+1,h+3,B.AIR);
    }
  }
  tower(0,30,8,9,false);
  tower(-25,30,7,10,true);
  tower(-25,53,6,8,true);
  tower(0,53,6,7,false);
  tower(15,30,5,6,true);
  for(const sign of [-1,1]){
    for(let z=25;z<=35;z+=5){
      column(sign*5,z,1,8,brick);
      put(sign*5,4,z,B.GLOWSTONE);
    }
    for(let z=51;z<=55;z++)for(let x=2;x<=4;x++)put(sign*x,0,z,B.SOUL_SAND);
  }
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
    put(i,1,30+j,i||j?brick:B.HELL_LAVA);
  // Bastion. A broken outer wall overlooks the sunken lava court and gold vault.
  bridge(5,0,1,0,46,B.BLACKSTONE_BRICKS,false);
  for(let x=21;x<=51;x++)for(let z=-15;z<=15;z++){
    const a=Math.abs(z),outer=x===21||x===51||a===15;
    const corner=(x<=27||x>=45)&&a>=9;
    const edge=outer||corner&&(x===27||x===45||a===9);
    const vault=Math.abs(x-35)<=5&&a<=5,road=a<=2||Math.abs(x-35)<=2;
    if(edge||a>=11||corner||x<=25||x>=47||vault||road){
      column(x,z,edge?-20:-2,0,black);
      column(x,z,1,4,B.AIR);
    }
    if(edge){
      const broken=BC.mix(seed,x,z)%3;
      const top=(corner?(z>0?16:12):9)-broken-(x>37&&z<0?5:0);
      for(let h=1;h<=top;h++){
        if((a<=2||Math.abs(x-35)<=2||a===12||x===24||x===48)&&h<=4)continue;
        if(h===6&&x%3&&z%3)continue;
        const wear=BC.mix(seed,x,h,z)%37;
        const masonry=wear===0?B.GILDED_BLACKSTONE:wear<7?B.CRACKED_BLACKSTONE_BRICKS:B.BLACKSTONE_BRICKS;
        put(x,h,z,h===5||h===top?trim:h<3?black:masonry);
      }
    }
    if(a>=12||x<=24||x>=48)put(x,5,z,trim);
    if(vault&&a===4&&Math.abs(x-35)===4){
      column(x,z,1,10,B.BLACKSTONE_BRICKS);
      put(x,1,z,trim);put(x,4,z,B.GILDED_BLACKSTONE);put(x,8,z,B.CHISELED_BLACKSTONE);
      put(x,9,z,B.GLOWSTONE);
    }
    if(vault)put(x,11,z,a===5||Math.abs(x-35)===5?trim:black);
    if(a<=2&&x>=36&&x<=39){
      column(x,z,1,40-x,B.GILDED_BLACKSTONE);
      if(a<=1&&x<39)put(x,40-x,z,B.GOLD_BLOCK);
    }
  }
  for(const sign of [-1,1]){
    for(let h=1;h<=5;h++)for(let x=32;x<=34;x++)column(x,sign*(6+h),0,h,black);
    for(let z=3;z<=6;z++)column(20,sign*z,0,10,trim);
    column(19,sign*4,2,6,B.GILDED_BLACKSTONE);
    put(19,6,sign*4,B.CHISELED_BLACKSTONE);
    put(20,8,sign*4,B.GLOWSTONE);
    column(26,sign*7,-8,7,B.HELL_LAVA);
    for(let z=3;z<=14;z+=4)put(24,5,sign*z,B.GLOWSTONE);
  }
  for(let z=-3;z<=3;z++)column(20,z,5,7,black);
  for(const z of [-2,2])put(20,6,z,B.GOLD_BLOCK);
}

function underground(w,r,x,y,z){
  const put=(i,h,j,b)=>r.set(x+i-r.ox,y+h,z+j-r.oz,b);
  const stone=(i,h,j)=>(i*31+h*17+j*7)%7?B.COBBLE:B.DEEPSTONE;
  function room(x1,z1,x2,z2,height){
    for(let i=x1;i<=x2;i++)for(let j=z1;j<=z2;j++){
      const wall=i===x1||i===x2||j===z1||j===z2;
      for(let h=0;h<=height;h++)
        put(i,h,j,wall||!h||h===height?stone(i,h,j):B.AIR);
      if(!wall&&i%5===0&&j%5===0)put(i,height,j,B.GLOWSTONE);
    }
  }
  room(-7,-7,7,7,6);
  room(-4,10,4,18,5);
  room(10,7,22,21,6);
  room(-14,9,-8,19,5);
  room(-2,6,2,11,4);
  room(-9,12,11,16,4);
  for(let j=6;j<=18;j++)for(let i=-1;i<=1;i++)for(let h=1;h<=3;h++)put(i,h,j,B.AIR);
  for(let i=-9;i<=11;i++)for(let j=13;j<=15;j++)for(let h=1;h<=3;h++)put(i,h,j,B.AIR);
  for(const a of [-5,5])for(const b of [-5,5])for(let h=1;h<=5;h++)put(a,h,b,h===3?B.GLOWSTONE:B.DEEPSTONE);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    const edge=Math.max(Math.abs(i),Math.abs(j));
    if(edge===2&&Math.abs(i)+Math.abs(j)<4)put(i,1,j,i*j?B.FILLED_FRAME:B.END_FRAME);
    if(edge<=1){put(i,0,j,B.OBSIDIAN);put(i,-1,j,B.OBSIDIAN);}
  }
  for(const a of [12,15,18,21])for(let j=8;j<=20;j++)if(Math.abs(j-14)>1)
    for(let h=1;h<=4;h++)put(a,h,j,h===4?B.PLANKS:B.BOOKSHELF);
  for(const j of [12,16])for(let i=-13;i<=-9;i++)if(i!==-11)
    for(let h=1;h<=4;h++)put(i,h,j,i%2?B.COBBLE:B.GLASS);
  for(const j of [8,14,18])put(0,4,j,B.GLOWSTONE);
  // A three-wide stairwell climbs out behind the crossing.
  const rise=entrance(w).rise;
  for(let k=0;k<=rise+2;k++){
    const j=18+k,h=Math.min(k,rise);
    for(let i=-2;i<=2;i++){
      const wall=Math.abs(i)===2;
      for(let l=-1;l<=5;l++)put(i,h+l,j,l<=0||wall||l===5?stone(i,h+l,j):B.AIR);
      if(!i&&k%4===0)put(i,h+5,j,B.GLOWSTONE);
    }
  }
  for(let j=21+rise;j<=23+rise;j++)for(let i=-1;i<=1;i++){
    const terrain=BC.Terrain.height(w.seed,x+i,z+j);
    for(let k=terrain-y;k<rise;k++)put(i,k,j,B.COBBLE);
    put(i,rise,j,B.GRAVEL);
    for(let h=1;h<=Math.max(7,terrain-y-rise+4);h++)put(i,rise+h,j,B.AIR);
  }
}
function entrance(w){
  const a=hall(w);
  if(w.legacyHall)return {...a,rise:0};
  let rise=1;
  while(rise<40&&a.y+rise<Math.max(BC.WATER_LEVEL+1,BC.Terrain.height(w.seed,a.x,a.z+21+rise)))rise++;
  return {x:a.x,y:a.y+rise,z:a.z+21+rise,rise};
}
function hall(w){
  const s=w.portals[0],x=s.x+20,z=s.z+(w.hallOffset||0);
  const surface=BC.Terrain.height(w.seed,x,z);
  return {x,z,y:w.legacyHall?surface:w.hallY??Math.max(2,surface-12)};
}
// Older worlds may already have a building at the stronghold site.
function chooseHall(w) {
  if(!w.hasHall)return;
  const s=w.portals[0],occupied=[...w.edits.keys()].map(k=>w.unkey(k));
  let best=Infinity,chosen;
  // Sample the whole complex so the library and crossing stay below ground too.
  for(const offset of [0,24,-24,48,-48,72,-72,12,-12,36,-36,60,-60]){
    const x=s.x+20,z=s.z+offset;
    let low=BC.Terrain.height(w.seed,x,z);
    for(let i=-12;i<=22;i+=4)for(let j=-6;j<=22;j+=4)
      low=Math.min(low,BC.Terrain.height(w.seed,x+i,z+j));
    w.hallY=Math.max(2,low-9);
    w.hallOffset=offset;
    const end=entrance(w);
    const overlap=w.villages.some(v=>Math.abs(v.x-x)<=46&&v.z>=z-23&&v.z<=end.z+19)||
      occupied.some(([a,,b])=>a>=x-15&&a<=x+23&&b>=z-8&&b<=end.z+4);
    const cliff=Math.abs(end.y-BC.Terrain.height(w.seed,x,end.z+3));
    const score=(overlap?1000:0)+Math.max(0,10-low)*20+Math.max(0,end.rise-24)*10+
      (BC.Terrain.river(w.seed,x,end.z)?50:0)+cliff*4+Math.abs(offset)*.12;
    if(score<best){best=score;chosen={hallOffset:offset,hallY:w.hallY};}
  }
  Object.assign(w,chosen);
  w.regions.clear();w.lastRegionKey=-1;
}
function frames(w) {
  const {x,y,z}=hall(w),result=[];
  for(const a of [-2,2])for(let i=-1;i<=1;i++)
    result.push([x+a,y+1,z+i],[x+i,y+1,z+a]);
  return result;
}
function stronghold(w,r){
  if(!w.portals.length || !w.hasHall)return;
  const {x,y,z}=hall(w);
  if(!w.legacyHall){
    if(local(r,x,z+27,37))underground(w,r,x,y,z);
    return;
  }
  if(!local(r,x,z,17))return;
  for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){
    const put=(h,b)=>r.set(x+i-r.ox,y+h,z+j-r.oz,b);
    const edge=Math.max(Math.abs(i),Math.abs(j));
    for(let h=-4;h<=10;h++)put(h,h<=0?B.COBBLE:B.AIR);
    if(edge===6 && Math.min(Math.abs(i),Math.abs(j))>=2)
      for(let h=1;h<=5;h++)put(h,h===3&& (i+j)%2?B.GLASS:B.BRICKS);
    if(edge===5 && Math.abs(i)===5 && Math.abs(j)===5)
      for(let h=1;h<=8;h++)put(h,h===8?B.GLOWSTONE:B.OBSIDIAN);
    if(edge===6)put(6,B.COBBLE);
    if(edge===7 && Math.abs(j)===7 && Math.abs(i)<=3)put(0,B.OBSIDIAN);
    if(edge===2 && Math.abs(i)+Math.abs(j)<4)put(1,i*j?B.FILLED_FRAME:B.END_FRAME);
    if(edge<=1)put(0,B.OBSIDIAN);
  }
  // Walkway back to the paired Nether portal.
  const delta=BC.Portal.floor(w.portals[0],w.seed,'SURFACE')-y;
  if(!w.hallOffset && Math.abs(delta)<=8)for(let k=8;k<=16;k++)for(let j=-1;j<=1;j++){
    const h=y+Math.round(delta*(k-8)/8);
    for(let a=0;a<=5;a++)r.set(x-k-r.ox,h+a,z+j-r.oz,a?B.AIR:B.COBBLE);
  }
}
function throwItem(w,player,inv,slot,origin,dir,onPearl){
  const item=inv.hotbarItemAt(slot),eye=item==='ENDER_EYE';
  if(!eye&&item!=='ENDER_PEARL')return '';
  if(eye){
    if(!w.hasHall)return 'Здесь око не чувствует крепость';
    const hit=w.raycast(origin,dir,BC.Player.REACH);
    if(hit&&w.get(hit.x,hit.y,hit.z)===B.END_FRAME)return useFrame(w,hit,inv,slot,player.creative);
  }
  if(w.throws.length>=32||w.throws.some(p=>p.player===player&&p.age<.45))return '';
  if(!player.creative&&!inv.consumeAt(slot,item))return '';
  const p={...origin,item,player,onPearl,age:0,velocity:BC.vec.norm(dir)};
  if(eye){
    const a=hall(w),dx=a.x+.5-p.x,dz=a.z+.5-p.z,d=Math.hypot(dx,dz);
    const scale=d<8?0:Math.min(1,48/d);
    p.start={...origin};p.goal={x:p.x+dx*scale,z:p.z+dz*scale};
    p.survives=Math.random()<.8;
    p.velocity.y=0;
  }else{
    for(const k of ['x','y','z'])p.velocity[k]*=20;
  }
  w.throws.push(p);BC.sound?.('bow',.4);
  return '';
}
function landPearl(w,p,hit){
  const x=hit.x+hit.nx,z=hit.z+hit.nz;
  for(const off of [0,-1,1,-2,-3,2]){
    const y=hit.y+hit.ny+off;
    if(!w.inside(x,y+1,z)||y<=0||!BC.SOLID[w.get(x,y-1,z)]||w.get(x,y-1,z)===B.MAGMA||
       w.get(x,y,z)!==B.AIR||w.get(x,y+1,z)!==B.AIR)continue;
    const pos={x:x+.5,y:y+.01,z:z+.5};
    if(p.onPearl)p.onPearl(pos);
    else if(!p.player.dead()){
      Object.assign(p.player.position,pos);p.player.velocityY=0;
      if(!p.player.creative)p.player.damage(5);
    }
    return;
  }
}
function tickThrows(w,dt){
  if(!w.throws.length)return;
  w.throws=w.throws.filter(p=>{
    p.age+=dt;
    if(p.goal){
      if(p.age<2){
        const t=p.age/2;
        for(const k of ['x','z'])p[k]=p.start[k]+(p.goal[k]-p.start[k])*t*(2-t);
        p.y=p.start.y+6*Math.sin(t*Math.PI*.9);
        return true;
      }
      p.velocity.y-=14*dt;
      const hit=w.raycast(p,{x:0,y:-1,z:0},.2-p.velocity.y*dt);
      if(!hit&&p.age<12&&p.y>0){p.y+=p.velocity.y*dt;return true;}
      if(!p.player.creative&&hit&&p.survives){
        let y=hit.y+1;
        while(y<BC.HEIGHT-1&&BC.SOLID[w.get(hit.x,y,hit.z)])y++;
        w.drop(p.item,1,hit.x,y,hit.z);
      }else if(!p.player.creative)BC.sound?.('hit',.4);
      return false;
    }
    const v=p.velocity;
    v.y-=20*dt;
    const hit=w.raycast(p,v,Math.hypot(v.x,v.y,v.z)*dt);
    if(hit){landPearl(w,p,hit);return false;}
    for(const k of ['x','y','z'])p[k]+=v[k]*dt;
    return p.age<12&&p.y>0&&p.x>=0&&p.z>=0&&p.x<w.width&&p.z<w.depth;
  });
}
function init(w){
  w.throws=[];
  w.links=[];
  w.hasHall=w.dimension==='SURFACE'&&w.portals.length>0;
  if(w.dimension==='END')w.boss={hp:160,clock:0,crystals:1023,cooldown:0};
}
function stock(w){
  const chest=(x,y,z,loot)=>{
    const key=w.key(x,y,z);
    if(w.edits.has(key))return;
    const slots=Array(27).fill(BC.EMPTY_SLOT);
    loot.forEach(([id,count],i)=>slots[i*4+1]=BC.makeSlot(id,count));
    w.putEdit(key,x,z,B.CHEST);
    w.chests.set(key,{slots,deathCache:false,opened:false});
  };
  if(w.dimension==='HELL_FOREST'){
    const s=w.portals[0],h=BC.Portal.floor(s,w.seed,w.dimension)+1;
    chest(s.x-25,h,s.z+53,[['BLAZE_ROD',1],['GOLD_INGOT',4]]);
    chest(s.x+33,h+5,s.z-13,[['ENDER_PEARL',2],['BREAD',4]]);
    chest(s.x,h,s.z+34,[['BLAZE_ROD',3],['BOW',1],['ARROW',48],['BREAD',5]]);
    chest(s.x+34,h,s.z,[['ENDER_PEARL',5],['GOLD_INGOT',8],['DIAMOND',2]]);
  }
  if(w.hasHall && w.hallOffset!==undefined && !w.legacyHall){
    const a=hall(w);
    chest(a.x+20,a.y+1,a.z+14,[['ENDER_EYE',1],['BOOKSHELF',3],['TORCH',8]]);
  }
  if(w.dimension==='END')for(const a of islands.slice(1))
    chest(a.x+2,a.y+17,a.z+1,[['DIAMOND',4],['DIAMOND_SWORD',1],['ENDER_PEARL',3],['GOLD_INGOT',8]]);
}
function useFrame(w,hit,inv,slot,creative){
  if(!w.hasHall || w.get(hit.x,hit.y,hit.z)!==B.END_FRAME)return null;
  if(!frames(w).some(([x,y,z])=>x===hit.x&&y===hit.y&&z===hit.z))return 'Это не портал крепости';
  if(!creative && !inv.consumeAt(slot,'ENDER_EYE'))return 'Вставьте око Энда в пустую рамку';
  w.write(hit.x,hit.y,hit.z,B.FILLED_FRAME);
  const missing=frames(w).filter(p=>w.get(...p)===B.END_FRAME).length;
  if(missing)return 'Осталось вставить очей — '+missing;
  const a=hall(w);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)w.write(a.x+i,a.y+1,a.z+j,B.END_PORTAL);
  return 'Портал в Энд открыт';
}
function endArrival(w) {
  const x=X,z=Z+36;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    w.set(x+i,Y,z+j,B.OBSIDIAN);
    for(let y=1;y<=3;y++)w.set(x+i,Y+y,z+j,B.AIR);
  }
  return {x:x+.5,y:Y+1.01,z:z+.5};
}
function touching(w,p){
  const x=Math.floor(p.x),z=Math.floor(p.z);
  if(w.get(x,Math.floor(p.y+.1),z)!==B.END_PORTAL)return null;
  if(w.dimension==='SURFACE')return {to:'END'};
  if(w.dimension!=='END'||w.boss.hp>0)return null;
  if(Math.abs(x-X)<2&&Math.abs(z-Z)<2)return {to:'SURFACE'};
  const a=x>X+64?gate:{...city,z:city.z+10};
  return {to:'END',local:{x:a.x+.5,y:a.y+1.01,z:a.z+2.5}};
}
// A built portal starts at the lower left of the frame. Natural pairs stay
// at their original coordinates for backwards compatibility.
function frameCells(a) {
  const rim=[],inside=[];
  for(let i=0;i<4;i++)for(let j=0;j<5;j++){
    const cell=[a.x+(a.side?0:i),a.y+j,a.z+(a.side?i:0)];
    if(!i||i===3||!j||j===4){
      if(i&&i!==3||j&&j!==4)rim.push(cell);
    }else inside.push(cell);
  }
  return {rim,inside};
}
function light(w,hit) {
  if(w.dimension==='END')return 'Здесь портал не зажжётся';
  for(const side of [false,true])for(let i=0;i<4;i++)for(let j=0;j<5;j++){
    const a={x:hit.x-(side?0:i),z:hit.z-(side?i:0),y:hit.y-j,side};
    const {rim,inside}=frameCells(a);
    if(!rim.every(p=>w.get(...p)===B.OBSIDIAN)||!inside.every(p=>w.get(...p)===B.AIR))continue;
    a.id=BC.uuid();
    w.links.push(a);
    for(const p of inside)w.write(...p,B.FOREST_PORTAL);
    return 'Портал зажжён';
  }
  return 'Нужна рама 4×5 из обсидиана';
}
function extinguish(w,x,y,z){
  w.links=w.links.filter(a=>{
    const {rim,inside}=frameCells(a);
    if(!rim.some(([i,j,k])=>x===i&&y===j&&z===k))return true;
    for(const p of inside)if(w.get(...p)===B.FOREST_PORTAL)w.write(...p,B.AIR);
    return false;
  });
}
function freeExit(w,a){
  for(const offset of [1,-1,2,-2])for(const i of [1,2]){
    const x=a.x+(a.side?offset:i),z=a.z+(a.side?i:offset);
    for(const y of [a.y+1,a.y,a.y+2]){
      if(BC.SOLID[w.get(x,y-1,z)] && w.get(x,y,z)===B.AIR && w.get(x,y+1,z)===B.AIR)
        return {x:x+.5,y:y+.01,z:z+.5};
    }
  }
  // A freestanding frame can have nothing but air beside it.
  for(const s of [-1,1]){
    const x=a.x+(a.side?s:1),z=a.z+(a.side?1:s);
    if(w.inside(x,a.y,z)&&[0,1,2].every(h=>w.get(x,a.y+h,z)===B.AIR)){
      w.set(x,a.y,z,B.OBSIDIAN);
      return {x:x+.5,y:a.y+1.01,z:z+.5};
    }
  }
  throw Error('Выход портала заблокирован');
}
function linkedExit(w,src){
  const pair=w.links.find(a=>a.id===src.id);
  if(pair)return freeExit(w,pair);
  const factor=w.dimension==='SURFACE'?8:1/8;
  const cx=BC.clamp(X+Math.round((src.x-X)*factor),5,WIDTH-6);
  const cz=BC.clamp(Z+Math.round((src.z-Z)*factor),5,DEPTH-6);
  // Search for headroom without excavating anyone's build.
  for(let d=0;d<=12;d+=3)for(const [dx,dz] of [[d,0],[-d,0],[0,d],[0,-d]]){
    const x=cx+dx,z=cz+dz;
    if(!w.inside(x-1,0,z-2)||!w.inside(x+4,0,z+2))continue;
    const floor=Math.max(w.groundHeight(x,z)+1,w.dimension==='SURFACE'?12:25);
    for(let y=floor;y<=Math.min(floor+18,BC.HEIGHT-6);y++){
      const a={x,y,z,side:false,id:src.id};
      const {rim,inside}=frameCells(a);
      const pad=[];
      for(let i=0;i<4;i++)for(let k=-1;k<=1;k++)pad.push([x+i,y,z+k]);
      if(![...rim,...inside,...pad,...pad.map(([i,h,k])=>[i,h+1,k]),...pad.map(([i,h,k])=>[i,h+2,k])]
        .every(p=>w.get(...p)===B.AIR))continue;
      for(const p of [...rim,...pad])w.write(...p,B.OBSIDIAN);
      for(const p of inside)w.write(...p,B.FOREST_PORTAL);
      w.links.push(a);
      return freeExit(w,a);
    }
  }
  throw Error('Нет места для парного портала');
}

function arrival(w,portal){
  if(portal.id)return linkedExit(w,portal);
  if(portal.local)return portal.local;
  if(w.dimension==='END')return endArrival(w);
  if(portal.to==='SURFACE'&&w.hasHall){
    const a=hall(w);
    return {x:a.x+.5,y:a.y+1.01,z:a.z+4.5};
  }
  return BC.Portal.safeExit(w,portal.x===undefined?w.portals[0]:portal);
}
function victory(w){
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++) {
    if(i||j)w.write(X+i,Y+1,Z+j,B.END_PORTAL);
    w.write(gate.x+i,Y+1,gate.z+j,B.END_PORTAL);
    w.write(city.x+i,city.y+1,city.z+10+j,B.END_PORTAL);
  }
  w.write(X,Y+4,Z,B.DRAGON_EGG);
  w.mods.notice='Дракон повержен! В центре — домой, на севере — город Энда';
}
function warp(w,p,key) {
  let a;
  if(key==='stronghold'&&w.hasHall){a=hall(w);a.z+=4;}
  if(w.dimension==='HELL_FOREST'&&['fortress','bastion'].includes(key)){
    const s=w.portals[0]; a={x:s.x+(key==='bastion'?23:0),y:BC.Portal.floor(s,w.seed,w.dimension),z:s.z+(key==='fortress'?23:0)};
  }
  if(w.dimension==='END'&&key==='city')a={...city,z:city.z+8};
  if(!a)return null;
  Object.assign(p,{x:a.x+.5,y:a.y+1.01,z:a.z+.5});
  return 'Телепортировано';
}

// Flight is evaluated from the saved encounter clock, also on network clients.
function dragon(w){
  const b=w.boss,t=b.clock,phase=t%26,angle=t*.44-.69;
  const radius=19*BC.clamp(Math.max((12-phase)/4,(phase-21)/5),0,1);
  const dive=phase>4&&phase<8?Math.sin((phase-4)*Math.PI/4):0;
  return {x:X+.5+Math.sin(angle)*radius,z:Z+.5+Math.cos(angle)*radius,
    y:Y+4.4+radius*(.68+.12*Math.sin(2*t)-.72*dive),yaw:angle+Math.PI/2};
}
function crystal(p){return {x:p.x+.5,z:p.z+.5,y:p.y+2.4};}
function tether(w,d){
  let nearest=null,best=24;
  pillars.forEach((p,i)=>{
    if(!(w.boss.crystals&(1<<i)))return;
    const c=crystal(p),dist=Math.sqrt(BC.vec.dist2(c,d));
    if(dist<best){nearest=i;best=dist;}
  });
  return nearest;
}
function tickEnd(w,dt,players){
  const b=w.boss;
  if(!b.hp||!players.some(p=>Math.hypot(p.position.x-X,p.position.z-Z)<58))return;
  b.clock+=dt;b.cooldown=Math.max(0,b.cooldown-dt);
  const d=dragon(w);
  if(tether(w,d)!==null)b.hp=Math.min(160,b.hp+2*dt);
  for(const p of players){
    if(!b.cooldown&&Math.hypot(p.position.x-d.x,p.position.y+1-d.y,p.position.z-d.z)<4.2){
      p.damage(4);b.cooldown=1.6;
    }
  }
}
function strike(w,origin,dir,range,damage,player){
  if(!w.boss?.hp)return false;
  const b=w.boss,d=dragon(w);
  let nearest=range,hit=null;
  function check(p,r,id){
    const h=new BC.Bounds(p.x-r,p.y-r,p.z-r,p.x+r,p.y+r,p.z+r).ray(origin,dir,nearest);
    if(h&&h.distance<=nearest){nearest=h.distance;hit=id;}
  }
  check(d,2.1,-1);
  pillars.forEach((p,i)=>{if(b.crystals&(1<<i))check(crystal(p),1,i);});
  if(hit===null||w.raycast(origin,dir,nearest))return false;
  if(hit===-1){
    b.hp=Math.max(0,b.hp-damage);w.flashHurt('dragon');BC.sound?.('hit');
  }else{
    if(tether(w,d)===hit)b.hp=Math.max(0,b.hp-10);
    b.crystals&=~(1<<hit);
    const c=crystal(pillars[hit]);
    if(player && BC.vec.dist2(player.position,c)<25)player.damage(6);
    BC.sound?.('explode');
  }
  if(!b.hp)victory(w);
  return true;
}
const sentries={SKELETON:['COAL',20],BLAZE:['BLAZE_ROD',12],PIGLIN:['GOLD_INGOT',16],WALKER:['ENDER_PEARL',18]};
function guardPosts(w) {
  if(w.boss)return [[X+12,Y+1,Z+13],[X-16,Y+1,Z-7],[city.x+4,city.y+1,city.z+4]].map(([x,y,z])=>({x,y,z,kind:'WALKER'}));
  const s=w.portals[0],y=BC.Portal.floor(s,w.seed,w.dimension)+1;
  return [{x:s.x-15,y,z:s.z+30,kind:'SKELETON'},{x:s.x+3,y:y+1,z:s.z+26,kind:'BLAZE'},{x:s.x+29,y,z:s.z+1,kind:'PIGLIN'},
    {x:s.x+32,y,z:s.z-3,kind:'WALKER'}];
}
function guards(w,dt,players) {
  w.guardClock=(w.guardClock||0)-dt;
  if(w.guardClock<=0){
    w.guardClock=40;
    for(const a of guardPosts(w)){
      const near=players.some(p=>Math.hypot(p.position.x-a.x,p.position.z-a.z)<52);
      const id=a.kind+'-'+a.x+'-'+a.z;
      if(near&&!w.hellMobs.some(m=>m.id===id)&&!BC.SOLID[w.get(a.x,a.y,a.z)])
        w.hellMobs.push({...a,id,x:a.x+.5,z:a.z+.5,health:sentries[a.kind][1],heading:0,cooldown:1.2});
    }
  }
  for(const m of w.hellMobs){
    if(!sentries[m.kind])continue;
    const target=players.reduce((a,p)=>BC.vec.dist2(m,p.position)<BC.vec.dist2(m,a.position)?p:a);
    const p=target.position,dx=p.x-m.x,dz=p.z-m.z,d=Math.hypot(dx,dz);
    if(d>45)continue;
    m.heading=Math.atan2(dx,dz);m.cooldown=Math.max(0,m.cooldown-dt);
    const fire=m.kind==='BLAZE',tall=m.kind==='WALKER';
    function free(x,y,z) {
      const i=Math.floor(x),k=Math.floor(z);
      return w.inside(i,y+2,k)&&!BC.SOLID[w.get(i,y,k)]&&!BC.SOLID[w.get(i,y+1,k)]&&
        (!(tall||m.kind==='SKELETON')||!BC.SOLID[w.get(i,y+2,k)])&&BC.SOLID[w.get(i,y-1,k)];
    }
    if(!fire && d>1.3 && d<15 && !target.creative){
      const step=dt*(tall?2.45:1.95)/d;
      const x=m.x+dx*step,z=m.z+dz*step;
      for(const y of [m.y,m.y+1,m.y-1])if(free(x,y,z)){Object.assign(m,{x,y,z});break;}
    }
    if(!m.cooldown&&!target.creative&&d<(fire?16:1.85)&&Math.abs(m.y-p.y)<(fire?7:2)){
      const from={x:m.x,y:m.y+.8,z:m.z},delta={x:dx,y:p.y-m.y,z:dz};
      if(!w.raycast(from,delta,Math.hypot(dx,delta.y,dz))){
        if(fire)w.mods.launch(m.id,from,{...delta,y:delta.y+d*d/60},16,3);
        else target.damage(tall?4:3);
        m.cooldown=fire?2.7:1.5;
        if(tall){
          const x=p.x+Math.sin(w.gameClock)*4,z=p.z+Math.cos(w.gameClock)*4;
          if(free(x,m.y,z))Object.assign(m,{x,z});
        }
      }
    }
  }
}
BC.Realms={entrance,throwItem,tickThrows,chooseHall,light,extinguish,frameCells,guards,sentries,pillars,crystal,dragon,tether,init,stock,hall,stronghold,frames,nether,netherBiome,
  endTerrain,endHeight,arrival,endArrival,touching,warp,useFrame,tickEnd,strike};
})();
