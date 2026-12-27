import * as T from 'three'
import penumbra from './日影.glsl'
import surface from './地表.glsl'
import {bladeUniforms} from './草间日影.js'
import {contactUniforms} from './土层接触.js'
import {surfaceLeaf} from './叶脉.js'

// 适配 three r187 的 Basic 原始深度纹理，保留 PCF / VSM 与其他灯光的分支。
export function patchShadow() {
 const key='shadowmap_pars_fragment',s=T.ShaderChunk[key]
 // npm 构建版会删除 GLSL 注释，按最后一个普通采样器的签名定位。
 const signature=s.lastIndexOf('float getShadow( sampler2D shadowMap,')
 const a=s.lastIndexOf('#else',signature),b=s.indexOf('#if NUM_SUN_LIGHT_SHADOWS',signature)
 if(a<0||b<0||signature<a||!s.slice(signature,b).includes('texture2D( shadowMap, shadowCoord.xy ).r'))throw Error('阴影模块要求 three r187')
 T.ShaderChunk[key]=s.slice(0,a)+'#else\n'+penumbra+'\n#endif\n'+s.slice(b)
}
export const sunlight={value:new T.Vector3(530,1146,0)}
export const direction={value:new T.Vector3(1,1,1).normalize()}
export const leafWarmth={value:0}
const specs=[
 [/槐树皮与白灰/,'bark',1.,1.12,.81,5],
 [/路床 · 沥青骨料与湿边/,'asphalt',3.78,.86,.95,14],
 [/路床 · 井座热补沥青/,'asphalt',1.93,.97,.94,22],
 [/路床 · 水泥透水砖|路床 · 铁红边带/,'paver',1.68,.75,.84,20],
 [/路床 · 留缝砂砾|市政 · 老砂浆座/,'cement',1.26,.86,.95,22],
 [/铸铁凸纹|雨箅铸铁|氧化铸铁/,'stone',.47,.53,.71,16],
 [/磨亮钢棱/,'stone',.56,.26,.42,17],
 [/铺装 · 褪黄主线|铺装 · 停放短线|西门 · 热熔标线|林道 · 褪色黄线|燕山南道 · 旧白漆/,'asphalt',2.24,.77,.76,18],
 [/小白瓷片|树池勾缝/,'lime',1.19,.27,.28,19],
 [/青石路缘|路缘石|排水明槽/,'stone',.92,.72,.83,15],
 [/燕山南道 · 摊铺沥青/,'asphalt',4.04,.87,.916,24],
 [/林道 · 灰色路面|^沥青$|支干沥青/,'asphalt',3.86,.79,.83,1],
 [/旧沥青与断续洇水/,'asphalt',4.04,.72,.82,12],
 [/西门 · 车辙|^水泥路面$/,'cement',3.21,.67,.83,6],
 [/多孔灰砖|红透水砖收边|步道边带/,'paver',1.87,.64,.67,7],
 [/广场砖和灰缝|西北平台方砖/,'cement',2.23,.48,.64,8],
 [/院落磨石地|前庭混凝土/,'cement',3.68,.62,.86,9],
 // 只有导出器的 bed_surface 把覆绿、洼地写进 UV。普通树穴和街区砂土使用米制 UV 或没有 UV。
 [/沃土 · 轻量版覆土/,'loam',1.69,1.19,1.,2],
 [/沃土 · 轻量版草垫/,'grass',2.38,.88,.96,2],
 [/树池土|树穴 · 木屑|夯实砂土/,'loam',1.69,1.19,1.,23],
 [/草地|三叶草|道路绿化/,'grass',2.38,.88,.96,3],
 [/草丝 · 逆向|草丝 · 顺向/,'grass',1.27,.82,.52,4],
 [/跑道耐磨漆/,'track',1.49,.862,.245,25],
 [/旧划线/,'track',1.49,.831,.358,26],
 [/日晒场线/,'grass',1.27,.875,.33,27],
 [/球场边线/,'track',1.67,.776,.272,28],
 [/西门减速带 · 黑胶/,'track',.48,.643,.427,29],
 [/西门减速带 · 旧反光黄/,'track',.48,.586,.337,30],
 [/聚氨酯颗粒/,'track',1.49,.86,.83,10],
 [/粉红胶|水绿胶|运动地胶/,'track',1.67,.78,.72,11],
 [/广场 · 晒白砼/,'cement',2.81,.73,.93,21],
 [/庭院水泥|旧街砖|旧混凝土包边|板岩踏步|烧面人行板/,'cement',3.85,.58,.79,11],
 [/深灰石材基座/,'stone',1.76,.54,.56,13],
 [/花岗岩浅灰|花岗石|花岗岩台阶|石英抹面|水磨石|石材基座|米黄石栏|池灰花岗岩/,'stone',1.76,.51,.51,0],
 [/面砖|墙面|抹面|白水刷石|暖白方砖|红褐旧砖|浅赭底涂/,'lime',2.77,.48,.53,0]
]
export function surfaceSpec(name){return specs.find(row=>row[0].test(name))}
const worldVertex=`
  vec4 rqPos = vec4(transformed,1.);
  #ifdef USE_INSTANCING
   rqPos=instanceMatrix*rqPos;
  #endif
  rqWorld=(modelMatrix*rqPos).xyz;
  rqUv=uv;`
