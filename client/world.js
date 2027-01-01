// Level rendering. One material and one array texture for the entire map, one draw per visible chunk.
import * as THREE from 'three';
import { getMap } from '../shared/maps/index.js'; import { TINTS } from '../shared/mapkit.js'; import { REST, ARM } from '../shared/ape.js';
const TEX = 256, LAYERS = 28, MAXL = 4;

export const U = { // uniforms shared by every lit material
  uTex: { value: null }, uName: { value: null }, uBones: { value: null }, uFlick: { value: new THREE.Vector3(1, 1, 1) }, uFog: { value: new THREE.Color() }, uFogD: { value: 0.05 }, uNight: { value: 0 }, uAmb: { value: new THREE.Color() }, uGain: { value: 1 }, uPower: { value: 1 }, uMist: { value: 0 },
  uEye: { value: new THREE.Vector3() }, uLampP: { value: new THREE.Vector3() }, uLampD: { value: new THREE.Vector3(0, 0, -1) }, uLampC: { value: new THREE.Color(1, 0.7, 0.4) }, uBeam: { value: new THREE.Color(0, 0, 0) }, uShow: { value: 0 },
  uDynP: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) }, uDynC: { value: Array.from({ length: MAXL }, () => new THREE.Color()) }, uTime: { value: 0 }, uTint: { value: [new THREE.Vector3(1, 1, 1), ...Object.values(TINTS).map((c) => new THREE.Vector3(...c))] },
};
const HEAD = `uniform vec4 uDynP[${MAXL}]; uniform vec3 uDynC[${MAXL}]; uniform vec3 uEye;
vec3 dyn(vec3 w, vec3 n){ vec3 s=vec3(0.); for(int i=0;i<${MAXL};i++){ vec3 l=uDynP[i].xyz-w; float d=length(l)+.001; float a=max(0.,1.-d/max(uDynP[i].w,.01)); s+=uDynC[i]*a*a*max(0.,dot(l/d,n)*.8+.2);} return s; }`;
// A looking-glass is the same world drawn again, flipped behind the glass. Lighting is worked out where things really are (vW, vN);
// only the drawn position (vM) is behind the glass, and anything not seen through the frame is thrown away.
const MIRV = `
#ifdef MIRROR
 varying vec3 vM; uniform vec4 uMir; uniform float uMirZ;
#endif
`, MIRF = `
#ifdef MIRROR
 varying vec3 vM; uniform vec4 uMir; uniform float uMirZ;
 void glass(){ vec3 d=vM-cameraPosition; float t=(uMirZ-cameraPosition.z)/d.z; vec2 h=abs(cameraPosition.xy+d.xy*t-uMir.xy); if(t>1.||h.x>uMir.z||h.y>uMir.w) discard; }
#else
 #define glass()
#endif
`;
const FRAG = `uniform vec3 uFog,uLampP,uLampD,uLampC,uBeam,uEye; uniform float uFogD,uGain,uTime,uMist,uNight;
vec3 lamp(vec3 w, vec3 n){ vec3 l=uLampP-w; float d=length(l)+.001; l/=d; float q=dot(-l,uLampD); return (uLampC*(.3+.9*smoothstep(.35,.95,q))/(1.+.32*d*d)+uBeam*smoothstep(.84,.975,q)/(1.+.05*d*d))*(.25+.75*max(0.,dot(l,n))); }
vec4 finish(vec3 c, vec3 w){ float d=length(w-uEye)*uFogD; if(uMist>0.) d*=1.+uMist*sin(w.x*.55+uTime*.23+1.7*sin(w.z*.33-uTime*.14))*sin(w.z*.47-uTime*.18+w.y*.9); c=mix(uFog,c,exp(-d*d)); float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); return vec4(c+(n-.5)*.0025,1.); }`;

export const worldMat = new THREE.ShaderMaterial({
  uniforms: U, vertexShader: `attribute vec2 uv2x; attribute vec4 nrm,lit,fl; uniform vec3 uFlick; uniform float uPower; uniform vec3 uTint[${Object.keys(TINTS).length + 1}]; varying vec3 vL,vW,vN; varying vec2 vU; varying float vE; flat varying float vLayer; flat varying vec3 vT; ${HEAD}${MIRV}
  void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=nrm.xyz;
#ifdef MIRROR
 vM=vW; vW.z=2.*uMirZ-vW.z;
#endif
    vLayer=floor(nrm.w*127.+.5); vU=uv2x/1024.; vT=uTint[int(fl.w*255.+.5)]; vE=lit.a; vec3 s=lit.rgb*lit.rgb*2.; vec3 f=fl.xyz*fl.xyz*2.;
    if(lit.a>.5){ float g=fl.x+fl.y+fl.z; vL=s*(g>.5?dot(fl.xyz,uFlick):1.)*1.3*uPower*uPower; } else vL=(s+vec3(1.,.93,.8)*dot(f,uFlick))*uPower+dyn(vW,nrm.xyz);
    gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform highp sampler2DArray uTex; varying vec3 vL,vW,vN; varying vec2 vU; varying float vE; flat varying float vLayer; flat varying vec3 vT; ${FRAG}${MIRF}
  void main(){ glass(); vec3 c; if(vE>.5) c=vL; else { vec3 a=texture(uTex,vec3(vU,vLayer)).rgb*vT; float g=texture(uTex,vec3(vU*7.37,20.)).r; a*=.68+1.45*g; c=a*(vL*uGain+lamp(vW,vN)+uNight*(.25+.55*max(0.,dot(vN,normalize(uEye-vW))))); } gl_FragColor=finish(c,vW);
  #include <colorspace_fragment>
  }`,
});
worldMat.forceSinglePass = true;

