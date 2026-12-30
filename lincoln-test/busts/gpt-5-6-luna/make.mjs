import fs from 'node:fs';

const ring = (n, rx, ry) => Array.from({length:n}, (_,i) => {
  const a = 2*Math.PI*i/n;
  return [+(rx*Math.cos(a)).toFixed(4), +(ry*Math.sin(a)).toFixed(4)];
});

const lines = [];
const add = (name, expr) => lines.push(`${name} = ${expr}`);
add('plinth', 'cyl(1.72,0.30,segs=48) | bevel(all,0.06,segs=2) | smooth(angle=35)');
add('socle', 'cyl(1.40,0.28,segs=48) | move(0,0,0.30) | bevel(all,0.05,segs=2) | smooth(angle=35)');

add('shoulders', `loft([(0.55,${JSON.stringify(ring(32,1.28,0.62))}),(0.78,${JSON.stringify(ring(32,1.34,0.68))}),(1.08,${JSON.stringify(ring(32,1.12,0.60))}),(1.40,${JSON.stringify(ring(32,0.72,0.48))})],t=0) | smooth(angle=35)`);
add('neck', 'cyl(0.47,0.78,segs=32) | move(0,0,1.28) | scale(1,0.82,1) | smooth(angle=35)');
add('head', 'sphere(1) | scale(0.86,0.70,1.23) | move(0,0,2.62) | smooth(angle=28)');
add('brow_mass', 'sphere(1) | scale(0.72,0.57,0.40) | move(0,-0.04,3.24) | smooth(angle=30)');
add('left_ear', 'sphere(1) | scale(0.16,0.105,0.28) | move(-0.82,-0.01,2.78) | smooth(angle=30)');
add('right_ear', 'sphere(1) | scale(0.16,0.105,0.28) | move(0.82,-0.01,2.78) | smooth(angle=30)');
add('left_cheek', 'sphere(1) | scale(0.25,0.12,0.28) | move(-0.40,-0.59,2.75) | smooth(angle=30)');
add('right_cheek', 'sphere(1) | scale(0.25,0.12,0.28) | move(0.40,-0.59,2.75) | smooth(angle=30)');
add('left_eye', 'sphere(1) | scale(0.095,0.055,0.052) | move(-0.285,-0.684,3.18) | smooth(angle=25)');
add('right_eye', 'sphere(1) | scale(0.095,0.055,0.052) | move(0.285,-0.684,3.18) | smooth(angle=25)');
add('left_brow', 'tube([(-0.48,-0.70,3.33),(-0.30,-0.76,3.38),(-0.12,-0.70,3.34)],0.045) | smooth(angle=25)');
add('right_brow', 'tube([(0.12,-0.70,3.34),(0.30,-0.76,3.38),(0.48,-0.70,3.33)],0.045) | smooth(angle=25)');
add('nose', 'sphere(1) | scale(0.16,0.25,0.35) | move(0,-0.78,3.00) | smooth(angle=25)');
add('nose_bridge', 'sphere(1) | scale(0.105,0.13,0.40) | move(0,-0.70,3.20) | smooth(angle=25)');
add('left_nostril', 'sphere(1) | scale(0.065,0.07,0.045) | move(-0.09,-0.965,2.91) | smooth(angle=25)');
add('right_nostril', 'sphere(1) | scale(0.065,0.07,0.045) | move(0.09,-0.965,2.91) | smooth(angle=25)');
add('upper_lip', 'tube([(-0.20,-0.73,2.72),(0,-0.77,2.69),(0.20,-0.73,2.72)],0.045) | smooth(angle=25)');
add('lower_lip', 'sphere(1) | scale(0.19,0.10,0.06) | move(0,-0.79,2.60) | smooth(angle=25)');
add('beard', `loft([(1.86,${JSON.stringify(ring(32,0.12,0.16))}),(2.12,${JSON.stringify(ring(32,0.34,0.24))}),(2.42,${JSON.stringify(ring(32,0.43,0.28))}),(2.60,${JSON.stringify(ring(32,0.38,0.25))})],t=0) | move(0,-0.76,0) | smooth(angle=30)`);
add('left_hair', 'sphere(1) | scale(0.29,0.25,0.42) | move(-0.66,0.02,3.45) | rot(0,0,-18) | smooth(angle=28)');
add('right_hair', 'sphere(1) | scale(0.29,0.25,0.42) | move(0.66,0.02,3.45) | rot(0,0,18) | smooth(angle=28)');
add('hair_top', 'sphere(1) | scale(0.55,0.32,0.22) | move(0,0.02,3.72) | smooth(angle=28)');
add('signature', 'text3d("GPT-5.6 Luna",height=0.16,depth=0.045) | rot(90,0,180) | move(-0.54,1.46,0.24)');

fs.writeFileSync('bust.sculta', lines.join('\n')+'\n');
