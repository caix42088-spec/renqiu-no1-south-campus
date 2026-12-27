import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {lighting} from './浏览光照.js'
import {routes} from './浏览机位.js'
import {fieldTufts} from './场边草丝.js'
import {filmEdges} from './场地漆.js'
import {trackGrains} from './跑道胶粒.js'
import {nativeUnderstory} from './林下复原.js'
import {undergrowthShadow} from './草间日影.js'
import {earthBits} from './土层细节.js'
import {leafCoordinates} from './叶脉.js'
import {rampProfile} from './胶面接缝.js'
import {gateLeaves} from './门前叶缘.js'
import {curvedGrass} from './草叶弧度.js'
const $=q=>document.getElementById(q)
const $$=q=>Array.from(document.querySelectorAll(q))
const progress=(p,s)=>{document.querySelector('progress').value=p;$('msg').textContent=s}
const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
const {clamp,radToDeg,degToRad}=T.MathUtils
const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0
const modest=matchMedia('(pointer:coarse)').matches||navigator.deviceMemory<=4
let stopped=false
function fail(e){
 console.error(e);window.campusReady=false;stopped=true
 $('load').hidden=false;$('retry').hidden=false;document.querySelector('progress').hidden=true
 $('msg').textContent=e?.message?.startsWith('校园')?e.message:'校园载入中断。请使用已启用硬件加速和 WebGL 2 的现代浏览器，或关闭占用显存的其他页面后重试。'
}
$('retry').onclick=()=>location.reload()
async function extract(){
 const meta=$('modelInfo').dataset
 const count=+meta.compressed
 const buffer=new Uint8Array(count)
 let at=0
 for(const tag of $$('.glbPart')){
  const block=tag.textContent
  if(buffer.setFromBase64)at+=buffer.subarray(at).setFromBase64(block).written
  else{
   const raw=atob(block)
   for(let j=0;j<raw.length;j++)buffer[at++]=raw.charCodeAt(j)
  }
  tag.remove()
 }
 if(at!==count)throw Error('校园模型下载不完整，请重新下载。')
 if(!('DecompressionStream' in window))throw Error('校园模型需要支持 gzip 解码的现代浏览器，请更新浏览器后打开。')
 const data=await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 if(data.byteLength!==+meta.bytes||new DataView(data).getUint32(8,true)!==data.byteLength)throw Error('校园模型文件损坏，请重新下载。')
 return data
}
async function images(manifest,maxAniso){
 const textures={}
 const ids=[...Object.keys(manifest.materials).flatMap(k=>[k,k+'-nr']),...Object.keys(manifest.skies)]
 for(let i=0;i<ids.length;i+=3)await Promise.all(ids.slice(i,i+3).map(async id=>{
  const tag=$('tex-'+id),img=new Image()
  img.src='data:image/jpeg;base64,'+tag.textContent;tag.remove()
  await img.decode()
  const t=textures[id]=new T.Texture(img)
  t.name=id;t.colorSpace=id.endsWith('-nr')?T.NoColorSpace:T.SRGBColorSpace
  t.flipY=id.startsWith('sky-')
  t.wrapS=T.RepeatWrapping
  if(!t.flipY){t.wrapT=T.RepeatWrapping;t.anisotropy=maxAniso}
  t.needsUpdate=true
 }))
 return textures
}
// 同一实例批次包含相同材质、几何和区域。按地段分桶，保留按相机及阴影视锥剔除的能力。
function place(scene,root,light) {
 const campus=new T.Group(),context=new T.Group()
 campus.name='校内';context.name='校外';scene.add(campus,context)
 root.updateMatrixWorld(true)
 let count=0,instances=0,draws=0
 for(const [group,outside] of [[campus,false],[context,true]]){
  const bins=new Map()
  for(const top of root.children){
   // GLTFLoader 会清洗显示名。首选导出器 extras，兼容同名的旧 09 环境根节点。
   const region=top.userData.region
   const isExterior=region?region==='context':/^09\s*·\s*环境配景/.test(top.userData.name||top.name)
   if(isExterior!==outside)continue
   top.traverse(o=>{
    if(!o.isMesh)return
    count++
    const m=o.material
    light.prepare(m)
    const p=new T.Vector3().setFromMatrixPosition(o.matrixWorld)
    const vegetation=/树列与绿篱|槐树皮|街树（顶点色）/.test(m.name)
    if(!outside&&m.name.includes('树列与绿篱')&&/行道乔木|修剪灌木|国槐|白灰树干|女贞/.test(o.name+' '+o.parent.name+' '+o.geometry.name)){
     const bush=/灌木|女贞/.test(o.name+' '+o.parent.name+' '+o.geometry.name)
     light.shade.tree(p.x,p.z,bush,o.matrixWorld.getMaxScaleOnAxis())
    }
    const width=outside?148:vegetation?58:118
    const key=[o.geometry.uuid,m.uuid,Math.floor(p.x/width),Math.floor(p.z/width)].join(':')
    if(!bins.has(key))bins.set(key,[])
    bins.get(key).push(o)
   })
  }
  for(const batch of bins.values()){
   const first=batch[0],geom=first.geometry,mat=first.material
   const inst=batch.length>1
   const obj=inst?new T.InstancedMesh(geom,mat,batch.length):new T.Mesh(geom,mat)
   if(inst){
    batch.forEach((item,i)=>obj.setMatrixAt(i,item.matrixWorld))
    obj.instanceMatrix.needsUpdate=true;instances+=batch.length
    obj.computeBoundingSphere()
   }else obj.matrix.copy(first.matrixWorld)
   obj.name=first.name;obj.matrixAutoUpdate=false
   obj.receiveShadow=true
   obj.castShadow=!mat.transparent&&!/场线|旧划线|球场边线|跑道耐磨漆|标线|停放短线|褪黄主线|落叶与碎石|步道边带|道路黄漆|墙面褪红|广场砖和灰缝|沥青$|灰色路面|反光带地贴|日晒场线/.test(mat.name)
   group.add(obj);draws++
  }
 }
 if(!context.children.length)throw Error('校园模型缺少校外街区分组。')
 window.campusStats={count,instances,draws,context:context.children.length,views:routes.flatMap(r=>r[1]).length}
 return context
}
async function openCampus(){
 const renderer=new T.WebGLRenderer({antialias:!modest,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:true})
 const canvas=renderer.domElement
 canvas.setAttribute('aria-label','任丘一中南校区三维外景，拖动观看')
 canvas.tabIndex=0;document.body.prepend(canvas)
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('校园渲染的显存已释放。请关闭其他图形应用后重新载入。'))})
 renderer.debug.onShaderError=(gl,p,v,f)=>{
  const why=[gl.getProgramInfoLog(p),gl.getShaderInfoLog(v),gl.getShaderInfoLog(f)].filter(Boolean).join('\n')
  throw Error('Shader '+why)
 }
 renderer.toneMapping=T.ACESFilmicToneMapping
 const scene=new T.Scene(),perspective=new T.PerspectiveCamera(42,innerWidth/innerHeight,.09,3000)
 const plan=new T.OrthographicCamera(-224,224,224,-224,.5,3000)
 let cam=perspective
 const controls=new OrbitControls(cam,canvas)
 controls.enabled=false;controls.minDistance=.24;controls.maxDistance=1500;controls.maxPolarAngle=Math.PI*.4999;controls.screenSpacePanning=false
 controls.minZoom=.35;controls.maxZoom=40
 const manifest=JSON.parse($('textureInfo').textContent)
 progress(18,'正在展开校园模型…');await frame()
 const model=await extract()
 progress(37,'正在读取铺装、树皮和天空…');await frame()
 const [gltf,textures]=await Promise.all([new GLTFLoader().parseAsync(model,''),images(manifest,Math.min(8,renderer.capabilities.getMaxAnisotropy()))])
 progress(63,'正在布置树木与校外街景…');await frame()
 const lights=lighting(renderer,scene,cam,textures,manifest)
 const veins=leafCoordinates(gltf.scene)
 const ramps=rampProfile(gltf.scene)
 const hedges=gateLeaves(gltf.scene,modest)
 const curved=modest?null:curvedGrass(gltf.scene)
 const lines=filmEdges(gltf.scene)
 const undergrowth=nativeUnderstory(scene,gltf.scene,lights,modest)
 const context=place(scene,gltf.scene,lights)
 window.campusStats.undergrowth=undergrowth.stats
 window.campusStats.lines=lines
 window.campusStats.veins=veins
 window.campusStats.grass=curved
 window.campusStats.hedges=hedges
 window.campusStats.ramps=ramps
 const tufts=fieldTufts(scene,lights)
 const grains=trackGrains(scene,lights)
 const nearBed=earthBits(scene,gltf.scene,lights,undergrowth)
 const underbrush=undergrowthShadow(renderer,gltf.scene,nearBed,lights)
 const views=routes.flatMap(row=>row[1]),buttons=[]
 let current=0,walking=false,zoom=1,q=modest?0:1,scheduled=false,quick=false,timer,tipTimer
 const held=new Set(),joy=new T.Vector2(),heading=new T.Vector3(),step=new T.Vector3()
 let stamp=0,active=false
 const joypad=$('joystick'),stick=joypad.querySelector('b')
 const coords=([x,y,z])=>new T.Vector3(x,z,-y)
 const label=()=>$('here').textContent=String(views[current][4]).padStart(2,'0')+'　'+views[current][0]+'　·　'+(walking?'漫步':cam===plan?'正交':'环视')
 function tip(text,ms=5800){
  clearTimeout(tipTimer)
  $('tip').textContent=text;$('tip').classList.remove('fade')
  tipTimer=setTimeout(()=>$('tip').classList.add('fade'),ms)
 }
 function resize(moving){
  const h=Math.max(1,innerHeight),w=Math.max(1,innerWidth)
  const ratio=Math.min(devicePixelRatio,[1,1.48,2][q],Math.sqrt([1180000,2300000,4700000][q]/(w*h)))*(moving?[.69,.76,.82][q]:1)
  if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setDrawingBufferSize(w,h,ratio)
  cam.aspect=w/h
 }
 function draw(){
  scheduled=false
  if(stopped)return
  try{
   resize(quick)
   cam.position.y=Math.max(.151,cam.position.y)
   cam.near=clamp((cam.position.y-.35)*.05,.073,28)
   if(cam===plan){
    cam.top=.5*Math.max(448,332/cam.aspect)
    cam.bottom=-cam.top;cam.right=cam.top*cam.aspect;cam.left=-cam.right
   }else cam.fov=clamp(radToDeg(2*Math.atan(18/(views[current][3]*clamp(cam.aspect,.89,1.78)*zoom))),18,95)
   if(cam.isPerspectiveCamera){
    // 偏轴只用在复拍机位。按可见画幅宽换算，以便移动端仍能看到旗杆。
    const shift=views[current][5]||0
    cam.filmOffset=2*shift*cam.getFilmWidth()*Math.tan(degToRad(cam.fov)*.5)*cam.aspect
   }
   cam.updateProjectionMatrix()
   const grassCells=tufts(cam,q)
   const trackCells=grains(cam,q)
   const plants=undergrowth.update(cam,q)
   const earthCells=nearBed(cam,q)
   const bladeShadow={...underbrush(cam,q)}
   lights.render(!quick,$('reflect').checked,cam)
   window.campusFrame={plants,bladeShadow,grassCells,trackCells,earthCells,earthMarks:nearBed.contacts.marks,grassRoots:nearBed.contacts.total,beds:nearBed.beds.length,eye:cam.position.toArray(),view:views[current][0],camera:views[current][4],mode:walking?'walk':cam===plan?'plan':'orbit',context:context.visible,
    triangles:renderer.info.render.triangles,draws:renderer.info.render.calls,still:!quick}
   if(!window.campusReady){window.campusReady=true;$('load').hidden=true}
  }catch(error){fail(error)}
 }
 function request(moving=false){
  clearTimeout(timer);quick=moving
  if(moving)timer=setTimeout(()=>request(),190)
  if(!scheduled){scheduled=true;requestAnimationFrame(draw)}
 }
 function resetMotion(){
  held.clear();joy.set(0,0);stick.style.transform='';active=false
 }
 function mode(walk,show=true){
  resetMotion()
  walking=walk
  controls.enabled=!walk
  document.body.classList.toggle('walk',walk)
  $('walk').setAttribute('aria-pressed',String(walk));joypad.hidden=!(walking&&touch)
  if(walk){
   cam.rotation.reorder('YXZ')
   if(show)cam.position.y=1.67
  }else if(show){
   cam.getWorldDirection(heading)
   const d=clamp(cam.position.y/Math.max(-heading.y,.06),1,12)
   controls.target.copy(cam.position).addScaledVector(heading,d)
   controls.target.y=clamp(controls.target.y,0,cam.position.y-.03)
   controls.update()
  }
  label()
  if(show){
   tip(walk?(touch?'拖动画面转头，左侧圆盘移动，双指缩放':'拖动环顾　W A S D 移动　Shift 加速　F 切换环视'):(touch?'单指旋转，双指平移或缩放':'左键旋转　右键平移　滚轮缩放　F 切换漫步'))
   request()
  }
 }
 function toggleMode(){
  if(!walking&&(cam===plan||cam.position.y>12)){go(0);return}
  mode(!walking)
 }
 function closePanels(){
  $('locations').hidden=$('options').hidden=true
  for(const id of ['settings','all'])$(id).setAttribute('aria-expanded','false')
 }
 function go(index){
  closePanels();current=(index+views.length)%views.length
  const [,eye,aim]=views[current]
  $('photoView').href='https://github.com/caix42088-spec/renqiu-no1-south-campus/issues/new?template=02-correction.yml&title='+encodeURIComponent('[纠错] '+String(views[current][4]).padStart(2,'0')+' 号机位 · '+views[current][0])
  cam=views[current][4]===8?plan:perspective;controls.object=cam;cam.zoom=1
  zoom=1;cam.position.copy(coords(eye));controls.target.copy(coords(aim))
  const walk=eye[2]<7
  mode(walk,false)
  if(!walk){
   const extra=cam!==plan&&eye[2]>70?clamp(1.04/Math.max(.49,innerWidth/innerHeight),1,2.06):1
   cam.position.sub(controls.target).multiplyScalar(extra).add(controls.target)
   controls.update()
  }else cam.lookAt(controls.target)
  for(const [i,btn] of buttons)btn.setAttribute('aria-pressed',String(i===current))
  request()
 }
 function addButton(id,parent){
  const i=views.findIndex(v=>v[0]===id)
  const el=document.createElement('button')
  el.dataset.camera=String(views[i][4]);el.title=String(views[i][4]).padStart(2,'0')+' · '+id
  el.textContent=id;el.onclick=()=>go(i);parent.append(el);buttons.push([i,el])
 }
 for(const [title,items] of routes){
  const group=document.createElement('section'),h=document.createElement('h3')
  h.textContent=title;group.append(h);$('list').append(group)
  for(const [name] of items)addButton(name,group)
 }
 for(const name of ['林荫路','西门','前庭','操场','全校'])addButton(name,$('quick'))
 $('walk').onclick=toggleMode
 $('prev').onclick=()=>go(current-1);$('nextView').onclick=()=>go(current+1)
 for(const [button,panel] of [['all','locations'],['settings','options']]){
  $(button).onclick=()=>{
   const wanted=$(panel).hidden
   closePanels()
   if(wanted){$(panel).hidden=false;$(button).setAttribute('aria-expanded','true');$('tip').classList.add('fade')}
  }
 }
 $$('[data-close]').forEach(button=>button.onclick=closePanels)
 function hide(){
  closePanels();$('ui').hidden=!$('ui').hidden
  $('restore').hidden=!$('ui').hidden
  joypad.hidden=$('ui').hidden||!(walking&&touch)
 }
 $('hide').onclick=$('restore').onclick=hide
 const presets=[[-53,34,10],[53,52,10],[70,23,11]]
 const targets=$$('#times button')
 function solar(move=false){
  const [a,h,s,ev]=['hour','hgt','soft','exposure'].map(key=>+$(key).value)
  $('lbl').textContent=a===0?'正南':'南偏'+(a<0?'东':'西')+Math.abs(a)+'°'
  $('ang').textContent=h+'°';$('softness').textContent=s===0?'硬边':(s/10).toFixed(1)+'°'
  $('ev').textContent=(ev>0?'+':'')+(ev/10).toFixed(1)+' EV'
  targets.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(presets[i][0]===a&&presets[i][1]===h)))
  lights.setSun(a,h,s,ev);request(move)
 }
 targets.forEach((btn,i)=>btn.onclick=()=>{
  const [a,h,s]=presets[i]
  $('hour').value=a;$('hgt').value=h;$('soft').value=s
  solar()
 })
 for(const el of $$('#options input[type=range]'))el.oninput=()=>solar(true)
 $('context').onchange=()=>{context.visible=$('context').checked;lights.invalidate();request()}
 $('reflect').onchange=()=>request()
 $('quality').value=String(q)
 function quality(){
  q=+$('quality').value;lights.setQuality(q)
  $('reflect').disabled=q===0
  if(q===0){$('reflect').checked=false;$('reflect').parentElement.title='均衡或精细画质可用'}
  else{$('reflect').checked=true;$('reflect').parentElement.title=''}
  request()
 }
 $('quality').onchange=quality
 controls.addEventListener('change',()=>{if(!walking)request(true)})
 window.addEventListener('resize',()=>request(true))
 const points=new Map()
 canvas.addEventListener('contextmenu',e=>e.preventDefault())
 canvas.addEventListener('pointerdown',e=>{
  closePanels();canvas.focus({preventScroll:true})
  if(!walking)return
  points.set(e.pointerId,[e.clientX,e.clientY])
  canvas.setPointerCapture(e.pointerId)
 })
 const spread=()=>{const [a,b]=Array.from(points.values());return Math.max(2,Math.hypot(a[0]-b[0],a[1]-b[1]))}
 canvas.addEventListener('pointermove',e=>{
  if(!walking||!points.has(e.pointerId))return
  const old=points.get(e.pointerId),dx=e.clientX-old[0],dy=e.clientY-old[1]
  const span=points.size===2?spread():0
  points.set(e.pointerId,[e.clientX,e.clientY])
  if(span)zoom=clamp(zoom*spread()/span,.56,3)
  else if(e.buttons===2){
   cam.getWorldDirection(heading);heading.y=0;heading.normalize()
   cam.position.addScaledVector(heading,dy*.017)
   cam.position.addScaledVector(heading.cross(cam.up),-dx*.017)
  }else{
   const sensitivity=degToRad(cam.fov)*1.32/innerHeight
   cam.rotation.y-=dx*sensitivity
   cam.rotation.x=clamp(cam.rotation.x-dy*sensitivity,-1.536,1.536)
   cam.rotation.z=0
  }
  request(true)
 })
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>points.delete(e.pointerId))
 canvas.addEventListener('wheel',e=>{
  if(!walking)return
  e.preventDefault()
  zoom=clamp(zoom*Math.exp(-e.deltaY*(e.deltaMode===1?.043:.0013)),.56,3)
  request(true)
 },{passive:false})
 let walkingFrame=0
 function advance(now){
  walkingFrame=0
  const dt=clamp((now-stamp)/1000,.001,.12);stamp=now
  const forward=(held.has('KeyW')?1:0)-(held.has('KeyS')?1:0)+joy.y
  const right=(held.has('KeyD')?1:0)-(held.has('KeyA')?1:0)+joy.x
  if(!forward&&!right||stopped)return
  cam.getWorldDirection(heading);heading.y=0;heading.normalize()
  step.copy(heading).multiplyScalar(forward).addScaledVector(heading.cross(cam.up),right).clampLength(0,1)
  const speed=(held.has('ShiftLeft')||held.has('ShiftRight')?9:2.8)*(walking?1:Math.max(1,cam.position.y*.075))
  step.multiplyScalar(speed*dt)
  cam.position.add(step)
  if(!walking)controls.target.add(step)
  request(true);walkingFrame=requestAnimationFrame(advance)
 }
 function start(){
  if(!walkingFrame){stamp=performance.now();walkingFrame=requestAnimationFrame(advance)}
 }
 function steer(e){
  const box=joypad.getBoundingClientRect(),r=box.width*.34
  joy.set((e.clientX-box.left-box.width/2)/r,(box.top+box.height/2-e.clientY)/r).clampLength(0,1)
  stick.style.transform='translate('+joy.x*r+'px,'+(-joy.y*r)+'px)';start()
 }
 joypad.onpointerdown=e=>{joypad.setPointerCapture(e.pointerId);active=true;steer(e)}
 joypad.onpointermove=e=>{if(active)steer(e)}
 joypad.onpointerup=joypad.onpointercancel=joypad.onlostpointercapture=()=>{active=false;joy.set(0,0);stick.style.transform=''}
 addEventListener('blur',()=>{resetMotion();points.clear()})
 addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return
  if(e.code==='Escape'){if($('ui').hidden)hide();else closePanels();return}
  if(e.target.matches('input,select,textarea'))return
  if(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(e.code)){
   held.add(e.code);start();return
  }
  if(e.repeat)return
  if(e.code==='KeyH')hide()
  else if(e.code==='KeyR')go(current)
  else if(e.code==='KeyF')toggleMode()
  else if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();go(current+(e.code==='ArrowLeft'?-1:1))}
 })
 addEventListener('keyup',e=>held.delete(e.code))
 progress(83,'正在计算树影和地面反光…');await frame()
 const params=new URLSearchParams(location.search)
 const first=views.findIndex(([name,,,,num])=>num===Number(params.get('view'))||name===params.get('view'))
 quality()
 const lightIndex=['morning','afternoon','sunset'].indexOf(params.get('time'))
 if(lightIndex>=0)targets[lightIndex].click()
 else solar()
 go(Math.max(0,first))
 tip(walking?(touch?'拖动画面转头　左侧圆盘移动　双指缩放':'拖动环顾　W A S D 沿路移动　滚轮变焦　F 切换环视'):
  (touch?'单指旋转　双指平移或缩放':'左键旋转　右键平移　滚轮缩放　F 回到主路漫步'),8600)
}
openCampus().catch(fail)