/** Lit, vertex-coloured, instanced material for avatars and interactive objects. Kinds: 0 fixed colour, 1 tinted, 2 glowing, 3 wet flesh, 4 blood that dries (iFlame.a = how wet), 5 skin, 6 pale: lit like the rest, and faintly alight itself (iFlame.rgb fades all of it, iFlame.a is how alight). iGore below -0.5 = glowing veins, with the gore amount offset by 2. */
export const dynMat = new THREE.ShaderMaterial({
  uniforms: U, vertexShader: `attribute vec3 color; attribute float kind; attribute vec3 iTint; attribute vec4 iFlame; attribute float iGore; attribute vec2 fuv; uniform vec3 uAmb; varying vec3 vC,vL,vW,vN,vP,vF; varying float vE; flat varying vec2 vG; ${HEAD}${MIRV}
  void main(){ mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(m)*normal); vP=position;
#ifdef MIRROR
    vM=vW; vW.z=2.*uMirZ-vW.z; vN.z=-vN.z;
#endif
    bool fur=kind>.5&&kind<1.5,dry=kind>3.5&&kind<4.5; vF=vec3(fuv,fur?(iGore<-.5?2.:1.):kind>4.5&&kind<5.5?.4:0.); vC=fur||dry?color*iTint:color; vE=0.; if(kind>5.5){ vC=color*iFlame.rgb; vE=.25; } if(kind>1.5&&kind<2.5){ vC=iFlame.rgb*iFlame.a*color; vE=1.; } vG=vec2(iGore<-.5?iGore+2.:iGore,dry||kind>5.5?iFlame.a:kind>2.5&&kind<3.5?1.:0.);
    vL=uAmb*(1.5+.6*vN.y)+dyn(vW,vN); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform highp sampler2DArray uTex; varying vec3 vC,vL,vW,vN,vP,vF; varying float vE; flat varying vec2 vG; ${FRAG}${MIRF}
  void main(){ glass(); if(vG.x<0.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<-vG.x*2.75) discard; vec3 c=vC; if(vE<.5){ float wet=vG.y; vec3 n=normalize(vN),hot=vec3(0.); if(vE>.1){ float r=1.-abs(dot(n,normalize(uEye-vW))); hot=c*vec3(.86,1.,.96)*wet*(.45+.8*r*r); wet=.12; }
      if(vF.z>.1){ vec2 T=texture(uTex,vec3(vF.xy,21.)).rg; float f=T.r*5.13; if(vF.z>1.5){ float g=1.-smoothstep(.002,.02,T.g),e=1.-smoothstep(.0,.085,T.g),b=.85+.25*sin(uTime*1.7+vP.y*14.+vP.x*9.); hot=b*(c*c*.16*e+c*g*(.55+.3*g)); c=vec3(.026,.021,.021)*(.35+f); } else c*=mix(1.,.22+.78*f,vF.z); }
      if(vG.x>.01){ vec3 q=vP*31.; float b=.5+.5*sin(q.x*1.7+2.*sin(q.y*1.3+1.))*sin(q.y*1.1+2.*sin(q.z*1.9))+.18*sin(q.z*4.1+q.x*3.7); b=smoothstep(1.-vG.x,1.18-vG.x,b); c=mix(c,vec3(.17,.003,.006),b); wet=max(wet,b*.8); }
      vec3 l=vL*uGain+lamp(vW,n)*min(1.,.22+.5*length(vW-uLampP)); c*=l;
      if(wet>0.){ vec3 v=normalize(uEye-vW),t=uLampP-vW; float d=length(t); vec3 h=normalize(v+t/d); float g=pow(max(dot(n,h),0.),46.)+.12*pow(max(dot(n,h),0.),7.); c+=wet*g*(uLampC*.8/(1.+.32*d*d)+vL*uGain*.22)*vec3(1.,.82,.8); } c+=hot; }
    gl_FragColor=finish(c,vW);
  #include <colorspace_fragment>
  }`,
});
/** The Hush's own looks travel in two texels of its row: vK bone colour and how brightly its veins burn, vJ blotches and how wet it is. */
const SKIN = `#ifdef HUSH
 flat varying vec4 vK,vJ;
#endif
`, vec = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(',')})`;
/** Nobody wants to look at their own shoulders: our own arms begin, softly, above the elbow. */
const SLEEVE = `
#ifdef OWN
    if(vUp<.7+.28*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)) discard;
#endif
`;
/** Gorillas: one skin over a skeleton. Each gorilla has a row in uBones: ten 3x4 matrices, then its colours. col.a: 0 plain, 1 fur or skin, up to 2 inside of the mouth, 4 wet, 6 glowing.
 *  bi.w is the distance to the edge of bare skin, nrm.w how open the spot is. vF.w says what is missing, in bits: 1 the head, 2 the right arm, 4 the left, 8 the chest, 16 everything below the waist. OWN draws arms only. What is left out shrinks to a point inside, which closes the hole.
 *  x = texel 47: neck drawn thin, neck split, 1 while an arm or the waist is being pulled, and how much of its skin has been torn off, 0..1, from the crown down (2 more: it always shows through walls; below nothing: how far it has faded away); then texel 44 holds: waist drawn thin, waist split, right shoulder split, left. Bone 10 is where the hips have been dragged to. */
export const apeMat = new THREE.ShaderMaterial({
  uniforms: U, vertexShader: `attribute vec4 nrm,col,bi,bw; attribute float iRow; uniform highp sampler2D uBones; uniform vec3 uAmb; varying vec3 vL,vW,vN,vP,vQ,vC; varying vec4 vS; flat varying vec4 vT,vF; flat varying float vY; ${HEAD}${MIRV}
${SKIN}#ifndef HUSH
 varying vec2 vZ; flat varying vec2 vI; // ice on it: how far it has got, and how badly it is cracked
#endif
#ifdef OWN
 varying float vUp; // how far down the upper arm: 0 the shoulder, 1 the elbow
