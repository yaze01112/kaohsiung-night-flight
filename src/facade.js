// 建築外牆：真實磁磚／混凝土貼圖 + 窗內實景照片（室內視差），一個 InstancedMesh 畫完全城
import * as THREE from 'three';
import { ATMOS, LIGHT, uni } from './glsl.js';
import { tex } from './assets.js';

export const buildingMaterial = (on = { value: 1 }) => new THREE.ShaderMaterial({
  uniforms: uni({ uOn: on, tA: tex.tileA_c, tAn: tex.tileA_n, tB: tex.tileB_c, tBn: tex.tileB_n, tK: tex.conc_c, tKn: tex.conc_n, tOffice: tex.office_e, tHome: tex.home_e, tHomeC: tex.home_c, tShut: tex.shut_c }),
  vertexShader: /* glsl */ `
    attribute vec3 iSize; attribute vec4 iStyle; attribute vec4 iTrim;
    varying vec3 vP,vW,vRd; flat varying vec3 vN,vNl,vSize,vTan; flat varying vec4 vStyle,vTrim;
    void main(){
      vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
      vP=position*iSize; vSize=iSize; vStyle=iStyle; vTrim=iTrim; vNl=normal; vW=w.xyz;
      vN=normalize(mat3(instanceMatrix)*(normal/(iSize*iSize)));
      vTan=normalize(abs(normal.x)>.5?instanceMatrix[2].xyz:instanceMatrix[0].xyz);
      vec3 d=w.xyz-cameraPosition;
      vRd=vec3(dot(d,instanceMatrix[0].xyz)/iSize.x,d.y,dot(d,instanceMatrix[2].xyz)/iSize.z);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: ATMOS + LIGHT + /* glsl */ `
    uniform float uOn,uQ; uniform sampler2D tA,tAn,tB,tBn,tK,tKn,tOffice,tHome,tHomeC,tShut;
    varying vec3 vP,vW,vRd; flat varying vec3 vN,vNl,vSize,vTan; flat varying vec4 vStyle,vTrim; // style: seed, 亮燈率, 色溫, 類型
    float box(vec2 p,vec2 lo,vec2 hi,vec2 fw){ vec2 a=smoothstep(lo-fw,lo+fw,p)*(1.-smoothstep(hi-fw,hi+fw,p)); return a.x*a.y; }
    void main(){
      float seed=vStyle.x, type=vStyle.w; vec3 n=normalize(vN), v=normalize(cameraPosition-vW), rdw=-v;
      float on=smoothstep(0.,14.,uOn*430.-vW.y), dist=distance(vW,cameraPosition);
      vec3 c;
      if(vNl.y>.5){
        vec2 e=vSize.xz*.5-abs(vP.xz); vec2 q=vP.xz/5.; vec3 alb=texture2D(tK,q).rgb*.55;
        c=alb*(ambientLight(vW,n)+vec3(.02,.03,.06))*(1.+.8*step(min(e.x,e.y),.35));
      } else {
        float side=abs(vNl.x)>.5?1.:0.;
        float u=side>.5?vP.z:vP.x, wid=side>.5?vSize.z:vSize.x, y=vP.y;
        float cols=max(1.,floor(wid/(type<1.?3.1:type<2.?1.9:3.93))), cw=wid/cols, fh=type<2.?3.4:3.93;
        vec2 g=vec2((u/wid+.5)*cols,y/fh), id=floor(g), f=g-id, fw=max(fwidth(vec2(u/cw,y/fh)),vec2(1e-4));
        float faceId=side*2.+step(0.,vNl.x+vNl.z), s13=floor(seed*13.);
        vec3 key=vec3(id.x+faceId*41.,id.y,s13);
        float h=hash3(key), h2=hash3(key+17.7), h3=hash3(key+41.1), h4=hash3(key+73.3);
        float far=smoothstep(.4,1.2,max(fw.x,fw.y));
        // ---- 外牆材質 ----
        float pick=hash1(seed+3.7); vec2 q=vec2(u,y)/(pick<.30?2.6:pick<.62?2.9:6.)+seed; vec2 qx=dFdx(q),qy=dFdy(q);
        vec3 alb,nm; vec3 tint=mix(vec3(1.),vec3(.72+.5*hash1(seed+9.),.72+.42*hash1(seed+5.),.70+.42*hash1(seed+1.)),.75);
        if(pick<.30){ alb=textureGrad(tA,q,qx,qy).rgb; nm=textureGrad(tAn,q,qx,qy).rgb; }
        else if(pick<.62){ alb=textureGrad(tB,q,qx,qy).rgb*1.35; nm=textureGrad(tBn,q,qx,qy).rgb; }
        else { alb=textureGrad(tK,q,qx,qy).rgb*.95; nm=textureGrad(tKn,q,qx,qy).rgb; }
        float lum=dot(alb,vec3(.3,.5,.2)); alb=mix(alb,vec3(lum)*vec3(1.5,1.44,1.32),step(.40,hash1(seed+6.3))*.8)*tint*mix(.8,1.75,hash1(seed+8.1)); // 白、灰、米色到磚紅
        // 雨水從窗台、女兒牆往下流的汙漬
        float stain=texture2D(tK,vec2(u*.11+seed,y*.012)).g; alb*=.50+.85*smoothstep(.12,.45,stain);
        alb*=1.-.35*smoothstep(3.,0.,vSize.y-y)*hash2(vec2(floor(u*2.3),s13));
        vec3 light=vec3(0.), glassN=n; float win=0., gloss=0.; vec3 photo=vec3(0.);
        if(type<1.){ // ---- 住宅：每扇窗後面是一間真實照片構成的房間 ----
          win=box(f,vec2(.22,.30),vec2(.78,.80),fw);
          float prob=vStyle.y, lit=step(h,prob);
          if(h2>.985) lit*=step(.38,hash1(floor(uTime*(1.5+h3*5.))+h*91.));               // 少數窗戶閃爍（電視）
          vec3 warm=mix(vec3(1.,.50,.18),vec3(1.,.74,.42),h3), cool=mix(vec3(.82,.92,1.),vec3(.55,.74,1.),h3), col=mix(warm,cool,step(vStyle.z,h4));
          float power=.16+1.15*pow(h3,2.4), room=.8; vec3 rc=vec3(room);
          float near=(1.-smoothstep(.03,.12,max(fw.x,fw.y)))*step(.5,uQ);
          if(near>0.&&lit>.5&&win>0.){
            vec3 rd=normalize(vRd); float rn=max(-dot(rd,vNl),.02), ru=side>.5?rd.z:rd.x, rv=rd.y;
            vec2 o=vec2(f.x*cw,f.y*fh); float D=2.6+h2*2.2;
            float tu=((ru>0.?cw:0.)-o.x)/(abs(ru)<1e-3?1e-3:ru), tv=((rv>0.?fh:0.)-o.y)/(abs(rv)<1e-3?1e-3:rv), tb=D/rn;
            float t=min(tb,min(tu,tv)); vec3 p=vec3(o+vec2(ru,rv)*t,rn*t);
            vec3 wallc=mix(vec3(1.),vec3(.92,.80,.62),h4); float ph=0.;
            if(t==tb||t==tu){ // 牆面貼上室內照片
              vec2 cell=floor(vec2(h*24.,h2*12.)); float a=t==tb?p.x/cw:p.z/D; a=clamp(a,.02,.98);
              vec2 iq=(cell+vec2(mix(.13,.46,mod(cell.x,2.)<1.?a:1.-a)*1.,0.))/vec2(24.,12.); iq.x=(floor(cell.x*.5)+(mod(cell.x,2.)<1.?mix(.135,.465,a):mix(.535,.865,a)))/12.;
              iq.y=(cell.y+mix(.455,.045,clamp(p.y/fh*1.15-.08,0.,1.)))/12.;
              vec3 im=textureLod(tHome,iq,0.).rgb; float lm=dot(im,vec3(.333)); ph=smoothstep(.02,.10,lm);
              rc=mix(wallc*(t==tb?.75:.55),im*1.6+wallc*.08,ph*.85);
            } else rc=wallc*(rv>0.?1.05:.30);
            vec2 lp=vec2(cw*(.3+.4*h3),D*.5); rc*=.40+1.15*exp(-dot(p.xz-lp,p.xz-lp)*.40);
            if(rv>0.&&t==tv) rc+=vec3(2.4)*exp(-dot(p.xz-lp,p.xz-lp)*11.);
            rc=mix(vec3(room),rc,near);
          }
          // 窗簾有皺褶、會透光
          float cur=h2<.34?1.:h2<.70?step(f.x,.36+.2*h)+step(.66+.1*h4,f.x):0.; cur=min(cur,1.);
          float fold=.62+.30*sin(f.x*cw*34.+sin(f.y*4.+h*9.)*1.2)*(1.-far)*near;
          rc=mix(rc,mix(vec3(.9,.78,.6),vec3(.75,.85,.8),h4)*fold*.62,cur*.92);
          light=col*rc*lit*power*win; light=mix(light,mix(warm,cool,.25)*prob*.12,far);
          gloss=win*(1.-lit*.6);
        } else if(type<2.){ // ---- 玻璃帷幕辦公樓：整面實拍夜間辦公室 ----
          win=box(f,vec2(.02,.05),vec2(.98,.97),fw);
          vec2 oq=vec2(u/54.4+hash1(seed)*7.,-y/54.4)+faceId*.37;
          photo=texture2D(tOffice,oq).rgb; photo*=mix(vec3(.75,.92,1.1),vec3(1.25,.95,.68),step(.55,hash1(seed+2.)));
          light=photo*1.25*(.35+1.2*vStyle.y)*mix(1.,.6+.8*hash2(vec2(id.y,s13)),1.-far);
          alb=vec3(.045,.052,.062); nm=vec3(.5,.5,.35); gloss=win;
          glassN=normalize(n+vTan*(h-.5)*.012+vec3(0.,(h2-.5)*.012,0.)); // 每片玻璃角度略有不同，反射才會錯開
        } else { // ---- 混凝土格柵大樓 ----
          vec2 oq=vec2(u/47.2+floor(hash1(seed)*12.)/12.+faceId/12.*5.,-y/47.2+floor(hash1(seed+4.)*12.)/12.);
          photo=texture2D(tHome,oq).rgb; vec3 hc=texture2D(tHomeC,oq).rgb;
          float off=step(h3,.30+vStyle.y); light=photo*1.7*mix(off,.6,far); alb=hc*tint*.9*(1.-smoothstep(.03,.25,dot(photo,vec3(.333)))); win=0.; gloss=.12;
        }
        // 牆面打光：環境光 + 路燈
        vec3 T=vTan, nb=normalize(n+(T*(nm.r*2.-1.)+vec3(0.,nm.g*2.-1.,0.))*(1.-far)*.9), dif=ambientLight(vW,nb)*1.5, spec=vec3(0.);
        float rough=clamp(nm.b,.25,1.); if(dist<260.) streetLight(vW,nb,v,rough,dif,spec);
        dif+=vec3(1.,.42,.55)*.018*hash1(floor(vW.z/17.)+3.)*exp(-max(vW.y-6.,0.)/8.);
        vec3 wall=alb*dif+spec*.10;
        // 窗框凹陷的陰影
        float recess=box(f,vec2(.19,.27),vec2(.81,.83),fw+.012); if(type<1.) wall*=1.-.45*recess*(1.-far);
        vec3 glass=envColor(reflect(rdw,glassN),.12)*(.05+.95*pow(1.-max(dot(v,glassN),0.),4.))*(type<2.&&type>=1.?1.5:1.);
        if(dist<200.){ vec3 d2=vec3(0.),s2=vec3(0.); streetLight(vW,glassN,v,.02,d2,s2); glass+=s2*.35; }
        c=mix(wall,vec3(.006,.008,.012),win*(1.-far*.4))+glass*gloss+light*on;
        // 一樓店面：鐵捲門、玻璃櫥窗、發光招牌
        if(vW.y<6.2&&vStyle.y>0.&&seed<900.){
          float ns=max(1.,floor(wid/4.6)), sy=vW.y-1.7, sx=(u/wid+.5)*ns, si=floor(sx), sf=fract(sx), sw1=wid/ns;
          float a=hash3(vec3(si,faceId,s13)), b2=hash3(vec3(si,faceId+5.,s13)); vec2 sw=vec2(fwidth(u)/sw1,fwidth(vW.y))+1e-4;
          float open=step(.38,a), door=box(vec2(sf,sy),vec2(.05,.12),vec2(.95,2.85),sw), sign=box(vec2(sf,sy),vec2(.02,3.02),vec2(.98,3.95),sw);
          vec3 shut=texture2D(tShut,vec2(sf*sw1/2.4+si*.37,sy/2.4)).rgb*mix(vec3(.75,.85,.95),vec3(1.,.8,.6),b2)*dif;
          vec2 iq=vec2((floor(b2*12.)+mix(.13,.87,sf))/12.,(floor(a*12.)+mix(.455,.045,clamp(sy/2.9,0.,1.)))/12.);
          vec3 im=textureLod(tHome,iq,.0).rgb, shopc=mix(vec3(1.,.66,.34),vec3(.88,.97,1.),step(.62,b2));
          vec3 inside=shopc*(.30+im*1.7)*(.55+.6*smoothstep(0.,2.6,sy))*(1.-.35*step(abs(fract(sf*4.)-.5),.012/sw1*4.));
          inside+=shopc*2.2*smoothstep(.06,.0,abs(sy-2.62))*step(.1,sf)*step(sf,.9);      // 日光燈管
          vec3 shop=mix(wall,mix(shut,inside,open),door);
          vec3 sc=b2<.25?vec3(1.2,.12,.07):b2<.45?vec3(.08,.62,.42):b2<.62?vec3(.12,.36,1.3):b2<.85?vec3(1.2,.62,.16):vec3(1.1,.95,.80);
          float gl2=step(.42,hash2(vec2(floor(sf*sw1*5.),si+s13)))*box(vec2(fract(sf*sw1*2.2),sy),vec2(.12,3.2),vec2(.88,3.78),sw*2.2)*step(.12,sf)*step(sf,.88);
          vec3 strokes=mix(sc,vec3(1.3,1.25,1.1)*(1.-step(1.05,sc.b)),gl2*(.55+.45*step(.45,hash2(floor(vec2(sf*sw1*11.,sy*9.))+si))));
          shop=mix(shop,strokes*(.16+.62*open)*(.8+.3*sin(sf*3.14)),sign);
          c=mix(c,shop,1.-smoothstep(4.05,4.2,sy));
        }
        float edge=wid*.5-abs(u), aw=max(fwidth(u),.02), bw=max(fwidth(y),.02);
        float corner=1.-smoothstep(.10,.10+aw,edge), top=1.-smoothstep(.13,.13+bw,vSize.y-y);
        if(vTrim.w>1.5) c+=vTrim.rgb*(max(corner,top)*.8+.020*exp(-(vSize.y-y)*.5))*on;
        else if(vTrim.w>.5) c+=vTrim.rgb*(top*.8+.035*exp(-(vSize.y-y)*.35))*on;
        if(seed>=900.) c+=vec3(1.,.55,.2)*.20*on*(1.-win)*(.35+.65*exp(-fract(y/61.)*3.)); // 85 大樓泛光照明
      }
      gl_FragColor=vec4(applyFog(c,vW),1.);
    }`,
});
