/* Barnocraft WEB — texture sources: bundled PNGs, texture packs, procedural pixel art
 * (ports of WorldView/EquipmentTextures) and the Barnocraft 5×7 cube font. */
(function () {
'use strict';
const BC = globalThis.BC;

function canvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
BC.canvas = canvas;

/** A tiny ARGB raster mirroring java.awt.image.BufferedImage + Graphics2D (no antialiasing). */
class Raster {
  constructor(w, h) { this.w = w; this.h = h; this.data = new Uint32Array(w * h); this.tx = 0; this.ty = 0; }
  set(x, y, argb) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.data[y * this.w + x] = argb >>> 0; }
  fillRect(x, y, w, h, rgb) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i + this.tx, y + j + this.ty, 0xff000000 | rgb); }
  polygon(rgb, ...xy) {
    const xs = [], ys = [];
    for (let i = 0; i < xy.length; i += 2) { xs.push(xy[i] + this.tx); ys.push(xy[i + 1] + this.ty); }
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const px = x + .5, py = y + .5; let inside = false;
      for (let i = 0, j = xs.length - 1; i < xs.length; j = i++)
        if ((ys[i] > py) !== (ys[j] > py) && px < (xs[j] - xs[i]) * (py - ys[i]) / (ys[j] - ys[i]) + xs[i]) inside = !inside;
      if (inside) this.set(x, y, 0xff000000 | rgb);
    }
  }
  line(rgb, x0, y0, x1, y1) {
    x0 += this.tx; x1 += this.tx; y0 += this.ty; y1 += this.ty;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, 0xff000000 | rgb);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  toCanvas() {
    const c = canvas(this.w, this.h), g = c.getContext('2d'), img = g.createImageData(this.w, this.h);
    for (let i = 0; i < this.data.length; i++) {
      const v = this.data[i];
      img.data[i * 4] = (v >>> 16) & 255; img.data[i * 4 + 1] = (v >>> 8) & 255; img.data[i * 4 + 2] = v & 255; img.data[i * 4 + 3] = v >>> 24;
    }
    g.putImageData(img, 0, 0); return c;
  }
}
const pixels = (w, h, fn) => { const r = new Raster(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y); if (c !== null) r.set(x, y, c); } return r; };

// ---------------------------------------------------------------- procedural block and item textures
function chestWood(x, y, lid) {
  const edge = x === 0 || x === 15 || y === 0 || y === 15;
  if (edge || (!lid && y === 5)) return 0xff402514;
  if ((x === 1 || x === 14) && (y === 1 || y === 14)) return 0xffdcb372;
  if (x === 1 || y === 1 || (!lid && y === 6)) return 0xffe6a650;
  if (x === 14 || y === 14 || (!lid && y === 4)) return 0xff79401c;
  if (y % 4 === 2 && (lid || y > 6)) return 0xff935126;
  return [0xffc87a31, 0xffd18a3d, 0xffbd702d][(Math.floor(x / 4) + y * 7 + (x * y % 5 === 0 ? 1 : 0)) % 3];
}
function gem(green) {
  return pixels(16, 16, (x, y) => {
    const d = Math.abs(x - 7.5) + Math.abs(y - 7);
    if (d > 7 || y < 2) return null;
    if (d > 6 || y === 2) return green ? 0xff16492f : 0xff16536a;
    if (y === 4 || x === 5 && y < 8) return 0xffd9ffff;
    return green ? (x < 8 ? 0xff54ef92 : 0xff1aab54) : (x < 8 ? 0xff59ffff : 0xff22b8d5);
  });
}
// Fixed pixel palettes keep inventory and world textures identical.
function realmTile(id) {
  return pixels(16,16,(x,y)=>{
    const h=BC.mix(191,x,y)>>>0,k=h%4, edge=Math.min(x,y,15-x,15-y);
    const d=Math.hypot(x-7.5,y-7.5);
    const brick=y%5===0||(x+Math.floor(y/5)*4)%8===0;
    switch(id){
      case 'end_stone': return [0xffe6dfaa,0xffeee8bb,0xfff6f1c8,0xffd5cd95][h%15===0?3:k%3];
      case 'obsidian': return [0xff161026,0xff251838,0xff130f21,0xff3d285e][h%9===1?3:k%3];
      case 'purpur': return edge===0||x===7||y===7?0xff844a8b:[0xffbf78bc,0xffd990d3,0xffce84ca,0xffc97dc1][k];
      case 'nether_brick': return brick?0xff200f1c:[0xff663049,0xff682a3c,0xff5e2031,0xff54182a][k];
      case 'soul_sand': return [0xff775541,0xff6a4b41,0xff937565,0xff553c33][k];
      case 'warped_log': return [0xff16485a,0xff237775,0xff136864,0xff134053][(x+(y>>3))%4];
      case 'warped_leaves':return [0xff168787,0xff169999,0xff138a83,0xff2eb397][k];
      case 'glowstone':return [0xffffeb84,0xfffffbcc,0xffce8132,0xffffd260][k];
      case 'magma':return h%5===0?0xffffb22a:k?0xff521827:0xffeb5510;
      case 'end_portal':return h%32===0?0xffbac6ff:h%13===1?0xff6838ab:0xff100c27;
      case 'end_frame': case 'filled_frame':
        if(d<5)return id==='end_frame'?0xff0a2328:Math.abs(x-7)<2?0xff112127:0xff81ff97;
        return edge<2?0xff368885:edge<3?0xff163443:0xffc7b784;
      case 'dragon_egg':return h%13?0xff251330:0xffbe5bff;
      case 'ender_pearl':case 'ender_eye':
        if(d>7)return null;
        if(id==='ender_eye'&&d>5)return 0xffcddd44;
        if(id==='ender_eye'&&Math.abs(x-7)<2)return 0xff10133a;
        return d>6?0xff10394b:Math.hypot(x-5,y-5)<2?0xffb7fff2:x+y<15?0xff3bdcc0:0xff0e8374;
      case 'flint':return d<6&&x-y<3?(x-y===2?0xffaaaabc:0xff41435a):null;
      case 'igniter': {
        const row=[
          '          .     ','     .   .+.... ','    .+.   .+    ','     . ... +  . ',
          '    ##  .+..    ','   #WW#  .   ## ','  #WS#     ##SS#',' #WS#     #SSDD#',
          ' #WS#   ##SSDD# ','#WW#   #SSDDD#  ','#WS#  #SDDDD#   ','#WS#   #DD##    ',
          ' #WS###WD#      ','  #WWWWSD#      ','   #SSSD#       ','    ####        '
        ][y];
        return ({'#':0xff151624,W:0xfff1ffff,S:0xff95adc7,D:0xff393c55,'.':0xffff822b,'+':0xffffed73})[row[x]]??null;
      }
      case 'blaze_rod':return Math.abs(x+y-15)>1||edge<1?null:x+y===15?0xffffee68:0xffdc791b;
      case 'blaze_powder':return d<6&&k?(k===2?0xffffd24e:0xffef661a):null;
    }
  });
}

