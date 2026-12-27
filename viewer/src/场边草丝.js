// 半米草块以世界坐标固定。每块可旋转半周以打散重复，草卷的铺丝方向由根点决定。
import * as T from 'three'

const bits=`
attribute vec2 rqBase;
attribute vec2 rqFibre;
uniform float rqReach;
uniform vec3 rqEye;
varying vec2 rqPile;
float rqStripWeight(vec2 v,float seed){
  // 实测 GLB 直线宽 .126，中圈和罚球弧 .120，角球弧 .109。
  float d=max(v.y,v.x-34.);
  d=min(d,max(abs(v.x-34.),v.y-52.5));
  d=min(d,max(abs(v.y-52.5),v.x-34.));
  d=min(d,max(abs(v.x-20.16),max(36.-v.y,v.y-52.5)));
  d=min(d,max(abs(v.y-36.),v.x-20.16));
  d=min(d,max(abs(v.x-9.16),max(47.-v.y,v.y-52.5)));
  d=min(d,max(abs(v.y-47.),v.x-9.16))-.063;
  float spot=length(vec2(v.x,v.y-41.5)),circle=length(v);
  // 中圈由 96 根弦组成，平均半径比名义半径小约 3 mm。
  d=min(d,abs(circle-9.147)-.060);
  d=min(d,max(abs(spot-9.149)-.060,v.y-36.));
  d=min(d,min(spot-.178,circle-.188));
  float corner=abs(length(v-vec2(34.,52.5))-.9995)-.0545;
  d=min(d,max(corner,max(v.x-34.,v.y-52.5)));
  return 1.-smoothstep(-.003,.003,d+.007*(seed-.5));
}
`
const lay=`
  vec2 rqFoot=(instanceMatrix*vec4(rqBase.x,0.,rqBase.y,1.)).xz;
  float rqDark=1.-mod(floor((rqFoot.y-108.)/3.9),2.);
  // 逆向卷的丝尖向东，顺向卷向西。法线与折带绕同一根点转半周。
  float rqTurn=(2.*rqDark-1.)*instanceMatrix[0].x;
  objectNormal.xz*=rqTurn;
`
const bend=`
  vec2 rqExtent=abs(rqFoot-vec2(-61.,108.));
  float rqSeed=rqFibre.x;
  float rqDistance=length(rqEye.xz-rqFoot);
  float rqRange=rqDistance/max(.001,rqReach);
  float rqMask=1.-smoothstep(.408+.21*rqSeed,.795+.205*rqSeed,rqRange);
  float rqEdge=35.-.83*max(0.,(rqExtent.y-50.7)/3.9);
  rqMask*=1.-step(54.6,rqExtent.y);
  rqMask*=1.-step(rqEdge,rqExtent.x);
  if(rqMask>0.){
  float rqWhite=rqStripWeight(rqExtent,rqSeed);
  float rqCenter=1.-smoothstep(.30,3.45,length(rqExtent));
  float rqGoal=1.-smoothstep(.42,3.19,length(vec2(rqExtent.x*.471,rqExtent.y-51.31)));
  float rqSpot=1.-smoothstep(.035,1.724,length(vec2(rqExtent.x,rqExtent.y-41.5)));
  float rqLoss=.126*rqCenter+.244*rqGoal+.144*rqSpot;
  float rqWear=max(.71*rqCenter,max(rqGoal,.66*rqSpot));
  float rqSight=(rqEye.y-.096)/max(.001,length(vec2(rqEye.y-.096,rqDistance)));
  float rqLow=1.-smoothstep(.18,.82,abs(rqSight));
  // 与地表在同样的视角取相同色阶，颜色归根点，沿弧线探出的丝尖不会突然变色。
  vec3 rqLightRoll=mix(vec3(.137,.340,.060),vec3(.117,.202,.029),rqLow);
  vec3 rqDarkRoll=mix(vec3(.054,.140,.027),vec3(.030,.055,.012),rqLow);
  vec3 rqPaint=mix(mix(rqLightRoll,rqDarkRoll,rqDark),vec3(.139,.121,.062),.53*rqWear);
  float rqTip=rqFibre.y;
  vec3 rqTint=mix(vec3(1.),vColor.rgb,rqMask);
  float rqShade=mix(1.,.59+1.17*rqTip,rqMask);
  vec3 rqIvory=vec3(.627,.589,.47)*mix(1.,.83+.43*rqTip,rqMask);
  vColor.rgb=mix(rqPaint*rqTint*rqShade,rqIvory*mix(vec3(1.),rqTint,.46),rqWhite);
  // 等比收拢整片，隐去时只回落 0.18 mm。先变回底布受光，再缩至根点。
  transformed.y=.09582+.00023*rqWhite+rqMask*(transformed.y*(1.-rqLoss)-.00072);
  transformed.xz=rqBase+rqTurn*rqMask*(transformed.xz-rqBase);
  rqPile=vec2(rqMask,rqTip);
  }else{
   transformed=vec3(rqBase.x,.054,rqBase.y);
   rqPile=vec2(0.);
  }
`
function patch(seed){
 let state=seed>>>0
 const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
 const clusters=756,count=clusters*3*6
 const p=new Float32Array(3*count),tint=new Float32Array(3*count)
 const foot=new Float32Array(2*count),fibre=new Float32Array(2*count)
 const ix=new Uint16Array(2*count)
 let index=0,face=0
 const steps=[[0,0,0,1],[.42,.72,.36,.90],[1,1,1,.62]],order=[0,1,3,0,3,2,2,3,5,2,5,4]
 for(let j=0;j<clusters;j++){
  const rx=(rand()-.5)*.498,rz=(rand()-.5)*.498
  const flock=Math.sin(203.6*rx+37.1*rz)*Math.cos(141.2*rz+35.61*rx)
  const lean=(rand()-.5)*.83+flock*.596,flat=.93+.145*flock
  const shade=.845+.31*rand()
  for(let n=0;n<3;n++){
   const u=rx+.0033*(rand()-.5),v=rz+.0033*(rand()-.5),first=index
   const a=lean+(rand()-.5)*2.52,dx=Math.cos(a),dz=Math.sin(a)
   const small=rand()<.19
   const wide=(.00054+.00091*rand())*(small?.73:1)
   const high=(.0059+.0091*rand())*flat*(small?.68:1)
   const sway=(.00481+rand()*.009)*(1.-flock*.234)*(small?.58:1)
   const r=rand(),k=shade*(.558+.921*rand()),phase=rand()
   const twist=.96*Math.sin(a*1.94+.49)+.28*flock
   for(const [turn,height,grow,w] of steps){
    const x=u+grow*sway*dx,z=v+grow*sway*dz
    const span=wide*w*Math.cos(turn*twist)
    const ex=span*dz,ez=span*dx,ey=wide*w*Math.sin(turn*twist)
    for(let side=-1;side<=1;side+=2){
     const m=index*3,b=index*2
     p[m]=x+side*ex;p[m+1]=height*high+side*ey;p[m+2]=z-side*ez
     foot[b]=u;foot[b+1]=v
     fibre[b]=phase;fibre[b+1]=height
     tint[m]=k*(.88+.24*r);tint[m+1]=k;tint[m+2]=k*(1.16-.32*r)
     index++
    }
   }
   for(const i of order)ix[face++]=first+i
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(p,3))
 geo.setAttribute('rqBase',new T.BufferAttribute(foot,2))
 geo.setAttribute('rqFibre',new T.BufferAttribute(fibre,2))
 geo.setAttribute('color',new T.BufferAttribute(tint,3))
 geo.setIndex(new T.BufferAttribute(ix,1));geo.computeVertexNormals()
 return geo
}

export function fieldTufts(scene,lights){
 const reach={value:0},eye={value:new T.Vector3()}
 let field,key=''
 function create(){
  const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.59,metalness:0,side:T.DoubleSide,vertexColors:true})
  lights?.prepare(m)
  const before=m.onBeforeCompile
  m.onBeforeCompile=(s,r)=>{
   before.call(m,s,r)
   s.uniforms.rqReach=reach;s.uniforms.rqEye=eye
   s.vertexShader=bits+s.vertexShader
    .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+lay)
    .replace('#include <begin_vertex>','#include <begin_vertex>\n'+bend)
   s.fragmentShader='varying vec2 rqPile;\n'+s.fragmentShader
    .replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     vec3 upV=mat3(viewMatrix)*vec3(0.,1.,0.);
     vec3 pileN=normalize(normal+(.79-min(0.,dot(upV,normal)))*upV);
     normal=normalize(mix(upV,pileN,rqPile.x));
     roughnessFactor=mix(.79,.66-.24*rqPile.y,rqPile.x);
    `)
    .replace('#include <lights_physical_fragment>',`
     #include <lights_physical_fragment>
     float cutTip=rqPile.x*(.23+.77*rqPile.y);
     float response=mix(.16,.67,cutTip);
     material.specularColor*=response;
     material.specularColorBlended*=response;
     material.specularF90=mix(.058,.47,cutTip);
    `)
    .replace('#include <aomap_fragment>',`
     #include <aomap_fragment>
     #if NUM_DIR_LIGHTS > 0
      float room=1.;
      #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_BASIC)
       room=rqVisibility;
      #endif
      float back=max(0.,dot(-normal,directionalLights[0].direction));
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*directionalLights[0].color*
       room*rqPile.x*(.012+.119*back);
     #endif
    `)
  }
  m.customProgramCacheKey=()=> 'south-pitch-4'
  field=new T.InstancedMesh(patch(20201216),m,21*21)
  field.name='中圈和边线 · 近处折带草丝'
  field.receiveShadow=true;field.castShadow=false;field.frustumCulled=false
  field.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(field)
 }
 return function update(camera,quality){
  const p=camera.position
  if(!camera.isPerspectiveCamera||p.y>5.1||Math.abs(p.x+61)>39.8||Math.abs(p.z-108)>59.4){
   if(field)field.visible=false
   return 0
  }
  if(!field)create()
  field.visible=true
  eye.value.copy(p)
  const h=quality===0?1.27:quality===1?2.48:3.69
  reach.value=h*(1.-.735*T.MathUtils.smoothstep(p.y,2.45,5.1))
  const cx=Math.floor(p.x*2),cz=Math.floor(p.z*2)
  const r=Math.ceil(h*2)+1
  const token=cx+'_'+cz+'_'+r
  if(key!==token){
   const m=new T.Matrix4()
   let n=0
   for(let x=cx-r;x<=cx+r;x++)for(let z=cz-r;z<=cz+r;z++){
    if(Math.hypot(x-cx,z-cz)>h*2+1.49||x< -192||x>=-52||z<106||z>325)continue
    const id=(Math.imul(x,749796405)^Math.imul(z,2891336453))>>>0
    m.makeRotationY(((id^(id>>>11)^(id>>>17))&1)*Math.PI).setPosition(.5*x+.25,0.,.5*z+.25)
    field.setMatrixAt(n++,m)
   }
   field.count=n
   field.instanceMatrix.needsUpdate=true;key=token
  }
  return field.count
 }
}