#endif
  vec4 R0,R1,R2; int row; vec4 tex(int x){ return texelFetch(uBones,ivec2(x,row),0); } void add(float b,float w){ if(w<=0.) return; int x=int(b+.5)*3; R0+=w*tex(x); R1+=w*tex(x+1); R2+=w*tex(x+2); }
  vec3 at(int b,vec3 p){ vec4 q=vec4(p,1.); return vec3(dot(tex(b*3),q),dot(tex(b*3+1),q),dot(tex(b*3+2),q)); }
  void main(){ row=int(iRow+.5); R0=R1=R2=vec4(0.); add(bi.x,bw.x); add(bi.y,bw.y); add(bi.z,bw.z); vec3 p=position*1.02396875; vec4 q=vec4(p,1.),x=tex(47); vT=tex(45); vF=tex(46); vY=x.w; vec4 w=vec4(dot(R0,q),dot(R1,q),dot(R2,q),1.);
    vec3 n=vec3(dot(R0.xyz,nrm.xyz),dot(R1.xyz,nrm.xyz),dot(R2.xyz,nrm.xyz)); vec3 isH=step(.5,bi.xyz)*step(bi.xyz,vec3(3.5)),isA=step(3.5,bi.xyz);
#ifdef HUSH
    vK=tex(44); vJ=tex(43);
    if(vF.w<.5&&col.a*255.>5.&&p.z<0.) w.xyz+=normalize(vec3(dot(R0.xyz,nrm.xyz),dot(R1.xyz,nrm.xyz),dot(R2.xyz,nrm.xyz)))*.011; // eyes, bigger than they were carved
    isA*=(1.-step(9.5,bi.xyz)*step(bi.xyz,vec3(10.5)))*(1.-step(12.5,bi.xyz)*step(bi.xyz,vec3(23.5)))*step(bi.xyz,vec3(25.5));
    vec3 SH=tex(39).xyz; // each body brings its own shoulder
#else
    const vec3 SH=vec3(.19,-.19,.005);
#endif
    float wh=dot(isH,bw.xyz),wa=dot(isA,bw.xyz),raw=0.;
    if(x.x>0.) w.xyz=mix(w.xyz,mix(at(0,vec3(0.,-.16,.055)),at(1,vec3(0.,-.045,.035)),wh),x.x*4.*wh*(1.-wh));
#ifdef OWN
#ifdef HUSH
    vUp=dot(vec3(abs(p.x),p.yz)-SH,tex(40).xyz)/tex(39).w; vUp+=2.*vF.w*dot(step(4.5,bi.xyz)*(1.-step(6.5,bi.xyz))+step(7.5,bi.xyz),bw.xyz); // elbows that fold back would bring the hands level with the sleeve
#else
    vUp=dot(vec3(abs(p.x),p.yz)-${vec(REST.S)},${vec(REST.dU)})/${(ARM / 2).toFixed(4)};
#endif
    if(wa<.3){ w.xyz=at(p.x>0.?4:7,vec3(p.x>0.?SH.x:-SH.x,SH.yz)); }
#endif
    raw=x.y*smoothstep(.45,1.,4.*wh*(1.-wh))*.62; 
#ifndef HUSH
    bool tag=col.a*255.<.5||col.a*255.>5.; // the plate round its neck stays with the chest
    if(x.z>.5){ vec4 y=tex(44); float k=tag?0.:(1.-wh-wa)*(1.-smoothstep(-.365,-.262,p.y)); if(k>0.){ w.xyz=mix(w.xyz,at(10,p),k); w.xyz=mix(w.xyz,mix(at(0,vec3(0.,p.y,.04)),at(10,vec3(0.,p.y,.04)),k),y.x*4.*k*(1.-k)); raw=max(raw,y.y*smoothstep(.35,1.,4.*k*(1.-k))); } raw=max(raw,(p.x>0.?y.z:y.w)*smoothstep(.3,1.,4.*wa*(1.-wa))); }
    vI=tex(35).yz; vZ=vec2(0.); vec4 y1=tex(34); if(y1.w>.5){ vec4 y0=tex(33); vec3 e=w.xyz-y0.xyz; float f=exp(-dot(e,e)/(y0.w*y0.w)),c=tex(35).x; w.xyz+=normalize(n)*.0065+y1.xyz*f; w.xyz=mix(w.xyz,y0.xyz+y1.xyz,c); vZ=vec2(f,y1.w-1.); } // a skin on its way off: held at one point (33: where, and how wide the grip is) and drawn away from there (34: how far; how torn it is); 35: gathering in the hand
    int ms=int(vF.w+.5); if(ms>0){ int rg=wa>=.5?(p.x>0.?2:4):wh>=.5?1:tag||p.y>-.285?8:16; if((ms&rg)!=0){ raw=1.; float s=p.x>0.?1.:-1.;
      if((ms&8)==0) w.xyz=rg==1?at(0,vec3(0.,-.115,.05)):rg==16?at(0,vec3(0.,-.262,.04)):at(0,vec3(s*.16,-.178,.005));
      else if((ms&16)==0) w.xyz=at(0,vec3(0.,-.31,.04)); else if((ms&1)==0) w.xyz=at(1,vec3(0.,-.1,.05)); else if((ms&2)==0) w.xyz=at(4,vec3(.215,-.205,.005)); else w.xyz=at(7,vec3(-.215,-.205,.005)); } }
#endif
   
    w=modelMatrix*w; vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); vP=p; vQ=nrm.xyz; vC=col.rgb*col.rgb; 
#ifdef HUSH
    raw=clamp(.5+.62*sin(p.x*31.+2.1*sin(p.y*23.+1.)+p.z*9.)*sin(p.z*27.+1.7*sin(p.x*19.)+p.y*13.),0.,1.); // blotches
#endif
    vS=vec4((bi.w/255.*2.-1.)*.05,nrm.w,col.a*255.,raw);
#ifdef MIRROR
    vM=vW; vW.z=2.*uMirZ-vW.z; vN.z=-vN.z;
#endif
    vL=uAmb*(1.5+.6*vN.y)+dyn(vW,vN); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform highp sampler2DArray uTex; varying vec3 vL,vW,vN,vP,vQ,vC; varying vec4 vS; flat varying vec4 vT,vF; flat varying float vY; ${FRAG}${MIRF}
 float nz(vec3 u){ return clamp((sqrt(texture(uTex,u).g)-.16)*3.8,0.,1.); } // the rock's own noise, evened out to 0..1
#ifdef OWN
 varying float vUp;
#endif
#ifndef HUSH
 varying vec2 vZ; flat varying vec2 vI;
