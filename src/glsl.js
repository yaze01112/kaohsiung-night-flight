import * as THREE from 'three';
import { tex } from './assets.js';
import { MOUTH_Z, BRIDGE_Z, RIVER_HALF, LAMP_H } from './path.js';

export const shared = {
  uTime: { value: 0 },
  uPointScale: { value: 800 },
  uQ: { value: 2 }, // 畫質：0 低、1 中、2 高
};
export const LAMP_OFF = RIVER_HALF + 1.6, LAMP_Y = LAMP_H; // 河岸路燈的燈頭位置，著色器與模型共用

const f = (x) => x.toFixed(3);

// 天空、霧、環境光共用同一組顏色，遠景才會自然融進城市光霧
export const ATMOS = /* glsl */ `
  uniform float uTime; uniform sampler2D tSky;
  float hash1(float n){ return fract(sin(n*12.9898)*43758.5453); }
  float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float hash3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float cityDir(vec3 d){ return smoothstep(-.45,1.,dot(normalize(d.xz+vec2(1e-5)),normalize(vec2(.05,1.)))); }
  vec3 hazeColor(vec3 d){ return mix(vec3(.020,.030,.066), vec3(.112,.062,.058), cityDir(d)); }
  float fogAmount(vec3 wp){
    float d=distance(wp,cameraPosition);
    return (1.-exp(-pow(d*.00078,1.45)))*mix(1.,.5,smoothstep(20.,320.,wp.y));
  }
  vec3 applyFog(vec3 c, vec3 wp){ return mix(c, hazeColor(normalize(wp-cameraPosition)), fogAmount(wp)); }
  // HDRI 夜空（月光透過雲層）＋雲底被城市燈光照亮的暖色
  vec3 skyColor(vec3 d, float lod){
    float h=max(d.y,0.);
    vec2 uv=vec2(atan(d.z,d.x)/6.28318+.105+uTime*.00012, 1.-asin(clamp(h,0.,1.))/1.5708);
    vec3 s=textureLod(tSky,uv,lod).rgb; s=s*s*4.;
    float l=dot(s,vec3(.3,.5,.2));
    vec3 c=s*vec3(.052,.078,.145)*(.10+1.5*l*l+.35*l);
    float cloud=smoothstep(.24,.62,l);
    c+=hazeColor(d)*cloud*(.16+.75*exp(-h*3.2));
    return mix(c,hazeColor(d)*1.05,exp(-h*7.5));
  }
  vec3 envColor(vec3 r, float rough){
    vec3 g=mix(vec3(.030,.018,.012),vec3(.012,.012,.020),smoothstep(5.,60.,cameraPosition.y));
    return mix(g,skyColor(vec3(r.x,abs(r.y),r.z),rough*7.),smoothstep(-.12,.10,r.y));
  }
`;

