import * as THREE from '../vendor/three.module.min.js';

export const U = { // 全マテリアル共有のユニフォーム
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 }, uNight: { value: 0 }, uCity: { value: 0 }, uKd: { value: new THREE.Vector2() }, uCloud: { value: .48 },
  uFog: { value: 1 / 15000 }, uSnow: { value: 3000 }, uFlashP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 1)) }, uFlashC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  uBurn: { value: new THREE.Vector4() }, uGround: { value: 0 }, uUnder: { value: 0 }, uSurf: { value: 0 }, uIn: { value: new THREE.Vector3() }, uInP: { value: new THREE.Vector4() } // uIn: 室内の明かり、uInP: その中心と半径。 uSurf: いる水面の高さ、 uUnder: 海中にいるときのカメラの深さ
};
export const COMMON = /* glsl */`
uniform vec3 uSun; uniform float uTime,uNight,uCity,uFog,uSnow,uCloud,uGround,uUnder,uSurf; uniform vec2 uKd;
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
vec3 skyCol(vec3 d){
  float sy=uSun.y, day=smoothstep(-.12,.22,sy), h=max(d.y,0.), t=pow(1.-h,4.);
  float dusk=exp(-sy*sy*16.)*smoothstep(-.3,-.04,sy);
  vec2 sh=normalize(uSun.xz+1e-5); float az=dot(normalize(d.xz+1e-5),sh)*.5+.5, sd=max(dot(d,uSun),0.);
  vec3 zen=mix(vec3(.006,.011,.032),vec3(.075,.21,.56),day), hor=mix(vec3(.026,.038,.085),vec3(.50,.68,.90),day);
  hor=mix(hor,mix(vec3(.50,.34,.46),vec3(1.25,.50,.17),az*az),dusk*.85); zen=mix(zen,vec3(.12,.14,.36),dusk*.55);
  vec3 c=mix(zen,hor,t);
  c+=mix(vec3(1.,.5,.2),vec3(1.,.9,.7),day)*(pow(sd,6.)*.16+pow(sd,48.)*.35)*smoothstep(-.2,.05,sy);
  return c;
}
vec3 seaCol(vec3 v){ float day=smoothstep(-.1,.25,uSun.y); return mix(vec3(.004,.014,.03),vec3(.03,.27,.36),day)*exp(-uUnder*vec3(.045,.0135,.0095))*(.5+.75*smoothstep(-.6,1.,v.y))+vec3(.0008,.003,.006); }
vec3 atmos(vec3 c,vec3 w){
  vec3 v=w-cameraPosition; float d=length(v); v/=d;
  if(uUnder>0.){ float dep=max(uSurf-w.y,0.); vec3 L=max(exp(-dep*vec3(.045,.013,.0095)),vec3(.62,.78,.85)*exp(-d*.018)*smoothstep(10.,70.,uUnder)); return mix(seaCol(v),c*L,exp(-d*vec3(.026,.0135,.0115))); } // 深いほど暗く青く。深海では手元の明かりだけが頼り
  float b=exp(-max(cameraPosition.y-uGround,0.)/5000.);
  float f=1.-exp(-pow(d*uFog*b,1.15)); vec3 q=normalize(vec3(v.x,max(v.y,.0)*.6+.02,v.z));
  return mix(c,skyCol(q),clamp(f,0.,1.));
}
`;
const FLASH = `uniform vec4 uFlashP[4]; uniform vec3 uFlashC[4];
uniform vec3 uIn; uniform vec4 uInP;
vec3 inLit(vec3 w,vec3 n){ return uInP.w>0.?uIn*(.62+.38*n.y+.12*n.x)*(1.-smoothstep(uInP.w*.96,uInP.w,distance(w,uInP.xyz))):vec3(0.); }
vec3 flash(vec3 w,vec3 n){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec3 l=uFlashP[i].xyz-w; float d=length(l),r=uFlashP[i].w; s+=uFlashC[i]*(max(dot(n,l/max(d,.01)),0.)*.8+.2)/(1.+d*d/(r*r)); } return s; }`;