#endif
  void main(){ glass();${SLEEVE} float left=1.,thin=0.,ice=0.;
#ifndef HUSH
    if(vZ.y>0.){ float s=vZ.x*(1.-vZ.x)*4.,h=nz(vec3(vP.xy*5.5+vP.z*2.,4.)); thin=clamp(s*1.3-.1,0.,1.)*smoothstep(0.,.35,vZ.y); if(h<thin*vZ.y*1.15-.12) discard; } // where it is stretched furthest it gets thin, and opens
#endif
    if(vY<0.){ float g=.3*nz(vec3(vP.xy*2.3+vP.z*1.3,4.))+.7*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(g<-vY*1.03) discard; left=1.+vY*.55; } // fading away: every other point of it, then nearly all
    vec3 c=vC*left,n=normalize(vN),v=normalize(uEye-vW),hot=vec3(0.); if(thin>.05){ vec3 g=normalize(cross(dFdx(vW),dFdy(vW))); n=normalize(mix(n,dot(g,v)<0.?-g:g,thin)); } float wet=0.,sheen=0.,k=vS.z; if(k>5.){ gl_FragColor=finish(c*vF.rgb*left,vW); }
    else { if(k>3.) wet=1.; else if(k>.5){ vec3 b=abs(vQ)+.09*sin(vP.yzx*vec3(211.,157.,173.)+vP.zxy*97.),P=vP*3.9,X=dFdx(P),Y=dFdy(P); vec2 u=P.xy,ux=X.xy,uy=Y.xy; if(b.y*.86>max(b.x,b.z)){ u=P.xz+.71; ux=X.xz; uy=Y.xz; } else if(b.x>b.z){ u=P.zy+.37; ux=X.zy; uy=Y.zy; } vec2 T=textureGrad(uTex,vec3(u,21.),ux,uy).rg; float f=T.r*5.13;
        float ao=vS.y*vS.y,s=smoothstep(-.0035,.0035,vS.x+(f-1.)*.0042),face=step(-.175,vP.y)*step(vP.z,-.045); vec3 paint=texture(uTex,vec3(vP.xy/.26+.5,22.)).rgb,skin=mix(vC*(.7+.3*f)*(.3+.7*ao),paint*vec3(1.05,.985,.95),face*(1.-clamp(k-1.,0.,1.)));
        vec3 fur; if(vT.w<-.5){ float g=1.-smoothstep(.002,.02,T.g),e=1.-smoothstep(.0,.085,T.g),q=.85+.25*sin(uTime*1.7+vP.y*14.+vP.x*9.); hot=(1.-s)*q*(vT.rgb*vT.rgb*.16*e+vT.rgb*g*(.55+.3*g)); fur=vec3(.026,.021,.021)*(.35+f); } else fur=vT.rgb*(.22+.78*f); fur*=.24+.76*ao;
        c=mix(fur,skin,s); sheen=(1.-s)*vS.y; wet=.55*clamp(k-1.,0.,1.); if(thin>0.){ float vein=smoothstep(.09,.0,abs(nz(vec3(vP.xy*2.6+3.,4.))-.5)); c=mix(c,mix(vec3(.62,.27,.21),vec3(.34,.03,.05),vein*.8)*(.55+.45*f),thin*.9); wet=max(wet,thin*.8); } float raw=smoothstep(.12,.45,vS.w-(f-1.)*.13*step(.01,vS.w)); c=mix(c,mix(vec3(.3,.02,.02),vec3(.5,.075,.06),clamp(f-.5,0.,1.)),raw); wet=max(wet,raw); sheen*=1.-raw; }
      float bareness=vY>1.5?vY-2.:vY; if(bareness>0.&&k<3.1){ float fl=min(bareness,1.),d=vP.y-mix(.32,-1.12,fl)-.12*(nz(vec3(vP.xy*1.9+vP.z*vec2(1.1,.7),4.))-.5)-.05*(nz(vec3(vP.zy*6.3+vP.x,4.))-.5),bare=smoothstep(0.,.01,d),lip=smoothstep(-.05,0.,d)*(1.-bare); // d: how far above the line
        // muscle: strands that run down the limbs and ring the eyes and the mouth, gaps between one and the next, sinew where they end, and skull where there was never much over it
        float big=nz(vec3(vP.xy*.9+vP.z*.6,4.)),spot=nz(vec3(vP.xy*3.1+vP.z*2.1,4.)),deep=vS.y*vS.y,face=smoothstep(-.19,-.12,vP.y)*step(vP.z,.03),ax=abs(vP.x),arm=smoothstep(.17,.23,ax); vec2 eye=vec2(ax-.0405,vP.y-.0165),lips=vec2(vP.x*.75,vP.y+.083);
        float le=length(eye),lm=length(lips),ring=min(le,lm+.004),down=clamp((-.19-vP.y)/.65,0.,1.),across=mix(mix(.125*atan(vP.x,.05-vP.z),.05*atan(vP.z-mix(.005,${REST.H[2].toFixed(3)},down),ax-mix(.19,${REST.H[0].toFixed(3)},down)),arm),ring,face*smoothstep(.085,.06,ring)),flow=across+.012*big+.004*sin(vP.y*23.+vP.x*9.),wave=flow*760.,thin=1.-smoothstep(.8,2.6,fwidth(wave)),strand=.5+.5*thin*(.62*sin(wave)+.38*sin(wave*2.37+spot*3.)),belly=abs(sin(flow*mix(34.,44.,arm)+big*1.7+vP.y*(5.-3.*arm))),groove=smoothstep(0.,.4,belly),band=nz(vec3(flow*8.,vP.y*1.2+vP.z*.5,4.)); // band: streaks that follow the strands
        vec3 meat=mix(vec3(.045,.003,.005),vec3(.23,.018,.015),(.3+.7*strand)*(.3+.75*band)); meat*=.1+1.*groove; meat=mix(meat,vec3(.4,.31,.23)*(.5+.5*strand),clamp(.9*smoothstep(.66,.95,band)*(.35+.65*strand)+.65*smoothstep(.12,.04,belly)*smoothstep(.5,.8,spot),0.,.82)); meat=mix(meat,vec3(.34,.22,.09)*(.5+.6*spot),.6*smoothstep(.72,.9,spot)*(1.-arm));
        meat=mix(meat,vec3(.02,.002,.003),face*max(smoothstep(.045,.02,le),.8*smoothstep(.052,.03,lm)*smoothstep(.016,.034,lm)));
        float skull=face*smoothstep(-.01,.01,vP.y-.058+.07*(spot-.5)+.05*(big-.5)); vec3 bone=vec3(.42,.35,.25)*(.45+.65*spot); bone=mix(bone,vec3(.07,.005,.005),max(smoothstep(.045,.0,abs(big-.45))*.9,smoothstep(.42,.12,spot)*.8)); meat=mix(meat,bone,skull); meat*=.1+.9*deep;
        n=normalize(n+bare*(1.-skull)*.3*thin*cos(wave)*normalize(vec3(n.z,.15,-n.x))); c=mix(mix(c,vec3(.12,.002,.004),lip*.92),meat,bare); wet=max(wet*(1.-bare),max(bare*(.1+.32*strand*groove)*(1.-.75*skull),lip*.7)); sheen*=1.-max(bare,lip); hot*=1.-bare; }
      if(bareness>.3&&k>3.1&&vP.y>-.02){ float q=length(vec2(abs(vP.x)-.0405,vP.y-.0165)),b=smoothstep(.3,.45,bareness); vec3 e=mix(vec3(.012),vec3(.8,.76,.68),smoothstep(.0035,.005,q)); e=mix(e,vec3(.4,.03,.02),smoothstep(.0125,.0205,q)*.8); c=mix(c,e,b); hot+=b*e*.22; } // nothing left to blink with
      float gore=vT.w<-.5?vT.w+2.:vT.w; if(gore>.01&&k<3.){ float b=1.55*texture(uTex,vec3(vP.xy*1.3+vP.z*vec2(.9,.4),4.)).g+.5*texture(uTex,vec3(vP.zy*2.9+vP.x,4.)).g+.3; b=clamp(b,0.,1.); b=smoothstep(.95-gore,1.1-gore,b); float h=texture(uTex,vec3(vP.xy*3.9+vP.z,21.)).r*5.13; c=mix(c,vec3(.15,.003,.005)*(.45+.55*h),b*.94); wet=max(wet,b*(.18+.2*clamp(h,0.,1.5))); sheen*=1.-b; }
#ifndef HUSH
      if(vI.x>0.){ // rime: from the hands and feet upwards, needles at the edge of it, and behind them everything turns to ice
        float need=nz(vec3(vP.xy*6.3+vP.zx*2.7,4.)),big=nz(vec3(vP.xy*1.9+vP.z*vec2(1.3,.6),4.)),d=mix(-1.12,.36,vI.x)-vP.y-.2*(big-.5)-.09*(need-.5); ice=smoothstep(0.,.17,d); float edge=smoothstep(-.11,.01,d)*(1.-ice),tip=texture(uTex,vec3(vP.xy*3.9+vP.z,21.)).r*5.13;
        float rime=clamp(ice*(.42+.75*need+.3*n.y)+edge*smoothstep(.5,.62,need),0.,1.); vec3 deep=mix(vec3(.05,.15,.25),vec3(.17,.38,.54),big),white=vec3(.66,.83,.93)*(.55+.5*tip);
        c=mix(c*mix(vec3(1.),vec3(.5,.74,1.),max(ice,edge*.6)),mix(deep,white,rime),max(ice*(.5+.38*vI.x),edge*rime*.85)); wet=max(wet*(1.-ice),ice*(.95-.55*rime)); sheen*=1.-ice; hot=hot*(1.-ice)+ice*(.012+.05*rime)*vec3(.35,.75,1.);
        hot+=ice*.55*step(.9935,fract(sin(dot(floor(vP*150.),vec3(12.9898,78.233,37.719)))*43758.5453))*pow(max(dot(n,v),0.),2.); // a glint here and there
        if(vI.y>0.){ float q=min(abs(big-.5),.75*abs(nz(vec3(vP.zy*2.7+vP.x,4.))-.5)),g=smoothstep(.05*vI.y+.004,0.,q); c=mix(c,vec3(.9,.97,1.),g); hot+=g*vI.y*vec3(.3,.5,.62); } }
#endif
      vec3 l=vL*uGain+lamp(vW,n)*min(1.,.22+.5*length(vW-uLampP)); float r=1.-max(dot(n,v),0.); c=c*l+(vT.rgb*.3+.012)*l*r*r*r*sheen;
      if(wet>0.){ vec3 t=uLampP-vW; float d=length(t); vec3 h=normalize(v+t/d); float g=pow(max(dot(n,h),0.),46.)+.12*pow(max(dot(n,h),0.),7.); c+=wet*g*(uLampC*.8/(1.+.32*d*d)+vL*uGain*.22)*mix(vec3(1.,.82,.8),vec3(.8,.95,1.)*1.5,ice); } gl_FragColor=finish((c+hot)*left,vW); }
  #include <colorspace_fragment>
  }`,
});
/** The Hush: the same skinning, its own surface. Hide stretched over bone, relief from the texture, wet in places, embers in the sockets and something still alight behind its ribs. */
export const hushMat = new THREE.ShaderMaterial({
  defines: { HUSH: 1 }, uniforms: U, vertexShader: apeMat.vertexShader, fragmentShader: `uniform highp sampler2DArray uTex; varying vec3 vL,vW,vN,vP,vQ,vC; varying vec4 vS; flat varying vec4 vT,vF; ${FRAG}${MIRF}