// Riveted teal casings and brass moving parts for Механика.
function factoryTile(id){
  const dark=0xff162329,shadow=0xff263940,steel=0xff537379,edge=0xff9cb7ad,
    brass=0xffd68a3a,light=0xffffd675,copper=0xff854833,cyan=0xff6df6da;
  return pixels(16,16,(x,y)=>{
    const dx=x-7.5,dy=y-7.5,r=Math.hypot(dx,dy),u=Math.abs(dx),v=Math.abs(dy);
    const rim=Math.min(x,y,15-x,15-y),hash=BC.mix(119,x,y);
    const shade=dx+dy<0?edge:steel;
    if(id==='jetpack'){
      if(u<2)return v<4?cyan:v<5?dark:null;
      if(u>7||!rim)return null;
      if(y>11)return u<3||u>6?null:y===12?dark:y===13?light:brass;
      return y<3||y>9?copper:y===4||y===8?light:u===3.5?edge:steel;
    }
    if(id==='fuel_cell'){
      if(v>6||u>3)return null;
      return v>4?steel:u>2?dark:v>3?brass:dx<0?light:0xfffa6723;
    }
    if(id==='gear'){
      const tooth=Math.cos(8*Math.atan2(dy,dx))>.1;
      if(r<2||r>(tooth?7.8:5.7))return null;
      return r<3?dark:r<4?light:r<5?copper:dy<0?light:brass;
    }
    if(id.endsWith('_plate')||id.endsWith('_dust')){
      const gold=id.startsWith('gold'),hi=gold?light:0xffe6f4f4,mid=gold?brass:0xff9eb4be,lo=gold?copper:0xff536474;
      if(id.endsWith('_plate')){
        const h=y+Math.floor(x/3);
        if(x<2||x>13||h<6||h>14)return null;
        return h===6||x===2?hi:h>=13||x===13?lo:h===10?hi:mid;
      }
      if(y<5+u*.85||y>12)return hash%39===0&&rim>=2?mid:null;
      return y===12||hash%4===0?lo:hash%3===0?hi:mid;
    }
    if(id==='conveyor'||id==='conveyor_side'){
      if(id==='conveyor_side'){
        if(!rim||y===5)return dark;
        if(y<4)return y===1?edge:steel;
        if(y<6)return brass;
        return (x%8-3.5)**2+(y-10)**2<6?steel:shadow;
      }
      if(u>6)return u>7?steel:brass;
      const stripe=y%8-Math.floor(u);
      return stripe===1||stripe===2?light:stripe===3?copper:y%4===0?dark:shadow;
    }
    if(id==='power_cable'){
      if(u<1||v<1)return u<1&&v<1?cyan:light;
      if(u<2||v<2)return copper;
      return rim===0?steel:rim===1?shadow:dark;
    }
    if(!rim)return dark;
    if(rim===1)return x===14||y===14?shadow:edge;
    if(u===5.5&&v===5.5)return light;
    if(rim===2)return steel;
    if(id==='water_wheel'){
      if(r<1.6)return light;
      if(r>5.5)return shadow;
      if(r>4.4)return dy<0?brass:copper;
      return u<1||v<1||u===v?brass:0xff155765;
    }
    if(id==='miner'){
      if(y<5)return x%4<2?light:dark;
      if(u>3-(y-6)*.38)return shadow;
      return (x+y)%4<2?cyan:steel;
    }
    if(id==='overdrive'){
      return (x-Math.floor(v)+12)%5<2?cyan:dark;
    }
    if(id==='battery'){
      if(y===3&&u<2)return brass;
      if(u>=4||y<5||y===12)return edge;
      return y%3===2?dark:y<8?cyan:0xff38aa88;
    }
    if(id==='crusher'){
      if(y===3||y===12)return x%4<2?brass:dark;
      if(y===4||y===11)return shadow;
      const d=Math.hypot(u-2.5,v);
      return d<1?light:d<2?copper:d<2.6?brass:dark;
    }
    if(id==='metal_press'){
      if(y<=5&&u<2)return shade;
      if(y===6||y===7||y>=11)return y===6||y===11?light:brass;
      return y===10&&u<3?edge:dark;
    }
    if(y===3||y===4)return x<6?brass:x<8?light:x>8?steel:dark;
    if(y===5||y===12)return shadow;
    if(id==='electric_furnace')return v<2&&u<4?(v<1?cyan:0xff139c9b):dark;
    if(y===6)return dark;
    if(y===11||y>=8+Math.floor(u/2)&&x%4!==0)return y===11?brass:light;
    return dark;
  });
}
const GEN = {
  'conveyor_side.png':()=>factoryTile('conveyor_side'),
  ...Object.fromEntries([...BC.factoryBlocks.map(([id])=>id),'JETPACK','FUEL_CELL','GEAR','IRON_DUST','GOLD_DUST','IRON_PLATE','GOLD_PLATE']
    .map(id=>[id.toLowerCase()+'.png',()=>factoryTile(id.toLowerCase())])),
  'flint.png':()=>realmTile('flint'), 'igniter.png':()=>realmTile('igniter'),
  'end_stone.png':()=>realmTile('end_stone'),
  'obsidian.png':()=>realmTile('obsidian'),
  'purpur.png':()=>realmTile('purpur'),
  'nether_brick.png':()=>realmTile('nether_brick'),
  'soul_sand.png':()=>realmTile('soul_sand'),
  'warped_log.png':()=>realmTile('warped_log'),
  'warped_leaves.png':()=>realmTile('warped_leaves'),
  'glowstone.png':()=>realmTile('glowstone'),
  'end_frame.png':()=>realmTile('end_frame'),
  'filled_frame.png':()=>realmTile('filled_frame'),
  'end_portal.png':()=>realmTile('end_portal'),
  'dragon_egg.png':()=>realmTile('dragon_egg'),
  'magma.png':()=>realmTile('magma'),
  'blaze_rod.png':()=>realmTile('blaze_rod'),
  'blaze_powder.png':()=>realmTile('blaze_powder'),
  'ender_pearl.png':()=>realmTile('ender_pearl'),
  'ender_eye.png':()=>realmTile('ender_eye'),
  'diamond.png': () => gem(false), 'emerald.png': () => gem(true),
  'bookshelf.png': () => pixels(16,16,(x,y) => y%7<2 ? 0xffb57a38 : x%3===0 ? 0xff352017 :
    [0xffba4840,0xff427980,0xffce9e51,0xff505788,0xff65974b][(Math.floor(x/3)+Math.floor(y/7))%5]),
  'stonecutter.png': () => pixels(16, 16, (x, y) => {
    const stone = [0xff777d7c, 0xff858b89, 0xff686f6e, 0xff929895];
    const seam = y % 8 === 0 || (x + (y < 8 ? 0 : 4)) % 8 === 0;
    let c = seam ? 0xff4e5555 : stone[(x * 3 + y * 5) % 4];
    const dx = x - 7.5, dy = y - 7.5, r = Math.sqrt(dx * dx + dy * dy);
    if (r < 6 && (r < 5 || (x + y) % 2 === 0)) c = 0xffbecbd0;
    if (r < 4.1) c = 0xff87989f;
    if (Math.abs(dx + dy) < 1.2 && r < 4.5) c = 0xffe1eaeb;
    if (r < 1.4) c = 0xff343e42;
    return c;
  }),
  'furnace.png': () => pixels(16, 16, (x, y) => {
    const seam = y % 4 === 0 || (x + (((y / 4) | 0) % 2) * 4) % 8 === 0;
    let c = seam ? 0xff393b3d : ((x * 7 + y * 3) % 5 === 0 ? 0xff858788 : 0xff6c7174);
    if (x >= 3 && x <= 12 && y >= 5 && y <= 12) c = 0xff202426;
    if (x >= 4 && x <= 11 && y >= 9 && y <= 11) c = (x + y) % 3 === 0 ? 0xffffc557 : 0xffd46a29;
    if (y === 8 && x >= 3 && x <= 12) c = 0xff42494d;
    if ((x === 2 || x === 13) && (y === 4 || y === 13)) c = 0xffaeb4b5;
    return c;
  }),
  'farmland.png': () => pixels(16, 16, (x, y) => y === 0 ? 0xff8b6947 : (y === 2 || y === 8 || y === 14) ? 0xffa77b4b : ((x + y * 3) % 7 === 0 ? 0xff795438 : 0xff68472f)),
  'wheat.png': () => {
    const r = new Raster(16, 16);
    for (let y = 3; y < 14; y++) {
      const x = 7 + (y % 3 === 0 ? 1 : 0); r.set(x, y, 0xffa77a35); r.set(x + 1, y, 0xffd2a64c);
      if (y < 9 && y % 2 === 0) { r.set(x - 2, y, 0xffb7b84a); r.set(x - 1, y - 1, 0xffd7cb62); r.set(x + 2, y - 2, 0xffc8bd55); }
    }
    for (let x = 6; x <= 9; x++) r.set(x, 14, 0xff8b6335);
    return r;
  },
  'wheat_seeds.png': () => {
    const r = new Raster(16, 16);
    for (const [x, y] of [[4, 5], [8, 4], [11, 7], [5, 10], [9, 12], [12, 11]]) { r.set(x, y, 0xff87602f); r.set(x + 1, y, 0xffd5b45d); }
    return r;
  },
  'bread.png': () => {
    const r = new Raster(16, 16);
    for (let y = 5; y <= 11; y++) for (let x = 3; x <= 12; x++) r.set(x, y, (x === 3 || x === 12 || y === 10 || y === 11) ? 0xff9a5d2b : 0xffe2b968);
    r.set(5, 6, 0xffffd989); r.set(9, 7, 0xffffd989); r.set(7, 9, 0xffc98a3e);
    return r;
  },
  'chest_wall.png': () => pixels(16, 16, (x, y) => chestWood(x, y, false)),
  'chest_lid.png': () => pixels(16, 16, (x, y) => chestWood(x, y, true)),
  'chest_lock.png': () => pixels(8, 8, (x, y) => {
    if (x === 0 || y === 0) return 0xffffe195;
    if (x === 7 || y === 7) return 0xff875126;
    if (x >= 3 && x <= 4 && y >= 3 && y <= 5) return 0xff402514;
    return 0xffe7ac49;
  }),
  'chest.png': () => pixels(16, 16, (x, y) => {
    if (x >= 7 && x <= 8 && y >= 4 && y <= 7) return y === 4 ? 0xffffe195 : 0xffe7ac49;
    return chestWood(x, y, false);
  }),
  'lantern.png': () => pixels(16, 16, (x, y) => {
    const frame = x < 3 || x > 12 || y < 3 || y > 12;
    let c = frame ? 0xff394650 : ((x + y) % 4 === 0 ? 0xffffe6a4 : 0xffffbd4c);
    if (!frame && x === 4) c = 0xfffff2cf;
    return c;
  }),
  'bed.png': () => pixels(16, 16, (x, y) => (x === 1 || x === 14) ? 0xffd5876d : (x + y) % 6 === 0 ? 0xffac3e3c : 0xff90302f),
  'pillow.png': () => pixels(16, 16, (x, y) => x === 0 || y === 0 || x === 15 || y === 15 ? 0xffbdbbb0 : ((x + y) % 7 === 0 ? 0xffddd9cd : 0xffeee9dd)),
  'furnace_side.png': () => pixels(16, 16, (x, y) => {
    const seam = y % 4 === 0 || (x + (((y / 4) | 0) % 2) * 4) % 8 === 0;
    return seam ? 0xff393b3d : ((x * 7 + y * 3) % 5 === 0 ? 0xff858788 : 0xff6c7174);
  }),
  'water.png': () => pixels(16, 16, (x, y) => ((x + y * 3) % 7 < 2) ? 0xff5db8d0 : 0xff287aa5),
  'mutton.png': () => pixels(16, 16, (x, y) => {
    if (y < 4 || y > 11 || x < 3 || x > 12) return null;
    let c = (x === 3 || x === 12 || y === 4 || y === 11) ? 0xff74402e : 0xffb85e55;
    if ((x + y) % 4 === 0) c = 0xffd6a08a; return c;
  }),
  'cooked_mutton.png': () => pixels(16, 16, (x, y) => {
    if (y < 4 || y > 11 || x < 3 || x > 12) return null;
    let c = (x === 3 || x === 12 || y === 4 || y === 11) ? 0xff633522 : 0xffb87438;
    if ((x + y) % 4 === 0) c = 0xffe0b66c; return c;
  }),
  'wool.png': () => pixels(16, 16, (x, y) => {
    if (y < 3 || y > 12 || x < 3 || x > 12) return null;
    if (x === 3 || x === 12 || y === 3 || y === 12) return 0xff77786f;
    return ((x + y) % 4 === 0) ? 0xffb9b8aa : 0xffe8e5d4;
  }),
  'torch.png': () => {
    const r = new Raster(16, 16);
    for (let y = 5; y < 15; y++) { const x = 7 + (y % 2 === 0 ? 0 : 1); r.set(x, y, 0xff754623); r.set(x + 1, y, 0xffaa7138); }
    r.set(7, 4, 0xffffd34e); r.set(8, 4, 0xffff8e32); r.set(7, 3, 0xffff8e32); r.set(8, 3, 0xffffe66b);
    r.set(6, 5, 0xffffa632); r.set(9, 5, 0xffffa632);
    return r;
  },
  'stone_hoe.png': () => equipment('stone_shovel.png')
};
function workshop(name) {
  const r = new Raster(16, 16);
  const base = name.endsWith('welder.png') ? 0x49636a : name.endsWith('casting_table.png') ? 0x6b5544 : 0x777d7c;
  for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
    const shade = ((x + y) % 4 === 0) ? 18 : 0;
    r.set(x, y, 0xff000000 | Math.min(255, ((base >> 16) & 255) + shade) << 16 | Math.min(255, ((base >> 8) & 255) + shade) << 8 | Math.min(255, (base & 255) + shade));
  }
  if (name.endsWith('bucket.png')) {
    for (let y = 5; y < 13; y++) for (let x = 4; x < 12; x++) r.set(x, y, name.endsWith('water_bucket.png') ? 0xff3b86b0 : 0xffa9b4b5);
    for (let x = 5; x < 11; x++) { r.set(x, 4, 0xff596366); r.set(x, 13, 0xff596366); }
  } else if (name.includes('mold')) {
    for (let y = 4; y < 12; y++) for (let x = 3; x < 13; x++) if (x === 3 || x === 12 || y === 4 || y === 11) r.set(x, y, 0xffc28b54);
    r.set(7, 7, 0xffe0b878); r.set(8, 7, 0xffe0b878);
  } else {
    for (let x = 3; x < 13; x++) { r.set(x, 3, 0xffc3a16b); r.set(x, 12, 0xff302b28); }
    for (let y = 4; y < 12; y++) { r.set(3, y, 0xff302b28); r.set(12, y, 0xff302b28); }
  }
  return r;
}
['casting_table.png', 'welder.png', 'bucket_mold.png', 'axe_mold.png', 'pickaxe_mold.png', 'shovel_mold.png', 'bucket.png', 'water_bucket.png']
  .forEach(n => { GEN[n] = () => workshop(n); });

