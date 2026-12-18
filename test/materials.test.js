'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const BC=require('./load');
const {B,World,Inventory}=BC;

function craft(inv,result,source) {
  const index=BC.recipeBook.findIndex(r=>r.result===result&&r.pattern.flat().includes(source));
  assert.ok(index>=0,result);
  const message=inv.fillRecipe(index);
  assert.equal(inv.craftPreview(),result,message);
  assert.ok(inv.craftFromGrid());
}

test('storage blocks pack nine items, survive placement and unpack without loss',()=>{
  const w=new World(88);
  for(const [i,name] of ['GOLD','IRON','COAL','DIAMOND','EMERALD'].entries()){
    const unit=i<2?name+'_INGOT':name,id=name+'_BLOCK',b=B[id];
    const inv=new Inventory();inv.resizeGrid(3);
    inv.add(unit,9);craft(inv,id,unit);
    assert.equal(inv.count(id),1);
    assert.equal(inv.count(unit),0);
    assert.equal(BC.toBlock(id),b);
    assert.ok(w.set(20+i,120,20,b));
    assert.equal(BC.blockItem(b),id);
    inv.resizeGrid(2);craft(inv,unit,id);
    assert.equal(inv.count(unit),9);
    assert.equal(inv.count(id),0);
  }
  assert.equal(World.restore(w.snapshot()).get(20,120,20),B.GOLD_BLOCK);
  assert.ok(!BC.canMine(B.GOLD_BLOCK,'STONE_PICKAXE'));
  assert.ok(BC.canMine(B.GOLD_BLOCK,'IRON_PICKAXE'));
});

test('both rocks keep their own ore, tier and mineral drop',()=>{
  const w=new World(5),r=w.region(510,330),seen=new Set();
  for(let x=0;x<BC.REGION;x++)for(let z=0;z<BC.REGION;z++){
    const height=BC.Terrain.height(w.seed,r.ox+x,r.oz+z);
    for(let y=1;y<height;y++){
      const b=r.get(x,y,z),id=BC.BLOCK_NAMES[b];
      if(!id.endsWith('_ORE'))continue;
      const base=BC.Terrain.rock(w.seed,r.ox+x,y,r.oz+z,height-y);
      assert.equal(id.startsWith('DEEP_'),base===B.DEEPSTONE,id);
      const regular=B[id.replace(/^DEEP_/,'')];
      assert.equal(BC.blockItem(b),BC.blockItem(regular));
      assert.equal(BC.miningTier(b),BC.miningTier(regular));
      seen.add(id);
    }
  }
  for(const name of ['IRON','GOLD','COAL','DIAMOND','EMERALD']){
    assert.ok(seen.has(name+'_ORE')&&seen.has('DEEP_'+name+'_ORE'),name);
  }
});

test('bastion materials, gold vault and Nether ores are obtainable',()=>{
  const w=new World(5,'HELL_FOREST'),s=w.portals[0],h=BC.Portal.floor(s,w.seed,w.dimension);
  const blocks=new Set(w.region(s.x,s.z).blocks);
  for(const b of [B.BLACKSTONE,B.POLISHED_BLACKSTONE,B.BLACKSTONE_BRICKS,B.CRACKED_BLACKSTONE_BRICKS,
    B.CHISELED_BLACKSTONE,B.GILDED_BLACKSTONE,B.QUARTZ_ORE,B.NETHER_GOLD_ORE,B.GOLD_BLOCK])
    assert.ok(blocks.has(b),BC.BLOCK_NAMES[b]);
  assert.equal(w.get(s.x+36,h+4,s.z),B.GOLD_BLOCK);
  assert.equal(BC.blockItem(B.NETHER_GOLD_ORE),'GOLD');
  const inv=new Inventory();inv.add('BLACKSTONE',4);
  craft(inv,'POLISHED_BLACKSTONE','BLACKSTONE');
  craft(inv,'BLACKSTONE_BRICKS','POLISHED_BLACKSTONE');
  assert.equal(inv.count('BLACKSTONE_BRICKS'),4);
  assert.equal(World.smeltingResult('BLACKSTONE_BRICKS'),'CRACKED_BLACKSTONE_BRICKS');
});

test('new blocks share a texture id between the item and all six mesh faces',()=>{
  const w=World.flat();w.industry.enabled=true;
  for(let b=B.GOLD_BLOCK;b<BC.BLOCK_COUNT;b++){
    const id=BC.BLOCK_NAMES[b],i=b-B.GOLD_BLOCK;
    assert.equal(BC.toBlock(id),b);
    assert.equal(BC.item(id).texture,BC.BLOCK_TEXTURES[b]);
    w.set(17+2*(i%6),9,17+2*Math.floor(i/6),b);
  }
  const {snapshot}=BC.chunkSnapshot(w,1,1,1,0);
  const mesh=BC.Mesher.buildChunk(snapshot).result.groups.opaque;
  for(let b=B.GOLD_BLOCK;b<BC.BLOCK_COUNT;b++){
    const layer=BC.TEXTURES.indexOf(BC.BLOCK_TEXTURES[b]);
    assert.equal(mesh.lay.filter(l=>l===layer).length,b===B.CONVEYOR?4:24,BC.BLOCK_NAMES[b]);
  }
});
