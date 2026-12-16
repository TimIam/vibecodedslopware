import { T, pi, v, white, black, steel } from './stage.js';
import { courseFor, gridLane, gridX, TRACK_WIDTH } from './track.js';
import { TEAMS } from './data.js';

// Extrude the minimap spline into a road, with the timing point in front
// of garage zero. The whole field uses this same lap coordinate.
export function buildCircuit(track) {
  const {nodes,point} = courseFor(track), N = nodes.length;
  function pose(t, offset = 0) {
    const [x, z] = point(t),
      a = point(t - 0.002),
      b = point(t + 0.002),
      yaw = Math.atan2(a[1] - b[1], b[0] - a[0]);
    return [x + Math.sin(yaw) * offset, z + Math.cos(yaw) * offset, yaw];
  }
  const vertices = [],
    colors = [];
  const strips = [
    [-5.1, -4.47, null],
    [-4.47, -4.29, white],
    [-4.29, 4.29, '#383e4c'],
    [4.29, 4.47, white],
    [4.47, 5.1, null],
  ];
  for (let i = 0; i < N; i++) {
    for (const [a, b, col] of strips) {
      const rgb = new T.Color(col || (i % 4 < 2 ? '#ed402c' : white));
      for (const [j, w] of [
        [i, a],
        [i, b],
        [i + 1, a],
        [i, b],
        [i + 1, b],
        [i + 1, a],
      ]) {
        const [x, z] = pose(j / N, w);
        vertices.push(x, 0.015, z);
        colors.push(...rgb.toArray());
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  mesh.receiveShadow = true;
  const far = Math.min(...nodes.map((p) => p[1])) - 10;
  const safe = (x, z, w, h) => nodes.every(([a, b]) => Math.abs(a - x) > w / 2 + 6 || Math.abs(b - z) > h / 2 + 6);
  const structures = [];
  for (let i = -5; i <= 5; i++) {
    const x = 17 * i;
    const z = [-31, -39, -47].find((z) => safe(x, z, 15, 10));
    if (z && Math.abs(i) !== 1) structures.push([x, z, i]);
  }
  function infield(G, night) {
    const turf = {
      harbour: '#6a9470',
      forest: '#487749',
      desert: '#c59965',
      alpine: '#8d9c84',
      neon: '#34415c',
      sunset: '#76884a',
    }[track.theme];
    G.box(turf, 0, -0.23, -52, TRACK_WIDTH + 100, 0.28, 174);
    for (const side of [-1, 1]) {
      G.link(v(0, 0.037, -13 + side * 4.17), v(0, 0.037, -13 + side * 0.1), 0.094, white, 'satin', 'block');
      for (let j = 0; j < 2; j++)
        for (let k = 0; k < 11; k++)
          G.box((j + k) % 2 ? black : white, j * 0.39, 0.045, -13 + side * (k + 0.5) * 0.38, 0.39, 0.026, 0.38);
    }
    for (let i=0; i<10; i++) {
      const x=gridX(i)+2.85, z=-13+gridLane(i);
      G.box(white,x,0.039,z,0.13,0.026,2.8);
      for (const side of [-1,1]) G.box(white,x-.65,0.039,z+side*1.35,1.4,0.025,.1);
    }
    for (const [x, z, i] of structures) {
      const color = TEAMS[Math.abs(i) % 5].c1,
        h = i === 0 ? 5 : 3.7;
      G.box('#b9c8d8', x, h * 0.5, z, 14.9, h, 8);
      G.box('#243453', x, h - 0.88, z + 4, 14.88, 1.53, 0.24);
      for (let j = -5; j <= 5; j++)
        G.box(
          night && j % 4 ? '#ffe0a7' : '#5885a4',
          x + j * 1.28,
          h - 0.84,
          z + 4.14,
          1.18,
          1.21,
          0.05,
          0,
          0,
          0,
          night ? 'glow' : 'satin',
        );
      G.box(color, x, h - 1.98, z + 4, 15, 0.61, 0.4);
      G.box(white, x, h + 0.12, z, 16, 0.29, 9.5);
      for (let j = -2; j <= 2; j++) G.box('#35455c', x + 2.81 * j, 1, z + 4, 2.52, 2, 0.09);
      if (!i) {
        G.box('#101f57', x, h + 1, z + 4, 13, 1.68, 0.4);
        G.text('MEDIA   CENTRE', white, x, h + 1, z + 4.23, 11.8, 1.12);
        for (let j = -1; j <= 1; j++) {
          G.box(steel, x + j * 4, h + 1.1, z, 0.18, 2.2, 0.18);
          G.ball(white, x + j * 4, h + 2.35, z, 2.36, 0.48, 2.36, 0.62, 0, -0.33);
          G.link(v(x + 4 * j, h + 2, z), v(x + 4 * j + 0.52, h + 3.43, z + 0.7), 0.11, black);
        }
      } else
        for (const j of [-1, 1]) {
          G.box(steel, x + j * 6, h + 1.87, z, 0.075, 3.8, 0.075);
          G.box(color, x + j * 6 + 0.78, h + 3, z, 1.64, 1, 0.07);
        }
    }
    // Broadcast vans and transporter cabs just behind the main straight.
    for (const sign of [-1, 1]) {
      const x = sign * 12;
      if (!safe(x, -23, 8, 3)) continue;
      const X = u=>x+u*sign, blue='#153e82', glass='#244463';
      G.box(black,x,.61,-23,8.3,.32,2.31);
      G.soft('#e1e5e8',X(-.58),1.91,-23,6.2,2.53,2.44);
      G.box(blue,X(-.58),1.81,-21.76,6.21,.88,.06);
      G.text('VCS   MEDIA',white,X(-.45),1.82,-21.716,3.8,.6);
      G.box('#fe5926',X(-.58),1.31,-21.75,6.18,.09,.06);
      for (const a of [-3.51,-2.61,1.75,2.36]) G.box(steel,X(a),1.91,-21.72,.045,2.4,.05);
      for(let j=0;j<7;j++) G.box('#415772',X(-3.08),2.4+j*.078,-21.685,.72,.041,.05);
      for(const a of [-.68,1.08]) G.soft('#a7b5c3',X(a),3.29,-23,1.36,.31,1.56);
      G.soft(white,X(3.47),1.5,-23,1.85,2.2,2.35);
      G.soft(blue,X(3.55),.75,-23,2.02,.37,2.48);
      G.soft(white,X(3.28),2.62,-23,1.4,.38,2.25,0,0,-sign*.19);
      G.box(glass,X(3.54),2.05,-21.81,1.4,.83,.06);
      G.box(glass,X(4.392),2.05,-23,.055,.84,2.27);
      G.box('#89b8ca',X(3.72),2.09,-21.768,.19,.8,.025,0,0,-.31);
      G.box(steel,X(3.11),1.44,-21.77,.29,.08,.05);
      G.box(black,X(4.42),1.26,-23,.11,.5,1.35);
      for(const side of [-1,1]){
        G.box('#ffebb1',X(4.47),.95,-23+side*.97,.15,.23,.39,0,0,0,'glow');
        G.box(black,X(4.15),1.96,-23+side*1.33,.22,.43,.16);
      }
      for(const a of [-2.84,-1.66,3.55]){
        G.part('disk',black,X(a),.55,-23,1.09,2.61,1.09,pi/2);
        G.part('disk',steel,X(a),.55,-23,.66,2.65,.66,pi/2);
        G.part('disk','#3b4352',X(a),.55,-23,.32,2.69,.32,pi/2);
      }
      G.box(steel,X(-1.98),3.58,-23,.2,1,.2);
      G.ball('#e8eee9',X(-1.98),4,-23,2.35,.32,2.35,.76,0,.32);
      G.part('hoop',steel,X(-1.98),4,-23,2.38,2.38,2.38,.76+pi/2,0,.32);
      for (const u of [-.76,.76]) G.link(v(X(-1.98)+u,4,-23),v(X(-1.98)-.4,4.9,-22.15),.045,black);
      G.ball(black,X(-1.98)-.4,4.9,-22.15,.2,.25,.23);
      G.link(v(X(2),3.1,-23),v(X(2),5.1,-23),.046,black);
    }
    for (let j = -6; j <= 6; j++) {
      const x = j * 4.52;
      G.box('#eef4ef', x, 0.49, -18.52, 4.5, 0.94, 0.19);
      G.box(j % 2 ? '#134987' : '#c12a23', x, 0.56, -18.38, 4.38, 0.69, 0.1);
      G.text(j % 2 ? 'VCS   SPORT' : track.id.toUpperCase(), white, x, 0.56, -18.32, 3.21, 0.51);
    }
    for (let i = -14; i <= 14; i++) {
      const x = i * 8;
      G.box(steel, x, 6, far - 0.6, 0.22, 12, 0.22);
      if (!(i % 2)) {
        G.box(black, x, 13, far, 6.7, 2.2, 0.55);
        for (let j = -3; j <= 3; j++)
          G.box('#fffbd3', x + j * 0.88, 13, far + 0.31, 0.79, 1.58, 0.14, 0, 0, 0, 'glow');
      }
      G.box('#293b54', x, 10, far, 8.02, 0.41, 6);
      if (night) G.box('#84c4ff', x, 9.58, far + 3, 7.9, 0.21, 0.14, 0, 0, 0, 'glow');
      G.box(white, x, 9.82, far + 3, 8, 0.23, 0.24);
    }
    for (let i = -23; i <= 23; i++) {
      const x = i * 4.62,
        h = 3 + 5 * Math.sin(i * 17) ** 2;
      if (!safe(x, -55, 3, 3)) continue;
      if (track.theme === 'neon' || track.theme === 'harbour') {
        if (Math.abs(x) < 35) continue;
        G.box('#3c5877', x, h * 0.66, -55, 3.94, h * 1.32, 5);
        for (let j = 1; j < h; j += 1.7)
          G.box('#fcc57b', x, j, -52.46, 3.65, 0.47, 0.19, 0, 0, 0, night ? 'glow' : 'satin');
        G.box('#a7bfd9', x, h * 1.32, -55, 4, 0.28, 5.1);
      } else {
        const z=-55, fir=track.theme==='alpine'||track.theme==='forest'&&i%3;
        G.part('rod','#674932',x,h*.33,z,.31,h*.66,.31);
        if(fir) {
          for(let j=0;j<4;j++){
            const d=(.59-j*.107)*h;
            G.part('cone',['#153e39','#205549','#337056','#498462'][j],x,h*(.43+j*.15),z,d,h*.52,d,0,i+j*.4,.034*Math.sin(i+j));
          }
        } else {
          for(let j=0;j<6;j++){
            const a=i*3.7+j*2.4, u=x+Math.cos(a)*1.13, w=z+Math.sin(a)*1.04;
            const y=h*(.57+j*.065);
            G.link(v(x,h*.32,z),v(u,y,w),.15,'#70533b');
            G.part('gem',['#284b34','#275637','#336a42','#467942','#588747','#789948'][j],u,y,w,2.9,h*.39,2.69,a,.3,i);
          }
        }
      }
    }
  }
  return { mesh, pose, far, infield };
}