const EQUIPMENT = /^(stone|iron|gold)_(axe|pickaxe|shovel)(_head)?\.png$/;
const equipmentSupports = f => EQUIPMENT.test(f) || ['gold_ingot.png', 'iron_ingot.png', 'rotator.png', 'sharp_stick.png', 'stone_blade.png'].includes(f);
function handle(g) {
  g.polygon(0x35271f, 3, 25, 19, 9, 23, 13, 7, 29, 3, 29);
  g.polygon(0x926137, 5, 25, 20, 10, 22, 13, 7, 27, 5, 27);
  g.line(0xc99551, 6, 25, 20, 11);
  g.line(0x493224, 6, 23, 9, 26); g.line(0x493224, 9, 20, 12, 23);
}
/** Pixel-art equipment: shared silhouettes, separate material palettes and head-only icons. */
function equipment(file) {
  const g = new Raster(32, 32);
  const gold = file.startsWith('gold'), iron = file.startsWith('iron');
  const dark = gold ? 0x765019 : iron ? 0x354552 : 0x343c42, mid = gold ? 0xdba52c : iron ? 0x96abb9 : 0x78848a, light = gold ? 0xffe58a : iron ? 0xe4f0f1 : 0xb6c0bb;
  if (file.endsWith('ingot.png')) {
    g.polygon(dark, 3, 16, 10, 8, 25, 8, 29, 15, 26, 23, 6, 23);
    g.polygon(mid, 5, 16, 10, 10, 24, 10, 26, 16, 24, 21, 7, 21);
    g.polygon(light, 7, 15, 11, 10, 23, 10, 25, 15);
    g.line(0xfff7cf, 11, 11, 21, 11); g.line(dark, 7, 17, 24, 17);
  } else if (file === 'rotator.png') {
    handle(g);
    g.polygon(0x674917, 10, 4, 20, 2, 28, 9, 28, 18, 23, 23, 15, 23, 10, 18, 10, 12, 15, 12, 15, 17, 18, 19, 22, 18, 24, 15, 23, 11, 20, 8, 15, 9);
    g.polygon(0xe5b63d, 12, 5, 20, 4, 26, 10, 26, 17, 22, 21, 16, 21, 12, 17, 12, 14, 14, 14, 14, 18, 18, 21, 23, 19, 26, 15, 24, 10, 20, 6, 14, 8);
    g.polygon(0xffe99c, 10, 3, 10, 11, 18, 10);
  } else if (file === 'sharp_stick.png') {
    handle(g);
    g.polygon(0x483523, 17, 13, 27, 3, 24, 16, 20, 19);
    g.polygon(0xdac193, 20, 13, 26, 5, 23, 15);
  } else if (file === 'stone_blade.png') {
    g.polygon(dark, 4, 13, 8, 6, 18, 3, 27, 10, 29, 20, 21, 28, 10, 27, 3, 21);
    g.polygon(mid, 6, 14, 10, 8, 18, 5, 25, 11, 27, 19, 20, 26, 11, 25, 5, 20);
    g.polygon(light, 7, 13, 11, 9, 18, 6, 24, 11, 16, 11);
    g.fillRect(14, 14, 5, 5, dark);
  } else {
    const head = file.includes('_head');
    if (!head) handle(g); else { g.tx = -3; g.ty = 5; }
    if (file.includes('pickaxe')) {
      g.polygon(dark, 7, 10, 12, 5, 21, 3, 26, 6, 29, 12, 30, 18, 27, 17, 24, 12, 20, 9, 14, 10, 8, 13);
      g.polygon(mid, 9, 10, 13, 7, 21, 5, 25, 8, 27, 12, 28, 15, 24, 10, 20, 7, 14, 8);
      g.line(light, 13, 6, 21, 4); g.line(light, 22, 5, 25, 8);
    } else if (file.includes('shovel')) {
      g.polygon(dark, 16, 7, 23, 3, 29, 9, 25, 17, 21, 20, 14, 13);
      g.polygon(mid, 17, 8, 23, 5, 27, 9, 24, 15, 21, 17, 16, 12);
      g.polygon(light, 23, 6, 26, 9, 23, 13, 20, 15, 18, 12);
    } else {
      g.polygon(dark, 14, 5, 22, 3, 29, 6, 30, 13, 26, 19, 21, 17, 21, 12, 16, 14, 12, 10);
      g.polygon(mid, 15, 6, 22, 5, 27, 7, 28, 12, 25, 16, 23, 15, 23, 9, 17, 12, 14, 9);
      g.polygon(light, 26, 7, 28, 8, 29, 12, 26, 17, 24, 16, 26, 12);
    }
    if (!head) { g.fillRect(17, 12, 5, 2, 0x553c27); g.fillRect(18, 12, 3, 1, 0xc3a16a); }
  }
  return g;
}

