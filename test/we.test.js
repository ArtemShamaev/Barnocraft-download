'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BC = require('./load');
const { B, World, Player, Inventory } = BC;

test('sand resumes falling after load and a torch falls off a broken support', () => {
  const w = World.flat(), copy = World.flat();
  w.set(4, 9, 4, B.SAND);
  w.set(4, 10, 4, B.SAND);
  w.set(10, 6, 10, B.TORCH);
  copy.load(w.snapshot(), true);
  assert.equal(copy.get(10, 6, 10), B.TORCH);
  copy.set(10, 5, 10, B.AIR);
  assert.equal(copy.drops[0].item, 'TORCH');
  for (let i = 0; i < 10; i++) copy.updateSand(.11);
  assert.equal(copy.get(4, 6, 4), B.SAND);
  assert.equal(copy.get(4, 7, 4), B.SAND);
  assert.equal(copy.get(4, 8, 4), B.AIR);
});

test('natural tree falls, adjacent placed wood remains', () => {
  const w = World.flat();
  w.region(10, 10).growTree(10, 10, 5);
  w.set(11, 9, 10, B.LOG);
  w.fellTree(10, 6, 10, { x: 0, z: 1 });
  assert.equal(w.get(10, 9, 10), B.AIR);
  assert.equal(w.get(11, 9, 10), B.LOG);
  assert.equal(w.drops.filter(d => d.item === 'WOOD').length, 4);
});

test('ruins keep looted chests across saves and do not appear in legacy saves', () => {
  const w = new World(32), inv = new Inventory();
  const key = w.chests.keys().next().value;
  const xyz = w.unkey(key);
  assert.ok(w.moveChestItem(...xyz, 2, inv, 0, true, false));
  const copy = World.restore(w.snapshot());
  assert.equal(copy.chestAt(...xyz).slots[2].item, null);
  assert.equal(copy.chestAt(...xyz).ruin, true);
  const old = World.restore({ seed: 32, dimension: 'SURFACE', dayTime: .4, edits: {} });
  assert.equal(old.chests.size, 0);
});

test('fall damage, regeneration, hunger limit and sneak at the edge', () => {
  const w = World.flat(), p = new Player();
  p.position = { x: 20.5, y: 12, z: 20.5 };
  for (let i = 0; i < 50; i++) p.update(w, .02, { x: 0, z: 0 }, false);
  assert.equal(p.health, 17);
  p.tickHunger(4);
  assert.equal(p.health, 18);
  p.hunger = 6;
  p.update(w, .02, { x: 1, z: 0, sprint: true }, false);
  assert.equal(p.sprinting, false);
  for (let x = 21; x < 25; x++) w.set(x, 5, 20, B.AIR);
  for (let i = 0; i < 60; i++) p.update(w, .02, { x: 1, z: 0, sneak: true }, false);
  assert.ok(p.position.x < 21.31 && p.position.y >= 5.99);
});

test('sword and arrows craft in the existing grid, bow uses ammunition and hits a target', () => {
  const w = World.flat(), p = new Player(), inv = new Inventory();
  inv.craft = ['STONE','STONE','STICK',null].map(id => BC.makeSlot(id, 1));
  assert.equal(inv.craftPreview(), 'STONE_SWORD');
  inv.craft = ['STONE','WOOL','STICK',null].map(id => BC.makeSlot(id, 1));
  inv.add('BOW', 1);
  assert.ok(inv.craftFromGrid());
  assert.equal(inv.count('ARROW'), 4);
  w.zombies.push({ x: 40, y: 6, z: 35, health: 8, id: 'target' });
  w.mods.shootBow({ x: 40, y: 7, z: 40 }, { x: 0, y: 0, z: -1 }, p, inv, 0, .9);
  for (let i = 0; i < 15; i++) w.mods.tick(.02, p);
  assert.equal(w.zombies[0].health, 1);
  assert.equal(inv.count('ARROW'), 3);
});

test('zombies burn only in direct sun', () => {
  const w = World.flat(), p = new Player();
  w.setDayTime(.5);
  BC.Cheats.execute('summon zombie', new Inventory(), w, p);
  w.set(42, 9, 40, B.STONE);
  w.updateZombies(1, p);
  assert.equal(w.zombies[0].health, 8);
  w.set(42, 9, 40, B.AIR);
  w.updateZombies(1, p);
  assert.equal(w.zombies[0].health, 6);
});

test('relative coordinates, fill and gamerule', () => {
  const w = World.flat(), p = new Player(), inv = new Inventory();
  const execute = text => BC.Cheats.execute(text, inv, w, p);
  execute('fill ~1 ~ ~ ~3 ~ ~ stone');
  assert.equal(w.get(43, 6, 40), B.STONE);
  execute('gamerule keepInventory true');
  assert.equal(w.keepInventory, true);
  execute('tp ~ ~2 ~');
  assert.equal(p.position.y, 8);
});

test('drops survive a save and loading a fresh world does not wake water in every ruin', () => {
  const w = new World(123);
  w.drop('WOOD', 1, 40, 6, 40);
  const loaded = World.restore(w.snapshot());
  assert.deepEqual(loaded.drops, w.drops);
  assert.equal(loaded.water.pending.size, 0);
});