export function patch(mat, { vHead = '', vMain = '', vPos = '', head = '', body = '', key = '' }) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, mat.userData.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN;\n${vHead}`)
      .replace('#include <shadowmap_vertex>', `vec4 wq=vec4(transformed,1.); vec3 wn=objectNormal;
        #ifdef USE_INSTANCING
        wq=instanceMatrix*wq; wn=mat3(instanceMatrix)*wn;
        #endif
        vWP=(modelMatrix*wq).xyz; vWN=mat3(modelMatrix)*wn; ${vMain}\n#include <shadowmap_vertex>`);
    if (vPos) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${vPos}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}\n${FLASH}\nvarying vec3 vWP; varying vec3 vWN;\n${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 N=normalize(vWN), V=normalize(cameraPosition-vWP);\n${body}`)
      .replace('vec3 outgoingLight =', `totalEmissiveRadiance+=diffuseColor.rgb*(flash(vWP,N)+inLit(vWP,N));\nvec3 outgoingLight =`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb=atmos(gl_FragColor.rgb,vWP);');
  };
  mat.customProgramCacheKey = () => key; return mat;
}

/* 建物：窓・ガラス反射・夜の灯り・断面をすべて手続き的に描く */
export const buildingMat = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, shadowSide: THREE.BackSide }), {
  key: 'bld', vHead: 'attribute vec4 aCol; attribute vec4 aInfo; attribute vec2 aUv; varying vec3 vC,vT; varying vec4 vI; varying vec2 vU;', vMain: 'vC=aCol.rgb; { float t=floor(aCol.a*255.+.5); vT=vec3(floor(t/32.)/7.,floor(mod(t,32.)/4.)/7.,mod(t,4.)/3.); } vI=aInfo; vU=aUv; if(dot(vWN,cameraPosition-vWP)<0.) gl_Position=projectionMatrix*vec4(mvPosition.xyz*1.004,1.);',
  head: `varying vec3 vC,vT; varying vec4 vI; varying vec2 vU;
  float bx(float x,float a,float b,float w){ return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }
  float rct(vec2 f,float a,float b,float c,float d,vec2 w){ return bx(f.x,a,b,w.x*.6)*bx(f.y,c,d,w.y*.6); }
  float brk(vec2 u,float s){ vec2 b=vec2(u.x/.5,u.y/.17); b.x+=.5*mod(floor(b.y),2.); float k=1.-smoothstep(.25,.8,max(fwidth(b.x),fwidth(b.y))); if(k<.01) return .98; vec2 g=fract(b); return mix(.98,(.82+.36*h12(floor(b)+s*9.))*(.7+.3*step(.1,g.x)*step(.14,g.y)),k); }
  float off0(float s){ return s>.5?1.:0.; }`,
  body: `
  vec3 base=pow(vC,vec3(2.2)); float sty=floor(vI.x+.5), seed=floor(vI.y+.5)/255.; vec3 emi=vec3(0.);
  if(vI.z<.5){
    if(sty>5.5){
      float n=vn(vU*vec2(.5,.22)+seed*40.)*.6+vn(vU*3.1)*.4, fa=1.-smoothstep(.25,.9,max(fwidth(vU.x),fwidth(vU.y)));
      if(sty>7.5&&sty<8.5){ vec2 b=vec2(vU.x/2.1,vU.y/1.15); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b), w=fwidth(b)*.7+.03; float j=bx(f.x,.02,.98,w.x)*bx(f.y,.03,.97,w.y); base*=mix(.94,(.80+.34*h12(floor(b)))*mix(.55,1.,j),fa); base*=.72+.45*n; }
      else if(sty>6.5&&sty<7.5){ vec2 b=vec2(vU.x/2.2,vU.y/3.1), f=fract(b), w=fwidth(b)*.6+.004; float post=1.-bx(f.x,.09,.91,w.x), beam=1.-bx(f.y,.0,.9,w.y), k=max(post,beam), sl=step(.55,h12(vec2(floor(b.x),seed*9.))); vec3 pan=mix(vec3(.74,.70,.60),base*.42,sl); base=mix(mix(pan,base,.4),mix(pan*(.85+.15*n),base,k),fa)*(.8+.25*n); emi+=(1.-k)*(1.-sl)*vec3(1.,.6,.28)*uNight*.32*step(.7,h12(vec2(floor(b.x/3.),seed*31.)))*step(0.,vU.y)*step(vU.y,4.); }
      else { base*=.80+.3*n; if(sty>8.5){ vec2 b=vec2(vU.x/5.2,(vU.y-1.6)/7.), f=fract(b), w=fwidth(b)*.7+.01; float hw=.13, ar=bx(f.x,.5-hw,.5+hw,w.x)*bx(f.y,.12,.66,w.y), rd=1.-smoothstep(hw,hw+w.x*1.5,length(vec2(f.x-.5,max(0.,(f.y-.6))*1.35))); float o=max(ar,rd*step(.6,f.y))*step(0.,b.y); o=mix(o,.18,1.-fa); base=mix(base,vec3(.03,.035,.045),o*.9); emi+=o*vec3(1.,.66,.34)*uNight*.38*(.35+.65*h12(vec2(floor(vU.x/21.),seed*13.))); } emi+=base*vec3(1.,.66,.36)*uNight*.16*smoothstep(26.,0.,vU.y); }
    }
    if(sty<3.5){
      if(uCity>0.&&uNight>.01&&sty>.5&&vU.y>6.){ // 看板の街：高い建物の一部に、縦に流れる電飾をともす
        float k=h12(vec2(seed*61.,3.)), on=step(k,uCity*.55), sp=mix(3.,9.,h12(vec2(seed*19.,7.))), x=abs(fract(vU.x/sp)-.5)*sp, aa=fwidth(vU.x)*1.2, ln=mix(1.-smoothstep(.12,.12+aa,x),.24/sp,smoothstep(.8,2.5,aa)); vec3 lc=.5+.5*cos(6.283*(h12(vec2(seed*23.,1.))+vU.y*.004+vec3(0.,.38,.62))); lc=mix(lc*lc,vec3(1.,.72,.38),step(.6,h12(vec2(seed*41.,2.)))); emi+=on*ln*lc*uNight*(.35+.65*smoothstep(.2,.7,fract(vU.y*.012-uTime*.09+k*7.))); }
      float fh=sty>1.5&&sty<2.5?3.9:3.3, bw=sty<.5?mix(2.3,3.6,seed):sty<1.5?mix(3.,6.,seed):sty<2.5?1.7:6., fc=sty<1.5?floor(vI.w+.5):0.;
      if(fc>9.5){ bw=fc<10.5?mix(2.8,3.8,seed):fc<11.5?mix(3.2,4.4,seed):mix(2.4,3.2,seed); } else if(fc>.5&&fc<8.5){ bw=fc<3.5?mix(2.2,2.8,seed):fc<4.5?mix(3.2,5.,seed):fc<6.5?mix(2.8,3.6,seed):fc<7.5?3.1:mix(2.8,4.2,seed); if(fc>6.5&&fc<7.5) fh=2.9; }
      vec4 qz=vec4(0.); if(fc>12.5){ float sv=.92+.16*seed; if(fc<24.5){if(fc<18.5){if(fc<15.5){if(fc<13.5){qz=vec4(0.3,0.7,0.1,0.82),bw=2.6*sv,fh=3.4;}else{if(fc<14.5){qz=vec4(0.3,0.7,0.22,0.8),bw=2.5*sv,fh=3.2;}else{qz=vec4(0.33,0.67,0.16,0.76),bw=2.9*sv,fh=3.6;}}}else{if(fc<16.5){qz=vec4(0.32,0.68,0.2,0.86),bw=2.7*sv,fh=3.5;}else{if(fc<17.5){qz=vec4(0.34,0.66,0.32,0.74),bw=3.0*sv,fh=3.3;}else{qz=vec4(0.08,0.92,0.28,0.74),bw=2.7*sv,fh=3.0;}}}}else{if(fc<21.5){if(fc<19.5){qz=vec4(0.14,0.86,0.34,0.84),bw=3.3*sv,fh=3.0;}else{if(fc<20.5){qz=vec4(0.18,0.82,0.14,0.74),bw=1.6*sv,fh=3.9;}else{qz=vec4(0.14,0.86,0.3,0.82),bw=2.5*sv,fh=2.95;}}}else{if(fc<22.5){qz=vec4(0.12,0.88,0.32,0.84),bw=3.2*sv,fh=2.9;}else{if(fc<23.5){qz=vec4(0.3,0.7,0.12,0.8),bw=2.6*sv,fh=3.4;}else{qz=vec4(0.4,0.6,0.34,0.68),bw=3.4*sv,fh=3.2;}}}}}else{if(fc<30.5){if(fc<27.5){if(fc<25.5){qz=vec4(0.32,0.68,0.3,0.76),bw=2.6*sv,fh=3.0;}else{if(fc<26.5){qz=vec4(0.28,0.72,0.3,0.8),bw=2.8*sv,fh=2.8;}else{qz=vec4(0.34,0.66,0.26,0.72),bw=2.6*sv,fh=3.2;}}}else{if(fc<28.5){qz=vec4(0.05,0.95,0.16,0.95),bw=3.0*sv,fh=3.1;}else{if(fc<29.5){qz=vec4(0.3,0.7,0.2,0.76),bw=2.4*sv,fh=3.5;}else{qz=vec4(0.36,0.64,0.34,0.72),bw=2.4*sv,fh=2.7;}}}}else{if(fc<33.5){if(fc<31.5){qz=vec4(0.3,0.7,0.32,0.76),bw=3.4*sv,fh=3.0;}else{if(fc<32.5){qz=vec4(0.33,0.67,0.24,0.72),bw=2.3*sv,fh=2.7;}else{qz=vec4(0.1,0.9,0.34,0.76),bw=3.2*sv,fh=3.3;}}}else{if(fc<35.5){if(fc<34.5){qz=vec4(0.31,0.69,0.26,0.8),bw=2.7*sv,fh=3.0;}else{qz=vec4(0.41,0.59,0.44,0.66),bw=3.4*sv,fh=3.3;}}else{if(fc<36.5){qz=vec4(0.12,0.88,0.34,0.8),bw=3.0*sv,fh=3.5;}else{qz=vec4(0.05,0.95,0.34,0.95),bw=1.7*sv,fh=3.7;}}}}} } // 国ごとの型の窓割り
      vec2 p=vec2(vU.x/bw,vU.y/fh), id=floor(p), f=fract(p), fw=max(fwidth(p),1e-4);
      vec4 q=sty<.5?vec4(.2,.8,.28,.8):sty<1.5?vec4(.04,.96,.3,.84):sty<2.5?vec4(.035,.965,.05,.95):vec4(.12,.88,.55,.82);
      if(fc>.5&&fc<8.5) q=fc<1.5?vec4(.33,.67,.18,.82):fc<2.5?vec4(.31,.69,.34,.76):fc<3.5?vec4(.3,.7,.24,.76):fc<4.5?vec4(.1,.9,.06,.8):fc<5.5?vec4(.38,.62,.36,.72):fc<6.5?vec4(.3,.7,.32,.78):fc<7.5?vec4(.2,.8,.32,.78):vec4(.12,.88,.24,.8);
      if(fc>9.5) q=fc<10.5?vec4(.28,.72,.34,.76):fc<11.5?vec4(.41,.59,.42,.68):vec4(.33,.67,.24,.78);
      bool ty=fc>12.5, shop=ty?(fc<13.5||(fc>18.5&&fc<21.5)||(fc>27.5&&fc<29.5)||(fc>32.5&&fc<33.5)||fc>36.5||(h12(vec2(seed*61.,8.))>.66&&fc<15.5&&fc>13.5)):(fc<1.5||(fc>7.5&&fc<9.5)||(fc>3.5&&fc<4.5)); if(ty) q=qz;
      if(id.y<.5&&sty<2.5&&shop) q=vec4(.06,.94,.08,.86);
      float fade=smoothstep(.22,.75,max(fw.x,fw.y));
      float w=bx(f.x,q.x,q.y,fw.x*.6)*bx(f.y,q.z,q.w,fw.y*.6); w=mix(w,(q.y-q.x)*(q.w-q.z),fade); w*=step(0.,vU.y);
      float r1=h12(id+seed*91.7), r2=h12(id.yx+seed*37.1);
      float dirt=vn(vec2(vU.x*.35,vU.y*.09)+seed*50.); base*=.86+.2*dirt; 
      base*=1.-.16*(1.-fade)*bx(f.y,0.,.06,fw.y);
      vec3 sgE=vec3(0.);
      if(ty){ // 国ごとの型の外壁。遠くて模様が見えない所は、平均の色だけにして計算を省く
        vec3 T=pow(vT,vec3(2.2)); float nr=1.-fade, hs=h12(vec2(seed*77.,3.)), up=step(.5,id.y);
        if(fade<.995){ if(fc<24.5){ if(fc<18.5){ if(fc<15.5){ if(fc<13.5){ { float bal=step(1.5,mod(id.y+1.,3.)); vec3 lt=base*1.16; base=mix(base,lt,(rct(f,.24,.76,.04,.9,fw)+bx(f.y,.93,1.,fw.y))*nr*up); float rl=mix(rct(f,.27,.73,.06,.3,fw),bx(f.y,.0,.28,fw.y),bal)*up, bar=mix(.45,step(.55,fract(vU.x*6.)),1.-smoothstep(.2,.7,fwidth(vU.x*6.))); rl*=max(bar,1.-bx(f.y,.03,.25,fw.y)); base=mix(base,T,rl*.85*nr); w*=1.-rl*.85*nr; base*=1.-.35*nr*bal*up*bx(f.y,-.1,.0,fw.y); } }
        else { if(fc<14.5){ { base=mix(base,base*brk(vU,seed),1.); float gs=step(id.y,.5)*step(.45,hs); base=mix(base,vec3(.66,.62,.53),gs*.85); base=mix(base,T,(rct(f,.26,.74,.17,.21,fw)+rct(f,.27,.73,.8,.87,fw))*nr*.9*(1.-gs)); float gb=max(1.-smoothstep(.02,.02+fw.x*1.5,abs(f.x-.5)),1.-smoothstep(.015,.015+fw.y*1.5,abs(f.y-.51))); gb=max(gb,rct(f,q.x,q.y,q.z,q.w,fw)*(1.-rct(f,q.x+.03,q.y-.03,q.z+.025,q.w-.025,fw))); base=mix(base,T,gb*rct(f,q.x,q.y,q.z,q.w,fw)*nr); w*=1.-gb*nr*.9; } }
        else { { float pl=1.-smoothstep(1.05,1.05+fwidth(vU.y),vU.y); base=mix(base,T*.95,pl*step(.3,hs)); base=mix(base,T,rct(f,.27,.73,.1,.82,fw)*nr*.85); float rg=rct(f,.33,.67,.16,.5,fw)*up*step(.5,hs)*nr; w*=1.-rg*.5; base=mix(base,mix(base,T,step(.5,fract(vU.x*7.))),rg*.5); base=mix(base,mix(vec3(.8),T,step(.6,hs)),bx(f.y,.95,1.,fw.y)*up*nr*.8); } } } }
        else { if(fc<16.5){ { float hw=(q.y-q.x)*bw*.5, dy=max(0.,(f.y-.6)*fh), dx=abs(f.x-.5)*bw, ar=1.-smoothstep(hw*1.7,hw*1.7+max(fw.x*bw,.02),length(vec2(dx+hw*.7,dy))); float ot=1.-smoothstep(hw*2.05,hw*2.05+max(fw.x*bw,.02),length(vec2(dx+hw*.7,dy))); ot*=rct(f,.24,.76,.14,.97,fw); base=mix(base,T,ot*nr*.8); w*=mix(1.,ar,nr); float la=step(.35,fract(vU.x*6.))*step(.35,fract(vU.y*6.)); w*=1.-.6*nr*(1.-la)*up; float zz=abs(fract(vU.x/.5)-.5)*2.; base=mix(base,T,step(zz,(f.y-.94)/.05)*step(f.y,.99)*nr*.75); } }
        else { if(fc<17.5){ { float bo=step(.35,r1)*up, bx0=rct(f,.2,.8,.14,.9,fw)*bo; vec3 wc=T*(.75+.5*step(.4,fract(vU.y*5.))); float lt=step(.4,fract(vU.x*8.))*step(.4,fract(vU.y*8.)); base=mix(base,wc,bx0*nr*.92+bx0*fade*.4); base=mix(base,T*.35,bx0*lt*rct(f,.26,.74,.3,.76,fw)*nr*.8); w*=1.-bo*.55; base*=1.-.5*nr*bo*rct(f,.2,.84,.05,.14,fw); base=mix(base,T,(1.-bo)*rct(f,.29,.71,.27,.8,fw)*nr*.8); } }
        else { { float gd=1.-up, la=step(.45,fract(vU.x*5.5)), po=1.-bx(f.x,.03,.97,fw.x); float lb=1.-smoothstep(.2,.7,fwidth(vU.x*5.5)); la=mix(.55,la,lb); float slot=rct(f,.08,.92,.28,.74,fw)*up; base=mix(base,T,max(max(gd*rct(f,.03,.97,.02,.82,fw)*la,slot*la*step(r1,.75)),po)*mix(.9,.55,fade)); w*=mix(1.-la*.95,1.-la,gd)*mix(step(r1,.75),1.,gd); base=mix(base,T*1.3,bx(f.y,.84,.92,fw.y)*nr); sgE+=w*0.; } } } } }
        else { if(fc<21.5){ if(fc<19.5){ { vec2 b=vec2(vU.x/.24,vU.y/.075); float bf=1.-smoothstep(.25,.8,max(fwidth(b.x),fwidth(b.y))); base*=mix(1.,(.88+.24*h12(floor(b)))*mix(.82,1.,step(.12,fract(b.x))*step(.16,fract(b.y))),bf); float bal=bx(f.y,.0,.36,fw.y)*up*step(.25,hs), st=step(.62,h12(vec2(floor(id.x/2.),seed*17.)))*step(.5,hs); base=mix(base,T,bal*.75*nr+bal*fade*.25); w*=1.-bal; base*=1.-.4*nr*bx(f.y,.36,.42,fw.y)*up; base=mix(base,T*.8,st*.5*(1.-bal)); base*=1.-.25*(1.-bx(f.x,.02,.98,fw.x))*nr; } }
        else { if(fc<20.5){ { float sh=rct(f,.12,.88,.1,.76,fw)*up, op=step(.5,r1), hf=step(.3,abs(f.x-.5)); float lv=mix(.8,.6+.5*fract(vU.y*7.),1.-smoothstep(.2,.7,fwidth(vU.y*7.))); float sc=sh*mix(1.,hf,op); base=mix(base,T*lv,sc*mix(.92,.5,fade)); w*=1.-sc*.95; float dy=(f.y-.78)*fh, ra=1.-smoothstep(.42,.45+fw.x*bw,length(vec2((f.x-.5)*bw,dy))); base=mix(base,mix(T,vec3(.85),step(.5,fract(atan(dy,(f.x-.5)*bw)*2.2))),ra*step(0.,dy)*up*nr*.7); float pi=1.-bx(fract(p.x/3.),.035,.965,fw.x/3.); base=mix(base,base*1.2+.04,pi*nr); base*=1.+.15*nr*bx(f.y,.93,1.,fw.y); } }
        else { { float cg=step(.42,r1)*up, la=max(step(.8,fract(vU.x*5.)),step(.84,fract(vU.y*4.))); float cb=rct(f,.09,.91,.2,.88,fw)*cg*nr; base=mix(base,vec3(.5),cb*la*.7); w*=1.-cb*la*.8; float ac=step(.45,r2)*rct(f,.58,.86,.04,.2,fw)*up*nr; base=mix(base,vec3(.62,.63,.61)*(.7+.3*step(.3,fract(vU.y*16.))),ac); base*=1.-.3*step(.45,r2)*up*nr*rct(f,.6,.84,-.3,.04,fw); float ld=step(.8,h12(id+7.))*up*nr*rct(f,.16,.84,.12,.3,fw); base=mix(base,.25+.35*cos(6.28*(h12(vec2(floor(vU.x*2.6),id.y))+vec3(0.,.33,.67))),ld*step(.2,fract(vU.x*2.6))); w*=1.-ld; float st=step(.7,h12(vec2(floor(id.x/3.),seed*17.))); base=mix(base,T,st*step(.4,hs)*.5*(1.-up*0.)); float gr=smoothstep(.5,.85,vn(vec2(vU.x*.9,vU.y*.12)+seed*70.)); base*=1.-.3*gr; } } } }
        else { if(fc<22.5){ { float gq=floor(id.x/3.), sp=step(.58,h12(vec2(gq,seed*23.))), hb=step(.55,hs)*step(.72,h12(vec2(floor(id.y/3.),seed*29.))); base=mix(base,T,max(sp,hb)*.82); float bal=rct(f,.06,.94,.03,.33,fw)*up; base=mix(base,mix(base*1.1,T,step(.7,hs)*.8),bal*nr*.8); w*=1.-bal*.5; base*=1.-.3*nr*bx(f.y,.95,1.,fw.y); base*=1.-.22*nr*(1.-bx(fract(p.x/3.),.012,.988,fw.x/3.)); } }
        else { if(fc<23.5){ { vec2 b=vU/.32, g=fract(b)-.5; float bf=1.-smoothstep(.2,.7,max(fwidth(b.x),fwidth(b.y))), l=length(g), dd=abs(g.x)+abs(g.y); float mt=max(step(abs(l-.36),.07),max(step(dd,.16),step(.86,dd))); base=mix(base,T,mix(.34,mt,bf)*.8*step(.18,hs)*up); base=mix(base,vec3(.68,.65,.58),rct(f,.25,.75,.06,.86,fw)*nr); float rl=rct(f,.27,.73,.1,.32,fw)*up*nr*step(.5,fract(vU.x*7.)); base=mix(base,vec3(.03),rl); w*=1.-rl; } }
        else { { base*=.86+.28*vn(vU*vec2(1.3,2.1)+seed*30.); float y=vU.y, z=abs(fract(vU.x/.8)-.5)*2., b1=bx(y,.35,1.25,fwidth(y)), b2=bx(y,2.15,2.75,fwidth(y)); float tr=step(z,(y-.35)/.9)*b1, tz=step(abs((y-2.45)/.3-(z*2.-1.)*.6),.3)*b2; float bf=1.-smoothstep(.3,.8,fwidth(vU.x/.8)); base=mix(base,mix(T,vec3(.04,.03,.025),step(.6,hs)*step(.5,fract(floor(vU.x/.8)*.5))),max(mix(.5*b1,tr,bf),mix(.5*b2,tz,bf))*.85); base=mix(base,T,rct(f,.33,.67,.26,.76,fw)*up*nr*.8); base=mix(base,T*.9,rct(f,.36,.64,.27,.73,fw)*nr*.5); } } } } } }
        else { if(fc<30.5){ if(fc<27.5){ if(fc<25.5){ { float bd=fract(vU.y/.27), bf=1.-smoothstep(.2,.7,fwidth(vU.y/.27)); base*=mix(.95,.62+.5*sin(bd*3.14),bf); float pd=step(abs(f.x-.5)*1.5,.92-f.y+.05)*bx(f.y,.8,.96,fw.y), fr=max(rct(f,.24,.76,.22,.82,fw),pd); base=mix(base,T,fr*nr*.92); base=mix(base,T*.55,rct(f,.24,.32,.3,.76,fw)*nr*step(.4,fract(vU.y*5.))*.6+rct(f,.68,.76,.3,.76,fw)*nr*step(.4,fract(vU.y*5.))*.6); float cr=step(.9,abs(sin(vU.x*9.))); base=mix(base,T*.7,pd*cr*nr); } }
        else { if(fc<26.5){ { float bd=fract(vU.x/.2), bf=1.-smoothstep(.2,.7,fwidth(vU.x/.2)); base=mix(base,T*(.75+.4*h12(vec2(floor(vU.x/.2),seed)))*mix(1.,.7+.3*step(.1,bd),bf),up*.9); float rl=bx(f.y,.0,.27,fw.y)*up*step(.3,hs), cut=step(.68,abs(sin(vU.x*8.)))*rct(f,-1.,2.,.07,.2,fw); base=mix(base,T*1.5*(1.-.8*cut),rl*nr); w*=1.-rl; float fl=bx(f.y,.23,.33,fw.y)*step(.35,vn(vU*vec2(7.,9.)))*rl*step(.4,r2)+rct(f,.26,.74,.22,.3,fw)*(1.-rl)*step(.4,vn(vU*9.)); base=mix(base,mix(vec3(.5,.02,.03),vec3(.05,.16,.03),step(.55,vn(vU*13.))),min(fl,1.)*nr); float sh=(rct(f,.14,.27,.28,.82,fw)+rct(f,.73,.86,.28,.82,fw))*(1.-up); base=mix(base,T,sh*nr); } }
        else { { float hx=.245+.075*(1.-f.y), fr=(1.-smoothstep(hx,hx+fw.x*1.5,abs(f.x-.5)))*bx(f.y,.13,.8,fw.y); base=mix(base,vec3(.012),fr*nr*.95+fr*fade*.4); float va=rct(f,.24,.76,.8,.9,fw); base=mix(base,mix(T,mix(vec3(.6,.42,.05),vec3(.04,.16,.28),step(.5,fract(vU.x*3.))),step(.5,fract(vU.x*6.))*.7),va*nr); float gb=max(step(abs(f.x-.5),.02),step(abs(f.y-.52),.015))*rct(f,q.x,q.y,q.z,q.w,fw); w*=1.-gb*nr; base=mix(base,T,gb*nr); base*=.9+.2*vn(vU*vec2(2.,.6)); } } } }
        else { if(fc<28.5){ { float sl=1.-bx(f.y,.13,.97,fw.y), fn=1.-bx(f.x,.045,.955,fw.x), g=max(sl,fn), cb=step(.7,h12(vec2(id.x,seed*13.)))*step(.35,hs); base*=mix(.62,1.08,g); float ho=step(.3,fract(vU.x*3.))*step(.3,fract(vU.y*3.)); base=mix(base,T*mix(.9,1.-.75*ho,nr),cb*(1.-g)); w*=1.-max(g,cb*.9); float bal=rct(f,.05,.95,.13,.42,fw)*step(.5,hs)*(1.-cb); base=mix(base,T,bal*nr*.7); w*=1.-bal*.7; w*=mix(1.,.72+.28*step(f.y,.8),nr); } }
        else { if(fc<29.5){ { base*=brk(vU,seed); base=mix(base,T,(rct(f,.25,.75,.14,.2,fw)+rct(f,.25,.75,.76,.86,fw))*nr*.9); base=mix(base,T,bx(f.y,.965,1.,fw.y)*step(id.y,1.5)*nr); w*=1.-nr*step(abs(f.y-.48),.016); float cq=floor(id.x/2.), fe=step(.66,h12(vec2(cq,seed*31.)))*up*nr*step(vU.y,26.), x=fract(p.x*.5); float ir=max(rct(vec2(x,f.y),.06,.94,.07,.115,fw),rct(vec2(x,f.y),.06,.94,.3,.32,fw)); ir=max(ir,rct(vec2(x,f.y),.06,.94,.1,.32,fw)*step(.82,fract(vU.x*4.5))); ir=max(ir,1.-smoothstep(.02,.02+fw.x,abs(x-.25-.5*f.y))); base=mix(base,vec3(.018),ir*fe); w*=1.-ir*fe; } }
        else { { vec2 b=vU/.34; float ck=mod(floor(b.x)+floor(b.y),2.), bf=1.-smoothstep(.2,.7,max(fwidth(b.x),fwidth(b.y))), s=mix(fract(vU.x*14.),fract(vU.y*14.),ck); base*=mix(.9,(.72+.36*s)*mix(.85,1.1,ck),bf); float po=max(1.-bx(f.x,.03,.97,fw.x),1.-bx(f.y,.035,.965,fw.y)); base=mix(base,T,max(po,rct(f,.33,.67,.3,.76,fw))*nr*.85); } } } } }
        else { if(fc<33.5){ if(fc<31.5){ { float fr=max(1.-bx(f.x,.05,.95,fw.x),1.-bx(f.y,.0,.9,fw.y)); vec3 bk=T*brk(vU*.62,seed); float rw=step(.42,h12(vec2(seed*41.,5.))+.18*(h12(vec2(floor(id.x/2.),seed*3.))-.5)); base=mix(base,mix(vec3(.34,.33,.31),bk,1.-fr),mix(rw,rw*.9,fade)); float un=step(.9,h12(id+13.))*up; base=mix(base,vec3(.05),un*rct(f,.28,.72,.3,.78,fw)*nr); w*=1.-un*.9; base=mix(base,base*1.25,rct(f,.27,.73,.27,.31,fw)*nr); } }
        else { if(fc<32.5){ { base*=brk(vU*1.1,seed); float lx=rct(f,.12,.88,.73,.82,fw)+rct(f,.16,.84,.17,.24,fw), fr=max(rct(f,.24,.76,.2,.78,fw),lx); float cv=.7+.5*step(.4,fract(vU.x*9.))*step(.4,fract(vU.y*9.)); base=mix(base,T*cv,min(fr,1.)*nr*.95+min(fr,1.)*fade*.3); float la=step(.4,fract((vU.x+vU.y)*7.))*step(.4,fract((vU.x-vU.y)*7.)); w*=1.-.75*nr*la*up; base=mix(base,base*1.5,step(.96,f.y)*step(.4,fract(vU.x*5.))*nr); } }
        else { { float ln=bx(f.y,.82,.87,fw.y)+bx(f.y,.9,.95,fw.y)+bx(f.y,.2,.24,fw.y); base=mix(base,T,min(ln,1.)*mix(.9,.3,fade)); float py=step(.76,h12(vec2(floor(id.x/2.),seed*43.)))*step(.3,hs); base=mix(base,mix(base*1.1,T,step(.55,hs)),py*.8); w*=1.-py*.95; float gb=step(.86,fract(f.x*4.)); w*=1.-gb*nr*.7; } } } }
        else { if(fc<35.5){ if(fc<34.5){ { float bd=fract(vU.y/.2), bf=1.-smoothstep(.2,.7,fwidth(vU.y/.2)); base*=mix(1.,.82+.24*bd,bf); float fr=rct(f,.26,.74,.21,.85,fw); base=mix(base,T,fr*nr*.95); float sh=(rct(f,.14,.255,.24,.82,fw)+rct(f,.745,.86,.24,.82,fw))*step(.45,hs); base=mix(base,T*.55*(.7+.4*fract(vU.y*8.)),sh*nr); float gb=step(abs(f.y-.53),.014); w*=1.-gb*nr; float ve=(1.-up)*step(.55,hs); base=mix(base,T,ve*nr*max(1.-bx(f.x,.03,.97,fw.x),step(.84+.06*abs(sin(vU.x*5.)),f.y))); float rl=ve*nr*rct(f,-1.,2.,.1,.3,fw)*step(.55,fract(vU.x*6.)); base=mix(base,T,rl); w*=1.-rl; } }
        else { { float on=step(.4,r1)*up; w*=on; base=mix(base,T,(rct(f,.34,.66,.7,.76,fw)+rct(f,.37,.63,.4,.44,fw))*on*nr*.9); float gr=vn(vec2(vU.x*.8,vU.y*.13)+seed*50.); base*=1.-.32*smoothstep(.45,.9,gr); float dr=step(.7,h12(vec2(id.x,seed*7.)))*(1.-up); base=mix(base,T*1.2,dr*nr*(rct(f,.24,.76,.0,.86,fw)-rct(f,.32,.68,.0,.72,fw))); } } }
        else { if(fc<36.5){ { float so=step(.72,h12(vec2(id.x,seed*11.))); vec3 bb=base*brk(vU,seed); float po=1.-bx(f.x,.055,.945,fw.x), be=bx(f.y,.84,.97,fw.y); vec2 lt=abs(fract(vec2(vU.x*3.2,vU.y*3.2))-.5); float la=step(.36,max(lt.x,lt.y)); vec3 c=mix(T*.8,bb,step(f.y,.3)); base=mix(c,bb,so); base=mix(base,T,po*mix(.95,.4,fade)); base=mix(base,mix(vec3(.03,.16,.13),vec3(.04,.1,.3),step(.5,fract(vU.x*.7))),be*nr*.9*step(.4,hs)); base=mix(base,vec3(.6,.44,.12),be*nr*step(.85,fract(vU.x*2.8))*step(.4,hs)); w*=(1.-so)*(1.-la*nr*.85); } }
        else { { float sp=bx(f.y,.0,.34,fw.y); base=mix(base,T,sp*step(.25,hs)*.85); float mu=1.-bx(f.x,.03,.97,fw.x); base=mix(base,vec3(.5),mu*nr*.5); float pi=1.-bx(fract(p.x/4.),.03,.97,fw.x/4.); base=mix(base,base*.5+.18,pi*nr); } } } } } } }
        if(id.y<.5&&vU.y>0.&&!shop&&nr>.05){ float dr=step(.74,h12(vec2(id.x+2.,seed*67.)))*rct(f,.31,.69,-.1,.64,fw); base=mix(base,T*(.75+.3*step(.12,abs(f.x-.5))),dr*nr); w*=1.-dr; } // 玄関の扉
      } else if(fc>.5&&fade<.999){ // 地域ごとの外壁
        float nr=1.-fade, hs=h12(vec2(seed*77.,3.)), up=step(.5,id.y);
        if(fc<1.5){ float sh=(bx(f.x,.17,.315,fw.x)+bx(f.x,.685,.83,fw.x))*bx(f.y,.18,.82,fw.y)*step(.3,hs)*up; vec3 sc=hs<.5?vec3(.05,.14,.08):hs<.7?vec3(.07,.13,.2):hs<.85?vec3(.2,.09,.05):vec3(.5,.5,.46); base=mix(base,sc,sh*nr*.9); base*=1.+.18*nr*bx(f.y,.0,.07,fw.y); }
        else if(fc<2.5){ float dg=step(.55,r1)*(1.-smoothstep(.05,.05+fw.x*1.5,abs(f.x-(r2>.5?f.y:1.-f.y)))), bm=max(max(1.-bx(f.x,.055,.945,fw.x),1.-bx(f.y,.06,.94,fw.y)),dg); base=mix(base,vec3(.055,.03,.02),bm*mix(.92,.0,fade)*up); base*=1.-.12*fade; }
        else if(fc<3.5){ vec2 b=vec2(vU.x/.5,vU.y/.17); b.x+=.5*mod(floor(b.y),2.); float bf=1.-smoothstep(.25,.8,max(fwidth(b.x),fwidth(b.y))); vec2 g=fract(b); base*=mix(1.,(.82+.36*h12(floor(b)))*(.7+.3*step(.1,g.x)*step(.14,g.y)),bf); float li=bx(f.x,.25,.75,fw.x)*(bx(f.y,.76,.84,fw.y)+bx(f.y,.18,.24,fw.y)); base=mix(base,vec3(.62,.59,.52),li*nr*.85); }
        else if(fc<4.5||(fc>7.5&&fc<8.5)){ float rl=bx(f.y,.0,.30,fw.y)*up, sd=step(.45,hs); w*=1.-rl*mix(.45,1.,sd); base=mix(base,mix(base*.55,base*1.12,sd),rl*nr); base*=1.-.45*nr*bx(f.y,.30,.36,fw.y)*up; float ac=step(.62,r1)*bx(f.x,.66,.86,fw.x)*bx(f.y,.34,.5,fw.y)*up*nr; base=mix(base,vec3(.6,.61,.6),ac); w*=1.-ac; }
        else if(fc<5.5){ float lat=step(.5,fract(vU.x*7.))*.5+step(.5,fract(vU.y*7.))*.5; base*=.9+.2*vn(vU*1.3); base=mix(base,vec3(.12,.07,.04),bx(f.x,.35,.65,fw.x)*bx(f.y,.32,.76,fw.y)*nr*(.5+.5*lat)); w*=mix(1.,.55,nr); base*=1.+.12*bx(f.y,.92,1.,fw.y)*nr; }
        else if(fc<6.5){ float bd=fract(vU.y/.24), bf=1.-smoothstep(.2,.7,fwidth(vU.y/.24)); base*=mix(1.,.86+.2*bd,bf); float tr=bx(f.x,.265,.735,fw.x)*bx(f.y,.27,.83,fw.y); base=mix(base,vec3(.74,.73,.69),tr*nr*.9); }
        else if(fc<7.5){ float jn=max(1.-bx(f.x,.018,.982,fw.x),1.-bx(f.y,.022,.978,fw.y)); base*=1.-.4*jn*nr; float lg=step(.62,h12(vec2(id.x,seed*19.))); base=mix(base,base*mix(vec3(.62,.72,.78),vec3(.85,.66,.55),step(.5,hs)),lg*bx(f.y,.03,.34,fw.y)); }
        else if(fc<9.5){ base*=mix(.72,1.12,bx(f.x,.0,.2,fw.x)+bx(f.x,.8,1.,fw.x)); }
        else if(fc<10.5){ float cf=1.-smoothstep(.2,.7,fwidth(vU.x/.22)); base*=mix(1.,.8+.4*abs(fract(vU.x/.22)*2.-1.),cf); float sh=step(.94,fract(vU.y/2.4)); base*=1.-.3*sh*nr; float ru=smoothstep(.55,.85,vn(vec2(vU.x*.8,vU.y*.35)+seed*60.)); base=mix(base,vec3(.22,.09,.04),ru*.45); } // 波板と錆
        else if(fc<11.5){ base*=.82+.36*vn(vU*vec2(.7,1.9)+seed*30.); float bm=step(length(vec2((fract(vU.x/1.1)-.5)*1.1,(f.y-.93)*fh)),.11)*up*nr; base=mix(base,vec3(.09,.05,.03),bm); base*=1.+.14*nr*bx(f.y,.0,.03,fw.y); } // 土壁と突き出た梁
        else { vec2 b=vec2(vU.x/.95,vU.y/.42); b.x+=.5*mod(floor(b.y),2.)+.2*h12(vec2(floor(b.y),seed)); float bf=1.-smoothstep(.25,.8,max(fwidth(b.x),fwidth(b.y))); vec2 g=fract(b); base*=mix(1.,(.72+.5*h12(floor(b)+seed*9.))*(.62+.38*step(.05,g.x)*step(.09,g.y)),bf); float li=bx(f.x,.27,.73,fw.x)*bx(f.y,.18,.84,fw.y); base=mix(base,base*1.35+.05,li*nr*.7); } // 石積みと窓枠
      }
      if((fc>7.5&&fc<8.5||fc>18.5&&fc<21.5)&&id.y<4.5&&fade<.999){ // 看板
          float cs=h12(vec2(id.x+3.,seed*53.)), vt=step(.62,cs)*bx(f.x,.03,.2,fw.x)*step(1.,id.y)*step(id.y,2.+floor(cs*3.)), hz=step(id.y,.5)*bx(f.y,.8,.99,fw.y)*step(.25,cs), sg=max(vt,hz)*smoothstep(70.,130.,distance(vWP,cameraPosition)), hu=h12(vec2(id.x,seed*29.)); vec3 sc=.5+.5*cos(6.283*(hu+vec3(0.,.33,.67))); sc=mix(sc*sc,vec3(.85),step(.72,hu)*.8); float gl=step(.35,vn(vec2(vU.x*4.,vU.y*3.2)+cs*30.)); sc*=mix(.35,1.,gl); base=mix(base,sc*.75,sg*.95); w*=1.-sg; sgE=sg*sc*uNight*.55; }
      emi+=sgE;
      if(w>.004){ // ガラスと部屋の灯りは、窓のある所だけ計算する
      vec3 gn=normalize(N+(vec3(r1,r2,h12(id+3.))-.5)*.035*(1.-fade)); vec3 R=reflect(-V,gn); R.y=abs(R.y);
      float fr=.16+.84*pow(1.-max(dot(V,gn),0.),4.); if(sty>1.5&&sty<2.5) fr=max(fr,.38);
      vec3 rc=skyCol(R); float city=smoothstep(.12,.0,R.y)*.55; rc=mix(rc,rc*.35,city);
      float curtain=step(.62,r1)*(1.-fade)*step(sty,1.5), kI=gl_FrontFacing?w*(1.-smoothstep(40.,75.,distance(cameraPosition,vWP))):0.; // kI: 近くの窓だけ、奥行きのある室内を描く
      vec3 glass=mix(vec3(.018,.026,.034)+base*.05,vec3(.30,.28,.25),curtain*.5);
      emi+=w*rc*fr*.8*(1.-curtain*.5)*(1.-.5*kI); emi+=w*vec3(1.,.86,.62)*pow(max(dot(R,uSun),0.),900.)*14.*smoothstep(-.02,.06,uSun.y);
      base=mix(base,glass,w*.94)*(1.-kI);
      // 夜の灯り：1 窓ずつの乱数ではなく「棟→階→部屋の並び」の順に決め、遠くでは大きなむらだけを残す
      float occ=h12(vec2(seed*213.7,sty+4.)), off=step(.5,sty), run=mix(2.,5.,off)+floor(h12(vec2(seed*57.,id.y))*3.);
      vec2 grp=vec2(floor((id.x+floor(h12(vec2(id.y,seed*71.))*7.))/run),id.y);
      float pr=mix(.03,mix(.30,.33,off),occ*occ)*(1.+.7*(vn(vec2(grp.x*run*bw/26.,id.y*fh/17.)+seed*31.)-.5)), flr=step(.94,h12(vec2(id.y*1.7,seed*131.)))*off*step(.35,occ);
      float g=step(1.-pr*mix(.9,1.25,off),h12(grp+seed*37.1)), one=step(1.-pr*.10,r2); float near=max(max(g*step(.04,r1),one),flr);
      float far=pr*.95+flr*.4*(1.-smoothstep(.5,1.4,fw.y)); float lit=mix(near,far,fade); if(id.y<.5) lit=max(lit,.5*step(.3,occ)+.12);
      float tone=h12(vec2(seed*17.3,9.)); vec3 lc=mix(vec3(1.,.60,.29),vec3(.86,.90,.92),clamp((off>.5?tone*tone*.95:tone*.25)+(h12(grp+5.)-.5)*.22,0.,1.));
      float hb=h12(grp+11.), inn=mix(.38+.75*f.y*f.y+.22*vn(vec2(p.x*3.,p.y*2.)+seed*9.),.72,fade), lev=mix(.10+.40*hb*hb,.21,fade); emi+=w*lit*lc*uNight*lev*inn*(sty>2.5?.45:.9)*(1.-kI);
      if(kI>.01){ // 視差：板 1 枚の奥に、視線と箱の交点から部屋を描く
        float gn2=bw<2.2?3.:bw<3.?2.:1., rid=floor(id.x/gn2), RW=bw*gn2, h0=h12(vec2(rid*3.1+seed*83.,id.y*1.7)), h1=h12(vec2(id.y*2.3+seed*19.,rid)), D=2.4+h1*2.2;
        float hB=h12(vec2(seed*47.,sty+2.)), kd=sty>1.5||(sty>.5&&hB>.62)?5.:sty<.5&&hB<uKd.y?6.:uKd.x; bool ja=kd==1., tl=kd==2., wm=kd==3., of=kd==5., ru=kd==6.; // 部屋の柄。0 欧米 1 障子と畳 2 腰壁の塗り分けとタイル 3 土壁と敷物 5 事務所 6 田舎の木の家
        vec3 d=vec3(dot(V,vec3(N.z,0.,-N.x)),-V.y,max(dot(V,N),.07)), a=vec3((id.x-rid*gn2+f.x)*bw,f.y*fh,0.); d.xy+=step(abs(d.xy),vec2(1e-4))*1e-3;
        vec3 tt=vec3(((d.x>0.?RW:0.)-a.x)/d.x,((d.y>0.?fh-.12:0.)-a.y)/d.y,D/d.z); float t=min(max(tt.x,0.),min(max(tt.y,0.),tt.z)); vec3 h=a+d*t, wc=mix(vec3(.62,.52,.38),mix(vec3(.45,.55,.56),vec3(.60,.58,.54),h1),step(.45,h0)), c; if(ja) wc=mix(vec3(.60,.54,.42),vec3(.52,.50,.40),h0); else if(tl) wc=h.y<1.15?mix(vec3(.16,.40,.38),vec3(.30,.42,.24),step(.5,h0)):vec3(.66,.64,.56); else if(wm) wc=mix(vec3(.66,.42,.24),vec3(.68,.58,.42),h0); else if(of) wc=vec3(.60,.62,.63); else if(ru) wc=mix(vec3(.36,.23,.13),vec3(.62,.55,.44),step(.55,h0))*(.85+.25*step(.12,fract(h.y*4.)));
        if(t==tt.z&&kd>.5){ c=wc*.8; float x=h.x-RW*.5;
          if(ja){ vec2 g=abs(fract(vec2(h.x/.45,h.y/.42))-.5); float s=step(h.y,1.95); c=mix(c,mix(vec3(.74,.70,.60),vec3(.20,.12,.07),step(.44,max(g.x,g.y))),s*step(.35,h1)); c=mix(c,vec3(.22,.13,.07),step(abs(h.y-2.),.05)); }
          else if(tl){ c=mix(c,vec3(.62,.12,.08),step(abs(x),.32)*step(abs(h.y-1.75),.42)*step(.5,h1)); }
          else if(wm){ float o=1.-step(.42,length(vec2(x,max(0.,h.y-1.45)))); c=mix(c,vec3(.17,.24,.26),o*step(.7,h.y)); c=mix(c,vec3(.45,.10,.07)*(.7+.6*step(.5,fract(h.y*5.))),step(.7,abs(x))*step(abs(x),1.25)*step(abs(h.y-1.5),.5)*step(.5,h1)); }
          else if(of){ c=mix(c,vec3(.74),step(abs(x),RW*.3)*step(abs(h.y-1.65),.42)); c=mix(c,vec3(.10,.22,.38),step(h1,.4)*step(h.y,1.3)); }
          else { float a2=step(abs(x),.75); c=mix(c,vec3(.33,.30,.27)*(.75+.4*h12(floor(vec2(h.x/.3,h.y/.18)))),a2); c=mix(c,mix(vec3(.03),vec3(3.,1.1,.25),uNight*step(h.y,.55)),step(abs(x),.42)*step(h.y,.85)); }
        } else if(t==tt.z){ c=wc*.8; vec2 g=vec2(h.x/.95+h0*7.,h.y/.8); float k=h12(floor(g)+h0*31.); vec2 e=abs(fract(g)-.5); if(k>.62&&max(e.x,e.y)<.36&&h.y>.8) c=(.5+.5*cos(6.28*(k*6.+vec3(0.,.33,.67))))*.45; } // 奥の壁と額・棚
        else if(t==tt.x) c=wc*.62; else c=d.y<0.?mix(vec3(.30,.19,.11),vec3(.33,.32,.31),step(.5,off0(sty)))*(.8+.3*step(.5,fract(h.x*1.6))):vec3(.6)*(1.+3.*uNight*step(abs(h.x-RW*.5),.4)*step(abs(h.z-D*.5),.5));
        if(t==tt.y&&kd>.5&&t<tt.z&&t<tt.x){ if(d.y<0.){ // 床
            if(ja){ vec2 g=vec2(h.x/1.75,h.z/.88); g.x+=.5*mod(floor(g.y),2.); c=mix(vec3(.42,.43,.24),vec3(.07,.09,.06),step(.465,abs(fract(g.y)-.5))); } else if(tl) c=mix(vec3(.62,.60,.54),vec3(.34,.20,.15),mod(floor(h.x/.4)+floor(h.z/.4),2.)); else if(wm) c=mix(vec3(.46,.24,.14),mix(vec3(.42,.06,.05),vec3(.62,.46,.22),step(.6,fract(h.z*2.6))),step(abs(h.x-RW*.5),RW*.32)); else if(of) c=vec3(.23,.25,.28); }
          else if(of) c=vec3(.62)*(1.+2.6*max(uNight,.25)*step(abs(fract(h.x/1.5)-.5),.1)); else if(ru||ja) c=mix(vec3(.50,.42,.32),vec3(.20,.12,.07),step(.36,abs(fract(h.x/.9)-.5))); }
        float tz=D*.48/d.z; if(tz<t&&of){ vec2 b=a.xy+d.xy*tz; float n=floor(b.x/1.3), x=(fract(b.x/1.3)-.5)*1.3, k=h12(vec2(n+rid*9.,id.y+seed*61.)); float ds=step(b.y,.74)*step(.70,b.y)+step(b.y,.74)*step(.56,abs(x))*step(abs(x),.6), mo=step(abs(x),.27)*step(abs(b.y-1.02),.17)*step(k,.8), pe=k>.7?max(step(length(vec2(x-.1,b.y-1.24)),.12),step(abs(x-.1),.24)*step(b.y,1.12)):0.; if(ds+mo+pe>.5){ c=mo>.5?mix(vec3(.03),vec3(.35,.6,.9)*(1.+uNight),step(abs(x),.24)*step(abs(b.y-1.02),.14)*step(k,.5)):pe>.5?.4*(.5+.5*cos(6.28*(k*7.+vec3(0.,.3,.6)))):vec3(.55,.50,.44); h.z=D*.48; } } // 机と画面
        else if(tz<t){ vec2 b=a.xy+d.xy*tz; if(ja) b.y*=1.35; float n=floor(b.x/.78), k=h12(vec2(n+rid*9.,id.y+seed*61.)), x=fract(b.x/.78)-.5, m=k>.84?max(step(length(vec2(x*.78,b.y-1.56)),.12),step(abs(x),.27)*step(b.y,1.42)):step(b.y,k<.55?.45+k*1.5:0.)*step(abs(x),.47); if(m>.5){ vec3 o=.5+.5*cos(6.28*(k*7.+vec3(0.,.3,.6))); c=mix(vec3(.30,.22,.15),o*.5,.55)*(.75+.35*step(.5,fract(b.y*2.7))); h.z=D*.48; } } // 家具と人影
        float on=lit*uNight; vec3 li=mix(vec3(.46,.48,.50),vec3(.012,.016,.028),uNight)*exp(-h.z*.42)+on*lc*(.35+.55*hb)*(.65+.35*h.y/fh); c*=li;
        float s=clamp((f.x-q.x)/(q.y-q.x),0.,1.), v=clamp((f.y-q.z)/(q.w-q.z),0.,1.), cw=r2>.4?.07+.17*r1:0.; vec3 cc=mix(vec3(.80,.77,.70),.45+.4*cos(6.28*(h0+vec3(0.,.33,.67))),step(.55,h1)*.6), cl=mix(vec3(.42),vec3(.012,.014,.02),uNight)+on*lc*.32;
        if(min(s,1.-s)<cw) c=cc*cl*(.72+.28*sin(f.x*bw*46.)); else if(r1>.72&&v>1.-(r1-.72)*2.2) c=cc*cl*(.85+.15*step(.25,fract(a.y*9.))); // カーテンとすだれ
        float fr2=min(min(s,1.-s)*(q.y-q.x)*bw,min(v,1.-v)*(q.w-q.z)*fh); if(min(fr2,abs(s-.5)*(q.y-q.x)*bw)<.035) c=mix(vec3(.30),vec3(.02),uNight); // 窓枠
        emi+=kI*c; }
      }
    }
    if(sty>4.5&&sty<5.5){ vec2 p=vec2(vU.x/3.4,vU.y/3.5), f=fract(p), w=fwidth(p)*.7+.085; float dg=min(abs(f.x-f.y),abs(f.x+f.y-1.)); if(dg>w.x*.8&&min(f.y,1.-f.y)>w.y*.6&&min(f.x,1.-f.x)>w.x*.6) discard; emi+=base*vec3(1.,.62,.3)*uNight*.4; }
    base*=mix(.62,1.,smoothstep(-1.,9.,vU.y));
  } else if(vI.z<1.5){
    if(sty>4.5&&sty<5.5){ vec2 f=fract(vU/2.4); if(min(f.x,f.y)>.2) discard; }
    if(vI.y>253.5){ float s=fract(vU.y*2.6), fd=smoothstep(.3,1.,fwidth(vU.y*2.6)); base*=mix(.78+.3*s,.93,fd); }
    else if(vI.y>252.5){ float x=vU.x/2.6, k=fwidth(x), nr=1.-smoothstep(.25,.7,k), sl=1.-smoothstep(.2,.7,fwidth(vU.x/.45)); vec2 f=vec2(fract(x),vU.y), w=vec2(k,fwidth(vU.y)); base*=mix(.93,.86+.14*step(.06,fract(vU.x/.45)),sl); float fr=rct(f,.27,.73,.25,1.95,w), gl=rct(f,.34,.66,.4,1.75,w)*step(.02,abs(f.x-.5)); base=mix(base,vec3(.62,.59,.52),fr*nr); base=mix(base,vec3(.03,.04,.05),gl*nr); emi+=gl*nr*skyCol(vec3(reflect(-V,N).x,.5,reflect(-V,N).z))*.18; emi+=gl*nr*vec3(1.,.66,.34)*uNight*.4*step(.72,h12(vec2(floor(x),vI.x+vC.r*90.))); } // マンサードの屋根窓
    base*=.82+.3*vn(vWP.xz*.6)*vn(vWP.xz*.11+9.)+.08;
  } else if(sty>7.5&&sty<8.5){ float n=vn(vU*.8)*.6+vn(vU*3.7)*.4; base*=(.42+.55*n)*mix(.8,1.,step(.06,fract(vU.y/1.4)));
  } else if(sty>4.5&&sty<5.5){ vec2 f=fract(vU/2.); if(min(f.x,f.y)>.22) discard; base*=.6; } else {
    float fl=fract(vU.y/3.3), sl=1.-bx(fl,.09,.95,.02); float n=vn(vU*1.7)*.6+vn(vU*6.)*.4;
    vec3 rm=mix(vec3(.10,.085,.07),vec3(.24,.21,.18),h12(floor(vec2(vU.x/3.6,vU.y/3.3))+seed*9.));
    base=abs(N.y)>.5?vec3(.26,.25,.235)*(.6+.7*n):mix(rm*(.5+.6*n),vec3(.40,.38,.35)*(.6+.5*n),sl);
    float bar=step(.92,h12(floor(vU*vec2(5.,1.2)))); base=mix(base,vec3(.16,.07,.04),bar*.5);
  }
  diffuseColor.rgb=base; totalEmissiveRadiance+=emi;
  if(!gl_FrontFacing){ diffuseColor.rgb=vec3(.05,.046,.042); totalEmissiveRadiance=vec3(0.); } // 裏側は暗く塗りつぶす
  `
});

export function groundMat(map, glow, uni) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, shadowSide: THREE.BackSide }); m.userData.uniforms = { tMap: { value: map }, tGlow: { value: glow } };
  return patch(m, {
    key: 'gnd', vHead: 'attribute vec2 aUv; attribute float aDm; varying vec2 vU; varying float vDm;', vMain: 'vU=aUv; vDm=aDm;',
    head: `uniform vec4 uBurn; uniform sampler2D tMap,tGlow; varying vec2 vU; varying float vDm;
    float wv(vec2 p,float t){ return vn(p*.12+t*.35)*1.6+vn(p*.33-t*.5)*.7+vn(p.yx*.9+t*.9)*.28; }
    float fs1(vec2 p,vec2 o,float a,float s,float ph){ p=(p-o)/s; float c=cos(a),n=sin(a); vec2 q=vec2(c*p.x+n*p.y,-n*p.x+c*p.y); q.y+=sin(q.x*2.2+ph)*.12*(.8-q.x); float b=smoothstep(1.,.55,length(q/vec2(1.,.27))); float tl=smoothstep(.1,.0,abs(q.y)-(-q.x-.8)*.75)*step(q.x,-.8)*step(-1.4,q.x); return max(b,tl); }
    float fishS(vec2 p){ float r=0.; vec2 c=floor(p/24.); float h=h12(c+3.7); if(h<.62){ float sg=h<.31?1.:-1., an=uTime*(.16+h*.2)*sg+h*40.; vec2 o=(c+.5)*24.; for(int i=0;i<6;i++){ float k=float(i), b=an-sg*k*.21, R=4.2+mod(k*1.7,3.)*1.25; r=max(r,fs1(p,o+vec2(cos(b),sin(b))*R,b+sg*1.5708,.85+.35*fract(h*17.+k*.37),uTime*7.+k*2.)); } }
      c=floor(p/150.); h=h12(c+9.1); if(h<.5){ float b=uTime*.05+h*50.; r=max(r,fs1(p,(c+.5)*150.+vec2(cos(b),sin(b))*48.,b+1.5708,6.,uTime*1.6)*.9); } return r; }`,
    body: `
    if(uUnder>0.){ if(vWP.y<uSurf-(abs(uSurf)>.01?2.5:.06)) discard; // 海面を下から見上げる
      float e=.6, a=wv(vWP.xz,uTime); vec2 wn=vec2(a-wv(vWP.xz+vec2(e,0.),uTime),a-wv(vWP.xz+vec2(0.,e),uTime)); float up=clamp(-V.y+dot(wn,V.xz)*.35+(a-1.3)*.07,0.,1.), win=smoothstep(.60,.80,up); vec3 r=vec3(-V.x,max(.25,-V.y),-V.z);
      diffuseColor.rgb=vec3(0.); totalEmissiveRadiance+=mix(seaCol(-V)*(1.+.5*a*.4),skyCol(normalize(r))*vec3(.75,1.05,1.1)*1.25+pow(max(dot(-V,uSun),0.),40.)*3.,win); 
    } else {
    vec3 c=texture2D(tMap,vU).rgb; float gl=texture2D(tGlow,vU).r; float dist=length(cameraPosition-vWP);
    float water=smoothstep(.12,.5,c.b-max(c.r,c.g)*1.25);
    float n1=vn(vWP.xz*.9), n2=vn(vWP.xz*.07), n3=vn(vWP.xz*.011), n4=vn(vWP.xz*5.); float near=exp(-dist/90.);
    float green=clamp((c.g-max(c.r,c.b)*.98)*14.,0.,1.);
    c*=.80+.16*n2+.18*n3+.10*n1; c*=1.+(n4-.5)*.35*near; c=mix(c,c*mix(vec3(.72,.86,.6),vec3(1.15,1.08,.8),n1*.6+n2*.4),green*.6);
    float slope=1.-N.y; float rk=smoothstep(.22,.42,slope+n2*.08); vec3 rock=mix(vec3(.16,.135,.115),vec3(.34,.30,.26),vn(vec2(vWP.y*.09+n2*3.,n3*4.)))*(.75+.5*n1);
    c=mix(c,rock,rk*(1.-water));
    float sn=smoothstep(uSnow-150.,uSnow+350.,vWP.y+(n2-.5)*90.+(n1-.5)*70.+(n3-.5)*420.)*smoothstep(.62,.32,slope); c=mix(c,vec3(.86,.90,.96),sn*(1.-water*.6));
    vec3 emi0=vec3(0.); if(vDm>.01){ float k=smoothstep(.12,.55,vDm+(n1-.5)*.3+(n4-.5)*.18), st=vn(vec2(vWP.y*2.2+n1,n2*5.)); vec3 soil=mix(vec3(.055,.043,.034),vec3(.21,.155,.105),n1*.55+st*.35)*(.75+.5*n4); float dp=max(vDm-1.,0.)*1000.; if(dp>0.){ float w=vWP.y*.16+n2*2.5+n1*.7, id=floor(w), f=fract(w); vec3 ly=mix(vec3(.13,.095,.07),vec3(.36,.30,.24),h12(vec2(id,7.)))*mix(vec3(1.1,.92,.8),vec3(.85,.95,1.08),h12(vec2(id,3.))); ly*=(.65+.5*n4)*(1.-.45*smoothstep(.12,.0,f)); soil=mix(soil,ly,smoothstep(0.,14.,dp)); soil*=mix(1.,.42,smoothstep(20.,260.,dp)); // 地層
        float mg=smoothstep(520.,1100.,dp), cr=pow(1.-abs(vn(vec2(vWP.x+vWP.z,vWP.y)*.16+n1)-.5)*2.,7.); emi0+=vec3(2.6,.52,.07)*cr*mg+vec3(.32,.04,.008)*mg; } // 深部は溶岩の割れ目
      c=mix(c,soil*mix(1.,mix(.42,.8,smoothstep(0.,20.,dp)),smoothstep(.75,1.,vDm)*(1.-n1*.5)),k); gl*=1.-k; }
    if(uBurn.z>1.){ float bd=distance(vWP.xz,uBurn.xy)/uBurn.z, bk=smoothstep(1.03,.82,bd+(n3-.5)*.22+(n2-.5)*.08)*(1.-water); c=mix(c,mix(vec3(.045,.04,.037),vec3(.17,.145,.12),n1*.45+n2*.4)*(.8+.4*n4),bk*.93); gl*=1.-bk; emi0+=vec3(1.5,.3,.03)*pow(vn(vWP.xz*.16+uTime*.05),11.)*bk*1.5; } // 超大爆発の焼け跡
    vec3 emi=emi0;
    if(water>.01&&vDm<1.){
      float e=.6, fdw=exp(-dist/900.), a=wv(vWP.xz,uTime); vec3 wn=normalize(vec3(a-wv(vWP.xz+vec2(e,0.),uTime),e*7./(.12+fdw),a-wv(vWP.xz+vec2(0.,e),uTime)));
      vec3 R=reflect(-V,wn); R.y=abs(R.y); float fr=.03+.97*pow(1.-max(dot(V,wn),0.),5.);
      float day=smoothstep(-.1,.25,uSun.y); vec3 deep=mix(vec3(.004,.01,.02),vec3(.012,.085,.12),day);
      emi+=water*(deep*.8+skyCol(R)*fr*.9); emi+=water*mix(vec3(1.,.5,.2),vec3(1.,.93,.8),day)*(pow(max(dot(R,uSun),0.),260.)*7.+pow(max(dot(R,uSun),0.),30.)*.22)*smoothstep(-.03,.05,uSun.y);
      if(dist<420.) emi*=1.-(.38+.22*n2)*water*fishS(vWP.xz+vec2(a-1.3)*.5)*smoothstep(420.,200.,dist); // 水面の下を泳ぐ魚影
      c=mix(c,vec3(.0),water);
    }
    vec2 lp=vWP.xz/26.; float spot=exp(-dot(fract(lp)-.5,fract(lp)-.5)*9.); 
    emi+=(1.-water)*gl*uNight*mix(vec3(1.,.55,.22),vec3(.40,.33,.30),min(1.,uCity*3.))*(dist<2500.?mix(.24+.75*spot*spot,.6,smoothstep(700.,2500.,dist)):.6)*(.35+c*4.);
    diffuseColor.rgb=c; totalEmissiveRadiance+=emi;
    if(!gl_FrontFacing){ diffuseColor.rgb=vec3(.06,.046,.035); totalEmissiveRadiance=vec3(0.); } // 裏側は暗く塗りつぶす
    }`
  });
}

export const simple = (opt = {}, body = '', key = 'simple') => patch(new THREE.MeshLambertMaterial(opt), { key, body });

export const bedMat = patch(new THREE.MeshLambertMaterial(), { key: 'bed', body: `
  float n1=vn(vWP.xz*.35), n2=vn(vWP.xz*.045), n3=vn(vWP.xz*3.1), dep=max(uSurf-vWP.y,0.); float rip=sin(vWP.x*1.7+vn(vWP.xz*.5)*7.+vWP.z*.6)*.5+.5;
  vec3 c=mix(vec3(.52,.44,.30),vec3(.36,.33,.26),n2)*(.78+.16*rip+.2*n3); float rk=smoothstep(.18,.42,(1.-N.y)*1.4+(n2-.55)*.5+(n1-.5)*.3); c=mix(c,vec3(.16,.155,.15)*(.6+.7*n1+.3*n3),rk); c=mix(c,vec3(.16,.22,.09),smoothstep(.6,.8,vn(vWP.xz*.09+31.))*.55*smoothstep(70.,20.,dep));
  vec2 q=vWP.xz*.42; float t=uTime*.7, a=vn(q+vec2(t,-t*.6)), b=vn(q*1.7-vec2(t*.8,t*.5)); float ca=pow(1.-abs(a-b),14.); diffuseColor.rgb=c*(1.+ca*1.7*exp(-dep*.045)*smoothstep(0.,.3,uSun.y)*N.y); // 海面からの光の網`});