const HELL_FILES = new Set(['ember_crystal.png', 'portal_frame.png', 'forest_portal.png']);
const asmTiles = {
  workbench: 26, workbench_side: 27, gravel: 15, bedrock: 8, bricks: 14, cobble: 13,
  wood_pickaxe: 71, wood_axe: 72, wood_shovel: 73, thread: 93,
  grass_2: 0, grass: 1, dirt: 2, stone: 3, tree: 4, rings: 5, glass: 6, listia: 7,
  deeprock: 8, coal: 9, iron: 10, pesok: 11, tree_planks: 12, stairs: 12, water: 17,
  zombie_skin: 20, zombie_shirt: 22, zombie_pants: 23, torch: 24,
  furnace_side: 28, furnace: 29, wool: 31, bed: 36, sheep_skin: 45, sheep_legs: 47,
  stick: 64, coal_item: 65, iron_ingot: 66, stone_pickaxe: 75, stone_axe: 76,
  wood_sword: 74, stone_sword: 78, iron_sword: 82, arrow: 95, bow: 96,
  stone_shovel: 77, iron_pickaxe: 79, iron_axe: 80, iron_shovel: 81, mutton: 85, cooked_mutton: 86
};
// The same mineral palette drives the exposed faces and decorative blocks.
// Colours run from the shaded rim to the specular edge.
const metals = {
  coal: ['#0c0b13','#181820','#282732','#403e49','#646371','#83838d'],
  iron: ['#764e43','#ab7260','#ce9073','#ebb599','#ffd6b5','#ffe8d6'],
  gold: ['#934507','#c06c09','#ea9b0a','#ffc928','#ffe666','#fff5b0'],
  diamond: ['#0e626e','#159da9','#26c3ca','#50e7e5','#8cfcf1','#dcfff9'],
  emerald: ['#095137','#0c8153','#0dad69','#20d97e','#69faab','#c7ffcd'],
  quartz: ['#995c55','#c6917c','#dbb49c','#efd4b8','#ffead3','#fff9ec']
};
const veins = {
  coal:[[2,1,4,3],[10,2,3,2],[6,5,3,3],[1,8,2,3],[11,8,4,3],[5,12,4,3],[12,13,2,2]],
  iron:[[2,2,3,2],[8,1,2,3],[12,4,3,3],[5,6,4,3],[1,10,3,2],[10,10,2,3],[6,13,3,2]],
  gold:[[4,1,3,3],[11,2,3,2],[1,6,3,3],[7,6,3,2],[12,9,2,3],[4,11,3,2],[8,13,2,2]],
  diamond:[[2,2,3,3],[8,1,2,2],[11,4,3,3],[6,6,3,3],[2,9,2,3],[10,10,3,3],[5,13,3,2]],
  emerald:[[3,1,2,3],[10,2,3,4],[5,6,3,4],[1,11,2,3],[11,9,3,3],[7,13,2,2]],
  quartz:[[3,1,2,4],[5,4,2,3],[10,2,2,4],[12,6,2,3],[1,9,2,3],[3,12,2,2],[7,9,2,4],[9,12,2,3]]
};
const ores = new Map();
for(const name of ['coal','iron','gold','diamond','emerald']){
  ores.set(name+(['coal','iron','gold'].includes(name)?'.png':'_ore.png'),['stone.png',name]);
  ores.set('deep_'+name+'_ore.png',['deeprock.png',name]);
}
ores.set('quartz_ore.png',['hell_stone.png','quartz']);
ores.set('nether_gold_ore.png',['hell_stone.png','gold']);
ores.set('gilded_blackstone.png',['blackstone.png','gold']);
function mineralTexture(host,metal){
  const base=BC.Textures.source(BC.Textures.path(host));
  const size=Math.max(16,base.width),c=canvas(size,size),g=c.getContext('2d');
  g.imageSmoothingEnabled=false;
  g.drawImage(base,0,0,size,size);
  g.scale(size/16,size/16);
  const palette=metals[metal];
  for(const [x,y,w,h] of veins[metal]){
    for(let i=0;i<w;i++)for(let j=0;j<h;j++){
      if(w+h>=5&&(!i&&!j||i===w-1&&j===h-1))continue;
      const shade=!j?5:j===h-1?1:i===w-1?2:!i?4:3;
      const tone=metal!=='coal'?shade:host==='deeprock.png'?(!j?4:0):Math.max(0,shade-2);
      g.fillStyle=palette[tone];
      g.fillRect(x+i,y+j,1,1);
    }
  }
  return c;
}
function storageTexture(metal){
  const colors=metal==='iron'?['#545965','#848c99','#9da8b4','#bdc6ce','#d7dde1','#f5ffff']:metals[metal];
  const palette=colors.map(s=>0xff000000|parseInt(s.slice(1),16));
  return pixels(16,16,(x,y)=>{
    const rim=Math.min(x,y,15-x,15-y),stripe=x+y;
    if(!rim)return palette[0];
    if(rim===1)return palette[x===14||y===14?1:5];
    if(rim===2)return palette[x===13||y===13?2:4];
    if(metal==='coal')return palette[1+BC.mix(34,x,y)%3];
    if(metal==='iron'&&y%5===0)return palette[2];
    if(metal==='emerald'&&rim===4)return palette[2];
    return palette[stripe===9||stripe===13?5:stripe<9||stripe<17&&stripe>13?4:stripe>21?2:3];
  });
}
function blackstoneTexture(kind){
  const shades=[0xff181420,0xff211d2b,0xff2b2636,0xff342e40,0xff3f384b,0xff50485d,0xff635a70];
  return pixels(16,16,(x,y)=>{
    const h=BC.mix(353,x,y),rim=Math.min(x,y,15-x,15-y);
    if(kind==='blackstone'){
      // Stagger the short, uneven seams between the dark mineral fragments.
      const row=y>>2,u=(x+[1,5,3,7][row])%8,v=y%4;
      const patch=BC.mix(324,row,(x-u+16)%16)%2;
      if(!v&&u>1||!u&&v<3)return shades[1+h%2];
      if(v===1&&u>2||u===1&&v===2)return shades[4+patch];
      return shades[2+patch+h%2];
    }
    if(kind.endsWith('bricks')){
      const u=(x+4*((y>>2)%2))%8,v=y%4;
      if(kind.startsWith('cracked')&&
        (x===[5,6,6,7,6,5,6,6,5,4,3,3,4,3,3,2][y]||y>6&&x===12+(y>>1)%3))return shades[0];
      if(!u||!v)return shades[0];
      return shades[(v===1||u===1?4:v===3||u===7?2:3)+h%2];
    }
    if(rim<2)return shades[rim===0?1:x===14||y===14?2:5];
    if(kind==='chiseled_blackstone'){
      const u=Math.min(x,15-x);
      if(rim===3||y===6&&u>=4&&u<=5||y>=9&&y<=10&&u===6)return shades[0];
      if(y===5||y===8&&u>4||u===4&&y>=9)return shades[6];
      if(y>=9&&u>=5)return shades[4];
    }
    return shades[3+(h%6===0?1:0)+(x+y<10?1:0)];
  });
}
const sources = new Map(), icons = new Map();
BC.Textures = {
  pack: 0,
  images: {},
  /** Decode the bundled PNG data URIs once. */
  load() {
    const data = BC.TEXTURE_DATA || {};
    return Promise.all(Object.entries(data).map(([name, uri]) => new Promise(resolve => {
      const img = new Image();
      img.onload = () => { this.images[name] = img; resolve(); };
      img.onerror = () => resolve();
      img.src = uri;
    })));
  },
  setPack(pack) { if (pack !== this.pack) { this.pack = pack; sources.clear(); icons.clear(); } },
  packTitle: pack => ['Классика WEB', 'Мягкий пиксель', 'Barnocraft ASM'][pack],
  path(file) {
    if (this.pack !== 1 || file.startsWith('hell_') || HELL_FILES.has(file) || file.startsWith('mod/')) return file;
    return this.images['soft/' + file] ? 'soft/' + file : file;
  },
  /** An image/canvas for a texture name; procedural textures win, like in the Java edition. */
  source(name) {
    if (sources.has(name)) return sources.get(name);
    let result = null;
    const file = name.substring(name.lastIndexOf('/') + 1);
    if (name.startsWith('mod/')) {
      const item = BC.Items.find(name.substring(4));
      const rows = item && item.definition && item.definition.icon;
      result = BC.Textures.pixelCanvas(rows || [['b67ac4', '51465c'], ['51465c', 'b67ac4']]);
      sources.set(name, result); return result; // mod icons may change after registration; cached per name
    }
    const storage=/^(coal|iron|gold|diamond|emerald)_block\.png$/.exec(file);
    if(ores.has(file))result=mineralTexture(...ores.get(file));
    else if(storage)result=storageTexture(storage[1]).toCanvas();
    else if(file.includes('blackstone'))result=blackstoneTexture(file.slice(0,-4)).toCanvas();
    if(result){sources.set(name,result);return result;}
    if (name.startsWith('diamond_')) {
      const src = this.source(name.replace('diamond_', 'iron_'));
      const c = canvas(16,16), g = c.getContext('2d');
      g.drawImage(src,0,0,16,16);
      const img = g.getImageData(0,0,16,16), d = img.data;
      for (let i=0; i<d.length; i+=4) {
        if (d[i+2] > 115) {
          d[i+2] = Math.min(255,d[i]*1.3); d[i+1] = d[i+2]*.94; d[i] *= .32;
        }
      }
      g.putImageData(img,0,0); sources.set(name,c); return c;
    }
    const tile = asmTiles[name.replace(/\.png$/, '')];
    const original = equipmentSupports(file) || GEN[file] || this.images[name] || this.images[file];
    if (tile !== undefined && this.images['asm.png'] && (this.pack === 2 || !original)) {
      result = canvas(16, 16);
      result.getContext('2d').drawImage(this.images['asm.png'], (tile % 16) * 16, (tile >> 4) * 16, 16, 16, 0, 0, 16, 16);
    } else if (equipmentSupports(file)) result = equipment(file).toCanvas();
    else if (GEN[file]) result = GEN[file]().toCanvas();
    else result = this.images[name] || this.images[file] || null;
    if (!result) { result = pixels(2, 2, (x, y) => (x + y) % 2 ? 0xff51465c : 0xffb67ac4).toCanvas(); }
    sources.set(name, result);
    return result;
  },
  invalidateMods() { for (const k of Array.from(sources.keys())) if (k.startsWith('mod/')) sources.delete(k); icons.clear(); },
  pixelCanvas(rows) {
    const h = rows.length, w = rows[0].length, r = new Raster(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = String(rows[y][x]); const v = parseInt(c.substring(0, 6), 16);
      const a = c.length === 8 ? parseInt(c.substring(6), 16) : 255;
      r.set(x, y, ((a << 24) | v) >>> 0);
    }
    return r.toCanvas();
  },
  /** Item icon for the GUI at a given pixel size (cached). */
  icon(texture, size) {
    const name = this.path(texture), key = name + '@' + size;
    let c = icons.get(key); if (c) return c;
    const src = this.source(name);
    c = canvas(size, size); const g = c.getContext('2d');
    const big = (src.width || 0) > size * 2;
    g.imageSmoothingEnabled = big; g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, size, size);
    icons.set(key, c); return c;
  },
  /** Square 128 px layer, vertically flipped for WebGL's bottom-up texture coordinates. */
  layerPixels(name, size) {
    const src = this.source(this.path(name)), c = canvas(size, size), g = c.getContext('2d');
    g.imageSmoothingEnabled = (src.width || 0) > size; g.imageSmoothingQuality = 'high';
    g.translate(0, size); g.scale(1, -1); g.drawImage(src, 0, 0, size, size);
    return g.getImageData(0, 0, size, size).data;
  }
};