// 河岸與港邊路燈：位置寫成公式，任何材質都能算出最近幾盞燈的照明與高光
export const LIGHT = /* glsl */ `
  float riverX(float z){ float t=clamp((z+610.)/140.,0.,1.); return 26.*sin(z/118.)*t*t*(3.-2.*t); }
  const float LAMPH=${f(LAMP_Y)};
  const vec3 LAMPC=vec3(1.,.50,.185);
  float lampOn(float z){ return step(z,78.)*step(${f(MOUTH_Z + 5)},z)*step(9.,abs(z-(${f(BRIDGE_Z)}))); }
  void oneLight(vec3 L, vec3 n, vec3 v, float rough, float I, inout vec3 dif, inout vec3 spec){
    float d2=dot(L,L), w=max(0.,1.-d2/900.); vec3 l=L*inversesqrt(d2); float a=I*w*w/(d2*.82+3.);
    float nl=dot(n,l); dif+=LAMPC*a*max(nl*.92+.08,0.);
    float sh=mix(420.,5.,sqrt(rough)); spec+=LAMPC*a*step(0.,nl)*pow(max(dot(n,normalize(l+v)),0.),sh)*(sh+8.)*.04;
  }
  void streetLight(vec3 p, vec3 n, vec3 v, float rough, inout vec3 dif, inout vec3 spec){
    if(p.z>-625.&&p.z<100.){
      float side=p.x>riverX(p.z)?1.:-1., k=floor((77.-p.z)/14.+.5);
      for(int i=-1;i<=1;i++){ float z=77.-14.*(k+float(i)); oneLight(vec3(riverX(z)+side*${f(LAMP_OFF)},${f(LAMP_Y)},z)-p,n,v,rough,26.*lampOn(z),dif,spec); }
    }
    if(p.z<-575.&&p.z>-640.){
      float side=p.x>0.?1.:-1., k=floor((abs(p.x)-36.)/18.+.5);
      for(int i=0;i<=1;i++){ float x=36.+18.*(k+float(i)*(abs(p.x)-36.>k*18.?1.:-1.)); oneLight(vec3(side*x,${f(LAMP_Y)},${f(MOUTH_Z + 3)})-p,n,v,rough,26.*step(35.,x)*step(x,620.),dif,spec); }
    }
    if(p.z<-612.&&p.z>-815.&&p.x<0.&&p.x>-90.){ float k=floor((p.z+786.)/13.+.5); for(int i=-1;i<=1;i++){ float q=k+float(i); oneLight(vec3(-46.4,LAMPH,-786.+13.*q)-p,n,v,rough,26.*step(-.5,q)*step(q,13.5),dif,spec); } }
  }
  // 上面 streetLight 的最後一段：音樂中心廣場臨水側的燈列
  vec3 ambientLight(vec3 p, vec3 n){
    vec3 a=mix(vec3(.030,.021,.020),vec3(.030,.046,.100),n.y*.5+.5);
    return a*1.35+vec3(.170,.086,.036)*exp(-max(p.y-1.7,0.)/13.)*(.75-.25*n.y);
  }
  // 沒有切線的模型：由螢幕微分求切線空間
  vec3 bumpNormal(vec3 n, vec3 p, vec2 uv, vec3 m){
    vec3 dp1=dFdx(p), dp2=dFdy(p); vec2 du1=dFdx(uv), du2=dFdy(uv);
    vec3 a=cross(dp2,n), b=cross(n,dp1); vec3 T=a*du1.x+b*du2.x, B=a*du1.y+b*du2.y;
    float s=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); return normalize(T*s*m.x+B*s*m.y+n*m.z);
  }
`;

export const uni = (extra) => ({ uTime: shared.uTime, tSky: tex.sky, uQ: shared.uQ, ...extra });

