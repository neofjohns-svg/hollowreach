// Something that runs between the trees. Blacker than the dark behind it, soft at the edges, smeared by its own speed: there is never anything to get a good look at. client/eerie.js decides when and where; this only draws it.
import * as THREE from 'three';
const MAX = 60, V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(), D = V(), C = V();
/** Metres it covers in one full stride: both feet once. */
export const STRIDE = 3.3;
/** Where everything is at some point of a stride (0..1), in its own space: forward -z, up y, feet on 0. Each piece: [from, to, how thick]. Too tall, bent low over its own speed, with arms that hang and trail instead of swinging. */
export function gait(u) {
  const a = u * 6.2832, hop = 0.07 * Math.abs(Math.sin(a)), hip = V(0, 1.06 + hop, 0.12), neck = V(0.03 * Math.sin(a), 1.72 + hop, -0.4), out = [[hip, neck, 0.17], [V(neck.x, neck.y + 0.06, neck.z - 0.1), V(neck.x * 1.6, neck.y + 0.24, neck.z - 0.24), 0.125]];
  for (const s of [-1, 1]) { const p = a + (s > 0 ? Math.PI : 0), swing = Math.sin(p), lift = Math.max(0, Math.cos(p)), h = V(hip.x + s * 0.1, hip.y, hip.z), foot = V(s * 0.09, 0.05 + 0.42 * lift * (0.55 - 0.45 * swing), hip.z - 0.72 * swing + 0.12), knee = h.clone().lerp(foot, 0.5).add(V(0, 0.05, -0.2 - 0.2 * lift)); out.push([h, knee, 0.095], [knee, foot, 0.065]); const sh = V(neck.x + s * 0.2, neck.y - 0.08, neck.z + 0.05), el = V(s * 0.34, sh.y - 0.42, sh.z + 0.26 - 0.22 * swing), hand = V(s * 0.3, sh.y - 0.84 + 0.12 * swing, sh.z + 0.42 - 0.42 * swing); out.push([sh, el, 0.06], [el, hand, 0.045]); }
  return out;
}
export class Shade {
  constructor(scene) {
    const g = new THREE.CapsuleGeometry(1, 1, 5, 10); this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); g.setAttribute('iA', this.a);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute float iA; varying float vA; varying vec3 vN,vV; void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal); vV=normalize(cameraPosition-w.xyz); vA=iA; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying float vA; varying vec3 vN,vV; void main(){ float r=abs(dot(normalize(vN),vV)); gl_FragColor=vec4(0.,0.,0.,vA*smoothstep(.02,.8,r)); }' }), MAX); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(this.mesh);
    // the mist it runs through: a little paler than the night, so that there is something for it to be darker than
    this.haze = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 }, c: { value: new THREE.Color() }, t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float k,t; uniform vec3 c; void main(){ float d=dot(u,u),n=.8+.2*sin(u.x*7.+t*2.+2.*sin(u.y*5.-t)); gl_FragColor=vec4(c,k*n*pow(max(0.,1.-d),1.5));\n#include <colorspace_fragment>\n}' })); this.haze.visible = false; this.haze.renderOrder = 4; scene.add(this.haze);
  }
  hide() { this.mesh.visible = this.haze.visible = false; }
  /** at: under its feet; yaw: which way it runs; u: how far through a stride; k: how much of it there is; mist: how bright the air behind it, [r, g, b]; eye: who is looking. */
  draw(at, yaw, u, k, mist, eye, t = 0) {
    let n = 0; const back = V(Math.sin(yaw), 0, Math.cos(yaw)), turn = new THREE.Quaternion().setFromAxisAngle(UP, yaw); for (const [far, a, late] of [[0, 0.9, 0], [0.34, 0.3, 0.05], [0.8, 0.16, 0.12], [1.4, 0.08, 0.2]]) for (const [p, q, r] of gait(((u - late) % 1 + 1) % 1)) { // itself, and what lags behind it
      if (n >= MAX) break; const A = p.clone().applyQuaternion(turn).add(at).addScaledVector(back, far), B = q.clone().applyQuaternion(turn).add(at).addScaledVector(back, far), l = D.copy(B).sub(A).length(), w = r * (1.25 + far * 0.35); Q.setFromUnitVectors(UP, D.normalize()); M.compose(C.copy(A).lerp(B, 0.5), Q, S.set(w, Math.max(0.05, (l + 2.1 * w) / 3), w)); this.mesh.setMatrixAt(n, M); this.a.setX(n++, a * k); }
    this.mesh.count = n; this.mesh.visible = k > 0.01; this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = true;
    const H = this.haze, m = H.material.uniforms; H.position.copy(at).addScaledVector(back, 0.5).setY(at.y + 1.15); const away = D.copy(H.position).sub(eye).setY(0).normalize(); H.position.addScaledVector(away, 0.7); H.rotation.set(0, Math.atan2(-away.x, -away.z), 0); H.scale.set(7.4, 4.4, 1); m.c.value.setRGB(...mist); m.k.value = 0.72 * k; m.t.value = t; H.visible = k > 0.01;
  }
}