const leafLight=`
 // 顶点着色中包含花瓣和枝梢，只对有叶绿素的部分模拟暖色透射。
 float greenMask=smoothstep(.01,.087,diffuseColor.g-diffuseColor.r*.9);
 vec3 rqNv=transformNormalByInverseViewMatrix(normal,viewMatrix);
 float thickness=max(0.,dot(-rqNv,rqDirect));
 float rim=pow(max(0.,dot(normalize(-vViewPosition),mat3(viewMatrix)*rqDirect)),3.);
 // 使用同一个 PCSS 可见度，避免阴影里的叶片自发光。
 float openSky=1.;
 #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_BASIC)
  openSky=rqVisibility;
 #endif
 vec3 through=diffuseColor.rgb*mix(vec3(1.42,1.19,.59),vec3(1.84,1.05,.36),rqLate);
 float wild=step(.02,leafST.z)*(1.-step(.47,leafST.z));
 float canopyDepth=mix(.55,1.,smoothstep(.03,.285,diffuseColor.g));
 // 棚下窄叶与覆土互相反光，近处的叶鞘仍可辨认出色彩。
 canopyDepth=mix(canopyDepth,.958,wild);
 reflectedLight.indirectDiffuse+=wild*diffuseColor.rgb*vec3(.084,.081,.039);
 reflectedLight.indirectDiffuse*=mix(.75,1.,openSky)*canopyDepth;
 reflectedLight.indirectSpecular*=mix(.56,1.,openSky);
 totalEmissiveRadiance+=through*greenMask*openSky*(.027+.32*thickness+.21*rim);
`
export function materialSetup(m,textures,manifest){
 if(!m.isMeshStandardMaterial)return
 const n=m.name,entry=!m.map&&surfaceSpec(n)
 const leaves=/树列与绿篱|林下草叶|街树（顶点色）/.test(n)
 if(leaves){
  m.color.setRGB(1.09,1.03,.79)
  m.roughness=.64
  m.shadowSide=T.DoubleSide
 }else if(/槐树皮与白灰/.test(n))m.roughness=.91
 else if(/玻璃|绿色镀膜|连廊窗/.test(n)&&!m.transparent){
  m.roughness=.117;m.metalness=.28
  if(!/镀膜|门房|茶绿/.test(n))m.color.multiplyScalar(1.12)
 }else if(/浅积水与弯月面/.test(n)){
  // 只赋予薄膜表面镜面响应。水下沥青在自己的着色器里吸光。
  m.color.setRGB(.053,.062,.052)
  m.transparent=true;m.opacity=.674;m.depthWrite=false
  m.roughness=.079;m.metalness=.02
 }else if(/浅池 ·|浅洼残水|边沟残水/.test(n)){
  m.roughness=.095;m.metalness=.18
  if(m.transparent)m.depthWrite=false
 }else if(/金色立体字|金色题字/.test(n)){m.metalness=.75;m.roughness=.27}
 else if(/林道 · 灰色路面|路床 · 沥青骨料与湿边/.test(n)){m.color.set(0x6b6b68);m.roughness=.79}
 else if(/广场 · 晒白砼/.test(n)){m.color.set(0xb6afa6);m.roughness=.81}
 else if(/磨亮钢棱/.test(n)){m.color.set(0x989180);m.roughness=.245;m.metalness=.78}
 else if(/铸铁凸纹|雨箅铸铁/.test(n)){m.color.set(0x57534b);m.roughness=.49;m.metalness=.68}
 else if(/镜面钢管|拉丝不锈钢|镀铬/.test(n)){m.roughness=/拉丝/.test(n)?.26:.147;m.metalness=.82}
 else if(/小白瓷片/.test(n)){m.color.multiplyScalar(.84);m.roughness=.36}
 else if(/校内 · 多孔灰砖/.test(n))m.color.set(0xa9a6a1)
 else if(/校内 · 广场砖/.test(n))m.color.set(0xbcb7ad)
 else if(/车辙、积水/.test(n))m.color.set(0xa9a49e)
 else if(/沃土 · 轻量版草垫/.test(n))m.color.set(0x67523f) // 以相邻覆土为底，覆绿量由地块属性决定
 else if(/西门 · 热熔标线/.test(n))m.color.set(0xe4ba54)
 if(/标线|场线|旧划线|球场边线|跑道耐磨漆|灌缝料|沉降细裂|热补胶/.test(n)){
  m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1
 }
 if(m.map)m.map.anisotropy=4
 if(m.transparent)m.forceSinglePass=true
 const footprints=entry&&entry[5]===2
 const paint=entry&&entry[5]>=25&&entry[5]<=28
 const mode=footprints?'earth':paint?'stripe':entry?'soil':leaves?'leaf':'base'
 m.customProgramCacheKey=()=>('rq187_'+mode)
 m.onBeforeCompile=shader=>{
  shader.uniforms.rqSun=sunlight
  if(entry){
   const [,id,meters,normal,amount,kind]=entry
   if(footprints){
    Object.assign(shader.uniforms,contactUniforms,bladeUniforms)
    shader.fragmentShader='#define RQ_SOIL_MASK 1\n'+shader.fragmentShader
   }
   Object.assign(shader.uniforms,{
    rqD:{value:textures[id]},rqN:{value:textures[id+'-nr']},
    rqMean:{value:new T.Vector3().fromArray(manifest.materials[id].mean)},
    rqParam:{value:new T.Vector4(meters,normal,amount,kind)}
   })
   shader.vertexShader='varying vec3 rqWorld;varying vec2 rqUv;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+worldVertex)
   // 近看时把线面贴回胶粒，远处保留 GLB 的防闪烁间隔。场地几何采用米制世界坐标。
   if(paint)shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\ntransformed.y-=uv.y*(1.-smoothstep(4.4,18.,length(cameraPosition-transformed)));')
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+surface)
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nrqFinish(diffuseColor.rgb,normal,roughnessFactor,metalnessFactor,-vViewPosition);')
    .replace('#include <lights_physical_fragment>',`
     #include <lights_physical_fragment>
     // 草卷下层是被切丝遮蔽的衬底。镜面在法线方向和掠射方向都受遮蔽。
     // 对应 stadium.py 的低镜面底布，切丝上保留独立的高光。
     if(rqParam.w==4.){
      material.specularColor*=.16;
      material.specularColorBlended*=.16;
      material.specularF90=.058;
     }
    `)
  }
  if(leaves){
   shader.uniforms.rqDirect=direction;shader.uniforms.rqLate=leafWarmth
   shader.vertexShader='attribute vec3 leafCoord;varying vec3 leafST;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nleafST=leafCoord;')
   shader.fragmentShader='uniform vec3 rqDirect;uniform float rqLate;\n'+shader.fragmentShader
    .replace('#include <common>','#include <common>\n'+surfaceLeaf)
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nrqPigment(diffuseColor.rgb,roughnessFactor,normal,-vViewPosition);')
    .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+leafLight)
  }
 }
}