// ---------------------------------------------------------------- cube font
const GLYPHS = new Map();
const glyph = (c, data) => GLYPHS.set(c, data.split(' ').map(v => parseInt(v, 16)));
[['A', '0E 11 11 1F 11 11 11'], ['B', '1E 11 11 1E 11 11 1E'], ['C', '0F 10 10 10 10 10 0F'], ['D', '1E 11 11 11 11 11 1E'],
 ['E', '1F 10 10 1E 10 10 1F'], ['F', '1F 10 10 1E 10 10 10'], ['G', '0F 10 10 17 11 11 0F'], ['H', '11 11 11 1F 11 11 11'],
 ['I', '1F 04 04 04 04 04 1F'], ['J', '07 02 02 02 12 12 0C'], ['K', '11 12 14 18 14 12 11'], ['L', '10 10 10 10 10 10 1F'],
 ['M', '11 1B 15 15 11 11 11'], ['N', '11 19 19 15 13 13 11'], ['O', '0E 11 11 11 11 11 0E'], ['P', '1E 11 11 1E 10 10 10'],
 ['Q', '0E 11 11 11 15 12 0D'], ['R', '1E 11 11 1E 14 12 11'], ['S', '0F 10 10 0E 01 01 1E'], ['T', '1F 04 04 04 04 04 04'],
 ['U', '11 11 11 11 11 11 0E'], ['V', '11 11 11 11 11 0A 04'], ['W', '11 11 11 15 15 1B 11'], ['X', '11 11 0A 04 0A 11 11'],
 ['Y', '11 11 0A 04 04 04 04'], ['Z', '1F 01 02 04 08 10 1F'], ['0', '0E 11 13 15 19 11 0E'], ['1', '04 0C 04 04 04 04 0E'],
 ['2', '0E 11 01 02 04 08 1F'], ['3', '1E 01 01 0E 01 01 1E'], ['4', '02 06 0A 12 1F 02 02'], ['5', '1F 10 10 1E 01 01 1E'],
 ['6', '0E 10 10 1E 11 11 0E'], ['7', '1F 01 02 04 08 08 08'], ['8', '0E 11 11 0E 11 11 0E'], ['9', '0E 11 11 0F 01 01 0E']
].forEach(([c, d]) => glyph(c, d));
'АВСЕНКМОРТХ'.split('').forEach((c, i) => GLYPHS.set(c, GLYPHS.get('ABCEHKMOPTX'[i])));
[['Б', '1F 10 10 1E 11 11 1E'], ['Г', '1F 10 10 10 10 10 10'], ['Д', '06 0A 0A 0A 0A 1F 11'], ['Ё', '0A 00 1F 10 1E 10 1F'],
 ['Ж', '15 15 0E 04 0E 15 15'], ['З', '1E 01 01 0E 01 01 1E'], ['И', '11 11 13 15 19 11 11'], ['Й', '0A 04 11 13 15 19 11'],
 ['Л', '07 09 09 09 09 09 11'], ['П', '1F 11 11 11 11 11 11'], ['У', '11 11 11 0F 01 01 1E'], ['Ф', '04 0E 15 15 15 0E 04'],
 ['Ц', '12 12 12 12 12 1F 01'], ['Ч', '11 11 11 0F 01 01 01'], ['Ш', '15 15 15 15 15 15 1F'], ['Щ', '15 15 15 15 15 1F 01'],
 ['Ъ', '18 08 08 0E 09 09 0E'], ['Ы', '11 11 11 19 15 15 19'], ['Ь', '10 10 10 1E 11 11 1E'], ['Э', '1E 01 01 0F 01 01 1E'],
 ['Ю', '12 15 15 1D 15 15 12'], ['Я', '0F 11 11 0F 05 09 11'], [' ', '00 00 00 00 00 00 00'], ['?', '0E 11 01 02 04 00 04'],
 ['!', '04 04 04 04 04 00 04'], ['.', '00 00 00 00 00 00 04'], [',', '00 00 00 00 00 04 08'], [':', '00 04 00 00 04 00 00'],
 [';', '00 04 00 00 04 04 08'], ['-', '00 00 00 1F 00 00 00'], ['_', '00 00 00 00 00 00 1F'], ['+', '00 04 04 1F 04 04 00'],
 ['=', '00 00 1F 00 1F 00 00'], ['/', '01 01 02 04 08 10 10'], ['\\', '10 10 08 04 02 01 01'], ['|', '04 04 04 04 04 04 04'],
 ['(', '02 04 08 08 08 04 02'], [')', '08 04 02 02 02 04 08'], ['[', '0E 08 08 08 08 08 0E'], [']', '0E 02 02 02 02 02 0E'],
 ['<', '01 02 04 08 04 02 01'], ['>', '10 08 04 02 04 08 10'], ['"', '0A 0A 0A 00 00 00 00'], ["'", '04 04 08 00 00 00 00'],
 ['%', '19 19 02 04 08 13 13'], ['#', '0A 0A 1F 0A 1F 0A 0A'], ['*', '00 15 0E 1F 0E 15 00'], ['@', '0E 11 17 15 17 10 0F'],
 ['&', '0C 12 14 08 15 12 0D'], ['$', '04 0F 14 0E 05 1E 04'], ['^', '04 0A 11 00 00 00 00'], ['~', '00 00 09 16 00 00 00'],
 ['`', '08 04 00 00 00 00 00'], ['{', '02 04 04 08 04 04 02'], ['}', '08 04 04 02 04 04 08'], ['♥', '00 0A 1F 1F 0E 04 00'],
 ['→', '00 04 02 1F 02 04 00'], ['←', '00 04 08 1F 08 04 00'], ['×', '00 11 0A 04 0A 11 00'], ['·', '00 00 00 04 00 00 00'],
 ['…', '00 00 00 00 00 00 15'], ['№', '11 19 15 13 11 00 1F'], ['°', '0C 12 0C 00 00 00 00'], ['↑', '04 0E 15 04 04 04 04']
].forEach(([c, d]) => glyph(c, d));
for (const c of '—–') GLYPHS.set(c, GLYPHS.get('-'));
GLYPHS.set('•', GLYPHS.get('·')); GLYPHS.set('«', GLYPHS.get('<')); GLYPHS.set('»', GLYPHS.get('>'));
for (const c of '“”„') GLYPHS.set(c, GLYPHS.get('"'));

