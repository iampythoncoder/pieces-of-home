/* LONG HAUL — loading screen.
 * A warped "spacetime" grid sags into a gravity well. A ship flies a real
 * slingshot path around it (integrated with Newton's law, like the game),
 * and how far along that path it is IS the loading bar. When everything has
 * loaded, the ship whips around the well and flies straight at the camera. */
(function () {
  'use strict';
  const LH = window.LH = window.LH || {};
  const L = { progress: 0, shown: 0, done: false, finishT: 0, t: 0, status: 'Contacting dispatch', log: [] };
  let cvs, ctx, W = 0, H = 0, dpr = 1, path = null, stars = null;

  const LOG = [
    [0.2, 'KESSA SYSTEM  ·  LANTERN DEPOT DISPATCH', 'dim'],
    [0.7, 'SOLAR FLARE ..................... 06:14 LOCAL'],
    [1.15, 'CARGO DRONE NETWORK ............. OFFLINE'],
    [1.6, 'OUTPOSTS WAITING ON SUPPLIES ........ 12'],
    [2.05, 'PILOTS ON SHIFT ...................... 1'],
    [2.5, 'CALLSIGN ...................... SPARROW', 'gold'],
    [3.0, 'PLOTTING FIRST ROUTE'],
  ];

  L.init = function (canvas) {
    cvs = canvas; ctx = canvas.getContext('2d');
    L.resize();
    // Integrate a slingshot around a point mass in the grid's plane.
    path = [];
    let x = -1.55, z = 0.62, vx = 0.95, vz = -0.18;
    const gm = 0.55, dt = 0.004;
    for (let i = 0; i < 4000; i++) {
      const r2 = x * x + z * z + 0.004, inv = gm / (r2 * Math.sqrt(r2));
      vx -= x * inv * dt; vz -= z * inv * dt; x += vx * dt; z += vz * dt;
      if (i % 4 === 0) path.push({ x, z });
      if (Math.hypot(x, z) > 2.6 && i > 400) break;
    }
    // Find the closest-approach index, so progress maps nicely onto the swing.
    let ci = 0, cd = 9; path.forEach((p, i) => { const d = Math.hypot(p.x, p.z); if (d < cd) { cd = d; ci = i; } });
    L.swingIndex = ci;
  };

  L.resize = function () {
    if (!cvs) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
    cvs.style.width = W + 'px'; cvs.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = [];
    for (let i = 0; i < Math.round(W * H / 2500); i++) stars.push({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 1.3 + 0.2, a: Math.random() * 0.7 + 0.15 });
  };

  /* World (x, depth z) on the sagging sheet -> screen. */
  function well(x, z) { return -0.36 / Math.sqrt(x * x + z * z + 0.09) + 0.12; }
  function proj(x, z, yOff) {
    const y = well(x, z) + (yOff || 0);
    const pitch = 0.82, cp = Math.cos(pitch), sp = Math.sin(pitch);
    // Camera looks down at the sheet from above and in front.
    const yy = y * cp - z * sp, zz = y * sp + z * cp + 3.4;
    const f = Math.min(W, H) * 0.95;
    return { x: W / 2 + (x / zz) * f, y: H * 0.42 - (yy / zz) * f, d: zz };
  }

  L.draw = function (dt) {
    L.t += dt;
    const t = L.t;
    ctx.fillStyle = '#03050b'; ctx.fillRect(0, 0, W, H);
    // Stars.
    for (const s of stars) { ctx.fillStyle = `rgba(220,232,255,${s.a * (0.7 + 0.3 * Math.sin(t * 2 + s.x))})`; ctx.fillRect(s.x, s.y, s.s, s.s); }
    const fin = L.done ? Math.min(1, (t - L.finishT) / 1.6) : 0;
    const fade = 1 - Math.max(0, (fin - 0.55) / 0.45);
    ctx.save(); ctx.globalAlpha = fade;

    // The grid.
    const N = 26, span = 2.6;
    ctx.lineWidth = 1;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i <= N; i++) {
        const u = -span + (2 * span * i) / N;
        ctx.beginPath();
        for (let j = 0; j <= 60; j++) {
          const v = -span + (2 * span * j) / 60;
          const p = pass ? proj(u, v) : proj(v, u);
          if (j === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
        const edge = Math.abs(u) / span;
        ctx.strokeStyle = `rgba(94,200,255,${0.32 * (1 - edge * 0.8)})`;
        ctx.stroke();
      }
    }
    // Glow at the bottom of the well (the planet).
    const c = proj(0, 0, 0.02);
    const g = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, Math.min(W, H) * 0.12);
    g.addColorStop(0, 'rgba(255,214,150,0.95)'); g.addColorStop(0.25, 'rgba(255,170,90,0.45)'); g.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, Math.min(W, H) * 0.12, 0, Math.PI * 2); ctx.fill();

    // The ship's progress along the slingshot path.
    L.shown += (L.progress - L.shown) * Math.min(1, dt * 3);
    const swing = L.swingIndex + 25;
    let idx = Math.floor(L.shown * swing);
    if (L.done) idx = Math.min(path.length - 1, swing + Math.floor(Math.pow(fin, 1.4) * (path.length - swing)));
    idx = Math.max(1, Math.min(path.length - 1, idx));
    // Predicted path ahead (dotted), then the flown trail.
    for (let i = idx; i < path.length; i += 6) {
      const p = proj(path[i].x, path[i].z, 0.015);
      ctx.fillStyle = `rgba(127,227,255,${0.35 * (1 - (i - idx) / path.length)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath();
    for (let i = 0; i <= idx; i++) { const p = proj(path[i].x, path[i].z, 0.015); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); }
    ctx.strokeStyle = 'rgba(255,209,102,0.85)'; ctx.lineWidth = 2.2; ctx.stroke();
    const sp = proj(path[idx].x, path[idx].z, 0.015);
    const sg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, 18);
    sg.addColorStop(0, 'rgba(255,255,255,1)'); sg.addColorStop(0.3, 'rgba(255,220,140,0.7)'); sg.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sp.x, sp.y, 18, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Text.
    ctx.save(); ctx.globalAlpha = fade;
    ctx.textAlign = 'center';
    ctx.font = '600 13px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillStyle = '#9fe9ff';
    ctx.fillText('PLOTTING TRAJECTORY  ' + String(Math.round(L.shown * 100)).padStart(3, ' ') + '%', W / 2, H * 0.78);
    ctx.font = '500 11px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillStyle = 'rgba(159,200,230,0.7)'; ctx.fillText(L.status, W / 2, H * 0.78 + 20);
    ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(159,200,230,0.6)';
    ctx.fillText('LANTERN DEPOT  //  DISPATCH CHANNEL 2', 18, 24);
    ctx.textAlign = 'right'; ctx.fillText('KESSA SYSTEM  //  41 LIGHT-YEARS FROM EARTH', W - 18, 24);
    ctx.textAlign = 'left';
    const lines = LOG.filter(l => t >= l[0]);
    const lh = 17, lx = Math.max(16, W * 0.04);
    let ly = H - 22 - (lines.length - 1) * lh;
    ctx.font = `500 ${W < 520 ? 10 : 12}px "IBM Plex Mono", ui-monospace, monospace`;
    for (const l of lines) {
      const n = Math.floor((t - l[0]) * 70);
      let s = l[1].slice(0, n);
      if (n > l[1].length && !l[2] && l === LOG[LOG.length - 1]) s += '.'.repeat(1 + Math.floor(t * 3) % 3);
      ctx.fillStyle = l[2] === 'gold' ? '#ffd166' : l[2] === 'dim' ? 'rgba(159,200,230,0.5)' : 'rgba(200,230,250,0.85)';
      ctx.fillText(s, lx, ly); ly += lh;
    }
    ctx.restore();
    // Final whoosh: the ship flies at the camera and the screen flashes.
    if (L.done && fin > 0.4) {
      const q = (fin - 0.4) / 0.6;
      ctx.fillStyle = `rgba(255,236,200,${Math.max(0, Math.sin(q * Math.PI) * 0.85)})`;
      ctx.fillRect(0, 0, W, H);
    }
    return L.done && fin >= 1;
  };

  L.finish = function () { if (!L.done) { L.done = true; L.finishT = L.t; } };
  LH.Loading = L;
})();