// 一般小物件（頂點色）：欄杆、窗框、鐵窗、招牌架……
export const propMaterial = (on = { value: 1 }, { lights, tex: textured, lightColor = [1, 0.54, 0.21] } = {}) => new THREE.ShaderMaterial({
  uniforms: uni({ uOn: on, tK: textured === 'pave' ? tex.pave_c : tex.conc_c, tKn: textured === 'pave' ? tex.pave_n : tex.conc_n, uL: { value: (lights || []).map((l) => new THREE.Vector4(l[0], l[1], l[2], l[3])) }, uLC: { value: (lights || []).map((l) => new THREE.Vector3(...(l.length > 4 ? l.slice(4) : lightColor))) } }),
  defines: { ...(lights && { NL: lights.length }), ...(textured && { TEXTURED: 1 }) },
  vertexShader: /* glsl */ `
    attribute vec3 aColor; attribute vec3 aGlow; attribute float aFx;
    varying vec3 vC,vG,vN,vW; varying float vFx;
    void main(){
      mat4 m=modelMatrix;
      #ifdef USE_INSTANCING
        m=m*instanceMatrix;
      #endif
      vec4 w=m*vec4(position,1.);
      vW=w.xyz; vN=normalize(mat3(m)*normal); vC=aColor; vG=aGlow; vFx=aFx;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: ATMOS + LIGHT + /* glsl */ `
    uniform float uOn; varying vec3 vC,vG,vN,vW; varying float vFx;
    #ifdef NL
      uniform vec4 uL[NL]; uniform vec3 uLC[NL];
    #endif
    #ifdef TEXTURED
      uniform sampler2D tK,tKn;
    #endif
    void main(){
      vec3 n=normalize(vN), v=normalize(cameraPosition-vW), alb=vC; float rough=.42;
      #ifdef TEXTURED // 三軸投影的混凝土，加上模板接縫與雨漬
        vec3 an=abs(n); vec2 q=(an.y>.6?vW.xz:an.x>an.z?vW.zy:vW.xy)/3.4; vec3 k=texture2D(tK,q).rgb, kn=texture2D(tKn,q).rgb;
        alb*=k*2.1*(.62+.6*texture2D(tK,q*vec2(.45,.06)+.3).g/.45); alb*=1.-.35*smoothstep(.485,.497,abs(fract(q.y*1.4)-.5));
        n=normalize(n+(an.y>.6?vec3(kn.r-.5,0.,kn.g-.5):an.x>an.z?vec3(0.,kn.g-.5,kn.r-.5):vec3(kn.r-.5,kn.g-.5,0.))*1.3); rough=.7;
      #endif
      vec3 dif=ambientLight(vW,n), spec=vec3(0.);
      streetLight(vW,n,v,rough,dif,spec);
      #ifdef NL
        for(int i=0;i<NL;i++){ vec3 L=uL[i].xyz-vW; float d2=dot(L,L); vec3 l=L*inversesqrt(d2); float a=uL[i].w/(d2+6.); dif+=uLC[i]*a*max(dot(n,l)*.8+.2,0.); spec+=uLC[i]*a*pow(max(dot(n,normalize(l+v)),0.),mix(60.,12.,rough))*.6; }
      #endif
      dif+=vec3(.05,.03,.09)*max(dot(n,normalize(vec3(-.4,.2,-.8))),0.);
      float fr=.04+.5*pow(1.-max(dot(n,v),0.),5.);
      vec3 g=vG*smoothstep(0.,14.,uOn*430.-vW.y);
      if(vFx>1.5) g*=step(.45,fract(uTime*.55+vFx*7.));                       // 航空警示燈
      else if(vFx>.5){                                                        // 流動 LED
        float p=(vW.x+vW.y)*.045-uTime*.9;
        g*=.55+.75*pow(.5+.5*sin(p*3.),2.);
        g*=mix(vec3(.45,.6,1.6),vec3(1.5,.55,1.1),.5+.5*sin(p));
      }
      gl_FragColor=vec4(applyFog(alb*dif+spec*.25+envColor(reflect(-v,n),.5)*fr+g,vW),1.);
    }`,
});

// 有 PBR 貼圖的模型（冷氣機、路燈、街椅、樹……）
export const pbrMaterial = ({ map, normalMap, armMap }, { leaf = false, tint = [1, 1, 1] } = {}) => new THREE.ShaderMaterial({
  uniforms: uni({ tC: { value: map }, tN: { value: normalMap || null }, tR: { value: armMap || null }, uTint: { value: new THREE.Vector3(...tint) } }),
  side: leaf ? THREE.DoubleSide : THREE.FrontSide, alphaToCoverage: leaf,
  defines: { ...(leaf && { LEAF: 1 }), ...(normalMap && { BUMP: 1 }) },
  vertexShader: ATMOS + /* glsl */ `
    varying vec2 vUv; varying vec3 vN,vW; varying float vI;
    void main(){
      mat4 m=modelMatrix;
      #ifdef USE_INSTANCING
        m=m*instanceMatrix;
      #endif
      vec4 w=m*vec4(position,1.); vI=hash2(m[3].xz);
      #ifdef LEAF
        float sw=max(w.y-3.,0.)*.012; w.x+=sin(uTime*1.3+w.x*.7+w.y)*sw; w.z+=sin(uTime*1.7+w.z*.9+w.y*1.3)*sw;
      #endif
      vUv=uv; vW=w.xyz; vN=normalize(mat3(m)*normal); gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: ATMOS + LIGHT + /* glsl */ `
    uniform sampler2D tC,tN,tR; uniform vec3 uTint; varying vec2 vUv; varying vec3 vN,vW; varying float vI;
    void main(){
      vec4 t=texture2D(tC,vUv); vec3 alb=t.rgb*uTint, n=normalize(vN), v=normalize(cameraPosition-vW), dif, spec=vec3(0.);
      float rough=.6, metal=0., ao=1.;
      #ifdef BUMP
        vec3 arm=texture2D(tR,vUv).rgb; ao=arm.r; rough=arm.g; metal=arm.b;
        n=bumpNormal(n,vW,vUv,texture2D(tN,vUv).xyz*2.-1.);
      #endif
      #ifdef LEAF
        float a=clamp((t.a-.42)/max(fwidth(t.a),.08)+.5,0.,1.); if(a<.06) discard;
        alb*=mix(vec3(.8,.95,.7),vec3(1.25,1.05,.75),vI);
        dif=ambientLight(vW,n); vec3 back=vec3(0.); streetLight(vW,n,v,.55,dif,spec); streetLight(vW,-n,v,1.,back,back);
        dif+=back*vec3(.75,.9,.35)*.65; // 路燈從葉背透過來
        dif*=1.5;
      #else
        float a=1.; dif=ambientLight(vW,n); streetLight(vW,n,v,rough,dif,spec);
      #endif
      float fr=mix(.04,.6,metal)+.45*(1.-rough)*pow(1.-max(dot(n,v),0.),5.);
      vec3 c=alb*dif*ao*(1.-metal*.7)+spec*mix(vec3(.18),alb,metal)*(1.-rough*.6)+envColor(reflect(-v,n),rough)*fr*mix(vec3(1.),alb,metal)*ao;
      gl_FragColor=vec4(applyFog(c,vW),a);
    }`,
});

// 光點：路燈光暈、車流、警示燈
export const pointMaterial = (gain = { value: 1 }) => new THREE.ShaderMaterial({
  uniforms: uni({ uPointScale: shared.uPointScale, uGain: gain }),
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: ATMOS + /* glsl */ `
    uniform float uPointScale,uGain;
    attribute vec3 aColor; attribute float aSize; attribute vec4 aMove; // xyz 位移, w 速度
    varying vec3 vC;
    void main(){
      vec3 p=position; float fade=1.;
      if(aMove.w>0.){ float k=fract(uTime*aMove.w+hash1(p.x+p.z*3.1+aMove.w*999.)); p+=aMove.xyz*k; fade=smoothstep(0.,.05,k)*smoothstep(1.,.95,k); }
      if(aMove.w<0.) fade=smoothstep(.35,.6,.5+.5*sin(uTime*-aMove.w+p.x));
      vec4 w=modelMatrix*vec4(p,1.), mv=viewMatrix*w;
      gl_Position=projectionMatrix*mv;
      float s=aSize*uPointScale/max(-mv.z,.1);
      float c=clamp(s,1.6,260.);
      gl_PointSize=c;
      vC=aColor*uGain*fade*(1.-fogAmount(w.xyz)*.8)*min(1.,s/c)*smoothstep(1.,7.,-mv.z);
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vC;
    void main(){
      float r=length(gl_PointCoord-.5)*2.;
      float a=pow(max(1.-r,0.),2.6)*.5+exp(-r*r*70.)*1.4;
      gl_FragColor=vec4(vC*a,1.);
    }`,
});

export function makeSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({
    uniforms: uni(), side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: ATMOS + `varying vec3 vD; void main(){ gl_FragColor=vec4(skyColor(normalize(vD),0.),1.); }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}
