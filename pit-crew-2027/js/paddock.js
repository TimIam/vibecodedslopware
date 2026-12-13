import { T, canvas, tex, v, pi, white, black, steel, gold } from './stage.js';

import { buildCircuit } from './circuit.js';
import { TEAMS } from './data.js';

function noise(seed = 27) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
function trackSurface() {
  const g = canvas(2048, 1024),
    r = noise();
  g.fillStyle = '#727780';
  g.fillRect(0, 0, 2048, 1024);
  g.fillStyle = '#545a66';
  g.fillRect(0, 0, 2048, 375);
  g.translate(1024, 632);
  g.scale(80, 80);
  const line = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  for (const y of [-3.2, 3.15]) {
    line(-13, y, 26, 0.45, '#164ea2');
    line(-13, y, 26, 0.094, 'white');
    line(-13, y + 0.38, 26, 0.071, 'white');
    for (let x = -13; x < 13; x += 0.72) line(x, y + 0.142, 0.34, 0.144, '#7eb1ff');
  }
  for (const s of [-1, 1]) {
    line(-2.67, s * 1.16, 5.4, 0.065, '#ffffcc');
    line(-2.65, s * 1.45, 5.3, 0.035, '#ffb416');
    line(1.62, s * 1.27, 0.086, s * 1.31, '#f8f7ea');
    line(-1.68, s * 1.27, 0.086, s * 1.31, '#f8f7ea');
    for (let x of [-2.72, 2.72]) line(x, s * 0.75, 0.084, s * 0.72, '#fffabc');
    for (let j = 0; j < 85; j++) {
      const y = s * (0.64 + r() * 0.355);
      line(-11 + r() * 3, y, 10 + r() * 2, 0.006 + r() * 0.021, 'rgba(12,14,21,.083)');
      line(1.4 + r() * 0.3, y, 8 * r(), 0.01 + r() * 0.03, 'rgba(12,14,25,.056)');
    }
  }
  for (let x of [-5.82, 4.96]) {
    line(x, -2.64, 0.87, 5.47, '#293041');
    for (let y = -2.59; y < 2.6; y += 0.31) {
      g.save();
      g.translate(x, y);
      g.transform(1, -0.32, 0, 1, 0, 0);
      line(0, 0, 0.87, 0.146, '#ffbe15');
      g.restore();
    }
  }
  for (let x = -12; x < 13; x += 3.7) line(x, -5.77, 1.9, 0.093, white);
  g.resetTransform();
  const img = g.getImageData(0, 0, 2048, 1024),
    a = img.data;
  for (let i = 0; i < a.length; i += 4) {
    const f = (r() + r() - 1) * 31;
    a[i] += f;
    a[i + 1] += f;
    a[i + 2] += f;
  }
  g.putImageData(img, 0, 0);
  return tex(g);
}
function stand() {
  const g = canvas(1024, 192),
    r = noise();
  g.fillStyle = '#142039';
  g.fillRect(0, 0, 1024, 192);
  for (let j = 0; j < 15; j++) {
    g.fillStyle = '#4c5771';
    g.fillRect(0, j * 11, 1024, 2);
    for (let x = 0; x < 1024; x += 6) {
      if (x % 256 < 18 || r() < 0.08) continue;
      const y = 11 * j + r() * 4;
      g.fillStyle = ['#e24836', '#3064b8', '#ddddff', '#ffb319', '#141830', '#91afc5'][(r() * 6) | 0];
      g.fillRect(x, y + 4, 5, 7);
      g.fillStyle = '#dab693';
      g.fillRect(x + 1, y, 3, 4);
    }
  }
  g.fillStyle = '#103589';
  g.fillRect(0, 162, 1024, 30);
  g.font = 'italic 900 27px Arial';
  g.fillStyle = white;
  g.fillText(
    'VCS   MOTORSPORT      / / /     GRAND  PRIX     / / /      PIT  CREW     / / /     ’27',
    12,
    187,
  );
  return tex(g);
}
function skyline() {
  const g = canvas(512, 256),
    r = noise();
  const grad = g.createLinearGradient(0, 0, 0, 256);
  ['#12308d', '#236fce', '#9fdffd', '#ffecc0'].forEach((c, i) => grad.addColorStop(i / 3, c));
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 28; i++) {
    const x = r() * 512,
      y = 63 + r() * 165;
    for (let j = 0; j < 14; j++) {
      g.fillStyle = 'rgba(255,252,248,.3)';
      g.beginPath();
      g.ellipse(x + r() * 77, y - r() * 12, 5 + r() * 26, 1 + r() * 7, 0, 0, pi * 2);
      g.fill();
    }
  }
  return tex(g);
}
export function paddock(scene, renderer) {
  const floor = new T.Mesh(
    new T.PlaneGeometry(25.6, 12.8),
    new T.MeshPhongMaterial({ map: trackSurface(), shininess: 29, specular: 0x171922 }),
  );
  floor.rotation.x = -pi / 2;
  floor.position.z = -1.5;
  floor.receiveShadow = true;
  scene.add(floor);
  // Repeat a box every 160 logical pixels, matching the race simulation.
  const step = 160 / 14;
  floor.geometry = new T.PlaneGeometry(step, 12.8);
  floor.material.map.repeat.x = step / 25.6;
  floor.material.map.offset.x = (1 - step / 25.6) / 2;
  for (const i of [-2, -1, 1, 2]) {
    const strip = floor.clone();
    strip.position.x = step * i;
    scene.add(strip);
  }
  const stadium = new T.Mesh(new T.PlaneGeometry(70, 6.4), new T.MeshLambertMaterial({ map: stand() }));
  stadium.material.map.wrapS = T.RepeatWrapping;
  stadium.material.map.repeat.x = 3;
  stadium.position.set(0, 3.8, -14);
  stadium.rotation.x = -0.37;
  scene.add(stadium);
  const sky = new T.Mesh(
    new T.PlaneGeometry(145, 35),
    new T.MeshBasicMaterial({ map: skyline(), fog: false }),
  );
  sky.position.set(0, 14, -37);
  scene.add(sky);
  scene.fog = new T.FogExp2(0xa3c5ff, 0.017);
  const sun = new T.DirectionalLight(0xfff2d7, 2.27),
    fill = new T.HemisphereLight(0xf4faff, 0x999ac3, 1.89);
  sun.position.set(4, 8, -4);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -6.4, right: 6.4, bottom: -5, top: 5, near: 0.1, far: 23 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.00034;
  sun.shadow.normalBias = 0.022;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  scene.add(sun, fill);
  let course, active;
  sky.scale.set(5.8, 2.5, 1);
  sky.position.set(0, 31, -154);
  stadium.scale.set(3.35, 1.56, 1);
  stadium.material.map.repeat.x = 6;
  return function scenery(G, track, wet, cinematic, cloud = 0) {
    if (active !== track.map) {
      if (course) {
        scene.remove(course.mesh);
        course.mesh.geometry.dispose();
        course.mesh.material.dispose();
      }
      active = track.map;
      course = buildCircuit(track);
      scene.add(course.mesh);
      stadium.position.set(0, 5, course.far);
    }

    const time = track.time || { sunset: 'sunset', neon: 'night', desert: 'dusk' }[track.theme] || 'day';
    const night = time === 'night',
      late = time === 'sunset' || time === 'dusk';
    course.infield(G, night);
    const tint = night ? 0x15204b : late ? 0xffac82 : wet > 0.1 ? 0x93a0b3 : 0xffffff;
    sky.material.color.set(tint).lerp(new T.Color('#60718b'), cloud * 0.94);
    scene.fog.color.set(night ? 0x182251 : late ? 0xea9671 : 0xb3ccef);
    scene.fog.color.lerp(new T.Color(night?'#263853':'#8798ae'),cloud*.84);
    fill.color.set(night ? '#c1d4ff' : '#f4faff').lerp(new T.Color('#9eacbe'), cloud);
    scene.background = scene.fog.color;
    sun.color.set(night ? 0x99b8ff : late ? 0xffb16b : 0xfff4e2).lerp(new T.Color('#adbed5'),cloud*.76);
    scene.fog.density = cinematic === 'wide' ? 0.0036 + cloud * 0.0038 : 0.01;
    const span = cinematic === 'wide' ? 19 : 6.4;
    if (sun.shadow.camera.right !== span) {
      Object.assign(sun.shadow.camera, {
        left: -span,
        right: span,
        bottom: -span * 0.78,
        top: span * 0.78,
        near: 0.1,
        far: 49,
      });
      sun.position.set(4, 8, -4).multiplyScalar(span > 7 ? 2.25 : 1);
      sun.shadow.camera.updateProjectionMatrix();
    }
    sun.intensity = night ? 2.22 : 2.41 - wet * 1.05;
    fill.intensity = night ? 1.75 : 1.89;
    floor.material.specular.setScalar(0.009 + wet * 0.36);
    floor.material.color.setScalar(1 - wet * 0.43);
    G.box('#30374a', 0, -0.095, -0.5, 80, 0.17, 16);
    for (const s of [-1, 1]) {
      const join = course.pose(s === -1 ? 0.93 : 0.05);
      const edge = s * 18.4;
      G.link(v(edge, 0.04, -6.86), v(join[0], 0.04, -9.85), 0.09, white, 'satin', 'block');
      G.link(v(edge, 0.04, -3.04), v(join[0], 0.04, -8.46), 0.12, gold, 'satin', 'block');
    }
    G.box('#c2c6d8', 0, 0.488, -7.47, 37, 1, 0.33);
    G.box('#142483', 0, 0.55, -7.28, 37, 0.747, 0.08);
    G.box('#f64421', 0, 0.931, -7.28, 37, 0.062, 0.11);
    for (let i = -4; i <= 4; i++) {
      const x = i * 4.23;
      G.text(i % 2 ? 'VCS   RACING' : track.name.toUpperCase(), white, x, 0.54, -7.222, 3.5, 0.469);
      G.box(steel, x, 1.47, -7.45, 0.046, 1.36, 0.049);
    }
    for (let j = 0; j < 4; j++) G.box(steel, 0, 1.09 + j * 0.32, -7.45, 37, 0.015, 0.02);
    // The reverse camera looks into the row of pit garages.
    if (cinematic === 'garage') {
      G.box('#373d4b', 0, -0.127, 9, 80, 0.22, 15);
      G.box('#0c1735', 0, 3.2, 9.4, 74, 6.4, 0.3);
      G.box('#334267', 0, 4.1, 6.85, 74, 0.31, 5.3);
      G.box('#f9f9ff', 0, 3.95, 4.28, 74, 0.11, 0.1, 0, 0, 0, 'glow');
      for (let j = -5; j <= 5; j++) {
        const x = j * 6;
        G.box(steel, x + 2.78, 1.97, 6.6, 0.41, 4, 3.74);
        G.box('#204aba', x + 2.78, 0.84, 4.68, 0.51, 1.7, 0.2);
        G.box('#203470', x, 3.44, 4.62, 5.62, 0.83, 0.18);
        G.text(j === 0 ? 'VCS   MOTORSPORT' : 'PIT CREW   ’27', white, x, 3.46, 4.5, 4.48, 0.57, 0, pi);
        G.box('#ffe64a', x, 3.01, 4.52, 5.58, 0.069, 0.24);
        for (let k = 0; k < 9; k++) G.box('#606983', x, 2.96 - k * 0.174, 7.83, 5.53, 0.156, 0.121);
        G.box('#222e57', x, 0.66, 7.77, 5.58, 1.36, 0.25);
        G.box('#f25017', x, 1.18, 7.41, 5.6, 0.077, 0.23);
        for (let k = 0; k < 2; k++) {
          const desk = x + 1.91 * k - 0.87;
          G.box(black, desk, 0.87, 6.75, 1.52, 1.731, 0.591);
          G.box('#2b5f95', desk, 1.24, 6.43, 1.312, 0.747, 0.073);
          for (let l = 0; l < 5; l++)
            G.box(
              [white, '#49ffe5', gold][l % 3],
              desk - 0.127,
              1.52 - l * 0.132,
              6.38,
              0.51 + l * 0.104,
              0.042,
              0.045,
            );
          G.box('#d4eaff', desk, 3.846, 5.61, 1.679, 0.088, 0.462, 0, 0, 0, 'glow');
        }
      }
    }
    if (cinematic === 'entry') {
      // Open garage doors along the left side of the down-lane shot.
      for (const [i, n] of [
        [0, 0],
        [2, -1],
        [3, -2],
        [4, -3],
      ]) {
        const { c1, c2, short } = TEAMS[i],
          x = (n * 160) / 14;
        G.box('#1c2635', x, 1.63, 6.11, 11.41, 3.36, 0.17);
        G.box('#273248', x, 3.43, 5.26, 11.41, 0.12, 1.62);
        G.box(c1, x, 3.56, 4.58, 11.43, 0.78, 0.26);
        G.box(c2, x, 3.15, 4.53, 11.43, 0.064, 0.29);
        for (const d of [-5.4, 0, 5.4]) {
          G.box('#e9e8df', x + d, 1.57, 5.38, 0.32, 3.17, 1.29);
          G.box(c1, x + d, 0.87, 4.69, 0.35, 1.74, 0.21);
        }
        for (const d of [-2.69, 2.69]) {
          G.text(short, white, x + d, 3.57, 4.43, 3.87, 0.41, 0, pi);
          G.box(white, x + d, 3.09, 4.84, 4.11, 0.043, 0.16, 0, 0, 0, 'glow');
          G.box(c1, x + d, 0.55, 5.57, 3.78, 1.09, 0.79);
          G.box(black, x + d, 1.13, 5.57, 3.93, 0.092, 0.82);
          for (const h of [0, 0.34, 0.68]) G.box(steel, x + d, 0.25 + h, 5.14, 3.66, 0.048, 0.064);
        }
      }
    }
    if (cinematic === 'wide') {
      for (const x of [-160 / 14, 0, 160 / 14]) {
        G.box('#1f2739', x, 0.038, 5.135, 11.41, 0.082, 2.13);
        for (const s of [-1, 1]) {
          G.box(steel, x + 4.22 * s, 1.34, 4.28, 0.092, 2.68, 0.092);
          G.link(v(x + 4.22 * s, 2.68, 4.28), v(x + 4.22 * s, 2.68, 1.37), 0.112, black);
          G.link(v(x + 4.22 * s, 2.68, 1.37), v(x + 4.22 * s, 1.24, 1.37), 0.032, black);
        }
      }
    }
    // Rolling tool chests and the air lines at the garage edge.
    if (!cinematic)
      for (const s of [-1, 1]) {
        G.soft('#123ca1', s * 4.24, 0.54, 3.287, 1.07, 0.992, 0.568);
        G.box(black, s * 4.24, 1.065, 3.287, 1.122, 0.087, 0.58);
        for (let j = 0; j < 5; j++) G.box(steel, s * 4.24, 0.24 + j * 0.153, 2.986, 0.929, 0.042, 0.032);
        G.ao(s * 4.24, 3.287, 1.9, 1);
      }
    return course;
  };
}