${SKIN}#ifdef OWN
 varying float vUp;
#endif
  void main(){ glass();${SLEEVE}
#ifdef OWN
    if(length(vW-uEye)<.34+.3*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)) discard; // its own arms, sweeping past its eyes, thin out instead of being cut open
#endif
    float k=vS.z; if(k>5.){ float q=max(dot(normalize(vN),normalize(uEye-vW)),0.); float m=max(vF.r,max(vF.g,vF.b)); vec3 e=vF.w>.5?(vF.rgb*(.55+1.1*q*q*q)+.1*m*q*q*q*q*q*q)*vC:(vF.rgb*(1.1+4.*q*q*q)+(vF.rgb*.6+vec3(.8,.62,.32)*m)*q*q*q*q*q*q)*vC; gl_FragColor=vec4(mix(finish(e,vW).rgb,e,vP.z<0.?.55:0.),1.); } else {
      vec3 n=normalize(vN),v=normalize(uEye-vW),b=abs(vQ)+.08*sin(vP.yzx*vec3(151.,117.,133.)+vP.zxy*71.),P=vP*4.6,X=dFdx(P),Y=dFdy(P); vec2 u=P.xy,ux=X.xy,uy=Y.xy; if(b.y*.9>max(b.x,b.z)){ u=P.xz+.71; ux=X.xz; uy=Y.xz; } else if(b.x>b.z){ u=P.zy+.37; ux=X.zy; uy=Y.zy; }
      vec4 Z=textureGrad(uTex,vec3(u,27.),ux,uy); vec3 T=vec3(Z.r,Z.a,vS.w),c,hot=vec3(0.); float ao=vS.y*vS.y,wet; // relief, veins or cracks, blotches
      if(k>2.5){ wet=k>3.5?1.:.22; c=vC*(k>3.5?1.:.4+T.r); }
      else { float bone=smoothstep(-.0024,.0024,vS.x+(T.b-.45)*.007),cave=clamp(k-1.,0.,1.);
        vec3 skin=mix(vec3(.0125,.009,.0125),vec3(.052,.034,.037),T.b*T.b),worn=vec3(.115,.055,.05); if(vF.w>.5){ skin=vC*mix(.4,1.25,T.b*T.b); worn=vC*1.9; } skin=mix(skin,worn,.5*smoothstep(.82,1.,vS.y)*(.25+.75*T.b)); skin=mix(skin*(.35+1.2*T.r),vec3(.045,.003,.01),T.g*.75); skin*=vT.rgb; if(vJ.x+vJ.y+vJ.z>0.) skin=mix(skin,vJ.rgb*(.35+1.2*T.r),smoothstep(.52,.8,vS.w));
        vec3 bn=vC*(.42+.95*T.r); bn=mix(bn,vC*.09,T.g*.9); bn=mix(bn,vec3(.1,.036,.02),.75*(1.-ao)*(.5+.5*T.b))*vK.rgb; c=mix(skin,bn,bone)*(.16+.84*ao); c=mix(c,vC*(.35+1.1*T.r),cave); wet=mix(mix(.26,.07,bone)*(.4+T.r)*vJ.w,.85,cave); if(vK.w>0.) hot+=vF.rgb*vK.w*(1.-.8*bone)*(1.-cave)*(.9*smoothstep(.3,.85,T.g)+.05*(1.-ao))*(.7+.3*sin(uTime*1.7+vP.y*9.+vP.x*5.));
        if(cave>.01){ float z=.5+.5*sin(uTime*2.6); z*=z*z; hot+=vF.rgb*cave*cave*(.012+.085*(1.-ao))*(.5+T.r)*(.55+.45*z*z); }
        if(vF.w<.5){ vec3 e=vec3(abs(vP.x),vP.yz)-vec3(.05,.0175,-.066); float q=dot(e,e); if(q<.006){ c*=mix(.05,1.,smoothstep(.0004,.0019,dot(e*e,vec3(1.,1.,.32)))); hot+=vF.rgb*(.5*exp(-q*5200.)+.055*exp(-q*900.)); } } }
      vec3 to=uEye-vW; float away=dot(to,to); vec3 dx=dFdx(vW),dy=dFdy(vW); if(k<3.5&&away<14.){ vec3 r1=cross(dy,n),r2=cross(n,dx); vec2 sl=(pow(Z.gb,vec2(.4167))*1.055-.555)*120.; float hu=sl.x,hv=sl.y,hx=.0042*(hu*ux.x+hv*ux.y),hy=.0042*(hu*uy.x+hv*uy.y),det=dot(dx,r1); n=normalize(abs(det)*n-sign(det)*(hx*r1+hy*r2)); }
      float gore=vT.w; if(gore>.01){ float q=1.55*texture(uTex,vec3(vP.xy*1.3+vP.z*vec2(.9,.4),4.)).g+.5*texture(uTex,vec3(vP.zy*2.9+vP.x,4.)).g+.3; q=smoothstep(.95-gore,1.1-gore,clamp(q,0.,1.)); c=mix(c,vec3(.15,.003,.005)*(.4+.8*T.r),q*.92); wet=max(wet,q*.55); }
      vec3 l=vL*uGain+lamp(vW,n)*min(1.,.22+.5*length(vW-uLampP))
#ifdef OWN
        *.55
#endif
        ; float rim=1.-max(dot(n,v),0.); c=c*l+vec3(.05,.052,.066)*l*rim*rim*rim*ao;
      { vec3 t=uLampP-vW; float d=length(t); vec3 g=normalize(v+t/d); float s=max(dot(n,g),0.); s*=s; s*=s; s*=s; float s4=s*s; s4*=s4; s=s4*s*s+.14*s; c+=wet*s*(uLampC*.8/(1.+.32*d*d)+vL*uGain*.25); } gl_FragColor=finish(c+hot,vW); }
  #include <colorspace_fragment>
  }`,
});
/** The same materials for what is seen in a looking-glass. uEye is the reflected eye, so fog and shine come out right. */
const mirU = { ...U, uEye: { value: new THREE.Vector3() }, uMir: { value: new THREE.Vector4() }, uMirZ: { value: 0 } }, behind = (m) => { const c = new THREE.ShaderMaterial({ defines: { ...m.defines, MIRROR: 1 }, uniforms: mirU, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader }); c.forceSinglePass = true; return c; };
export const worldMirror = behind(worldMat), dynMirror = behind(dynMat), apeMirror = behind(apeMat), own = (m) => new THREE.ShaderMaterial({ defines: { ...m.defines, OWN: 1 }, uniforms: U, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader }), apeOwn = own(apeMat), hushMirror = behind(hushMat), hushOwn = own(hushMat);
/** Everybody, seen through anything: brightest round the edge, untouched by fog or dark. uShow 0..1 is how strongly. */
const through = (m, r, g, b) => new THREE.ShaderMaterial({ defines: { ...m.defines }, uniforms: U, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: m.vertexShader, fragmentShader: `uniform vec3 uEye; uniform float uShow; varying vec3 vL,vW,vN,vP,vQ,vC; varying vec4 vS; flat varying vec4 vT,vF; flat varying float vY;
  void main(){ float r=1.-abs(dot(normalize(vN),normalize(uEye-vW))); gl_FragColor=vec4((vY>1.5?vec3(1.,.2,.1)*.6:vec3(${r},${g},${b})*uShow)*(.16+.95*r*r),1.);
  #include <colorspace_fragment>
  }` });
export const apeThrough = through(apeMat, '.25', '.75', '1.'), hushThrough = through(hushMat, '1.', '.1', '.04');
/** The light in the Hush's eyes: two small flares that carry twice as far through fog as anything else, and shut now and then. */
export const eyeMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 iAt; attribute vec3 iWay,iHue; varying vec3 vHue; /* the length of iWay is how big the flare is */ uniform vec3 uEye; uniform float uFogD; varying vec2 vU; varying float vK; void main(){ vHue=iHue; vU=position.xy*2.; vec3 t=uEye-iAt.xyz; float d=length(t); vK=iAt.w*smoothstep(-.12,.4,dot(t/max(d,.001),normalize(iWay)))*exp(-pow(d*uFogD*.34,2.))*mix(1.,smoothstep(.8,6.,d)*.92+.08,step(length(iWay),.98)); /* small ones hold back up close, where the eye itself is there to see */ vec4 c=viewMatrix*vec4(iAt.xyz,1.); c.z+=.07; c.xy+=position.xy*(.2+.03*d)*length(iWay); gl_Position=projectionMatrix*c; }`,
  fragmentShader: `varying vec2 vU; varying float vK; varying vec3 vHue; void main(){ float r=length(vU); if(r>1.) discard; float a=1.-r,core=smoothstep(.72,1.,a); gl_FragColor=vec4((vHue*a*a*a*1.1+mix(vHue,vec3(1.,.95,.8),.5)*core)*vK,1.);
  #include <colorspace_fragment>
  }` });