const fontCache = new Map();
BC.CubeFont = {
  supports: c => GLYPHS.has(c.toUpperCase()),
  scale: size => Math.max(1, Math.round(size / 10)),
  width: (text, size) => Math.max(1, text.length * 6 * BC.CubeFont.scale(size) + 4),
  height: size => 8 * BC.CubeFont.scale(size) + 4,
  /** Render text with a drop shadow; the shadow is tinted like the Java material colour. */
  render(text, size, color = '#ffffff') {
    const key = text + '\u0000' + size + '\u0000' + color;
    let c = fontCache.get(key); if (c) return c;
    if (fontCache.size > 600) fontCache.clear();
    const scale = BC.CubeFont.scale(size), w = BC.CubeFont.width(text, size), h = BC.CubeFont.height(size);
    c = canvas(w, h); const g = c.getContext('2d');
    const rgb = parseInt(color.slice(1), 16), shadow = '#' + [16, 8, 0].map(s => {
      const channel = Math.round(((0x17202a >> s) & 255) * ((rgb >> s) & 255) / 255); return channel.toString(16).padStart(2, '0');
    }).join('');
    for (let pass = 0; pass < 2; pass++) {
      g.fillStyle = pass === 0 ? shadow : color;
      const offset = pass === 0 ? scale : 0;
      for (let i = 0; i < text.length; i++) {
        const rows = GLYPHS.get(text[i].toUpperCase()) || GLYPHS.get('?');
        for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (rows[y] & (1 << (4 - x)))
          g.fillRect(2 + i * 6 * scale + x * scale + offset, 2 + y * scale + offset, scale, scale);
      }
    }
    fontCache.set(key, c); return c;
  }
};
})();
