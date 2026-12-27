import * as T from 'three'
import {direction,sunlight,leafWarmth,materialSetup,surfaceSpec,patchShadow} from './表面.js'

const DEG=Math.PI/180,V=T.Vector3
const groundReflection=`
uniform sampler2D rqMirror;
uniform mat4 rqProject;
uniform float rqWater;
vec3 rqReflect(vec3 incident,vec3 reflectedDirection,float gloss) {
 if(rqWater==0.||gloss>.56)return incident;
 vec3 here=cameraPosition-transformDirectionByInverseViewMatrix(vViewPosition,viewMatrix)*length(vViewPosition);
 // 将主相机射线镜像到地面；法线纹理带来的微小偏移只施加在倒影采样上。
 vec3 straight=normalize(here-cameraPosition);straight.y=-straight.y;
 vec4 frag=rqProject*vec4(here,1.);
 vec2 uv=frag.xy/frag.w*.5+.5;
 vec3 deviation=mat3(viewMatrix)*(reflectedDirection-straight);
 uv+=deviation.xy*vec2(.026,-.046);
 vec2 edge=min(uv,1.-uv);
 float fade=smoothstep(.0,.042,min(edge.x,edge.y));
 // 只给朝上的近水平面接入平面倒影。格栅的侧立面保持天空环境反光。
 float facing=smoothstep(.75,.985,dot(straight,reflectedDirection));
 float weight=(1.-smoothstep(.17,.53,gloss))*fade*step(here.y,1.3)*facing;
 if(weight<=0.)return incident;
 vec3 reflected=textureLod(rqMirror,uv,max(.23,gloss*8.2-.52)).rgb;
 return mix(incident,reflected,weight*rqWater);
}`
const skyVertex=`
 varying vec3 ray;
 void main(){
  ray=position;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  gl_Position.z=gl_Position.w;
 }`
const skyFragment=`
 #include <common>
 varying vec3 ray;
 uniform sampler2D dayMap,lateMap;
 uniform vec4 rqSky;
 uniform vec3 rqHaze;
 uniform float rqBlend;
 uniform vec3 rqDirect;
 vec3 readSky(sampler2D tex,vec3 d,vec2 tilt) {
  vec2 uv=equirectUv(normalize(d*vec3(1.,tilt.y,1.)));
  uv.x+=tilt.x;
  return texture2D(tex,uv).rgb;
 }
 void main(){
  vec3 d=normalize(ray);
  vec3 env=mix(readSky(dayMap,d,rqSky.xy)*vec3(2.51,2.87,3.17),
               readSky(lateMap,d,rqSky.zw)*vec3(4.06,3.29,3.),rqBlend);
  float cosD=max(.0,dot(rqDirect,d));
  vec3 glow=mix(vec3(1.,.91,.76),vec3(1.,.66,.31),rqBlend);
  env+=glow*(rqBlend*.219*pow(cosD,12.)+.17*pow(cosD,147.)+2.9*pow(cosD,3900.)+4.*smoothstep(.999966,.999987,cosD));
  gl_FragColor=vec4(mix(rqHaze,env,smoothstep(-.019,.091,d.y)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`

