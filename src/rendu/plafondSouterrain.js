// Le plafond du circuit souterrain : on est sous la mer, et l'on voit d'en
// dessous la surface qui ondule et brille, les rayons du soleil qui
// descendent, le dessous rocheux de nos îles (à leur vraie place, agrandi),
// la cheminée de lave qui monte au volcan (l'arrivée de l'avion), des bancs de poissons. Léger : pas de
// lumière en plus, rien d'animé de lourd, pas de brouillard (silhouettes nettes).

import * as THREE from "three";
import { ILE_CIRCUIT, RAYON_ILE, SECRET, contourCircuit, contourIle, ileSecrete } from "../core/geographie.js";
import { SURFACE, versDessous } from "../core/dessous.js";
import { PISTE } from "../core/souterrain.js";

// La surface de la mer et le repère des îles vues d'en dessous : dans
// core/dessous.js (la physique de l'avion en a besoin aussi).
export { SURFACE, versDessous };

function toile(l, h, dessin) {
  const c = document.createElement("canvas");
  c.width = l;
  c.height = h;
  dessin(c.getContext("2d"), l, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let graine = 11;
const hasard = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);

// Les contours des îles (dans le monde), en points.
function contours() {
  const N = 56;
  const village = [];
  const circuit = [];
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    const rv = (RAYON_ILE + 2.5) * contourIle(a);
    village.push({ x: Math.cos(a) * rv, z: Math.sin(a) * rv });
    const rc = ILE_CIRCUIT.plage * contourCircuit(a);
    circuit.push({ x: ILE_CIRCUIT.x + Math.cos(a) * rc, z: ILE_CIRCUIT.z + Math.sin(a) * rc });
  }
  const sec = ileSecrete();
  const secret = [];
  const fx = Math.sin(sec.cap);
  const fz = Math.cos(sec.cap);
  for (let k = 0; k < N; k++) {
    const t = (k / N) * Math.PI * 2;
    const u = (SECRET.demiLong + SECRET.plage) * Math.cos(t);
    const w = (SECRET.demiLarge + SECRET.plage) * Math.sin(t) * (1 + 0.05 * Math.sin(3 * t));
    secret.push({ x: sec.centre.x + u * fx + w * fz, z: sec.centre.z + u * fz - w * fx });
  }
  return [
    { pts: village, profondeur: 60 },
    { pts: circuit, profondeur: 95, trou: true },
    { pts: secret, profondeur: 55 },
  ];
}

// Le dessous d'une île : une masse de roche qui pend sous la surface, du
// contour (au ras de l'eau) jusqu'à une pointe, cabossée ; mousse en haut,
// roche sombre en bas ; des stalactites ; un liseré de sable autour.
function dessousIle({ pts, profondeur }, roche, sable, pointes) {
  const g = new THREE.Group();
  const c = pts.map((p) => versDessous(p.x, p.z));
  const cx = c.reduce((a, p) => a + p.x, 0) / c.length;
  const cz = c.reduce((a, p) => a + p.z, 0) / c.length;
  const anneaux = 7;
  const pos = [];
  const col = [];
  const idx = [];
  const haut = new THREE.Color(0x4f6b4a);
  const bas = new THREE.Color(0x1c2028);
  const tmp = new THREE.Color();
  // La forme d'un anneau : rétréci vers le centre, plus bas (un dôme renversé).
  const forme = (k) => {
    const f = k / anneaux;
    return { r: Math.pow(1 - f, 0.75), y: SURFACE - profondeur * Math.pow(f, 0.85) };
  };
  for (let k = 0; k <= anneaux; k++) {
    const { r, y } = forme(k);
    tmp.copy(haut).lerp(bas, Math.min(1, (k / anneaux) * 1.6));
    for (const p of c) {
      const bosse = k === 0 ? 0 : (hasard() - 0.5) * profondeur * 0.12;
      pos.push(cx + (p.x - cx) * r + (hasard() - 0.5) * 6 * (k > 0), y + bosse, cz + (p.z - cz) * r + (hasard() - 0.5) * 6 * (k > 0));
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  const n = c.length;
  for (let k = 0; k < anneaux; k++) {
    for (let i = 0; i < n; i++) {
      const a = k * n + i;
      const b = k * n + ((i + 1) % n);
      idx.push(a, b, a + n, b, b + n, a + n); // faces tournées vers le bas (vues d'en dessous)
    }
  }
  // La pointe.
  const fin = pos.length / 3;
  pos.push(cx, SURFACE - profondeur * 1.08, cz);
  col.push(bas.r, bas.g, bas.b);
  for (let i = 0; i < n; i++) idx.push(anneaux * n + i, anneaux * n + ((i + 1) % n), fin);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, roche));
  // Le liseré de sable, juste sous l'eau, autour de l'île.
  const forme2 = new THREE.Shape(c.map((p) => new THREE.Vector2(cx + (p.x - cx) * 1.12, -(cz + (p.z - cz) * 1.12))));
  const trouForme = new THREE.Path(c.map((p) => new THREE.Vector2(p.x, -p.z)).reverse());
  forme2.holes.push(trouForme);
  const rive = new THREE.Mesh(new THREE.ShapeGeometry(forme2).rotateX(-Math.PI / 2), sable);
  rive.position.y = SURFACE - 1.5;
  g.add(rive);
  // Des stalactites, sous la roche.
  for (let s = 0; s < 14; s++) {
    const k = 1 + Math.floor(hasard() * (anneaux - 2));
    const { r, y } = forme(k);
    const p = c[Math.floor(hasard() * n)];
    const long = 6 + hasard() * profondeur * 0.25;
    const m = new THREE.Mesh(pointes, roche);
    m.scale.set(1 + hasard() * 2, long, 1 + hasard() * 2);
    m.position.set(cx + (p.x - cx) * r * 0.92, y - long / 2 + 2, cz + (p.z - cz) * r * 0.92);
    g.add(m);
  }
  return g;
}