export const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: U,
  vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
  fragmentShader: COMMON + `varying vec3 vD;
  float fbm(vec2 p){ float a=.5,s=0.; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ s+=a*vn(p); p=m*p; a*=.5; } return s; }
  void main(){ vec3 d=normalize(vD); if(uUnder>0.){ gl_FragColor=vec4(seaCol(d),1.); return; } vec3 c=skyCol(d); float day=smoothstep(-.12,.22,uSun.y), up=smoothstep(-.05,.02,uSun.y);
    float sd=dot(d,uSun);
    if(d.y>0.){ // 星と月
      vec2 gp=d.xz/(1.+d.y)*330., g=floor(gp); float s=h12(g)*(1.-step(.16,length(fract(gp)-.5))); c+=uNight*step(.9965,s)*vec3(.9,.95,1.)*(s-.9965)*280.*(.6+.4*sin(uTime*2.+s*900.))*smoothstep(0.,.2,d.y);
      vec3 md=normalize(vec3(-uSun.x,max(.35,-uSun.y),-uSun.z)); float m=dot(d,md); c+=uNight*(smoothstep(.99975,.99985,m)*vec3(1.6,1.55,1.4)+pow(max(m,0.),350.)*.12); }
    vec3 sc=mix(vec3(1.,.42,.12),vec3(1.,.92,.78),day);
    c+=smoothstep(.99985,.99996,sd)*sc*26.*up;
    if(d.y>.012){
      vec2 p=d.xz/(d.y+.09)*1.15+cameraPosition.xz*.00004+uTime*.0035; float n=fbm(p), k=smoothstep(1.-uCloud,1.-uCloud+.34,n+.12*fbm(p*3.7));
      float l=clamp((n-fbm(p+uSun.xz*.09))*3.2+.55,0.,1.);
      vec3 lit=mix(vec3(.03,.036,.06),mix(vec3(1.05,.52,.33),vec3(1.,.98,.95),day),smoothstep(-.18,.1,uSun.y)), sh=mix(c*.75+.01,vec3(.46,.53,.64),day*.75);
      vec3 cc=mix(sh,lit*1.12,l)+sc*pow(max(sd,0.),14.)*.7*up*(1.-k*.5); c=mix(c,cc,k*.88*smoothstep(.012,.17,d.y)); }
    gl_FragColor=vec4(c,1.); }`
});