// 固定世界坐标的树根及绿篱遮蔽。顶面用连续软斑衰减环境散射，不跟随太阳旋转。
function makeShade() {
 const c=document.createElement('canvas');c.width=1536;c.height=2048
 const ctx=c.getContext('2d',{alpha:false})
 ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
 ctx.setTransform(4,0,0,4,192*4,232*4)
 const atlas=new T.CanvasTexture(c)
 atlas.flipY=false
 return {atlas,tree(x,z,bush,size){
  const radius=bush?1.53:4.76
  const s=ctx.createRadialGradient(x,z,0,x,z,radius*size)
  s.addColorStop(0,'rgba(0,0,0,.83)')
  s.addColorStop(bush?.25:.065,'rgba(0,0,0,.58)')
  s.addColorStop(.36,'rgba(0,0,0,.21)')
  s.addColorStop(1,'rgba(0,0,0,0)')
  ctx.fillStyle=s
  const r=radius*size;ctx.fillRect(x-r,z-r,2*r,2*r)
 }}
}
function downsample(tex){
 const c=document.createElement('canvas');c.width=1024;c.height=512
 c.getContext('2d').drawImage(tex.image,0,0,1024,512)
 const env=new T.CanvasTexture(c)
 env.mapping=T.EquirectangularReflectionMapping;env.colorSpace=T.SRGBColorSpace
 return env
}
export function lighting(r,scene,cam,textures,manifest) {
 patchShadow()
 const shade=makeShade(),mirror={value:null},project={value:new T.Matrix4()},water={value:0}
 const defs=T.ShaderChunk.envmap_physical_pars_fragment
 const specular='return envMapColor.rgb * envMapIntensity;'
 if(!defs.includes(specular))throw Error('反射材质要求 three r187')
 const reflected=groundReflection+'\n'+defs.replace(specular,'return rqReflect(envMapColor.rgb*envMapIntensity,reflectVec,roughness);')
 const touched=new Set()
 function prepare(m){
  if(touched.has(m))return
  touched.add(m)
  materialSetup(m,textures,manifest)
  const type=!m.map&&surfaceSpec(m.name)
  const reflect=type&&[1,6,10,11,9,12,16,17,21].includes(type[5])||/浅池 ·|浅洼残水|边沟残水|浅积水与弯月面/.test(m.name)
  const contact=!!type
  if(!contact&&!reflect)return
  const before=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+(reflect?'_mirror':'')+(contact?'_contact':'')
  m.onBeforeCompile=(shader,renderer)=>{
   before(shader,renderer)
   if(reflect){
    Object.assign(shader.uniforms,{rqMirror:mirror,rqProject:project,rqWater:water})
    shader.fragmentShader=shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',reflected)
   }
   if(contact){
    shader.uniforms.rqShade={value:shade.atlas}
    shader.fragmentShader='uniform sampler2D rqShade;\n'+shader.fragmentShader.replace('#include <aomap_fragment>',`
     #include <aomap_fragment>
     vec2 zone=(rqWorld.xz+vec2(192.,232.))/vec2(384.,512.);
     float contact=texture2D(rqShade,zone).r;
     contact=mix(1.,contact,(1.-smoothstep(.17,1.93,rqWorld.y))*
      step(.001,min(zone.x,zone.y))*step(max(zone.x,zone.y),.999));
     // 只有树下的低处受叶冠过滤。石阶与广场仍然读到开阔天空。
     float axisX=smoothstep(-150.,-142.,rqWorld.x)*(1.-smoothstep(-25.,-15.,rqWorld.x));
     float lane=axisX*(1.-smoothstep(12.8,15.8,abs(rqWorld.z)))*(1.-smoothstep(1.31,4.28,rqWorld.y));
     float sheltered=0.;
     #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_BASIC)
      sheltered=(1.-rqVisibility)*lane;
     #endif
     vec3 canopy=mix(vec3(1.),vec3(.591,.69,.458),sheltered);
     float skyContact=contact;
     float directContact=mix(1.,contact,.15);
     #ifdef RQ_SOIL_MASK
      // 草根和树冠会遮住同一片天空。按较强的遮蔽为主，保留小部分交叠。
      skyContact=mix(min(contact,rqFootDim),contact*rqFootDim,.22);
      // 砂粒的底圈遮蔽和阳光投影会重合，使用较强的一项。
      directContact*=min(rqFootDim,rqBladeDim);
      reflectedLight.directSpecular*=rqBladeDim;
     #endif
     reflectedLight.indirectDiffuse*=skyContact*canopy;
     reflectedLight.indirectSpecular*=mix(1.,contact,.59-.35*metalnessFactor)*mix(canopy,vec3(1.),.31+.58*metalnessFactor);
     reflectedLight.directDiffuse*=directContact;`)
   }
  }
 }
 const fog=new T.FogExp2(0xc6dce4,.00093)
 scene.fog=fog
 scene.background=fog.color
 const skyParams={dayMap:{value:textures['sky-day']},lateMap:{value:textures['sky-late']},
  rqSky:{value:new T.Vector4()},rqHaze:{value:fog.color},rqBlend:{value:0},rqDirect:direction}
 const sky=new T.Mesh(new T.SphereGeometry(1,42,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:skyParams,vertexShader:skyVertex,fragmentShader:skyFragment
 }))
 sky.renderOrder=10000;sky.frustumCulled=false
 const farGround=new T.Mesh(new T.PlaneGeometry(3800,3800),new T.MeshStandardMaterial({color:0x9c9c8e,roughness:1}))
 farGround.rotation.x=-Math.PI/2;farGround.position.y=-.745
 prepare(farGround.material)
 const envDay=downsample(textures['sky-day']),envLate=downsample(textures['sky-late'])
 const skyLight=new T.HemisphereLight(0xc9dfff,0xc5ab8d,.49)
 scene.add(sky,skyLight,farGround)
 r.shadowMap.enabled=true;r.shadowMap.type=T.BasicShadowMap;r.shadowMap.autoUpdate=false
 function source(near) {
  const s=new T.DirectionalLight(0xffffff,near?0:3.53),range=near?24:272
  s.castShadow=true;s.shadow.autoUpdate=false
  s.name=near?'近景精细树影':'全校日影'
  Object.assign(s.shadow.camera,{left:-range,right:range,bottom:-range,top:range,near:4,far:1150})
  s.shadow.camera.updateProjectionMatrix()
  s.shadow.bias=near?-.00000195:-.000011
  s.shadow.normalBias=near?.006:.035
  s.shadow.intensity=near?0:1
  s.target.position.set(-22,0,34)
  scene.add(s,s.target)
  return s
 }
 const sun=source(false),close=source(true)
 sunlight.value.x=544
 let quality=1
 function invalidate(all=true){
  r.shadowMap.needsUpdate=close.shadow.needsUpdate=true
  if(all)sun.shadow.needsUpdate=true
 }
 function setQuality(q){
  quality=q
  const max=Math.min(r.capabilities.maxTextureSize,r.getContext().getParameter(r.getContext().MAX_RENDERBUFFER_SIZE))
  sun.shadow.mapSize.setScalar(Math.min(max,[2048,3072,4096][q]))
  close.shadow.mapSize.setScalar(Math.min(max,[1024,2048,3072][q]))
  invalidate()
 }
 function place(light){
  light.position.copy(direction.value).multiplyScalar(570).add(light.target.position)
 }
 function setSun(a,h,soft,ev){
  const az=a*DEG,alt=h*DEG,late=T.MathUtils.smoothstep(39-h,0,19),warm=late*(a<0?.64:1)
  const day=manifest.skies['sky-day'],set=manifest.skies['sky-late']
  // 三维坐标北向 -Z。将实景天空的亮点对准方向光，纵向缩放保持地平线不动。
  const off=day.az-90-a,even=set.az-90-a
  skyParams.rqSky.value.set(off/360,Math.tan(day.alt*DEG)/Math.tan(alt),even/360,Math.tan(set.alt*DEG)/Math.tan(alt))
  skyParams.rqBlend.value=late
  scene.environment=late<.5?envDay:envLate
  scene.environmentRotation.y=(late<.5?off:even)*DEG
  scene.environmentIntensity=late<.5?1.18:1.85
  direction.value.set(-Math.sin(az)*Math.cos(alt),Math.sin(alt),Math.cos(az)*Math.cos(alt))
  place(sun);place(close)
  sun.color.setRGB(1,.938-.255*warm,.826-.452*warm)
  sun.intensity=3.94-.13*late
  sun.shadow.radius=Math.tan(soft*.05*DEG)
  leafWarmth.value=warm
  skyLight.intensity=.466+.153*late+(a<0?.061:0)
  skyLight.color.setRGB(.74+.065*warm,.853,.958-.136*warm)
  fog.color.setRGB(.582+.27*warm,.719-.079*warm,.773-.317*warm)
  r.toneMappingExposure=(1.026+.153*late)*Math.pow(2,ev/10)
  invalidate()
 }
 const pivot=new V(),forward=new V(),across=new V(),above=new V()
 function focus(){
  cam.getWorldDirection(forward)
  pivot.copy(cam.position).addScaledVector(forward,Math.min(12,Math.max(2,cam.position.y+.8)*3))
  pivot.y=1.5
  if(cam.position.y>41||pivot.distanceToSquared(close.target.position)<28)return
  // 沿光源相机的两轴对齐到完整纹素，走动时不让树影边缘跟着采样网格漂移。
  const px=48/close.shadow.mapSize.x
  across.crossVectors(axis,direction.value).normalize()
  above.crossVectors(direction.value,across)
  for(const basis of [across,above]){
   const along=pivot.dot(basis)
   pivot.addScaledVector(basis,Math.round(along/px)*px-along)
  }
  close.target.position.copy(pivot)
  place(close);invalidate(false)
 }

 // 水膜使用本机位的水平镜像。斜截近裁切面过滤下方地基，移动时回退到预滤天空。
 const other=new T.PerspectiveCamera(),plane=new T.Plane(),clip=new T.Vector4(),corner=new T.Vector4()
 const axis=new V(0,1,0)
 const type=r.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
 const rt=new T.WebGLRenderTarget(16,16,{type,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 function render(still,enabled,activeCamera){
  cam=activeCamera
  sky.visible=cam.isPerspectiveCamera===true
  focus()
  sunlight.value.z=still&&quality>0?0:1
  mirror.value=null;water.value=0
  if(still&&enabled&&quality&&cam.isPerspectiveCamera&&cam.position.y<15&&cam.position.y>.135){
   const w=Math.round(Math.min(quality===2?1120:760,innerWidth,innerHeight*cam.aspect))
   rt.setSize(Math.max(1,w),Math.max(1,Math.round(w/cam.aspect)))
   other.copy(cam,false)
   const inPlaza=cam.position.x>0&&cam.position.x<90&&cam.position.z>47&&cam.position.z<106.4
   const inAvenue=cam.position.x>-151&&cam.position.x<-12&&Math.abs(cam.position.z)<16
   const height=inPlaza ? .03945 : inAvenue ? .00707 : cam.position.z>47&&cam.position.x<113 ? .068 : .005
   other.position.y=2*height-cam.position.y
   cam.getWorldDirection(forward);forward.y=-forward.y
   other.up.set(0,1,0).applyQuaternion(cam.quaternion);other.up.y*=-1
   other.lookAt(forward.add(other.position));other.updateMatrixWorld(true)
   plane.set(axis,-height-.018).applyMatrix4(other.matrixWorldInverse)
   clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
   const p=other.projectionMatrix.elements
   corner.set((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14])
   const len=clip.dot(corner)
   if(len>.0001){
    clip.multiplyScalar(2/len)
    p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1;p[14]=clip.w
    other.projectionMatrixInverse.copy(other.projectionMatrix).invert()
    project.value.multiplyMatrices(other.projectionMatrix,other.matrixWorldInverse)
    sunlight.value.z=1
    r.setRenderTarget(rt)
    try{r.render(scene,other)}finally{r.setRenderTarget(null)}
    mirror.value=rt.texture
    water.value=.91*(1.-T.MathUtils.smoothstep(cam.position.y,5,15))
    sunlight.value.z=0
   }
  }
  r.render(scene,cam)
 }
 return {setQuality,setSun,invalidate,prepare,render,shade,sunVector:direction.value,sunSlope:()=>sun.shadow.radius}
}