/** Names across chests: one row each in an atlas, lit like everything else so they do not give anyone away in the dark. */
export const nameMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: `attribute float iRow; uniform vec3 uAmb; varying vec3 vL,vW,vN; varying vec2 vU; ${HEAD}${MIRV}
  void main(){ mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(m)*normal); vU=vec2(uv.x,1.-(iRow+1.-uv.y)/16.);
#ifdef MIRROR
    vM=vW; vW.z=2.*uMirZ-vW.z; vN.z=-vN.z;
#endif
    vL=uAmb*2.+dyn(vW,vN); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform sampler2D uName; varying vec3 vL,vW,vN; varying vec2 vU; ${FRAG}${MIRF}
  void main(){ glass(); vec4 t=texture(uName,vU); if(t.a<.5) discard; vec3 c=t.rgb*(vL*uGain+lamp(vW,normalize(vN))*min(1.,.3+.5*length(vW-uLampP)))*1.15; gl_FragColor=finish(c,vW);
  #include <colorspace_fragment>
  }` });
export const nameMirror = behind(nameMat);
/** One looking-glass on a wall facing -z. */
export class Mirror {
  constructor(scene) {
    this.g = new THREE.Group(); this.g.matrixAutoUpdate = false; this.g.visible = false; scene.add(this.g); this.level = null; this.on = false;
    this.pane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateY(Math.PI), new THREE.ShaderMaterial({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 vU; void main(){ vec2 e=min(vU,1.-vU); float edge=1.-smoothstep(0.,.09,min(e.x*1.7,e.y)),s=.5+.5*sin(vU.x*23.+3.*sin(vU.y*9.))*sin(vU.y*17.+2.*sin(vU.x*13.)); gl_FragColor=vec4(vec3(.05,.055,.06),.07+.3*edge*edge+.05*s*edge); }' })); this.pane.renderOrder = -5; this.pane.visible = false; scene.add(this.pane);
  }
  /** Call when a map has loaded. */
  attach(level, map) {
    for (const m of this.copies || []) this.g.remove(m); this.copies = []; this.spec = map.mirrors?.[0] || null; this.on = false; if (!this.spec) return; const { x, y, z, w, h } = this.spec;
    this.g.matrix.makeScale(1, 1, -1).setPosition(0, 0, 2 * z); this.g.matrixWorldNeedsUpdate = true; mirU.uMirZ.value = z; mirU.uMir.value.set(x, y + h / 2, w / 2, h / 2); this.pane.position.set(x, y + h / 2, z); this.pane.scale.set(w, h, 1);
    for (const m of level.group.children) { if (m.material !== worldMat) continue; const c = new THREE.Mesh(m.geometry, worldMirror); c.matrix.copy(m.matrix); c.matrixAutoUpdate = false; c.renderOrder = -10; c.userData = m.userData; this.g.add(c); this.copies.push(c); }
  }
  /** Only worth drawing from in front of the glass, looking roughly towards it. far 0: there is a wall in between. */
  update(eye, fwd, far) {
    const s = this.spec; let on = !!s && far > 0 && eye.z < s.z; if (on) { const dx = s.x - eye.x, dy = s.y + s.h / 2 - eye.y, dz = s.z - eye.z, l = Math.hypot(dx, dy, dz) || 1; on = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / l > (l < 5 ? -0.35 : 0.15); }
    this.on = this.g.visible = this.pane.visible = on; if (!on) return false; const e = mirU.uEye.value.set(eye.x, eye.y, 2 * s.z - eye.z); for (const m of this.copies) m.visible = m.userData.c.distanceTo(e) - m.userData.r < (m.userData.near ? 8 : far); return true;
  }
}
/** Wet flesh: tongues and sinews. along: metres from the root; around: 0..1; bumps: how rough. Lit like everything else, shining, and red where light would come through. */
export const fleshMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide, vertexShader: `attribute vec3 color; attribute vec3 rub; uniform vec3 uAmb; varying vec3 vC,vL,vW,vN,vR; ${HEAD}
  void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(normal); vC=color; vR=rub; vL=uAmb*(1.7+.6*vN.y)+dyn(vW,vN); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying vec3 vC,vL,vW,vN,vR; ${FRAG}
  void main(){ vec3 n=normalize(vN),v=normalize(uEye-vW); if(dot(n,v)<0.) n=-n; float a=vR.x*95.,b=vR.y*6.2832*9.,p=sin(a+1.7*sin(b*.5))*sin(b+1.3*sin(a*.31)),fold=sin(vR.x*17.+2.*sin(vR.y*12.57)); vec3 t=normalize(cross(n,vec3(.31,.9,.29))); n=normalize(n+t*p*.3*vR.z+cross(n,t)*cos(a*.8+b)*.22*vR.z);
    vec3 c=vC*(1.+.22*p*vR.z+.16*fold); c=mix(c,vec3(.32,.015,.03),.35*smoothstep(.55,.95,sin(vR.x*41.+3.*sin(vR.y*18.85+vR.x*9.))*.5+.5)*vR.z); float d=length(uLampP-vW),r=1.-max(dot(n,v),0.); vec3 l=vL*uGain+lamp(vW,n)*min(1.,.25+.5*length(vW-uLampP)); vec3 h=normalize(v+(uLampP-vW)/d); float s=max(dot(n,h),0.),s2=s*s,s8=s2*s2*s2*s2,s64=s8*s8*s8*s8*s8;
    c=c*l+vec3(.5,.05,.05)*l*r*r*.35+(1.4*s64+.3*s8)*(uLampC*.9/(1.+.3*d*d)+vL*uGain*.4)*vec3(1.,.93,.88); gl_FragColor=finish(c,vW);
  #include <colorspace_fragment>
  }`,
});
/** Colour and thickness of a map's water: black and deep unless the map says otherwise. */
const uWater = { value: new THREE.Vector4() };
const waterMat = new THREE.ShaderMaterial({ uniforms: { ...U, uWater }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `varying vec3 vW; uniform vec4 uWater; ${FRAG}
  void main(){ float r=sin(vW.x*2.1+uTime*.9)+sin(vW.z*2.7-uTime*.7)+sin((vW.x+vW.z)*1.3+uTime*.5); vec3 v=normalize(uEye-vW); float fr=pow(1.-abs(v.y),3.); vec3 c=mix(uWater.rgb,uWater.rgb*1.6+vec3(.044,.098,.152),fr+.05*r); c+=uLampC*.25*pow(max(0.,1.-length(uLampP-vW)*.2),2.)*(1.+.2*r); vec4 o=finish(c,vW); gl_FragColor=vec4(o.rgb,uWater.a+.2*fr);
  #include <colorspace_fragment>
  }` });

