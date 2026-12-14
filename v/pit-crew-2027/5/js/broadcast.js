import { T, Stage, v, pi, ease, black, white } from './stage.js';
import { chassis, wheel } from './formula.js';
import { driverVisit, reaction } from './driver.js';
import { mix } from './motion.js';
import { jack, corner, fueler, neighbors } from './mechanics.js';
import { paddock } from './paddock.js';
import { TEAMS, COMPOUNDS } from './data.js';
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
    camera = new T.PerspectiveCamera(34, 16 / 9, 0.15, 88);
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
      if (st?.fire?.st === 'on')
        for (let i = 0; i < 10; i++) {
          const k = (t * 2.2 + i * 0.1) % 1;
          G.ball(
            i % 2 ? '#ff6121' : '#ffcc23',
            -0.471 + Math.sin(i * 17) * 0.194,
            0.648 + k * 0.924,
            0.614,
            0.24 * (1 - k),
            0.45 * (1 - k),
            0.22,
            0,
            0,
            0,
            'glow',
          );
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
      shot(
        8.62 * Math.sin(a),
        1.67 + 0.297 * Math.cos(t * 0.33),
        8.62 * Math.cos(a),
        -0.258,
        0.658,
        0.432,
        31,
      );
    } else {
      // Wide pit wall shot spans 30.5 m. The '26 board covered 36.6 m.
      const x = mix(9.2, 0, over),
        y = mix(3.15, 18.95, over),
        z = mix(2.37, 14.23, over);
      shot(
        mix(x, 0.35, zoom),
        mix(y, 8.24, zoom),
        mix(z, 8.86, zoom),
        0,
        mix(0.26, 0.411, zoom),
        mix(mix(-0.41, -0.54, over), 0, zoom),
        mix(mix(42, 38, over), 31, zoom),
        mix(0.104, 0.105, zoom),
      );
    }
    scenery(
      G,
      track,
      wet,
      angle === 1 || angle === 4 ? 'garage' : wide ? (over > 0.26 ? 'wide' : 'entry') : show || angle,
    );
    if (show) car(team, 0, 0, t, null, true);
    function player(stop) {
      if (!stop || stop.done) return;
      const exit = stop.phase === 'leave';
      const q = ease((stop.release.t - 0.16) / 0.89);

      const raw = (stop.carX - 256) / 14;
      const x = exit ? 21 * q : raw < 0 ? raw * 0.412 : raw;
      const z = exit ? -4.81 * ease((x - 4.5) / 5.35) : -4.81 * ease((-x - 3.68) / 6.5);
      if (Math.abs(x) < 21) car(team, x, z, t, stop);
    }
    player(st);
    if (leaving !== st) player(leaving);
    for (const f of [...lane, ...(st?.traffic || [])]) {
      const x = (f.x - 256) / 14;
      if (Math.abs(x) < (wide ? 22 : 11.4)) {
        const depth = ((f.y || 96) - 142) * 0.106;
        car(f.team || f.c.team, x, depth, t, null, false, true, f.c);
      }
    }
    if (race) {
      for (const c of race.cars) {
        const x = (c.dist - Math.round(c.dist)) * 510;
        if (wide && Math.abs(x) < 20 && c.state === 'run' && race.started)
          car(c.team, x, -9 - (c.i % 3) * 1.23, t, null, false, true, c);
        if (c.player && c.state === 'in') {
          const p = c.stateT / 2.4;
          const start = -10.18;
          car(team, mix(-27, start, p), -4.81, t, null, false, true, c);
        }
      }
    }
    if (wide) {
      for (const [i, dx] of [...(over < 0.61 ? [[3, -320 / 14]] : []), [2, -160 / 14], [1, 160 / 14]]) {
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