export function creerPlafond() {
  const g = new THREE.Group();
  const animations = [];

  // La coupole : bleu-vert lumineux en haut (la mer au soleil), qui plonge
  // dans le noir du vide à l'horizon. Elle suit la caméra.
  const ciel = toile(4, 256, (x, l, h) => {
    const d = x.createLinearGradient(0, 0, 0, h);
    d.addColorStop(0, "#2f9fb8");
    d.addColorStop(0.22, "#176582");
    d.addColorStop(0.42, "#0b2b45");
    d.addColorStop(0.5, "#05070f");
    d.addColorStop(1, "#05070f");
    x.fillStyle = d;
    x.fillRect(0, 0, l, h);
  });
  const coupole = new THREE.Mesh(
    new THREE.SphereGeometry(1100, 32, 16),
    new THREE.MeshBasicMaterial({ map: ciel, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  coupole.renderOrder = -10;
  g.add(coupole);

  // La surface : une nappe claire (plus vive juste au-dessus de soi, la
  // « fenêtre » vers le ciel) et des reflets qui ondulent par-dessus.
  const nappe = toile(256, 256, (x, l, h) => {
    const d = x.createRadialGradient(l / 2, h / 2, 0, l / 2, h / 2, l / 2);
    d.addColorStop(0, "rgba(190,250,255,0.95)");
    d.addColorStop(0.18, "rgba(90,200,225,0.8)");
    d.addColorStop(0.6, "rgba(30,110,150,0.45)");
    d.addColorStop(1, "rgba(10,40,70,0)");
    x.fillStyle = d;
    x.fillRect(0, 0, l, h);
  });
  const eau = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: nappe, transparent: true, depthWrite: false, fog: false }),
  );
  eau.position.y = SURFACE;
  eau.renderOrder = -9;
  g.add(eau);
  const reflets = toile(256, 256, (x, l, h) => {
    x.clearRect(0, 0, l, h);
    x.strokeStyle = "rgba(220,255,255,0.55)";
    x.lineWidth = 3;
    // Un filet de cellules irrégulières (comme la lumière sous l'eau).
    for (let i = 0; i < 70; i++) {
      const cx = hasard() * l;
      const cy = hasard() * h;
      const r = 10 + hasard() * 22;
      x.beginPath();
      for (let k = 0; k <= 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const rr = r * (0.75 + hasard() * 0.5);
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        if (k === 0) x.moveTo(px, py);
        else x.lineTo(px, py);
      }
      x.stroke();
    }
  });
  reflets.wrapS = reflets.wrapT = THREE.RepeatWrapping;
  const masque = toile(128, 128, (x, l, h) => {
    const d = x.createRadialGradient(l / 2, h / 2, 0, l / 2, h / 2, l / 2);
    d.addColorStop(0, "#fff");
    d.addColorStop(0.55, "#888");
    d.addColorStop(1, "#000");
    x.fillStyle = d;
    x.fillRect(0, 0, l, h);
  });
  const vagues = [0, 1].map((k) => {
    const t = reflets.clone();
    t.needsUpdate = true;
    t.repeat.set(14 + k * 5, 14 + k * 5);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 2400).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: t, alphaMap: masque, transparent: true, opacity: 0.5 - k * 0.18, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
    m.position.y = SURFACE - 0.5 - k;
    m.renderOrder = -8;
    g.add(m);
    return m;
  });

  // Le dessous des îles.
  const roche = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, fog: false, side: THREE.DoubleSide, emissive: 0x0d2230 }); // un reflet bleuté de l'eau
  const sable = new THREE.MeshBasicMaterial({ color: 0xd8c690, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const pointes = new THREE.ConeGeometry(1, 1, 6).rotateX(Math.PI);
  for (const ile of contours()) g.add(dessousIle(ile, roche, sable, pointes));

  // La cheminée du volcan (l'arrivée de la manche en avion) : une colonne
  // de lave lumineuse qui monte de la bouche jusque dans la roche de l'île,
  // cerclée d'anneaux de braise qui montent, une lueur rouge à la bouche.
  const C = PISTE.cheminee;
  const bas = C.bas - 14;
  const H = C.haut + 8 - bas;
  const R = C.paroi + 0.6;
  const lave = toile(4, 128, (x, l, h) => {
    const d = x.createLinearGradient(0, 0, 0, h);
    d.addColorStop(0, "rgba(255,210,90,0.75)");
    d.addColorStop(0.6, "rgba(255,90,20,0.35)");
    d.addColorStop(1, "rgba(255,60,10,0.6)");
    x.fillStyle = d;
    x.fillRect(0, 0, l, h);
  });
  const puits = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R * 1.25, H, 32, 1, true),
    new THREE.MeshBasicMaterial({ map: lave, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
  );
  puits.position.set(C.x, bas + H / 2, C.z);
  g.add(puits);
  // La paroi, vue de l'intérieur : de la roche sombre veinée de lave (opaque :
  // dans le puits, on ne voit que lui).
  const veines = toile(256, 256, (x, l, h) => {
    x.fillStyle = "#2a1512";
    x.fillRect(0, 0, l, h);
    for (let k = 0; k < 700; k++) {
      const v = 30 + hasard() * 40;
      x.fillStyle = `rgba(${v + 20},${v * 0.5},${v * 0.4},0.6)`;
      x.fillRect(hasard() * l, hasard() * h, 3, 3);
    }
    x.lineWidth = 3;
    for (let k = 0; k < 14; k++) {
      x.strokeStyle = `rgba(255,${110 + hasard() * 80},40,${0.5 + hasard() * 0.4})`;
      x.beginPath();
      let px = hasard() * l;
      let py = 0;
      x.moveTo(px, py);
      while (py < h) {
        px += (hasard() - 0.5) * 26;
        py += 10 + hasard() * 20;
        x.lineTo(px, py);
      }
      x.stroke();
    }
  });
  veines.wrapS = veines.wrapT = THREE.RepeatWrapping;
  veines.repeat.set(4, H / 30);
  const paroi = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.4, R + 0.4, H, 32, 1, true), new THREE.MeshBasicMaterial({ map: veines, side: THREE.BackSide, fog: false }));
  paroi.position.copy(puits.position);
  g.add(paroi);
  // La roche autour : un cône renversé qui pend sous l'île, ouvert en bas.
  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(R + 26, R + 2, H * 0.55, 14, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x2a1c1c, emissive: 0x3a0e04, roughness: 1, flatShading: true, side: THREE.DoubleSide, fog: false }),
  );
  cone.position.set(C.x, C.haut - H * 0.12, C.z);
  g.add(cone);
  const bouche = new THREE.Mesh(new THREE.TorusGeometry(R + 1.5, 1.1, 8, 40), new THREE.MeshBasicMaterial({ color: 0xff7a2a, fog: false }));
  bouche.rotation.x = Math.PI / 2;
  bouche.position.set(C.x, bas + 1, C.z);
  g.add(bouche);
  const anneaux = [];
  for (let k = 0; k < 7; k++) {
    const a = new THREE.Mesh(new THREE.TorusGeometry(R - 0.5, 0.4, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, depthWrite: false, fog: false }));
    a.rotation.x = Math.PI / 2;
    a.position.set(C.x, 0, C.z);
    a.userData.k = k;
    g.add(a);
    anneaux.push(a);
  }
  animations.push((t) => {
    for (const a of anneaux) {
      const f = ((t * 0.25 + a.userData.k / anneaux.length) % 1);
      a.position.y = bas + f * H;
      a.material.opacity = (1 - f) * 0.9;
    }
    bouche.material.color.setHSL(0.06, 1, 0.5 + 0.1 * Math.sin(t * 4));
  });

  // Les rayons du soleil : de longs voiles clairs qui tombent de la surface
  // (ils défilent quand on avance, comme accrochés au monde).
  const voile = toile(64, 256, (x, l, h) => {
    const d = x.createLinearGradient(0, 0, 0, h);
    d.addColorStop(0, "rgba(200,250,255,0.5)");
    d.addColorStop(1, "rgba(200,250,255,0)");
    x.fillStyle = d;
    x.fillRect(0, 0, l, h);
    x.globalCompositeOperation = "destination-in";
    const c = x.createLinearGradient(0, 0, l, 0);
    c.addColorStop(0, "rgba(0,0,0,0)");
    c.addColorStop(0.5, "rgba(0,0,0,1)");
    c.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = c;
    x.fillRect(0, 0, l, h);
  });
  const geoRayon = new THREE.PlaneGeometry(26, 170).translate(0, -85, 0);
  const matRayon = new THREE.MeshBasicMaterial({ map: voile, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, opacity: 0.55 });
  const rayons = [];
  const MAILLE = 520;
  for (let k = 0; k < 9; k++) {
    const r = new THREE.Group();
    const a = new THREE.Mesh(geoRayon, matRayon);
    const b = new THREE.Mesh(geoRayon, matRayon);
    b.rotation.y = Math.PI / 2;
    r.add(a, b);
    r.rotation.z = 0.18; // le soleil est un peu de biais
    r.userData = { ax: hasard() * MAILLE, az: hasard() * MAILLE, k };
    g.add(r);
    rayons.push(r);
  }

  // Des bancs de poissons, près de la surface, qui tournent autour des îles.
  const geoPoisson = new THREE.BufferGeometry();
  geoPoisson.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 1.4, 0.5, 0, 0, -0.5, 0, 0, 0, 0, -1, 0.4, 0, -1.6, -0.4, 0, -1.6], 3));
  geoPoisson.setIndex([0, 1, 2, 1, 3, 2, 3, 4, 5]);
  const N = 90;
  const poissons = new THREE.InstancedMesh(geoPoisson, new THREE.MeshBasicMaterial({ color: 0x0b2236, side: THREE.DoubleSide, fog: false }), N);
  const bancs = [
    { ...versDessous(0, 0), r: 110 },
    { ...versDessous(ILE_CIRCUIT.x, ILE_CIRCUIT.z), r: 190 },
    { ...versDessous(-40, -40), r: 80 },
  ];
  const membres = Array.from({ length: N }, (_, k) => ({ banc: bancs[k % 3], d: hasard() * 20 - 10, h: hasard() * 12, p: hasard() * 0.5, v: 0.05 + hasard() * 0.02 }));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const axeY = new THREE.Vector3(0, 1, 0);
  const echelle = new THREE.Vector3(2.2, 2.2, 2.2);
  const ici = new THREE.Vector3();
  g.add(poissons);
  animations.push((t) => {
    membres.forEach((m, k) => {
      const a = t * m.v + m.p + (k % 3) * 2;
      const r = m.banc.r + m.d;
      ici.set(m.banc.x + Math.cos(a) * r, SURFACE - 12 - m.h + Math.sin(t * 2 + k) * 0.5, m.banc.z + Math.sin(a) * r);
      q.setFromAxisAngle(axeY, -a); // nez dans le sens du tour
      m4.compose(ici, q, echelle);
      poissons.setMatrixAt(k, m4);
    });
    poissons.instanceMatrix.needsUpdate = true;
  });

  g.userData = {
    animer(t, dt, camera) {
      for (const f of animations) f(t, dt);
      if (!camera) return;
      const cx = camera.position.x;
      const cz = camera.position.z;
      coupole.position.set(cx, camera.position.y, cz);
      eau.position.x = cx;
      eau.position.z = cz;
      vagues.forEach((m, k) => {
        m.position.x = cx;
        m.position.z = cz;
        // Les reflets restent accrochés au monde et ondulent.
        const rep = m.material.map.repeat.x;
        m.material.map.offset.set((cx / 2400) * rep + Math.sin(t * 0.3 + k) * 0.08, (-cz / 2400) * rep + t * (0.012 + k * 0.006));
      });
      for (const r of rayons) {
        const { ax, az, k } = r.userData;
        const x = cx + ((((ax - cx) % MAILLE) + MAILLE * 1.5) % MAILLE) - MAILLE / 2;
        const z = cz + ((((az - cz) % MAILLE) + MAILLE * 1.5) % MAILLE) - MAILLE / 2;
        r.position.set(x, SURFACE, z);
        r.children[0].material.opacity = 0.4 + 0.15 * Math.sin(t * 0.7 + k);
      }
    },
  };
  return g;
}
