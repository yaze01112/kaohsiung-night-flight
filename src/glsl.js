import * as THREE from 'three';

export const shared = {
  uTime: { value: 0 },
  uPointScale: { value: 800 },
};

// 天空與霧共用同一個地平線顏色，遠景才會自然融進城市光霧
export const ATMOS = /* glsl */ `
  uniform float uTime;
  float hash1(float n){ return fract(sin(n*12.9898)*43758.5453); }
  float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float hash3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  vec3 hazeColor(vec3 d){
    vec2 h=normalize(d.xz+vec2(1e-5));
    float city=smoothstep(-.35,1.,dot(h,normalize(vec2(.05,1.))));
    return mix(vec3(.024,.030,.084), vec3(.098,.050,.082), city);
  }
  float fogAmount(vec3 wp){
    float d=distance(wp,cameraPosition);
    return (1.-exp(-pow(d*.00072,1.5)))*mix(1.,.55,smoothstep(20.,320.,wp.y));
  }
  vec3 applyFog(vec3 c, vec3 wp){
    return mix(c, hazeColor(normalize(wp-cameraPosition)), fogAmount(wp));
  }
`;

const uni = (extra) => ({ uTime: shared.uTime, ...extra });

const PROP_VERT = /* glsl */ `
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
  }`;

// 一般低多邊形物件：冷色天光 + 近地面的暖色補光 + 自發光
export const propMaterial = (on = { value: 1 }) => new THREE.ShaderMaterial({
  uniforms: uni({ uOn: on }),
  vertexShader: PROP_VERT,
  fragmentShader: ATMOS + /* glsl */ `
    uniform float uOn; varying vec3 vC,vG,vN,vW; varying float vFx;
    void main(){
      vec3 n=normalize(vN);
      vec3 l=vec3(.05,.07,.17)*(.55+.45*n.y);
      l+=vec3(.50,.25,.09)*exp(-max(vW.y-1.,0.)/7.)*(.55-.35*n.y);
      l+=vec3(.05,.03,.09)*max(dot(n,normalize(vec3(-.4,.2,-.8))),0.);
      vec3 g=vG*smoothstep(0.,14.,uOn*430.-vW.y);
      if(vFx>1.5) g*=step(.45,fract(uTime*.55+vFx*7.));                       // 航空警示燈
      else if(vFx>.5){                                                        // 流動 LED
        float p=(vW.x+vW.y)*.045-uTime*.9;
        g*=.55+.75*pow(.5+.5*sin(p*3.),2.);
        g*=mix(vec3(.45,.6,1.6),vec3(1.5,.55,1.1),.5+.5*sin(p));
      }
      gl_FragColor=vec4(applyFog(vC*l+g,vW),1.);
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
    fragmentShader: ATMOS + /* glsl */ `
      varying vec3 vD;
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec3 d=normalize(vD); float h=max(d.y,0.);
        vec3 c=mix(vec3(.028,.022,.085),vec3(.0045,.008,.030),smoothstep(.05,.65,h));
        c=mix(c,hazeColor(d),exp(-h*6.5));
        c+=vec3(.085,.036,.012)*exp(-h*17.)*smoothstep(-.3,1.,normalize(d.xz+1e-5).y);
        // 薄雲，底部被城市染成紫橘色
        vec2 q=d.xz/(h+.12)*1.3+uTime*.006;
        float cl=vn(q)*.55+vn(q*2.3+4.)*.3+vn(q*5.1)*.15;
        c+=hazeColor(d)*smoothstep(.48,.85,cl)*smoothstep(.02,.18,h)*.55*(1.-h*.7);
        // 星星
        vec2 sp=vec2(atan(d.z,d.x)*90.,d.y*150.); vec2 id=floor(sp);
        float s=step(.988,hash2(id))*smoothstep(.32,.0,length(fract(sp)-.5));
        c+=vec3(.65,.75,1.)*s*smoothstep(.16,.5,h)*(.35+.35*sin(uTime*2.+hash2(id+7.)*40.))*(1.-smoothstep(.45,.7,cl));
        gl_FragColor=vec4(c,1.);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}