test('swim up from deep water and jump onto a one-block bank', () => {
  const w = World.flat();
  for (let y = 6; y <= 8; y++) w.set(20, y, 20, B.WATER);
  for (let x = 21; x < 27; x++) for (let y = 6; y <= 9; y++) w.set(x, y, 20, B.STONE);
  for (const fps of [20, 60, 120]) {
    const p = new Player();
    p.position = { x: 20.5, y: 6, z: 20.5 };
    p.update(w, 1 / fps, { x: 1, z: 0 }, true);
    assert.ok(p.velocityY > 0 && p.velocityY <= 2.8);
    for (let i = 0; i < fps * 1.65; i++) p.update(w, 1 / fps, { x: 1, z: 0 }, p.inWater(w));
    assert.ok(p.position.x > 21 && Math.abs(p.position.y - 10) < .01, JSON.stringify(p.position));
    assert.equal(p.health, 20);
  }
});

test('chest has distinct walls and lid, and only one rotating latch', () => {
  const w = World.flat();
  w.set(20, 6, 20, B.CHEST);
  for (const turn of [0, 1]) {
    w.orientation(20, 6, 20, turn);
    const {snapshot} = BC.chunkSnapshot(w, 1, 1, 1, 0);
    const mesh = BC.Mesher.buildChunk(snapshot).result.groups.opaque;
    const vertices = name => Array.from(mesh.lay.keys()).filter(i => mesh.lay[i] === BC.TEXTURES.indexOf(name));
    assert.equal(vertices('chest_wall.png').length, 16);
    assert.equal(vertices('chest_lid.png').length, 8);
    const lock = vertices('chest_lock.png');
    assert.equal(lock.length, 20);
    assert.ok(lock.every(i => turn ? mesh.pos[3*i] < 20.1 : mesh.pos[3*i+2] > 20.9));
  }
});

test('villages span region borders, support trade, and preserve edits after reload', () => {
  const w = new World(12345);
  assert.ok(w.villages.length >= 3);
  assert.equal(w.residents.length,w.villages.reduce((n,s)=>n+s.plots.length,0));
  const {x,y,z,plots} = w.villages[0];
  const [a,c]=plots.find(p=>p[3]==='house');
  const [f,g]=plots.find(p=>p[3]==='forge');
  const [i,j,face]=plots.find(p=>p[3]==='library');
  assert.equal(w.get(x+a-2,y+1,z+c),B.WORKBENCH);
  assert.equal(w.get(x+f-2,y+1,z+g),B.FURNACE);
  assert.equal(w.get(x+i,y+1,z+j-face*2),B.BOOKSHELF);
  assert.equal(w.get(x+a+2,y+1,z+c),B.CHEST);
  const inv = new Inventory(), p = new Player();
  BC.Cheats.execute('tp village',inv,w,p);
  assert.ok(BC.Villages.nearest(w,p.position));
  assert.equal(p.position.z,BC.Villages.nearest(w,p.position).z+4.5);
  assert.ok(w.moveChestItem(x+a+2,y+1,z+c,11,inv,0,true,false));
  assert.equal(inv.count('EMERALD'),2);
  BC.trade(inv,BC.jobs[0].deals[2]);
  assert.equal(inv.count('BREAD'),4);
  assert.equal(inv.count('EMERALD'),1);
  w.set(x+a-2,y+1,z+c,B.AIR);
  const copy = World.restore(w.snapshot());
  assert.equal(copy.get(x+a-2,y+1,z+c),B.AIR);
  assert.equal(copy.chestAt(x+a+2,y+1,z+c).slots[11].item,null);
  assert.equal(copy.get(x+f-2,y+1,z+g),B.FURNACE);
  assert.equal(copy.residents.length,w.residents.length);
});

test('inventory expansion and failed trade preserve stacks and tool wear', () => {
  const inv = new Inventory();
  const old = inv.snapshot();
  old.slots.length = 20;
  old.slots[19] = BC.makeSlot('STONE_AXE',1,27);
  inv.restore(old);
  assert.equal(inv.slots.length,36);
  assert.equal(inv.durabilityAt(19),27);
  assert.equal(BC.HOTBAR_SIZE,9);
  inv.add('EMERALD',2);
  inv.add('WOOD_SWORD',34);
  const full = inv.snapshot();
  BC.trade(inv,BC.jobs[0].deals[2]);
  assert.deepEqual(inv.snapshot(),full);
});

test('all book recipes work from both orientations, including the last grid row', t => {
  BC.Industry.toggle();t.after(()=>BC.Industry.toggle());
  for (const [i,r] of BC.recipeBook.entries()) {
    const inv = new Inventory();
    const n = Math.max(2,r.size);
    inv.resizeGrid(n);
    for (const item of r.pattern.flat()) if(item) inv.add(item);
    inv.fillRecipe(i);
    assert.equal(inv.craftPreview(),r.result);
    for (let j=0;j<n*n;j+=n) inv.craft.splice(j,n,...inv.craft.slice(j,j+n).reverse());
    assert.equal(inv.craftPreview(),r.result);
    assert.ok(inv.craftFromGrid());
    assert.equal(inv.count(r.result),r.count);
    assert.ok(inv.craft.every(s=>!s.item));
  }
});

test('pickaxe tiers and tool damage', () => {
  assert.ok(!BC.canMine(B.IRON_ORE,'WOOD_PICKAXE'));
  assert.ok(BC.canMine(B.IRON_ORE,'STONE_PICKAXE'));
  assert.ok(!BC.canMine(B.DIAMOND_ORE,'STONE_PICKAXE'));
  assert.ok(!BC.canMine(B.DIAMOND_ORE,'DIAMOND_AXE'));
  assert.ok(BC.canMine(B.DIAMOND_ORE,'IRON_PICKAXE'));
  assert.ok(BC.weaponDamage('DIAMOND_SWORD') > BC.weaponDamage('IRON_SWORD'));
  assert.equal(BC.blockItem(B.DIAMOND_ORE),'DIAMOND');
});
