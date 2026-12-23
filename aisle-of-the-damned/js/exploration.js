// Eight metres per cell, one bit per cell in a character save (3,200
// bytes before base64 for a 1,280 m field). A jump reveals only its landing.
const CELL = 8, SIGHT = 64;
export function explore(flags,id,half) {
  const [hx,hz] = half, width = Math.ceil(hx*2/CELL), height = Math.ceil(hz*2/CELL);
  const grid = new Uint8Array(width*height);
  const book = flags.explored ||= {};
  const stamp = '1.'+width+'.'+height+'.';
  const packed = book[id];
  let count = 0, changed = false, last = -1;
  if (typeof packed === 'string' && packed.startsWith(stamp)) {
    try {
      const data = atob(packed.slice(stamp.length));
      if (data.length === Math.ceil(grid.length/8)) {
        for (let i=0;i<grid.length;i++) count += grid[i] = (data.charCodeAt(i>>3) >> (i&7)) & 1;
      }
    } catch { /* A damaged map can be rediscovered independently. */ }
  }
  const col = x=>Math.min(width-1,Math.floor((x+hx)/CELL));
  const row = z=>Math.min(height-1,Math.floor((z+hz)/CELL));
  const inside = (x,z)=>Math.abs(x)<=hx && Math.abs(z)<=hz;
  return {
    id,hx,hz,width,height,cell:CELL,grid,waypoint:null,
    get count() { return count; },
    get percent() { return Math.floor(1000*count/grid.length)/10; },
    seen(x,z) { return inside(x,z) && !!grid[row(z)*width+col(x)]; },
    reveal(x,z) {
      if (!inside(x,z)) return;
      const wp = this.waypoint;
      if (wp && (x-wp.x)**2+(z-wp.z)**2 < 4**2) this.waypoint = null;
      const cx=col(x), cz=row(z), key=cz*width+cx;
      if (last===key) return;
      last=key;
      const r=SIGHT/CELL;
      for (let j=Math.max(0,cz-r);j<=Math.min(height-1,cz+r);j++) {
        for (let i=Math.max(0,cx-r);i<=Math.min(width-1,cx+r);i++) {
          const k=j*width+i;
          if (grid[k] || (i-cx)**2+(j-cz)**2>r*r) continue;
          grid[k]=1; count++; changed=true;
        }
      }
    },
    mark(x,z) {
      if (!this.seen(x,z)) return false;
      this.waypoint = {x,z};
      return true;
    },
    save() {
      if (!changed) return;
      const bytes=new Uint8Array(Math.ceil(grid.length/8));
      for (let i=0;i<grid.length;i++) if (grid[i]) bytes[i>>3] |= 1<<(i&7);
      book[id]=stamp+btoa(String.fromCharCode(...bytes));
      changed=false;
    },
  };
}
