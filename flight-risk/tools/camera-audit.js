// Checks the camera in the real page. Paste into the console on localhost, then e.g.
//   audit(['l1-plane','l1-sky'])      add 1 for the far camera
// The autopilot flies each test while every tick is checked: craft in frame, camera
// above ground, no jerks, and the middle of the screen pointing along the path.
window.audit = (ids, cam = 0) => { const V = __fr.view, out = []; const r = document.querySelector('#view'); const keep = r.width;
  for (const id of ids) { __fr.cam(cam); __fr.start(id); __fr.fly(); __fr.bot = true; const R = () => __fr.run;
    let n = 0, offs = 0, under = 0, jerk = 0, jerkAt = '', angSum = 0, angN = 0, angMax = 0, angAt = '', prev = null, nx = 0, ny = 0, offAt = '';
    const p = V.camera.position.clone(), q = V.camera.quaternion.clone(), v = p.clone(), d = p.clone();
    while (['fly', 'rollout'].includes(R().state) && n++ < 60 * 400) { __fr.tick(1); const c = R().craft, K = V.camera; K.updateMatrixWorld();
      v.set(V.at.x, V.at.y + (c.phase === 'canopy' ? 2 : 1), V.at.z).project(K); nx = Math.max(nx, Math.abs(v.x)); ny = Math.max(ny, Math.abs(v.y));
      if (Math.abs(v.x) > .85 || Math.abs(v.y) > .9 || v.z > 1) { offs++; offAt ||= R().t.toFixed(1); }
      if (K.position.y < R().groundAt(K.position.x, K.position.z)[0] + 1) under++;
      if (prev) { const a = 2 * Math.acos(Math.min(1, Math.abs(prev.dot(K.quaternion)))) * 57.3; if (a > jerk) { jerk = a; jerkAt = R().t.toFixed(1) + (c.phase || ''); } } prev = K.quaternion.clone();
      const sp = Math.hypot(c.vx, c.vy, c.vz); if (sp > 6 && c.kind !== 'jetpack') { d.set(0, 0, -1).applyQuaternion(K.quaternion); const a = Math.acos(Math.min(1, (d.x * c.vx + d.y * c.vy + d.z * c.vz) / sp)) * 57.3; angSum += a; angN++; if (a > angMax) { angMax = a; angAt = R().t.toFixed(1) + c.phase; } } }
    out.push(`${id} score ${R().result?.total} off-screen ${offs}${offAt ? '@' + offAt : ''} maxNDC ${nx.toFixed(2)},${ny.toFixed(2)} underground ${under} worst turn/tick ${jerk.toFixed(1)}°@${jerkAt} view-vs-path avg ${(angSum / Math.max(1, angN)).toFixed(1)}° max ${angMax.toFixed(0)}°@${angAt}`); }
  __fr.bot = false; return out.join('\n'); };
