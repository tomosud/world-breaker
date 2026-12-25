// 煙・湯気・噴き上がる湯・竜巻。1 本を板 1 枚で描き、全部まとめて描画 1 回
import * as THREE from '../../vendor/three.module.min.js';
import { U, COMMON } from '../shaders.js';
const N = 24, V = 7;
const vs = `uniform vec3 uSun; attribute vec4 iA,iB,iC,iD; varying vec2 q; varying float vH,nr; varying vec4 vB,vC,vD; varying vec3 vW,sL;
void main(){ vec3 to=cameraPosition-iA.xyz, f=normalize(vec3(to.x,0.,to.z)+1e-4), r=vec3(f.z,0.,-f.x), cu=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 u=normalize(vec3(0.,1.,0.)+cu*(iB.z>2.5?0.:.35)); float W=max(iB.x,iB.y)*1.4, y=position.y*1.05-.05; q=vec2(position.x*W,y); vH=iA.w; vB=iB; vC=iC; vD=iD;
  vW=iA.xyz+r*q.x+u*y*iA.w+vec3(.8,0.,.6)*iD.y*iA.w*y*max(y,0.); sL=vec3(dot(uSun,r),uSun.y,dot(uSun,f)); nr=smoothstep(iB.x*.6,iB.x*1.8+6.,length(to)); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const fs = COMMON + `varying vec2 q; varying float vH,nr; varying vec4 vB,vC,vD; varying vec3 vW,sL;
float bl(vec2 p){ float s=0.,a=.5; for(int i=0;i<3;i++){ s+=a*abs(vn(p)*2.-1.); p=mat2(1.62,1.24,-1.24,1.62)*p+7.3; a*=.52; } return s; }
void main(){ float k=vB.z, sd=vB.w*43., y=q.y, t=uTime, x, n, d, a=.95; vec3 al=vC.rgb;
  if(k<1.5){ float w=mix(vB.x,vB.y,pow(max(y,0.),.7)), s=(vB.x+vB.y)*.55; x=q.x/w; vec2 p=vec2(q.x,y*vH-t*vD.z)/s+sd; n=bl(p*1.25+(vn(p*2.1)-.5)*.35); d=1.-x*x+(n-.26)*2.1-smoothstep(.5,1.,y)*1.5-(1.-vC.a)*1.2-(1.-nr)*2.; a=smoothstep(.04,.26,d)*(k>.5?.85:.96); }
  else if(k<2.5){ float w=mix(vB.x,vB.y,smoothstep(.1,1.,y/max(vC.a,.1))); x=q.x/w; n=vn(vec2(x*2.2+sd,y*vH*.16-t*2.6))*.6+vn(vec2(x*6.+sd,y*vH*.4-t*6.))*.4; d=1.-abs(x)*1.15+(n-.5)*1.5-smoothstep(vC.a*.55,vC.a,y)*1.35; a=smoothstep(.1,.25,d)*.93; n*=.6; }
  else { float w=mix(vB.x,vB.y,pow(max(y,0.),2.2)); x=(q.x-sin(y*4.2+t*.8+sd)*vB.y*.13*(1.-y))/w; if(abs(x)>1.3) discard; float an=asin(clamp(x,-1.,1.)); n=vn(vec2(an*1.7+t*4.4+sd,y*8.+an*.8-t*.7))*.6+vn(vec2(an*4.6+t*9.,y*25.+an*2.))*.4; d=1.-abs(x)+(n-.5)*.7-smoothstep(.8,1.,y)*1.4; a=smoothstep(.03,.16,d); n*=.7; }
  if(a<.1) discard;
  vec3 No=normalize(vec3(x+(n-.28)*.9,.35,sqrt(max(.06,1.-x*x)))); float li=clamp(dot(No,sL)*.7+.34,0.,1.)*(.55+1.3*n);
  vec3 sc=mix(vec3(.04,.045,.075),mix(vec3(1.25,.70,.42),vec3(1.4,1.31,1.16),smoothstep(0.,.35,uSun.y)),smoothstep(-.12,.08,uSun.y));
  vec3 c=al*(sc*li*1.15+skyCol(vec3(0.,1.,0.))*(.45+.5*n)); float ht=vD.x*smoothstep(.34,.0,y)*smoothstep(.1,.42,n+.25*(1.-abs(x))); c=mix(atmos(c,vW),vec3(1.5,.40,.06)*(.35+1.3*n),ht); gl_FragColor=vec4(c*a,a); }`;
export class Columns { // L に置いた物を描く： x,y,z,h 位置と高さ／w0,w1 下と上の半幅／k 0煙 1湯気 2噴水 3竜巻／c 色／a 濃さ（噴水は伸び具合）／hot 根元の赤さ／lean 傾き／v 昇る速さ
  constructor(scene) {
    this.L = []; const g = this.g = new THREE.InstancedBufferGeometry(), P = [], I = []; for (let i = 0; i <= V; i++) { P.push(-1, i / V, 0, 1, i / V, 0); if (i < V) { const o = i * 2; I.push(o, o + 1, o + 3, o, o + 3, o + 2); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); this.b = new THREE.InstancedInterleavedBuffer(new Float32Array(N * 16), 16).setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.b, 4, i * 4)));
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.m.frustumCulled = false; this.m.renderOrder = 8; this.m.visible = false; scene.add(this.m);
  }
  add(o) { o.sd = Math.random(); this.L.push(o); return o; }
  del(o) { const i = this.L.indexOf(o); if (i >= 0) this.L.splice(i, 1); }
  step(eye) {
    const L = this.L, A = this.b.array; let n = 0; if (!L.length) { this.m.visible = false; return; }
    for (const o of L) o.d = (o.x - eye.x) ** 2 + (o.z - eye.z) ** 2; if (L.length > 1) L.sort((a, b) => b.d - a.d);
    for (let i = Math.max(0, L.length - N); i < L.length; i++) { const o = L[i]; if (!(o.a > .02)) continue; const p = n++ * 16, c = o.c; A[p] = o.x; A[p + 1] = o.y; A[p + 2] = o.z; A[p + 3] = o.h; A[p + 4] = o.w0; A[p + 5] = o.w1; A[p + 6] = o.k; A[p + 7] = o.sd; A[p + 8] = c[0]; A[p + 9] = c[1]; A[p + 10] = c[2]; A[p + 11] = o.a; A[p + 12] = o.hot || 0; A[p + 13] = o.lean || 0; A[p + 14] = o.v || 0; }
    this.m.visible = n > 0; if (n) { this.g.instanceCount = n; this.b.clearUpdateRanges(); this.b.addUpdateRange(0, n * 16); this.b.needsUpdate = true; }
  }
  dispose() { this.L.length = 0; this.m.removeFromParent(); this.g.dispose(); this.m.material.dispose(); }
}