const files = {};
/** Let go of a file: should it be wanted again, the browser still has it. */
export const forget = (id) => { delete files[id]; };
export const prefetch = (id) => (files[id] ??= fetch(`/${id}.bin?v=${__BUILD__}`).then((r) => { if (!r.ok) throw new Error(`Could not load ${id}`); return r.arrayBuffer(); }).catch((e) => { delete files[id]; throw e; }));
export async function loadTextures(renderer) {
  const src = new Uint8Array(await prefetch('textures')), n = TEX * TEX * LAYERS, px = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { px[i * 4] = src[i * 3]; px[i * 4 + 1] = src[i * 3 + 1]; px[i * 4 + 2] = src[i * 3 + 2]; px[i * 4 + 3] = 255; } for (let i = 0, a = TEX * TEX * (LAYERS - 1), v = TEX * TEX * LAYERS * 3; i < TEX * TEX; i++) px[(a + i) * 4 + 3] = src[v + i * 3]; // the Hush's veins travel in a layer of their own
  const t = new THREE.DataArrayTexture(px, TEX, TEX, LAYERS); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; U.uTex.value = t; renderer.initTexture(t);
}

export class LevelView {
  constructor(scene) { this.scene = scene; this.group = null; this.far = 40; this.id = null; this.t = 0; this.fl = [1, 1, 1]; this.power = 1; this.mist = null; this.range = 40; }
  async show(id) { this.build(id, await prefetch(id)); }
  /** Hand a finished level over to another view, as it is. */
  give(to) { to.clear(); if (!this.group) return; to.group = this.group; to.id = this.id; to.meta = this.meta; to.power = 1; to.mist = null; this.scene.remove(this.group); to.scene.add(to.group); this.group = null; this.id = null; }
  build(id, buf) {
    this.clear(); this.id = id; const map = getMap(id), dv = new DataView(buf), hl = dv.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); let o = 4 + hl; const nv = h.nv, take = (T, n) => { const a = new T(buf, o, n); o += a.byteLength; return a; };
    const pos = take(Int16Array, nv * 4), uv = take(Int16Array, nv * 2), nrm = take(Int8Array, nv * 4), lit = take(Uint8Array, nv * 4), fl = take(Uint8Array, nv * 4), index = take(Uint32Array, h.ni), g = (this.group = new THREE.Group());
    for (const c of h.chunks) {
      const G = new THREE.BufferGeometry(), sl = (a, k) => a.slice(c.v * k, (c.v + c.vn) * k); G.setAttribute('position', new THREE.BufferAttribute(sl(pos, 4), 4)); G.setAttribute('uv2x', new THREE.BufferAttribute(sl(uv, 2), 2)); G.setAttribute('nrm', new THREE.BufferAttribute(sl(nrm, 4), 4, true)); G.setAttribute('lit', new THREE.BufferAttribute(sl(lit, 4), 4, true)); G.setAttribute('fl', new THREE.BufferAttribute(sl(fl, 4), 4, true));
      G.setIndex(new THREE.BufferAttribute(c.vn < 65536 ? new Uint16Array(index.subarray(c.i, c.i + c.in)) : index.slice(c.i, c.i + c.in), 1));
      const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = c.v; i < c.v + c.vn; i++) for (let k = 0; k < 3; k++) { const v = pos[i * 4 + k]; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; }
      G.boundingBox = new THREE.Box3(new THREE.Vector3(...a), new THREE.Vector3(...b)); G.boundingSphere = G.boundingBox.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(G, worldMat); m.scale.setScalar(1 / 256); m.updateMatrix(); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.userData.c = G.boundingSphere.center.clone().multiplyScalar(1 / 256); m.userData.r = G.boundingSphere.radius / 256; m.userData.near = !!c.near; g.add(m);
    }
    for (const w of map.water) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w[2] - w[0], w[3] - w[1]).rotateX(-Math.PI / 2), waterMat); m.position.set((w[0] + w[2]) / 2, w[4], (w[1] + w[3]) / 2); m.userData = { c: m.position.clone(), r: 30 }; g.add(m); }
    this.meta = map.meta; this.scene.add(g); U.uFog.value.setRGB(...map.meta.fog); U.uAmb.value.setRGB(...map.meta.ambient); this.scene.background = U.uFog.value; uWater.value.set(...(map.meta.water || [0.004, 0.014, 0.03, 0.72]));
  }
  clear() { if (!this.group) return; this.scene.remove(this.group); this.group.traverse((m) => m.geometry && m.geometry.dispose()); this.group = null; }
  /** Fog, distance culling and flicker. q = quality 0..1, flash = 0 off, 1 soft, 2 full. */
  update(dt, eye, q, flash) {
    if (!this.group) return; const N = this.night || 0, am = this.meta.ambient; U.uNight.value = 1.15 * N; U.uAmb.value.setRGB(am[0] + 0.42 * N, am[1] + 0.5 * N, am[2] + 0.42 * N); this.t += dt; const M = this.mist, far = M ? M.far : (this.meta.far || 40) * (0.65 + 0.35 * q); this.range = far; U.uFogD.value = 1.75 / far; U.uMist.value = M ? 0.12 + 0.05 * (M.thick || 0) : 0; // thick fog is part of the game: the same for everyone, however fast their headset
    U.uFog.value.setRGB(...(M ? M.fog : this.meta.fog)); if (M) U.uFog.value.multiplyScalar(0.05 + 0.95 * this.power); U.uTime.value = this.t;
    for (const m of this.group.children) m.visible = m.userData.c.distanceTo(eye) - m.userData.r < (m.userData.near ? 7 + 6 * q : M ? far * 1.25 : far); // clutter is only drawn close by
    for (let g = 0; g < 3; g++) {
      const t = this.t * (1 + g * 0.13) + g * 37; let v = 1;
      if (flash === 1) v = 0.72 + 0.2 * Math.sin(t * 0.8) + 0.08 * Math.sin(t * 1.7);            // slow swell, never a flash
      else if (flash === 2) { const c = Math.floor(t * 0.45), r = frac(Math.sin(c * 91.7 + g * 13) * 4375.5); if (r > 0.45) { const k = Math.floor(t * 9), s = frac(Math.sin(k * 12.98 + g * 7) * 43758.5); v = s > 0.55 ? 1 : 0.12 + s * 0.4; } }
      this.fl[g] += (v - this.fl[g]) * Math.min(1, dt * (flash === 2 ? 40 : 6));
    }
    U.uFlick.value.set(...this.fl); U.uPower.value = this.power;
  }
}
const frac = (x) => x - Math.floor(x);
