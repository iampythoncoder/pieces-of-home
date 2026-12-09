/* PIECES OF HOME — 3D talking characters.
 * Every character is sculpted in code from deformed spheres (no model files):
 * a head with cheekbones, jaw and eye sockets, eyes that blink and look
 * around, eyebrows, a nose, lips and a jaw that opens as they speak, hair,
 * neck and shoulders. They're lit like a film close-up (warm key light,
 * cool fill, coloured rim light) and drawn by their own small renderer, so
 * the portrait can sit in the dialogue box or stand big in a cutscene. */
(function () {
  'use strict';
  const SG = window.SG = window.SG || {};
  const H = { ready: false };
  let T, renderer, scene, camera, canvas, rim, holder = null, cur = null;
  const built = {};
  const st = { talk: 0, speaking: false, word: 0, blink: 0, nextBlink: 2, look: { x: 0, y: 0 }, lookT: { x: 0, y: 0 }, nextLook: 1, t: 0, level: null };

  const LOOKS = {
    oduya: { skin: 0x6b4430, hair: 0xe6e1d8, style: 'bun', eyes: 0x3a2414, top: 0x2a3550, trim: 0xffd166, badge: true, age: 0.6, face: 1.0 },
    reyes: { skin: 0xc58b5e, hair: 0x2a1a12, style: 'long', eyes: 0x4a2e1a, top: 0x1f4a3a, trim: 0x7dffb2, glasses: true, face: 0.96 },
    pip: { skin: 0xe8b98f, hair: 0xff6b3a, style: 'spiky', eyes: 0x2a6a9a, top: 0xc45a20, trim: 0xffd166, blush: true, kid: true, face: 0.92 },
    tomas: { skin: 0xa8714e, hair: 0xece8de, style: 'cap', eyes: 0x3a2414, top: 0x4a5a2a, trim: 0xc8e36b, beard: true, age: 1, face: 1.04 },
    bram: { skin: 0xf0c9a6, hair: 0x7a5a3a, style: 'helmet', eyes: 0x2a4a6a, top: 0x33506a, trim: 0x9fd3ff, beard: true, face: 1.08 },
    marlo: { skin: 0xe2b48c, hair: 0x151520, style: 'bob', eyes: 0x4a2a3a, top: 0x4a1f33, trim: 0xff6b9a, face: 0.98 },
    rook: { skin: 0x6b4430, hair: 0x151520, style: 'short', eyes: 0x2a1a12, top: 0x3a3260, trim: 0xb0a4ff, face: 1.04 },
    tamsin: { skin: 0xf0c9a6, hair: 0xd0703a, style: 'cap', eyes: 0x3a6a3a, top: 0x5a3a1a, trim: 0xffa34d, freckles: true, face: 0.96 },
    juno: { skin: 0x8d5a3b, hair: 0x3a2440, style: 'bun', eyes: 0x2a1a12, top: 0x6a5a3a, trim: 0xf2c48d, face: 0.98 },
    ark: { skin: 0xd8a27a, hair: 0x2a1a12, style: 'headset', eyes: 0x2a1a12, top: 0x283445, trim: 0xf2c48d, face: 1.02 },
    wren: { skin: 0x9a6a4a, hair: 0x1d1410, style: 'short', eyes: 0x2a1a12, top: 0x123844, trim: 0x5ef0ff, face: 1 },
    kessa: { skin: 0x5a3624, hair: 0x14100e, style: 'bun', eyes: 0x2a1a12, top: 0x5a3a1a, trim: 0xffb35e, badge: true, face: 1.0 },
    sol: { skin: 0xc99a72, hair: 0x2a2430, style: 'short', eyes: 0x2a3a5a, top: 0x1f3550, trim: 0x9fd3ff, glasses: true, face: 0.98 },
  };

  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /* The head: a sphere pushed and pulled into a face. One morph target opens the jaw. */
  function headGeometry(L) {
    const g = new T.SphereGeometry(1, 96, 72), p = g.attributes.position, jaw = [];
    const wide = L.face || 1;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let X = x * 0.94 * wide, Y = y * 1.13, Z = z * 1.06;
      if (y < 0.05) { const t = smooth(0.05, -1, y); X *= 1 - 0.27 * t; Z *= 1 - 0.1 * t * (z < 0 ? 1.4 : 1); }          // jaw tapers to the chin
      if (y < -0.5 && z > 0.2) Z += smooth(-0.5, -0.95, y) * 0.18 * z;                                                      // chin forward
      if (z < 0 && y > -0.3) Z *= 1.1;                                                                                       // back of the skull
      if (y > 0.55) Y -= (y - 0.55) * 0.18;                                                                                  // flatter crown
      for (const sx of [-1, 1]) {
        const dx = x - sx * 0.36, dy = y - 0.16, d = Math.hypot(dx, dy);
        if (z > 0.55 && d < 0.27) Z -= (0.27 - d) * 0.42;                                                                    // eye sockets
        const cx = x - sx * 0.55, cy = y + 0.12, dc = Math.hypot(cx, cy);
        if (z > 0.35 && dc < 0.32) { Z += (0.32 - dc) * 0.22; X += sx * (0.32 - dc) * 0.08; }                                // cheekbones
      }
      if (z > 0.6 && y > 0.3 && y < 0.42) Z += 0.02;                                                                         // brow ridge
      if (z > 0.7 && Math.abs(x) < 0.3 && y < -0.24 && y > -0.48) Z -= 0.03;                                                 // mouth area sits back a touch
      p.setXYZ(i, X, Y, Z);
      // Jaw open: everything below the mouth line drops and tucks in.
      const w = z > -0.2 ? smooth(-0.3, -0.42, y) * smooth(-0.2, 0.3, z) : 0;
      jaw.push(0, -0.2 * w, -0.05 * w);
    }
    g.computeVertexNormals();
    g.morphAttributes.position = [new T.Float32BufferAttribute(jaw.map((v, k) => v + p.array[k]), 3)];
    return g;
  }
  function hairTexture(color) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
    const col = new T.Color(color);
    g.fillStyle = '#' + col.getHexString(); g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * 256, l = 20 + Math.random() * 60, k = Math.random() < 0.5 ? 1.25 : 0.7;
      const s = col.clone().multiplyScalar(k);
      g.strokeStyle = '#' + s.getHexString(); g.globalAlpha = 0.25; g.lineWidth = 1 + Math.random();
      g.beginPath(); g.moveTo(x, Math.random() * 256); g.lineTo(x + (Math.random() - 0.5) * 8, Math.random() * 256 + l); g.stroke();
    }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding;
    return t;
  }
  /* The eyeball texture is wrapped round a sphere (longitude × latitude), so the
   * iris is drawn on a 2:1 canvas where a circle covers about 25° of the eye. */
  function irisTexture(color) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    const col = '#' + new T.Color(color).getHexString(), light = '#' + new T.Color(color).multiplyScalar(1.9).getHexString();
    g.fillStyle = '#f2eee8'; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = 'rgba(200,90,90,0.18)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(256 + (i % 2 ? 1 : -1) * (80 + i * 8), 128 + (i - 7) * 9); g.lineTo(256 + (i % 2 ? 1 : -1) * 44, 128 + (i - 7) * 4); g.stroke(); }
    const cx = 256, cy = 128, R = 38;
    const gr = g.createRadialGradient(cx, cy, 6, cx, cy, R); gr.addColorStop(0, light); gr.addColorStop(0.75, col); gr.addColorStop(1, '#0c0c0c');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    for (let i = 0; i < 48; i++) { const a = i / 48 * 7; g.strokeStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.moveTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15); g.lineTo(cx + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3)); g.stroke(); }
    g.fillStyle = '#060606'; g.beginPath(); g.arc(cx, cy, 15, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(cx - 11, cy - 12, 7, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(cx + 10, cy + 9, 3, 0, 7); g.fill();
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  const lin = hex => new T.Color(hex).convertSRGBToLinear();
  /* Skin colour map for the head (sphere UVs: the face is centred at u = 0.25).
   * Warmer cheeks, nose and lips, a little shadow under the eyes, fine mottling. */
  function skinTexture(hex) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    const base = new T.Color(hex), css = col => '#' + col.getHexString();
    g.fillStyle = css(base); g.fillRect(0, 0, 512, 256);
    const blob = (x, y, rx, ry, col, a) => { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(1, col.replace('A', 0)); g.save(); g.translate(x, y); g.scale(rx, ry); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
    const fx = 128;   // the face
    blob(fx - 34, 140, 30, 22, 'rgba(210,70,60,A)', 0.22); blob(fx + 34, 140, 30, 22, 'rgba(210,70,60,A)', 0.22);   // cheeks
    blob(fx, 128, 12, 22, 'rgba(200,70,60,A)', 0.16);                                                                // nose
    blob(fx - 26, 112, 20, 8, 'rgba(60,30,40,A)', 0.18); blob(fx + 26, 112, 20, 8, 'rgba(60,30,40,A)', 0.18);       // under the eyes
    blob(fx, 92, 60, 22, 'rgba(255,240,220,A)', 0.08);                                                               // forehead highlight
    blob(fx, 176, 34, 20, 'rgba(40,20,20,A)', 0.12);                                                                 // under the chin
    const img = g.getImageData(0, 0, 512, 256), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 9; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  const mat = (color, o) => new T.MeshStandardMaterial(Object.assign({ color: lin(color), roughness: 0.6, metalness: 0 }, o || {}));

  function build(id) {
    const L = LOOKS[id] || LOOKS.ark;
    const root = new T.Group(), head = new T.Group(), body = new T.Group();
    root.add(body); root.add(head);
    const skin = mat(L.skin, { roughness: 0.62, emissive: lin(L.skin).multiplyScalar(0.04) });
    const skinM = new T.MeshStandardMaterial({ map: skinTexture(L.skin), roughness: 0.62, metalness: 0, morphTargets: true, emissive: lin(L.skin).multiplyScalar(0.04) });
    // Head and face.
    const hg = headGeometry(L), hm = new T.Mesh(hg, skinM); head.add(hm);
    const nose = new T.Mesh(new T.SphereGeometry(1, 24, 18), skin); nose.scale.set(0.11, 0.2, 0.12); nose.position.set(0, -0.06, 1.0); nose.rotation.x = -0.3; head.add(nose);
    const tip = new T.Mesh(new T.SphereGeometry(0.095, 20, 14), skin); tip.position.set(0, -0.18, 1.07); head.add(tip);
    for (const s of [-1, 1]) {
      const nost = new T.Mesh(new T.SphereGeometry(0.06, 14, 10), skin); nost.position.set(s * 0.085, -0.22, 1.04); head.add(nost);
      const ear = new T.Mesh(new T.SphereGeometry(1, 20, 14), skin); ear.scale.set(0.07, 0.2, 0.13); ear.position.set(s * 0.86 * (L.face || 1), 0.02, -0.06); ear.rotation.y = s * 0.3; head.add(ear);
    }
    // Eyes: white, iris and pupil (one texture), with upper and lower lids.
    const eyes = [], lids = [];
    const iris = new T.MeshStandardMaterial({ map: irisTexture(L.eyes), roughness: 0.12, metalness: 0, emissive: 0x181818 });
    for (const s of [-1, 1]) {
      const eg = new T.Group(); eg.position.set(s * 0.34, 0.14, 0.76); head.add(eg);
      const ball = new T.Mesh(new T.SphereGeometry(0.165, 32, 24), iris); ball.rotation.y = -Math.PI / 2; eg.add(ball); eyes.push(ball);
      const lidMat = skin.clone(); lidMat.side = T.DoubleSide;
      const up = new T.Mesh(new T.SphereGeometry(0.178, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), lidMat); eg.add(up);
      const lo = new T.Mesh(new T.SphereGeometry(0.175, 32, 16, 0, Math.PI * 2, Math.PI * 0.66, Math.PI * 0.34), lidMat); eg.add(lo);
      lids.push(up);
      const lash = new T.Mesh(new T.TorusGeometry(0.177, 0.014, 6, 32, Math.PI), mat(0x1a1410)); lash.rotation.set(Math.PI / 2, 0, 0); up.add(lash);
      // Eyebrow: a bent box.
      const bg = new T.BoxGeometry(0.3, 0.05, 0.07, 8, 1, 1), bp = bg.attributes.position;
      for (let i = 0; i < bp.count; i++) { const x = bp.getX(i); bp.setY(i, bp.getY(i) - x * x * 0.9 + (s * x > 0 ? -0.02 : 0.01)); bp.setZ(i, bp.getZ(i) - x * x * 0.6); }
      bg.computeVertexNormals();
      const brow = new T.Mesh(bg, mat(L.age && L.hair === 0xe6e1d8 ? 0x9a948a : L.hair, { roughness: 0.9 })); brow.position.set(s * 0.34, 0.4, 0.86); brow.rotation.z = s * -0.12; head.add(brow);
      eg.userData.brow = brow;
    }
    // Mouth: dark opening, teeth, tongue, two lips. The lower lip rides the jaw.
    const mouth = new T.Group(); mouth.position.set(0, -0.42, 0.955); mouth.rotation.x = -0.18; head.add(mouth);
    const lipCol = new T.Color(L.skin).lerp(new T.Color(0xa0403e), 0.5).getHex();
    const inner = new T.Mesh(new T.CircleGeometry(0.18, 32), new T.MeshBasicMaterial({ color: lin(0x2a0c0e) })); inner.scale.y = 0.1; mouth.add(inner);
    const teeth = new T.Mesh(new T.BoxGeometry(0.24, 0.05, 0.02), mat(0xf4f0e6, { roughness: 0.3 })); teeth.position.set(0, 0.035, 0.01); mouth.add(teeth);
    const tongue = new T.Mesh(new T.SphereGeometry(0.09, 16, 10), mat(0xc0585a)); tongue.scale.set(1, 0.4, 0.5); tongue.position.set(0, -0.05, -0.02); mouth.add(tongue);
    const upper = new T.Mesh(new T.TorusGeometry(0.17, 0.034, 10, 28, Math.PI), mat(lipCol, { roughness: 0.4 })); upper.scale.set(1, 0.35, 1); upper.position.set(0, -0.005, 0.02); mouth.add(upper);
    const lower = new T.Mesh(new T.TorusGeometry(0.16, 0.042, 10, 28, Math.PI), mat(lipCol, { roughness: 0.4 })); lower.rotation.z = Math.PI; lower.scale.set(1, 0.4, 1); lower.position.set(0, 0, 0.02); mouth.add(lower);
    if (L.blush) for (const s of [-1, 1]) { const b = new T.Mesh(new T.CircleGeometry(0.12, 20), new T.MeshBasicMaterial({ color: lin(0xff7a7a), transparent: true, opacity: 0.28, depthWrite: false })); b.position.set(s * 0.5, -0.12, 0.84); b.rotation.y = s * 0.55; head.add(b); }
    if (L.freckles) for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, f = new T.Mesh(new T.CircleGeometry(0.012, 6), new T.MeshBasicMaterial({ color: 0x8a5030 })); f.position.set(s * (0.3 + Math.random() * 0.25), -0.05 - Math.random() * 0.15, 0.9); f.rotation.y = s * 0.4; head.add(f); }
    if (L.glasses) {
      const fm = mat(0x22303a, { metalness: 0.6, roughness: 0.3 });
      for (const s of [-1, 1]) { const r = new T.Mesh(new T.TorusGeometry(0.19, 0.016, 8, 32), fm); r.position.set(s * 0.33, 0.15, 0.97); head.add(r); const arm = new T.Mesh(new T.BoxGeometry(0.02, 0.02, 0.8), fm); arm.position.set(s * 0.52, 0.17, 0.55); head.add(arm); }
      const br = new T.Mesh(new T.BoxGeometry(0.16, 0.02, 0.02), fm); br.position.set(0, 0.17, 1.0); head.add(br);
    }
    // Hair.
    const hairMat = new T.MeshStandardMaterial({ color: 0xffffff, map: hairTexture(L.hair), roughness: 0.68, side: T.DoubleSide });
    // A hair shell that covers the crown, sides and back but leaves the face open.
    const cap = cover => {
      const g = new T.SphereGeometry(1.07, 64, 40, 0, Math.PI * 2, 0, Math.PI * 0.62), q = g.attributes.position;
      const line = 0.5 - (cover - 0.36) * 1.2;
      for (let i = 0; i < q.count; i++) { const y = q.getY(i), z = q.getZ(i); if (z > 0.3 && y < line) q.setY(i, line - (line - y) * 0.12 * (1 - z)); }
      g.computeVertexNormals();
      const m = new T.Mesh(g, hairMat); m.scale.set(0.99 * (L.face || 1), 1.12, 1.12); m.position.set(0, 0.04, -0.03); head.add(m); return m;
    };
    switch (L.style) {
      case 'short': cap(0.42); break;
      case 'bun': { cap(0.4); const b = new T.Mesh(new T.SphereGeometry(0.36, 28, 20), hairMat); b.position.set(0, 1.12, -0.55); head.add(b); break; }
      case 'long': { cap(0.45); const back = new T.Mesh(new T.CylinderGeometry(1.0, 1.12, 2.1, 40, 1, true, Math.PI * 0.3, Math.PI * 1.4), hairMat); back.material = hairMat.clone(); back.material.side = T.DoubleSide; back.position.set(0, -0.35, -0.08); back.scale.z = 0.95; head.add(back); break; }
      case 'bob': { cap(0.44); const side = new T.Mesh(new T.CylinderGeometry(1.03, 1.08, 1.0, 40, 1, true, Math.PI * 0.32, Math.PI * 1.36), hairMat); side.material = hairMat.clone(); side.material.side = T.DoubleSide; side.position.set(0, 0.0, -0.06); head.add(side); const fr = new T.Mesh(new T.BoxGeometry(1.3, 0.22, 0.3), hairMat); fr.position.set(0, 0.62, 0.78); fr.rotation.x = 0.4; head.add(fr); break; }
      case 'spiky': { cap(0.42); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, c = new T.Mesh(new T.ConeGeometry(0.16, 0.6, 10), hairMat); c.position.set(Math.cos(a) * 0.55, 1.1 + Math.sin(i * 1.7) * 0.05, Math.sin(a) * 0.5 - 0.1); c.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); head.add(c); } break; }
      case 'cap': { cap(0.36); const dome = new T.Mesh(new T.SphereGeometry(1.08, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(L.trim, { roughness: 0.8 })); dome.scale.set(0.98 * (L.face || 1), 0.95, 1.1); dome.position.y = 0.42; dome.rotation.x = -0.12; head.add(dome); const brim = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, 0.05, 32, 1, false, -Math.PI / 2, Math.PI), mat(new T.Color(L.trim).multiplyScalar(0.7).getHex())); brim.position.set(0, 0.58, 0.82); brim.rotation.x = 0.12; head.add(brim); break; }
      case 'helmet': { cap(0.38); const glass = new T.Mesh(new T.SphereGeometry(1.55, 48, 32), new T.MeshPhysicalMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.1, depthWrite: false })); glass.scale.set(1, 1.08, 1); glass.position.y = 0.05; head.add(glass); const ring = new T.Mesh(new T.TorusGeometry(1.05, 0.14, 12, 40), mat(0xd8dee6, { metalness: 0.5, roughness: 0.35 })); ring.rotation.x = Math.PI / 2; ring.position.y = -1.55; body.add(ring); const lamp = new T.Mesh(new T.SphereGeometry(0.08, 12, 8), new T.MeshBasicMaterial({ color: 0xff6b5a })); lamp.position.set(0, 1.56, 0.4); head.add(lamp); break; }
      case 'headset': { cap(0.42); const hm2 = mat(0x222831, { metalness: 0.4, roughness: 0.4 }); const band = new T.Mesh(new T.TorusGeometry(1.0, 0.05, 8, 40, Math.PI), hm2); band.position.y = 0.2; head.add(band); for (const s of [-1, 1]) { const cup = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 0.14, 20), hm2); cup.rotation.z = Math.PI / 2; cup.position.set(s * 0.95, 0.05, -0.02); head.add(cup); } const boom = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.8, 8), hm2); boom.rotation.set(0, 0, 1.25); boom.position.set(-0.68, -0.25, 0.55); boom.rotation.y = -0.6; head.add(boom); const mic = new T.Mesh(new T.SphereGeometry(0.06, 10, 8), new T.MeshBasicMaterial({ color: 0xff6b5a })); mic.position.set(-0.32, -0.42, 0.9); head.add(mic); break; }
    }
    if (L.beard) { const bd = new T.Mesh(new T.SphereGeometry(1.0, 48, 32, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.38), hairMat); bd.scale.set(0.9 * (L.face || 1), 1.2, 1.1); bd.position.set(0, -0.02, 0.04); head.add(bd); }
    // Neck, shoulders and clothes.
    const neck = new T.Mesh(new T.CylinderGeometry(0.4, 0.46, 1.0, 24), skin); neck.position.set(0, -1.45, -0.08); body.add(neck);
    const torso = new T.Mesh(new T.SphereGeometry(1, 48, 32), mat(L.top, { roughness: 0.85 })); torso.scale.set(1.95, 1.05, 0.95); torso.position.set(0, -2.55, -0.15); body.add(torso);
    const collar = new T.Mesh(new T.TorusGeometry(0.52, 0.07, 10, 32), mat(L.trim, { roughness: 0.5 })); collar.rotation.x = Math.PI / 2 - 0.1; collar.position.set(0, -1.82, -0.05); body.add(collar);
    for (const s of [-1, 1]) { const seam = new T.Mesh(new T.BoxGeometry(0.06, 0.9, 0.04), mat(L.trim, { roughness: 0.5 })); seam.position.set(s * 0.9, -2.3, 0.72); seam.rotation.z = s * 0.25; body.add(seam); }
    if (L.badge) { const b = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.05, 20), mat(L.trim, { metalness: 0.7, roughness: 0.3 })); b.rotation.x = Math.PI / 2; b.position.set(0.75, -2.2, 0.82); body.add(b); }
    if (L.kid) { root.scale.setScalar(0.94); }
    root.userData = { head, body, hm, eyes: root.children, eg: head.children.filter(c => c.isGroup), lids, mouth, inner, teeth, tongue, lower, upper };
    return root;
  }

  H.init = function () {
    T = window.THREE; if (!T) return false;
    try {
      canvas = document.createElement('canvas'); canvas.className = 'person3d';
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
      scene = new T.Scene();
      camera = new T.PerspectiveCamera(22, 1, 0.1, 100); camera.position.set(0, -0.35, 9.4); camera.lookAt(0, -0.55, 0);
      const key = new T.DirectionalLight(0xfff0e0, 1.45); key.position.set(-3, 3, 5); scene.add(key);
      const fill = new T.HemisphereLight(0x9ab8ff, 0x1a1020, 0.5); scene.add(fill);
      rim = new T.DirectionalLight(0x5ef0ff, 2.0); rim.position.set(4, 2, -4); scene.add(rim);
      const rim2 = new T.DirectionalLight(0xffb070, 0.9); rim2.position.set(-4, 1, -3); scene.add(rim2);
      H.ready = true;
    } catch (e) { H.ready = false; }
    return H.ready;
  };
  /* Put the character canvas inside `el`, sized to it. */
  H.mount = function (el) {
    if (!H.ready || !el) return false;
    if (canvas.parentNode !== el) { el.innerHTML = ''; el.appendChild(canvas); }
    holder = el; H.resize();
    return true;
  };
  H.resize = function () {
    if (!holder) return;
    const w = holder.clientWidth || 200, h = holder.clientHeight || 230;
    renderer.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  H.show = function (id) {
    if (!H.ready) return;
    if (!built[id]) { built[id] = build(id); scene.add(built[id]); }
    for (const k in built) built[k].visible = k === id;
    if (cur !== id) { st.word = 0.6; st.lookT = { x: 0, y: 0 }; }
    cur = id;
    rim.color.setHex((LOOKS[id] || LOOKS.ark).trim);
  };
  H.talking = on => { st.speaking = !!on; };
  H.word = () => { st.word = 1; };
  H.level = v => { st.level = v; };     // real audio loudness 0..1 when a recording plays
  H.visible = () => !!(holder && holder.offsetParent && cur);

  H.frame = function (dt) {
    if (!H.ready || !cur || !H.visible()) return;
    st.t += dt;
    const c = built[cur].userData, t = st.t;
    // Mouth: real loudness when we have it, otherwise syllable-like motion while speaking.
    let target = 0;
    if (st.level !== null && st.level !== undefined) target = Math.min(1, st.level * 2.4);
    else if (st.speaking) target = 0.18 + 0.55 * Math.max(0, Math.sin(t * 15.5) * 0.6 + Math.sin(t * 9.1 + 1.3) * 0.4) + st.word * 0.25;
    st.talk += (target - st.talk) * Math.min(1, dt * 18);
    st.word = Math.max(0, st.word - dt * 3);
    const o = st.talk;
    c.hm.morphTargetInfluences[0] = o * 0.75;
    c.inner.scale.y = 0.08 + o * 0.85; c.inner.position.y = -o * 0.07;
    c.teeth.visible = o > 0.15; c.tongue.visible = o > 0.35;
    c.lower.position.y = -o * 0.15; c.upper.position.y = 0.01 + o * 0.015;
    // Blinks.
    st.nextBlink -= dt;
    if (st.nextBlink <= 0) { st.blink = 0.16; st.nextBlink = 2.2 + Math.random() * 3.2; }
    let lid = 0; if (st.blink > 0) { st.blink -= dt; lid = Math.sin((1 - st.blink / 0.16) * Math.PI); }
    c.lids.forEach(l => { l.rotation.x = -1.2 + lid * 1.5; });
    // Eyes glance around, mostly at you.
    st.nextLook -= dt;
    if (st.nextLook <= 0) { st.nextLook = 0.7 + Math.random() * 2.2; st.lookT = Math.random() < 0.55 ? { x: 0, y: 0 } : { x: (Math.random() - 0.5) * 0.5, y: (Math.random() - 0.5) * 0.25 }; }
    st.look.x += (st.lookT.x - st.look.x) * Math.min(1, dt * 14); st.look.y += (st.lookT.y - st.look.y) * Math.min(1, dt * 14);
    c.eg.forEach(g => { if (g.children[0]) { g.children[0].rotation.y = -Math.PI / 2 + st.look.x; g.children[0].rotation.z = -st.look.y; } if (g.userData.brow) g.userData.brow.position.y = 0.4 + st.word * 0.035 + (st.speaking ? 0.012 : 0); });
    // Head and breathing.
    c.head.rotation.y = Math.sin(t * 0.45) * 0.08 + st.look.x * 0.25;
    c.head.rotation.x = Math.sin(t * 0.6) * 0.03 - st.word * 0.05 + (st.speaking ? 0.02 : 0);
    c.head.rotation.z = Math.sin(t * 0.37) * 0.03;
    c.body.scale.y = 1 + Math.sin(t * 1.5) * 0.012;
    c.head.position.y = Math.sin(t * 1.5) * 0.01;
    renderer.render(scene, camera);
  };
  SG.People = H;
})();
