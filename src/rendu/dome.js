// Le ciel des balades (voiture, jet ski, avion, parachute) : un dôme en
// dégradé qui suit la caméra, un halo autour du soleil, des étoiles la nuit.
// Son horizon a la couleur du brouillard : la mer et le ciel se fondent sans
// ligne. Un seul maillage, un shader très simple.

import * as THREE from "three";

export function creerDome() {
  const uniforms = {
    uHaut: { value: new THREE.Color(0x5fb7d8) },
    uMilieu: { value: new THREE.Color(0x8fd0ea) },
    uBas: { value: new THREE.Color(0xbfe6f5) },
    uSoleil: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    uTeinte: { value: new THREE.Color(0xfff1d6) },
    uNuit: { value: 0 },
  };
  const materiau = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // tout au fond
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uHaut, uMilieu, uBas, uSoleil, uTeinte;
      uniform float uNuit;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = mix(uBas, uMilieu, smoothstep(0.0, 0.16, h));
        c = mix(c, uHaut, smoothstep(0.12, 0.6, h));
        float s = max(dot(d, uSoleil), 0.0);
        float jour = 1.0 - uNuit * 0.75;
        c += uTeinte * (pow(s, 6.0) * 0.18 + pow(s, 64.0) * 0.35 + smoothstep(0.9985, 0.9993, s) * 1.4) * jour;
        // Un voile clair juste au-dessus de l'horizon (la brume de mer).
        c = mix(c, uBas * 1.06, (1.0 - smoothstep(0.0, 0.06, abs(h))) * 0.5);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), materiau);
  dome.frustumCulled = false;
  dome.renderOrder = -10;

  // Les étoiles : des points fixes sur le haut du dôme, visibles la nuit.
  const n = 420;
  const pos = new Float32Array(n * 3);
  let graine = 11;
  const hasard = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    const a = hasard() * Math.PI * 2;
    const y = 0.08 + hasard() * 0.92;
    const r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * r * 280, y * 280, Math.sin(a) * r * 280], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const etoiles = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  etoiles.frustumCulled = false;
  etoiles.renderOrder = -9;
  dome.add(etoiles);

  return {
    dome,
    // `x` : l'ambiance (ciel.js) ; `soleil` : la position de la lumière.
    regler(x, soleil) {
      // L'horizon : la plus claire des teintes du ciel ; le zénith : la plus foncée.
      const [c0, c1, c2] = x.ciel.map((c) => new THREE.Color(c));
      const clair = (c) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
      const [bas, haut] = clair(c0) >= clair(c2) ? [c0, c2] : [c2, c0];
      uniforms.uBas.value.copy(bas);
      uniforms.uMilieu.value.copy(c1).lerp(bas, 0.35);
      uniforms.uHaut.value.copy(haut).multiplyScalar(0.8);
      uniforms.uSoleil.value.copy(soleil).normalize();
      uniforms.uTeinte.value.setHex(x.soleil);
      uniforms.uNuit.value = x.nuit;
      etoiles.material.opacity = Math.max(0, (x.nuit - 0.4) / 0.6) * 0.9;
    },
    // La couleur de l'horizon : celle du brouillard.
    horizon: uniforms.uBas.value,
    suivre(camera) {
      dome.position.copy(camera.position);
    },
  };
}
