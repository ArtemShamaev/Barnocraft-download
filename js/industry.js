/* Механика — optional, offline industrial simulation. Block identities remain
 * registered when disabled so an existing factory always round-trips. */
(() => {
'use strict';
const BC=globalThis.BC,{B,EMPTY_SLOT:empty,makeSlot:stack}=BC;
const setting='barnocraft-web.industry.v1';
let enabled=false;
try { enabled=localStorage.getItem(setting)==='1'; } catch {}
const directions=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const capacity={GENERATOR:80,WATER_WHEEL:24,BATTERY:400};
const duration={CRUSHER:12,ELECTRIC_FURNACE:8,METAL_PRESS:10,CONVEYOR:2,MINER:24};
const crushing={
  IRON:['IRON_DUST',2],GOLD:['GOLD_DUST',2],DEEP_IRON_ORE:['IRON_DUST',2],
  DEEP_GOLD_ORE:['GOLD_DUST',2],NETHER_GOLD_ORE:['GOLD_DUST',2],
  COBBLE:['GRAVEL',1],GRAVEL:['SAND',1],STONE:['COBBLE',1]
};
const pressing={COAL:['FUEL_CELL',2],IRON_INGOT:['IRON_PLATE',1],GOLD_INGOT:['GOLD_PLATE',1]};
const items=new Set([...BC.factoryBlocks.map(([id])=>id),'JETPACK','FUEL_CELL','GEAR','IRON_PLATE','GOLD_PLATE','IRON_DUST','GOLD_DUST']);
const machine=b=>b>=B.GENERATOR && b<=B.MINER;
const keyOf=(w,c)=>w.key(c.x,c.y,c.z);
const free=(slot,id)=>!slot.item?BC.MAX_STACK:slot.item===id?BC.MAX_STACK-slot.count:0;
const minus=(slot,n)=>stack(slot.item,slot.count-n);
function product(type,id){
  if(!id)return null;
  if(type==='CONVEYOR')return BC.item(id).stackLimit()===BC.MAX_STACK?[id,1]:null;
  if(type==='CRUSHER')return crushing[id];
  if(type==='METAL_PRESS')return pressing[id];
  if(type==='ELECTRIC_FURNACE'){
    const result=BC.World.smeltingResult(id);
    return result?[result,1]:null;
  }
  return null;
}
const filters=[
  ['Всё'],['Уголь','COAL'],['Железо','IRON','DEEP_IRON_ORE'],['Золото','GOLD','DEEP_GOLD_ORE','NETHER_GOLD_ORE'],
  ['Камни','DIAMOND','EMERALD'],['Пыль','IRON_DUST','GOLD_DUST'],['Слитки','IRON_INGOT','GOLD_INGOT'],['Капсулы','FUEL_CELL']
];
function accepts(m,id){
  if(m.type==='CONVEYOR'&&m.filter&&!filters[m.filter].includes(id))return false;
  return m.type==='GENERATOR'?id==='COAL':!!product(m.type,id);
}
function node(w,key,block){
  const [x,y,z]=w.unkey(key);
  return {x,y,z,key,type:BC.BLOCK_NAMES[block],input:empty,output:empty,cursor:0,filter:0,charge:0,burn:0,progress:0,active:false};
}

// Transfer one item at a time. Never consume a source slot until a destination fits.
const beltOffsets=[[0,-1],[1,0],[0,1],[-1,0]];
function offset(w,m){
  return beltOffsets[w.rotation(m.x,m.y,m.z)];
}
function pushItem(w,nodes,m,x,y,z){
  const id=m.output.item;
  if(!id||!w.inside(x,y,z))return;
  const key=w.key(x,y,z),target=nodes.get(key),chest=w.chests.get(key);
  if(target&&accepts(target,id)&&free(target.input,id)){
    if(target.type==='CONVEYOR'&&(target.input.item||target.output.item))return;
    target.input=stack(id,target.input.count+1);
  }else if(chest&&!chest.deathCache){
    let i=chest.slots.findIndex(s=>s.item===id&&s.count<BC.MAX_STACK);
    if(i<0)i=chest.slots.findIndex(s=>!s.item);
    if(i<0)return;
    chest.slots[i]=stack(id,chest.slots[i].count+1);
  }else return;
  m.output=minus(m.output,1);
}
function automate(w,nodes,m){
  const belt=m.type==='CONVEYOR';
  const [dx,dz]=belt?offset(w,m):[0,0],dy=belt?0:-1;
  pushItem(w,nodes,m,m.x+dx,m.y+dy,m.z+dz);
  if(belt&&(m.input.item||m.output.item))return;
  const x=m.x-dx,y=m.y-dy,z=m.z-dz;
  if(!w.inside(x,y,z))return;
  const key=w.key(x,y,z),source=nodes.get(key),chest=w.chests.get(key);
  // Only a belt's own arrow can discharge it, including on corners.
  if(belt&&source&&source.type!=='CONVEYOR'){
    pushItem(w,nodes,source,m.x,m.y,m.z);
  }else if(chest&&!chest.deathCache){
    const i=chest.slots.findIndex(s=>s.item&&free(m.input,s.item)&&accepts(m,s.item));
    if(i>=0){
      const s=chest.slots[i];
      m.input=stack(s.item,m.input.count+1);
      chest.slots[i]=minus(s,1);
    }
  }
}
function wet(w,m){
  for(const [dx,dy,dz] of directions){
    const x=m.x+dx,y=m.y+dy,z=m.z+dz;
    if(!w.inside(x,y,z))continue;
    const b=w.edits.get(w.key(x,y,z));
    if(b===B.WATER||b===undefined&&w.hasRegion(x,z)&&w.get(x,y,z)===B.WATER)return true;
  }
  return false;
}
// Scan in small batches. Only unmodified veins count, even after reloading.
const ores=new Set(['IRON_ORE','GOLD_ORE','COAL_ORE','DIAMOND_ORE','DEEP_IRON_ORE',
  'DEEP_GOLD_ORE','DEEP_COAL_ORE','DEEP_DIAMOND_ORE','DEEP_EMERALD_ORE','NETHER_GOLD_ORE'].map(id=>B[id]));
function scan(w,m){
  if(m.output.item||!w.hasRegion(m.x,m.z))return;
  for(let n=0;n<81&&m.cursor<81*(m.y-1);n++){
    const x=m.x+m.cursor%9-4,z=m.z+Math.floor(m.cursor/9)%9-4,y=m.y-1-Math.floor(m.cursor/81);
    if(w.inside(x,y,z)&&!w.edits.has(w.key(x,y,z))){
      const b=w.get(x,y,z);
      if(ores.has(b)){
        m.target={x,y,z,b};
        return [BC.blockItem(b),1];
      }
    }
    m.cursor++;m.progress=0;m.target=null;
  }
}
function runGrid(w,nodes,grid){
  let power=0;
  for(const m of grid.storage)power+=m.charge;
  const initial=power;
  for(const m of grid.devices){
    m.active=false;
    if(m.type==='WATER_WHEEL'){
      m.wet=wet(w,m);
      if(m.wet&&power<grid.capacity){power++;m.active=true;}
    }else if(m.type==='MINER')pushItem(w,nodes,m,m.x,m.y+1,m.z);
    else if(m.type!=='BATTERY'&&m.type!=='OVERDRIVE')automate(w,nodes,m);
  }
  for(const m of grid.generators){
    if(power>=grid.capacity)break;
    if(!m.burn&&m.input.count){m.input=minus(m.input,1);m.burn=160;}
    if(m.burn){
      const amount=Math.min(4,m.burn,grid.capacity-power);
      m.burn-=amount;power+=amount;m.active=true;
    }
  }
  grid.production=power-initial;
  grid.consumption=0;
  // Share an undersupplied grid fairly between running machines.
  const list=grid.consumers;
  for(let i=0;i<list.length&&power;i++){
    const m=list[(grid.turn+i)%list.length],drill=m.type==='MINER';
    const recipe=drill?scan(w,m):product(m.type,m.input.item);
    if(!recipe||free(m.output,recipe[0])<recipe[1])continue;
    const cost=drill?4:1;
    if(power<cost)continue;
    const boost=m.boost&&power>=3*cost&&m.progress+1<duration[m.type];
    const used=boost?3*cost:cost;
    m.active=true;power-=used;grid.consumption+=used;
    m.progress+=boost?2:1;
    if(m.progress>=duration[m.type]){
      m.progress=0;
      if(drill){
        const {x,y,z}=m.target;
        m.cursor++;m.target=null;
        if(!w.set(x,y,z,B.AIR))continue;
      }else m.input=minus(m.input,1);
      m.output=stack(recipe[0],m.output.count+recipe[1]);
    }
  }
  if(list.length)grid.turn=(grid.turn+1)%list.length;
  grid.power=power;
  // Store energy in actual blocks so splitting or joining grids conserves charge.
  for(const m of grid.storage){
    m.charge=Math.min(capacity[m.type],power);
    power-=m.charge;
  }
}
class Industry {
  static get enabled(){return BC.game?.isGuest?.()&&BC.game.world?BC.game.world.industry.enabled:enabled;}
  static toggle(){
    enabled=!enabled;
    try{localStorage.setItem(setting,enabled?'1':'0');return true;}catch{return false;}
  }
  static available(id){return !items.has(id)||Industry.enabled;}
  static machine(b){return machine(b);}
  static extend(block,heldBlock){
    return machine(block)&&(machine(heldBlock)||heldBlock===B.CHEST)||
      block===B.CHEST&&machine(heldBlock);
  }
  static entry(){
    return {key:'native:industry',name:'Механика',version:'1.1',builtIn:true,enabled,
      summary:'Автобур, конвейеры, энергия и реактивный ранец'};
  }
  constructor(world){
    this.world=world;this.enabled=enabled;this.nodes=new Map();this.grids=null;this.elapsed=0;
  }
  at(c){return this.nodes.get(keyOf(this.world,c));}
  changed(x,y,z,block){
    const w=this.world,k=w.key(x,y,z),old=this.nodes.get(k);
    if(old){
      if(B[old.type]===block)return;
      for(const s of [old.input,old.output])if(s.item)w.dropStack(s,x,y,z);
      this.nodes.delete(k);this.grids=null;
    }
    if(machine(block)){this.nodes.set(k,node(w,k,block));this.grids=null;}
  }
  rebuild(){
    const w=this.world,seen=new Set();
    this.grids=[];
    for(const start of this.nodes.values()){
      if(seen.has(start.key))continue;
      const grid={devices:[],storage:[],generators:[],consumers:[],power:0,capacity:0,turn:0,production:0,consumption:0};
      this.grids.push(grid);
      const queue=[start];seen.add(start.key);
      for(const m of queue){
        m.grid=grid;m.boost=false;
        if(m.type!=='POWER_CABLE')grid.devices.push(m);
        if(m.type==='GENERATOR')grid.generators.push(m);
        if(duration[m.type])grid.consumers.push(m);
        if(capacity[m.type]){grid.storage.push(m);grid.capacity+=capacity[m.type];grid.power+=m.charge;}
        for(const [dx,dy,dz] of directions){
          const x=m.x+dx,y=m.y+dy,z=m.z+dz;
          if(!w.inside(x,y,z))continue;
          const k=w.key(x,y,z);
          if(this.nodes.get(k)?.type==='OVERDRIVE')m.boost=true;
          if(!seen.has(k)&&this.nodes.has(k)){seen.add(k);queue.push(this.nodes.get(k));}
        }
      }
      grid.storage.sort((a,b)=>Number(b.type==='BATTERY')-Number(a.type==='BATTERY'));
    }
  }
  tick(dt){
    if(!this.enabled||!this.nodes.size)return;
    this.elapsed+=Math.max(0,Math.min(dt,60));
    if(!this.grids)this.rebuild();
    while(this.elapsed>=.25){
      this.elapsed-=.25;
      for(const grid of this.grids)runGrid(this.world,this.nodes,grid);
    }
  }
  transfer(c,inv,action){
    const m=this.at(c);
    if(!m||!this.enabled)return 'Механика выключена';
    if(action==='filter'&&m.type==='CONVEYOR'){
      m.filter=(m.filter+1)%filters.length;
      return 'Фильтр пропускает только новые предметы выбранной группы';
    }
    if(action==='input'||action==='output'){
      const s=m[action];
      if(!s.item)return 'Пусто';
      const left=inv.add(s.item,s.count);
      if(left===s.count)return 'Нет места в инвентаре';
      m[action]=stack(s.item,left);
      if(action==='input'&&!left)m.progress=0;
      return 'Получено × '+(s.count-left);
    }
    if(!Number.isInteger(action))return '';
    const s=inv.slotAtIndex(action);
    if(!s?.item)return '';
    if(!accepts(m,s.item))return 'Этот материал не подходит';
    if(m.type==='CONVEYOR'&&(m.output.item||m.input.item))return 'Лента занята';
    const n=Math.min(m.type==='CONVEYOR'?1:s.count,free(m.input,s.item));
    if(!n)return 'Освободите входной слот';
    if(!inv.creative)inv.slots[action]=minus(s,n);
    m.input=stack(s.item,m.input.count+n);
    return 'Загружено × '+n;
  }
  beltItem(m){
    const [dx,dz]=offset(this.world,m);
    const t=m.output.item?1:(m.progress+(m.active?this.elapsed*4:0))/2;
    return {item:m.output.item||m.input.item,x:m.x+dx*(t-.5),y:m.y+1,z:m.z+dz*(t-.5)};
  }
  info(m){
    if(!this.grids)this.rebuild();
    const g=m.grid;
    let status='Сеть подключена',fraction=g.capacity?g.power/g.capacity:0;
    if(m.type==='MINER'){
      fraction=m.progress/duration.MINER;
      status=m.output.item?'Заберите добычу':m.cursor>=81*(m.y-1)?'Участок исчерпан':
        g.power<4&&!m.active?'Нужно 4 ед. энергии':m.target?BC.item(BC.blockItem(m.target.b)).title+' · Y '+m.target.y:'Поиск руды';
    }else if(m.type==='OVERDRIVE')status='Разгон соседей ×2';
    else if(duration[m.type]){
      const r=product(m.type,m.input.item);
      fraction=m.progress/duration[m.type];
      status=m.type==='CONVEYOR'&&m.output.item?'Выход занят':!r?'Нет сырья':free(m.output,r[0])<r[1]?'Выход заполнен':!g.power&&!m.active?'Нет энергии':
        BC.item(r[0]).title+' × '+r[1]+' · '+Math.floor(fraction*100)+'%';
    }else if(m.type==='GENERATOR'){
      fraction=m.burn/160;
      status=g.power===g.capacity?'Сеть заряжена':m.burn||m.input.count?'Генерация':'Нужен уголь';
    }else if(m.type==='WATER_WHEEL')status=!m.wet?'Нужна вода рядом':m.active?'Колесо вращается':'Сеть заряжена';
    else if(m.type==='BATTERY')status='Заряд батареи '+m.charge+' / 400';
    else if(!g.capacity)status='Нет источника энергии';
    return {status,fraction,filter:filters[m.filter][0],boost:!!duration[m.type]&&m.boost,power:g.power,capacity:g.capacity,devices:g.devices.length,
      rate:4*(g.production-g.consumption),processor:!!duration[m.type]};
  }
  snapshot(){
    return [...this.nodes.values()].filter(m=>m.type!=='POWER_CABLE').map(
      ({key,input,output,charge,burn,progress,active,wet,cursor,filter})=>({key,input,output,charge,burn,progress,active,wet,cursor,filter}));
  }
  restore(data){
    this.nodes.clear();this.grids=null;this.elapsed=0;
    for(const [key,b] of this.world.edits)if(machine(b))this.nodes.set(key,node(this.world,key,b));
    for(const row of data||[]){
      const m=this.nodes.get(row.key);if(!m)continue;
      const clamp=(n,max)=>Number.isInteger(n)?BC.clamp(n,0,max):0;
      const input=BC.restoreSlot(row.input),output=BC.restoreSlot(row.output);
      // A filter change must not discard an item already on the belt.
      if(accepts(m,input.item))m.input=input;
      if(m.type==='CONVEYOR')m.filter=clamp(row.filter,filters.length-1);
      if(duration[m.type])m.output=output;
      m.burn=clamp(row.burn,m.type==='GENERATOR'?160:0);
      m.charge=clamp(row.charge,capacity[m.type]||0);
      if(m.type==='MINER')m.cursor=clamp(row.cursor,Math.max(0,81*(m.y-1)));
      m.progress=clamp(row.progress,(m.input.item||m.type==='MINER')&&duration[m.type]?duration[m.type]-1:0);
      m.active=this.enabled&&!!row.active;m.wet=!!row.wet;
    }
  }
}
BC.Industry=Industry;
})();
