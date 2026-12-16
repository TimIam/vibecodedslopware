import { T, Stage, v, pi, ease, black, white } from './stage.js';
import { chassis, wheel } from './formula.js';
import { driverVisit, reaction } from './driver.js';
import { mix } from './motion.js';
import { jack, corner, fueler, neighbors } from './mechanics.js';
import { paddock } from './paddock.js';
import { TEAMS, COMPOUNDS } from './data.js';
import { PIT_IN, PIT_OUT, IN_T, OUT_T } from './race.js';
import { gridLane } from './track.js';
import { BAY, WALL_END } from './scene.js';
import { WHEELS } from './gfx.js';

export function makeBroadcast(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  });
  const width = 768,
    height = 432;
  renderer.setSize(width, height, false);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(34, 16 / 9, 0.15, 245);
  const cockpit = new T.PerspectiveCamera(38, 136 / 75, 0.055, 10);
  function closeUp(cam, st) {
    const h = 0.953 + 0.097 * (st.lift[0] + st.lift[1]);
    cam.position.set(1.21, h + 0.929, -0.297);
    cam.lookAt(0.058, h - 0.069, -0.412);
  }
  const G = new Stage(scene),
    scenery = paddock(scene, renderer);
  // 15-bit colour and ordered dithering on the 3D picture only.
  const rt = new T.WebGLRenderTarget(width, height, { colorSpace: T.SRGBColorSpace });
  const pass = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  pass.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: { picture: { value: rt.texture } },
        vertexShader: 'varying vec2 p; void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `uniform sampler2D picture;varying vec2 p;
    void main(){
      int x=int(gl_FragCoord.x)%4, y=int(gl_FragCoord.y)%4;
      float m[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
      vec3 c=linearToOutputTexel(texture2D(picture,p)).rgb;
      gl_FragColor=vec4(floor(clamp(c,0.,1.)*31.+(m[x+y*4]+.5)/16.)/31.,1.);
    }`,
      }),
    ),
  );
  function shot(x, y, z, tx, ty, tz, fov, offset = 0) {
    camera.position.set(x, y, z);
    camera.lookAt(tx, ty, tz);
    camera.fov = fov;
    camera.setViewOffset(width, height, 0, offset * height, width, height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function car(team, x, z, t, st = null, show = false, simple = false, entry = null) {
    const [l, r] = st ? st.lift : [0, 0],
      h = (l + r) * 0.097,
      tilt = ((r - l) * 0.194) / 4.64;
    const damage = st?.repair || (entry?.damage && { variant: entry.wingVariant });
    const yaw =
      st?.phase === 'arrive'
        ? -0.449 * Math.sin(pi * ease((-x - 3.68) / 6.5))
        : st?.phase === 'leave'
          ? 0.42 * Math.sin(pi * ease((x - 4.5) / 5.35))
          : 0;
    G.local(x, 0, z, yaw, 0, () => {
      G.ao(0, 0, 6.36, 2.32);
      G.local(0, h, 0, 0, tilt, () => {
        chassis(G, team, st?.car.num || entry?.num || 7, damage, simple);
        for (const w of st?.wheels || WHEELS) {
          const rear = w.id[0] === 'R',
            sign = w.id[1] === 'L' ? -1 : 1;
          if (w.st === 'swap') continue;
          const cmp = st ? (['wait', 'off'].includes(w.st) ? st.oldCompound : st.compound) : 'soft';
          const spin = show ? 0 : simple ? -t * 21 : -x / 0.362 - (w.spin || 0);
          wheel(
            G,
            rear ? -1.68 : 1.62,
            0.362,
            sign * 0.822,
            sign,
            COMPOUNDS[cmp].color,
            rear ? 0.405 : 0.33,
            spin,
            simple,
          );
        }
      });
      for (const s of [-1, 1]) for (const a of [-1, 1]) G.ao(1.66 * a, 0.822 * s, 1.1, 0.709);
      if (st?.fire && (st.fire.st === 'on' || st.fire.spray > 0)) {
        const fire = st.fire;
        const heat = fire.st === 'out' ? 0 : 1 - (0.77 * fire.n) / fire.need;
        const foam = fire.spray || 0;
        for (let i = 0; i < 32; i++) {
          const u = (i * 0.618 + t * (1.1 + 0.12 * (i % 6))) % 1;
          const x = -0.49 + Math.sin(i * 5 + t * 8) * 0.22 - u * u * 0.32,
            z = 0.55 + 0.16 * Math.sin(i * 17);
          const radius = (1 - u) * (0.15 + 0.16 * Math.sin(i) ** 2) * heat;
          if (heat)
            G.ball(
              u < 0.22 ? '#fff4a2' : u < 0.62 ? '#ff9816' : '#ff3710',
              x,
              0.63 + u * 1.36 * heat,
              z,
              radius,
              0.41 * heat * (1 - u) + 0.08,
              radius,
              0,
              0,
              0.19,
              'glow',
            );
          if (i < 10 && heat)
            G.ball(
              u < 0.5 ? '#343647' : '#5b6174',
              x - 0.51 * u,
              1.01 + 1.25 * u * heat,
              z,
              0.42 * heat * (1 - u),
              0.56 * heat * (1 - u),
              0.31 * heat * (1 - u),
            );
          if (foam) {
            const q = Math.min(1, (0.46 - foam) * 7),
              m = u * q;
            const w = (0.05 + 0.28 * m) * Math.min(1, foam * 7);
            G.ball(
              i % 3 ? '#f7fffe' : '#adcee5',
              -1.52 + m * (1.1 + 0.3 * Math.sin(i)),
              0.99 - 0.36 * m + 0.16 * Math.sin(m * pi) + 0.11 * m * Math.cos(i),
              2.19 - 1.56 * m + 0.24 * m * Math.cos(i * 7),
              w,
              w * 0.86,
              w * 1.6,
            );
          }
        }
        if (foam) G.link(v(-1.72, 0.99, 2.48), v(-1.5, 0.99, 2.16), 0.15, '#b3291c');
      }
    });
  }
  return function render(
    track,
    t,
    st,
    {
      show = false,
      garage = false,
      wet = 0,
      lane = [],
      race = null,
      incident = null,
      angle = 0,
      form = {},
      leaving = null,
    } = {},
  ) {
    const team = TEAMS[0];
    const zoom = ease(form.zoom || 0),
      over = ease(form.close || 0);
    const grid = race ? 1-ease(race.time / 1.8) : 0;
    const wide = !show && !angle && zoom < 0.98;
    if (garage) shot(3 + 1.8 * Math.sin(t * 0.66), 2.7, 6.83, 0, 0.454, 0, 29);
    else if (angle === 4) {
      shot(0, 1, 2, 0, 1, 0, 39);
      closeUp(camera, st);
    } else if (angle === 1) shot(5.68, 1.68, -2.72, 3.37, 0.724, 0.32, 40);
    else if (angle === 2) shot(-5.6, 1.69, 2.79, -3.21, 0.68, 0, 39);
    else if (angle === 3) shot(5.98, 3.771, 6.67, 0, 0.41, 0, 39);
    else if (show) {
      const a = 1.008 + Math.sin(t * 0.24) * 0.082;
      shot(8.62 * Math.sin(a), 1.67 + 0.297 * Math.cos(t * 0.33), 8.62 * Math.cos(a), -0.258, 0.658, 0.432, 31);
    } else {
      // Square to the pit straight, with a gentle push towards the team.
      const x = -33*grid,
        y = mix(mix(11.8, 9.7, over),51,grid),
        z = mix(25, 21, over);
      shot(
        mix(x, 0.35, zoom),
        mix(y, 8.24, zoom),
        mix(z, 8.86, zoom),
        x,
        mix(0.26, 0.411, zoom),
        mix(mix(mix(-10, -11.8, over), -13, grid), 0, zoom),
        mix(mix(46, 42.5, over), 31, zoom),
        mix(mix(0.04, 0.008, over), 0.105, zoom),
      );
    }
    const course = scenery(
      G,
      track,
      wet,
      angle === 1 || angle === 4 ? 'garage' : wide ? 'wide' : show || angle,
      race?.scan.cover || 0,
    );
    if (show) car(team, 0, 0, t, null, true);
    // Connect the fast lane to the actual spline at the simulated split and merge.
    function laneCar(c, x, z, turn = 0) {
      const [gateX, gateZ] = course.pose(x < 0 ? PIT_IN : PIT_OUT, ((c.i % 3) - 1) * 2.42);
      const u = (Math.abs(x) - WALL_END) / Math.max(1, Math.abs(gateX) - WALL_END);
      const a = ease(u),
        yaw = Math.atan2((z - gateZ) * 6 * Math.max(0, u * (1 - u)), gateX - Math.sign(x) * WALL_END);
      G.local(x, 0.024, mix(z, gateZ, a), a > 0 && a < 1 ? (x < 0 ? yaw - pi : yaw) : turn, 0, () =>
        car(c.team, 0, 0, t, null, false, true, c),
      );
    }
    function player(stop) {
      if (!stop || stop.done) return;
      const exit = stop.phase === 'leave';
      const q = ease((stop.release.t - 0.16) / 0.89);

      const raw = (stop.carX - 256) / 14;
      const x = exit ? 21 * q : raw < 0 ? raw * 0.412 : raw;
      const z = exit ? -4.81 * ease((x - 4.5) / 5.35) : -4.81 * ease((-x - 3.68) / 6.5);
      if (exit && race && stop.release.t >= 0.858) return;
      if (Math.abs(x) < 21) car(team, x, z, t, stop);
    }
    player(st);
    if (leaving !== st) player(leaving);
    for (const f of [...lane, ...(st?.traffic || [])]) {
      const x = (f.x - 256) / 14;
      if (race && f.c) {
        laneCar(f.c, x, ((f.y || 96) - 142) * 0.106, f.yaw);
        continue;
      }
      if (Math.abs(x) < (wide ? 22 : 11.4)) {
        const depth = ((f.y || 96) - 142) * 0.106;
        car(f.team || f.c.team, x, depth, t, null, false, true, f.c);
      }
    }
    if (race) {
      for (const c of race.cars) {
        if (wide && c.state === 'run' && !c.dnf) {
          const lane = mix(gridLane(c.grid), ((c.i % 3) - 1) * 2.42, ease((c.dist-.025)/.08));
          const [x, z, yaw] = course.pose(c.dist, lane);
          if (Math.abs(x + 33*grid) < 44*grid + (18 - z) * 1.09 + 5) {
            G.local(x, 0.024, z, yaw, 0, () => car(c.team, 0, 0, t, null, false, true, c));
          }
        }
        if (c.player && c.state === 'in') {
          const p = c.stateT / IN_T;
          laneCar(c, mix(course.pose(PIT_IN)[0], -10.18, p), -4.81);
        } else if (c.player && c.state === 'out') {
          const p = c.stateT;
          const end = course.pose(PIT_OUT)[0];
          if (c.bypass) laneCar(c, mix(-10.18, end, p / OUT_T), -4.81);
          else if (p >= 0.858) laneCar(c, mix(18.5, end, (p - 0.858) / (OUT_T - 0.858)), -4.81);
        }
      }
    }
    if (wide) {
      for (const [i, dx] of [
        [2, -BAY],
        [1, BAY],
      ]) {
        const rival = race?.cars.find((c) => c.team === TEAMS[i] && ['box', 'in'].includes(c.state));
        G.local(dx, 0, 0, 0, 0, () => neighbors(G, TEAMS[i], t + i, rival, form.neighbors?.[TEAMS[i].id]));
      }
    }
    if (!garage) for (const w of st?.wheels || WHEELS) corner(G, team, t, w, st, show, form);
    if (!show) {
      fueler(G, team, t, st, form);
      driverVisit(G, team, t, st, form);
    }
    const jackStop = leaving && leaving.release.t < 0.32 ? leaving : st;
    if (!garage) for (const front of [false, true]) jack(G, team, t, front, jackStop, show, form);
    if (!show) {
      const d = st?.phase === 'release' ? st.danger() : st?.phase === 'leave' ? 0 : 2;
      G.box(black, 4.62, 0.98, -2.35, 0.087, 1.965, 0.087);
      G.soft(black, 4.62, 1.96, -2.35, 0.851, 0.386, 0.203);
      for (let i = 0; i < 3; i++)
        G.ball(
          i === d ? ['#4bff71', '#ffcd28', '#ff1607'][i] : '#383a46',
          4.62 + 0.25 * (2 - i) - 0.25,
          1.96,
          -2.29,
          0.201,
          0.201,
          0.18,
          0,
          0,
          0,
          'glow',
        );
      G.text('PIT OUT', white, 4.62, 1.632, -2.27, 0.761, 0.169);
    }
    // Inspection camera uses the same assembly as the car on track.
    if (incident) {
      G.box('#474b55', 0, -6.08, 0, 9, 0.15, 6);
      G.local(0, -6, 0, 0, 0, () => car(team, 0, 0, t, null, false, false, incident));
    }
    G.finish();
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    const driver = st?.working && reaction(st.driver);
    const repair = st?.working && st.repair && st.repair.st !== 'done';
    if (!angle && (incident || repair || driver)) {
      if (driver) closeUp(cockpit, st);
      else {
        const h = incident ? -6 : (st.lift[0] + st.lift[1]) * 0.097;
        const x = incident ? 0 : (st.carX - 256) / 14;
        cockpit.position.set(x + 3.34, h + 2.19, 0.46);
        cockpit.lookAt(x + 2.32, h + 0.15, 0);
      }
      rt.viewport.set(incident ? 138 : 12, 308, 204, 100);
      rt.scissor.copy(rt.viewport);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      renderer.shadowMap.autoUpdate = false;
      renderer.render(scene, cockpit);
      renderer.shadowMap.autoUpdate = true;
      rt.scissorTest = false;
      rt.viewport.set(0, 0, width, height);
    }
    renderer.setRenderTarget(null);
    renderer.render(pass, ortho);
  };
}