const FSV = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.q); this.ao = true;
    const M = (f, u) => new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader: 'varying vec2 vUv;' + f, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false });
    const v2 = () => new THREE.Vector2();
    this.bright = M(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,mod(float(i),2.)<.5?-1.:1.); c+=min(texture2D(t,vUv+o*px).rgb,vec3(18.)); } c*=.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.85,2.2,l),1.); }`, { t: null, px: v2() });
    this.down = M(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,vUv).rgb*4.; c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv-vec2(px.x,-px.y)).rgb; gl_FragColor=vec4(c/8.,1.); }`, { t: null, px: v2() });
    this.up = M(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ float w=(2.-abs(float(x)))*(2.-abs(float(y))); c+=w*texture2D(t,vUv+vec2(x,y)*px).rgb; } gl_FragColor=vec4(c/16.*.85,1.); }`, { t: null, px: v2() }); this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.aoM = M(`uniform sampler2D tD; uniform vec2 px; uniform mat4 iP; uniform float n,f,pr;
      float ld(vec2 u){ float z=texture2D(tD,u).x; return n*f/(f-z*(f-n)); }
      vec3 vp(vec2 u,float d){ vec4 q=iP*vec4(u*2.-1.,1.,1.); return q.xyz/-q.z*d; }
      void main(){ float d=ld(vUv); if(d>1400.){ gl_FragColor=vec4(1.,d,0.,1.); return; } vec3 p=vp(vUv,d);
        vec2 dx=vec2(px.x,0.),dy=vec2(0.,px.y); float l=ld(vUv-dx),r=ld(vUv+dx),b=ld(vUv-dy),t=ld(vUv+dy);
        vec3 ax=abs(l-d)<abs(r-d)?p-vp(vUv-dx,l):vp(vUv+dx,r)-p, ay=abs(b-d)<abs(t-d)?p-vp(vUv-dy,b):vp(vUv+dy,t)-p; vec3 N=normalize(cross(ax,ay));
        float R=clamp(d*.06,1.2,14.), a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283, o=0.;
        for(int i=0;i<9;i++){ float q=(float(i)+.6)/9.; float an=a+float(i)*2.4; vec2 u=vUv+vec2(cos(an),sin(an)*px.y/px.x)*q*R*pr/d; vec3 v=vp(u,ld(u))-p; float L=length(v); o+=max(dot(N,v)/(L+.001)-.12,0.)*smoothstep(R*2.2,R*.3,L); }
        gl_FragColor=vec4(mix(clamp(1.-o/9.*2.6,0.,1.),1.,smoothstep(500.,1400.,d)),d,0.,1.); }`, { tD: null, px: v2(), iP: new THREE.Matrix4(), n: 1, f: 1, pr: 1 });
    this.blur = M(`uniform sampler2D t; uniform vec2 px; void main(){ vec2 c=texture2D(t,vUv).rg; float s=0.,w=0.; for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){ vec2 q=texture2D(t,vUv+(vec2(x,y)+.5)*px).rg; float k=exp(-abs(q.g-c.g)/(c.g*.03+.05)); s+=q.r*k; w+=k; } gl_FragColor=vec4(w>.01?s/w:c.r,0.,0.,1.); }`, { t: null, px: v2() });
    this.rays = M(`uniform sampler2D t; uniform vec2 s; uniform float a; void main(){ vec2 d=(s-vUv)/44.*.85; vec3 c=vec3(0.); float w=1.; vec2 u=vUv+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); for(int i=0;i<44;i++){ c+=min(texture2D(t,u).rgb,vec3(4.))*w; w*=.965; u+=d; } gl_FragColor=vec4(c/44.*a,1.); }`, { t: null, s: v2(), a: 0 });
    this.fin = M(`uniform sampler2D t,b,ry,ao; uniform float useAo,time,night,hit,spd; uniform vec2 px;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 q=vUv-.5; float r2=dot(q,q); vec2 u=vUv; vec3 c;
        float ca=(hit*.012+spd*.006)*r2; if(ca>.0002){ c=vec3(texture2D(t,u+q*ca).r,texture2D(t,u).g,texture2D(t,u-q*ca).b); if(spd>.05){ for(int i=1;i<5;i++) c+=texture2D(t,u-q*r2*spd*.05*float(i)).rgb; c/=5.; } } else c=texture2D(t,u).rgb;
        if(useAo>.5) c*=mix(1.,texture2D(ao,u).r,.85); c+=texture2D(b,u).rgb*.20+texture2D(ry,u).rgb; c*=mix(.92,1.5,night);
        c=aces(c); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.98); c=mix(c,c*vec3(.95,.99,1.08),(1.-l)*.35); c*=1.-r2*.55; c=pow(max(c,0.),vec3(1./2.2)); c+=(fract(52.98*fract(dot(gl_FragCoord.xy+time,vec2(.0671,.00584))))-.5)/255.; gl_FragColor=vec4(c,1.); }`, { t: null, b: null, ry: null, ao: null, useAo: 1, time: 0, night: 0, hit: 0, spd: 0, px: v2() });
  }
  size(w, h, samples) {
    for (const k of ['rt', 'aoA', 'aoB', 'ray']) this[k]?.dispose(); this.mips?.forEach(m => m.dispose());
    const o = { type: THREE.HalfFloatType, depthBuffer: false }, R = (a, b, x) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { ...o, ...x });
    this.w = w; this.h = h; this.rt?.depthTexture?.dispose(); this.rt = R(w, h, { depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(w, h) });
    this.aoA = R(w / 2, h / 2); this.aoB = R(w / 2, h / 2); this.ray = R(w / 4, h / 4); this.mips = [1, 2, 3, 4, 5, 6].map(i => R(w >> i, h >> i));
  }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  render(scene, cam, o) {
    const r = this.r; r.setRenderTarget(this.rt); r.autoClear = true; r.render(scene, cam); r.autoClear = false; const u = (m, k, v) => { m.uniforms[k].value = v; };
    if (this.ao) {
      u(this.aoM, 'tD', this.rt.depthTexture); this.aoM.uniforms.px.value.set(2 / this.w, 2 / this.h); u(this.aoM, 'iP', cam.projectionMatrixInverse); u(this.aoM, 'n', cam.near); u(this.aoM, 'f', cam.far);
      u(this.aoM, 'pr', cam.projectionMatrix.elements[0] * .5); this.pass(this.aoM, this.aoA); u(this.blur, 't', this.aoA.texture); this.blur.uniforms.px.value.set(2 / this.w, 2 / this.h); this.pass(this.blur, this.aoB);
    }
    const M = this.mips; u(this.bright, 't', this.rt.texture); this.bright.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.bright, M[0]);
    for (let i = 1; i < 6; i++) { u(this.down, 't', M[i - 1].texture); this.down.uniforms.px.value.set(1 / M[i - 1].width, 1 / M[i - 1].height); this.pass(this.down, M[i]); }
    u(this.rays, 't', M[1].texture); this.rays.uniforms.s.value.copy(o.sun); u(this.rays, 'a', o.ray); this.pass(this.rays, this.ray);
    for (let i = 5; i > 0; i--) { u(this.up, 't', M[i].texture); this.up.uniforms.px.value.set(1 / M[i].width, 1 / M[i].height); this.pass(this.up, M[i - 1]); }
    const f = this.fin; u(f, 't', this.rt.texture); u(f, 'b', M[0].texture); u(f, 'ry', this.ray.texture); u(f, 'ao', this.aoB.texture); u(f, 'useAo', this.ao ? 1 : 0); u(f, 'time', o.time % 64); u(f, 'night', U.uNight.value); u(f, 'hit', o.hit); u(f, 'spd', o.spd); this.pass(f, null); r.autoClear = true;
  }
}
