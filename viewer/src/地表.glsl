// 米制世界坐标。边界依现场建模的施工段，采样空间不随视点和实例移动。
varying vec3 rqWorld;
varying vec2 rqUv;
uniform sampler2D rqD;
uniform sampler2D rqN;
uniform vec3 rqMean;
#ifdef RQ_SOIL_MASK
uniform sampler2D rqFoot;
uniform vec3 rqBox;
uniform vec3 rqViewer;
uniform float rqReach;
float rqFootDim=1.;
uniform sampler2D rqStemDepth;
uniform mat4 rqStemCamera;
uniform vec4 rqStemScale;
float rqBladeDim=1.;

// 只衰减到达泥面的直射光，树荫内仍有环境光。相邻四点重建细叶投影，
// 从遮挡物离开土面的实际高度计算半影，避免用同一模糊半径涂过草根和草尖。
float rqGreenShadow(vec3 world){
 vec3 q=(rqStemCamera*vec4(world,1.)).xyz*.5+.5;
 vec3 dx=dFdx(q),dy=dFdy(q);
 float delta=dx.x*dy.y-dx.y*dy.x,unit=rqStemScale.x;
 float bound=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
 if(bound<.002||q.z<0.||q.z>1.||unit<=0.)return 1.;
 vec2 slope=vec2(0.);
 if(abs(delta)>1.e-14)
  slope=unit*clamp(vec2(dx.z*dy.y-dy.z*dx.y,dx.x*dy.z-dy.x*dx.z)/delta,vec2(-3.),vec2(3.));
 vec2 pix=q.xy/unit-.5,low=floor(pix),f=pix-low;
 vec4 shade=vec4(0.);
 float raised=0.;
 for(int k=0;k<4;k++){
  vec2 o=vec2(k%2,k/2);
  float z=texture2D(rqStemDepth,(low+o+.5)*unit).r;
  float gap=(q.z+dot(o-f,slope)-z)*rqStemScale.z;
  shade[k]=smoothstep(.00008,.00039,gap);
  raised=max(raised,gap);
 }
 float cover=mix(mix(shade.x,shade.y,f.x),mix(shade.z,shade.w,f.x),f.y);
 float radius=min(3.2,raised*rqStemScale.w/rqStemScale.y);
 if(radius>.40){
  float outer=0.;
  vec2 axis=vec2(.949,.315);
  for(int k=0;k<8;k++){
   vec2 t=floor(pix+axis*radius*sqrt((float(k)+.5)/8.)+.5);
   float z=texture2D(rqStemDepth,(t+.5)*unit).r;
   float d=(q.z+dot(t-pix,slope)-z)*rqStemScale.z;
   outer+=smoothstep(.00011,.00041,d);
   axis=mat2(-.737369,.67549,-.67549,-.737369)*axis;
  }
  cover=mix(cover,outer*.125,.73*smoothstep(.4,1.83,radius));
 }
 return 1.-.82*cover*smoothstep(.002,.046,bound);
}
#endif
uniform vec4 rqParam; // 宽度、法线强度、颜色调制、用途
float rqHash(vec2 p){
 vec3 s=fract(p.xyx*vec3(.1031,.1030,.0973));
 s+=dot(s,s.yzx+33.33);
 return fract((s.x+s.y)*s.z);
}
float rqNoise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(rqHash(i),rqHash(i+vec2(1,0)),f.x),
  mix(rqHash(i+vec2(0,1)),rqHash(i+vec2(1,1)),f.x),f.y);
}
float rqJoint(vec2 cell,vec2 pitch){
 vec2 d=abs(fract(cell+.5)-.5)*pitch;
 float aa=max(.001,max(fwidth(cell.x)*pitch.x,fwidth(cell.y)*pitch.y));
 return (1.-smoothstep(.002,.004+aa,min(d.x,d.y)))*min(1.,.007/aa);
}
float rqScar(vec2 pos,vec2 center,vec2 span,float warp){
 vec2 a=abs(pos-center)/span;
 return 1.-smoothstep(.895,1.,max(a.x,a.y)+warp);
}
float rqDip(vec2 pos,vec2 center,vec2 span) {
 vec2 a=(pos-center)/span;
 return exp(-dot(a,a));
}
void rqFinish(inout vec3 colorIn,inout vec3 N,inout float rough,inout float metal,vec3 eye){
 vec3 up=abs(transformNormalByInverseViewMatrix(N,viewMatrix));
 int kind=int(rqParam.w+.5);
 vec2 pos=rqWorld.xz;
 if(up.y<.58)pos=vec2(up.x>up.z?rqWorld.z:rqWorld.x,-rqWorld.y);
 vec2 uv=kind==5?rqUv:pos/rqParam.x;
 float cloud=rqNoise(pos*.52+8.47);
 float patch01=rqNoise(pos*2.23+cloud*.91);
 float grain=rqNoise(pos*18.7);
 float broad=rqNoise(pos*.145+patch01*.31);
 float crust=.53*cloud+.27*patch01+.2*broad;
 vec2 c=uv+vec2(.0032,-.0027)*cloud;
 if(kind==4)c*=vec2(.81,1.62);
 vec3 base=texture2D(rqD,c).rgb;
 // 将第二份扫描纹理用于近景细集料，不再增加一次贴图采样。
 bool aggregate=kind==1||kind==2||kind>=14;
 vec3 alt=texture2D(rqD,vec2(-c.y,c.x)*(aggregate?2.41:.613)+vec2(.237,.695)).rgb;
 vec3 nr=texture2D(rqN,c).rgb;
 vec3 avg=max(vec3(.016),rqMean);
 float grit=clamp(dot(alt/avg,vec3(.23,.64,.13))-.99,-.84,.94);
 vec3 stain=mix(base,alt,kind==5?.07:.15+.37*broad)/avg;
 if(aggregate)stain=1.+(stain-1.)*1.33;
 float blend=rqParam.z;
 vec3 tint=mix(vec3(dot(stain,vec3(.24,.61,.15))),stain,kind==2||kind==3||kind==23?.76:.34);
 colorIn*=mix(vec3(1.),clamp(tint,vec3(.11),vec3(2.65)),blend);
 colorIn*=.76+.36*crust+.12*grain;
 rough=clamp(rough*.73+.29*nr.b,.31,.96);
 float wet=0.;
 if(kind==14){
  // 实网格路床沿用 Blender 高程，修补量来自顶点属性。积水薄面另作一次镜面反射。
  float y=abs(rqWorld.z);
  float scar=clamp(rqUv.x,0.,1.);
  float tire=1.-smoothstep(.025,.41,abs(abs(y-4.291)-.848));
  float rim=max(1.-smoothstep(1.32,1.86,y),smoothstep(7.06,7.82,y));
  float heightMM=rqUv.y*1000.+(grain-.5)*1.84+grit*.92;
  float soak=1.-smoothstep(.68,8.3,heightMM);
  wet=1.-smoothstep(-.36,2.78,heightMM);
  float silt=rim*smoothstep(.27,.805,.61*patch01+.39*grain);
  colorIn*=mix(vec3(1.),vec3(.586,.606,.657),scar);
  colorIn*=mix(vec3(1.),vec3(.63,.54,.398),silt);
  colorIn*=mix(vec3(1.),vec3(.54,.58,.611),soak);
  colorIn*=(.98+.176*grit-.136*tire-.14*rim)*(.83+.31*patch01);
  rough=clamp(rough-.106*tire-.077*scar-.204*soak,.45,.94);
  rough=mix(rough,.35,wet);
 }else if(kind==24){
  float wear=clamp(rqUv.x,0.,1.);
  wet=clamp(rqUv.y,0.,1.);
  colorIn*=(1.-.526*wear)*(.836+.312*grain+.1*grit);
  colorIn*=mix(vec3(1.),vec3(.524,.541,.586),wet);
  rough=clamp(rough-.19*wear-.26*wet,.319,.897);
 }else if(kind==1||kind==6){
  // 沥青排水带和入口车辙。预留细砂颗粒，在最低处收窄反射高光。
  float mainRoad=step(-148.1,rqWorld.x)*step(rqWorld.x,-14.)*step(abs(rqWorld.z),8.);
  float edge=mainRoad*smoothstep(6.26,7.57,abs(rqWorld.z));
  float dist=mainRoad>.5?abs(abs(rqWorld.z)-4.291):abs(abs(rqWorld.z+.175)-4.95);
  float rubber=max(mainRoad,kind==6?1.:0.)*(1.-smoothstep(.02,.38,abs(dist-.85)))*(.58+.42*rqNoise(pos*vec2(1.,8.)));
  colorIn*=1.-.16*rubber-.11*edge;
  float pool=.0;
  if(mainRoad>.5){
   // roadbed.py 中的补丁轮廓和两处最明显的积水。位置换算为东、南。
   float warp=(patch01-.5)*.112+(grain-.5)*.082;
   float scar=rqScar(pos,vec2(-90.78,5.58),vec2(.773,.297),warp)
    +rqScar(pos,vec2(-77.1,6.52),vec2(.737,.48),warp)
    +rqScar(pos,vec2(-83.2,-7.061),vec2(.71,.361),warp)
    +rqScar(pos,vec2(-114.,-6.1),vec2(.98,.46),warp)
    +rqScar(pos,vec2(-131.54,2.01),vec2(1.17,.43),warp)
    +rqScar(pos,vec2(-69.2,-1.76),vec2(1.41,.73),warp)
    +rqScar(pos,vec2(-63.51,2.54),vec2(.476,.582),warp)
    +rqScar(pos,vec2(-39.65,-6.751),vec2(2.21,.43),warp)
    +rqScar(pos,vec2(-47.83,6.241),vec2(.83,.116),warp);
   vec2 warped=pos+vec2(0.,.24*(patch01-.5));
   pool=rqDip(warped,vec2(-89.29,7.227),vec2(1.41,.44))
       +rqDip(warped,vec2(-85.22,-7.36),vec2(2.95,.491));
   colorIn*=1.-scar*.197;
   rough=clamp(rough-.085*scar-.094*rubber,.45,.96);
  }
  if(kind==6){
   float ax=abs(rqWorld.z+.175);
   edge=max(1.-smoothstep(-10.52,-9.77,pos.x+158.05),
    smoothstep(1.36,2.12,dist)*(1.-smoothstep(6.97,8.42,ax))*smoothstep(-5.32,-1.4,pos.x+158.05));
  }
  wet=smoothstep(.602,.796,crust+.12*edge+.041*rubber+.36*pool+.043*(grain-.5));
  colorIn*=mix(vec3(1.),vec3(.43,.467,.526),wet);
  rough=mix(rough,.118,wet*wet);
 }else if(kind==12){
  float crossRoad=abs(rqUv.x);
  float edge=smoothstep(.675,.987,crossRoad);
  float track=1.-smoothstep(.03,.227,abs(crossRoad-.437));
  wet=smoothstep(.61,.774,crust+.152*edge+.037*(grain-.5));
  colorIn*=1.-.177*track-.146*edge;
  colorIn*=mix(vec3(1.),vec3(.43,.468,.517),wet);
  rough=mix(rough,.176,wet*wet);
 }else if(kind==2||kind==23){
  // 覆绿与洼地是原始米制地形上的连续属性，经 TEXCOORD_0 插值。
  // 边界以外及无地形数据的树穴使用扫描图的颜色与微起伏。
  vec2 land=kind==2?clamp(rqUv,vec2(0.),vec2(1.)):vec2(0.);
  float median=step(-144.5,rqWorld.x)*step(rqWorld.x,-27.)*step(abs(rqWorld.z),1.30);
  float margin=median*smoothstep(1.14,1.284,abs(rqWorld.z));
  float humid=smoothstep(.23,.86,land.y+.207*(grain-.5)+.114*(patch01-.5)-.16*grit);
  float cover=smoothstep(.37,.897,land.x+.385*(grain-.5)+.195*(patch01-.5)-.289*grit);
  vec3 mulch=mix(vec3(.78,.724,.61),vec3(1.23,1.079,.96),patch01);
  colorIn*=mulch*mix(vec3(1.),vec3(.63,.54,.48),humid);
  // 主要颜色来自泥土本身。绿意集中在草根和连片湿润处，颗粒和裂隙保持原色。
  colorIn*=mix(vec3(1.),vec3(.598,1.33,.576),cover*(.54+.29*humid));
  vec3 silt=texture2D(rqN,vec2(-c.y,c.x)*3.47+vec2(.392,.856)).rgb;
  nr.xy=clamp(nr.xy+vec2(silt.y-.5,.5-silt.x)*(.43-.22*humid),vec2(.03),vec2(.97));
  colorIn*=clamp(.762+.382*grain+.237*grit-.187*margin,.39,1.36);
  rough=clamp(rough-.267*humid+.073*grit,.52,.97);
  // 近处用同一组扫描纹理分离细砂和薄片，避免把低频色斑再次放大。
  float intimate=1.-smoothstep(.0028,.019,length(fwidth(pos)));
  vec2 fineUV=vec2(-c.y,c.x)*3.47+vec2(.392,.856);
  vec3 bedDry=texture2D(rqD,fineUV).rgb;
  vec3 bedAvg=.5*(texture2D(rqD,fineUV+vec2(.0043,.0012)).rgb+
                   texture2D(rqD,fineUV-vec2(.0036,.0017)).rgb);
  vec3 bedLuma=vec3(.262,.628,.11);
  float crumb=clamp((dot(bedDry,bedLuma)+.036)/(dot(bedAvg,bedLuma)+.036)-1.,-.564,.743);
  float pebble=rqNoise(pos*208.82+vec2(4.61,6.3)*grain)-.5;
  float dust=intimate*(1.-.38*humid);
  colorIn*=1.+dust*(.742*crumb+.274*pebble);
  nr.xy+=dust*vec2(pebble,crumb)*.142;
  rough=clamp(rough-dust*(.137*crumb+.069*pebble),.489,.985);
  #ifdef RQ_SOIL_MASK
   if(rqBox.z>0. && rqReach>.01){
    vec2 coord=(rqWorld.xz-rqBox.xy)*rqBox.z;
    float dim=1.-smoothstep(.59,1.,distance(rqWorld.xz,rqViewer.xz)/rqReach);
    float inside=min(min(coord.x,coord.y),1.-max(coord.x,coord.y));
    // 亚像素的接触边界淡出。足印来自三维落点，只有土面本身接受此项遮蔽。
    float pixelSize=length(fwidth(rqWorld.xz));
    float strength=texture2D(rqFoot,coord).r*dim*smoothstep(.0,.032,inside)*(1.-smoothstep(.008,.025,pixelSize));
    rqFootDim=1.-.87*strength;
    float reach=distance(rqWorld.xz,rqViewer.xz)/rqReach;
    if(reach<.98&&pixelSize<.022&&rqStemScale.x>0.){
     float a=(1.-smoothstep(.62,.98,reach))*(1.-smoothstep(.006,.022,pixelSize));
     rqBladeDim=mix(1.,rqGreenShadow(rqWorld),a);
    }
    rough=mix(rough,.895,strength*.45);
   }
  #endif
 }else if(kind==3){
  colorIn*=mix(vec3(.70,.79,.66),vec3(1.39,1.19,.92),cloud);
 }else if(kind==4){
  // GLB 两种草卷的绿色通道分别为 .09531 和 .31399。按原材质识别，
  // 保留模型裁好的 3.90 m 卷边，地表扫描纹理只提供簇间反差。
  float dark=1.-step(.20,diffuse.g);
  vec2 pitch=abs(rqWorld.xz-vec2(-61.,108.));
  float sight=abs(normalize(cameraPosition-rqWorld).y);
  float low=1.-smoothstep(.18,.82,sight);
  vec3 lightRoll=mix(vec3(.137,.340,.060),vec3(.117,.202,.029),low);
  vec3 darkRoll=mix(vec3(.054,.140,.027),vec3(.030,.055,.012),low);
  float scan=clamp(dot(colorIn/max(diffuse,vec3(.012)),vec3(.24,.62,.14))-.985,-.73,.96);
  vec2 dxz=fwidth(pos);
  float pixel=max(dxz.x,dxz.y);
  float close=1.-smoothstep(.004,.035,pixel);
  float mid=1.-smoothstep(.03,.17,pixel);
  // 顺着铺设方向连续的梳理压痕。按两个方向的屏幕足迹分别滤去细丝。
  float streak=rqNoise(pos*vec2(.215,3.84)+.25*cloud)-.5;
  float comb=rqNoise(pos*vec2(2.43,14.62)+.42*patch01)-.5;
  float stripe=streak*(1.-smoothstep(.08,.41,dxz.y));
  stripe+=.63*comb*(1.-smoothstep(.37,1.46,max(dxz.x*2.43,dxz.y*14.62)));
  float tuft=rqNoise(pos*vec2(20.54,28.06)+1.6*comb)-.5;
  float fibre=rqNoise(pos*vec2(89.11,104.77)+1.27*tuft)-.5;
  float pile=.89*tuft*mid+1.08*fibre*close;
  float nap=clamp(1.+(.26+.43*low)*stripe+.58*scan+.73*pile,.24,2.06);
  // 门区、点球点和中圈磨耗。接缝按实际卷边止于浅压痕，不另画黑线。
  float goal=length(vec2(pitch.x*.471,pitch.y-51.31));
  float penalty=length(vec2(pitch.x,pitch.y-41.5));
  float wear=max(1.-smoothstep(.42,3.19,goal),.71*(1.-smoothstep(.30,3.45,length(pitch))));
  wear=max(wear,.66*(1.-smoothstep(.035,1.724,penalty)));
  float seam=abs(fract(pitch.y/3.90+.5)-.5)*3.90;
  float joint=(1.-smoothstep(.001,.014+dxz.y,seam))*min(1.,.014/max(.001,dxz.y));
  float scuff=wear*(.12+.81*smoothstep(.24,.72,.61*patch01+.39*grain));
  colorIn=mix(mix(lightRoll,darkRoll,dark),vec3(.139,.121,.062),scuff);
  colorIn*=nap*(1.-.10*joint);
  // 远处的粗糙度代表整簇切丝，不把底布压低成一整块反光薄膜。
  rough=clamp(.788+.14*(nr.b-.67)-.13*pile+.062*joint,.63,.925);
  nr.xy=vec2(.5)+(nr.xy-.5)*(.72-.31*low);
  nr.x+=(dark-.5)*(.054+.048*stripe);
 }else if(kind==7||kind==8||kind==9){
  vec2 pitch=kind==7?vec2(124.39/606.,3.777/18.):kind==8?vec2(.6,.3):vec2(2.986,3.161);
  vec2 cell=(pos+vec2(147.39,8.053))/pitch;
  if(kind==7)cell.y=(abs(pos.y)-8.053)/pitch.y;
  if(kind==8){
   cell=(pos-vec2(1.32,.72))/pitch;
   cell.x+=mod(floor(cell.y),2.)*.5;
  }
  if(kind==9)cell=(pos+vec2(.75,-2.01))/pitch;
  float fade=1.-smoothstep(.34,1.,max(fwidth(cell.x),fwidth(cell.y)));
  colorIn*=1.+fade*(rqHash(floor(cell))-.5)*.188;
  float seam=rqJoint(cell,pitch);
  if(kind==8)seam=max(seam,rqJoint((pos-vec2(1.32,.72))/vec2(3.6,4.2),vec2(3.6,4.2)));
  colorIn*=1.-seam*.64;
  colorIn*=1.-.14*smoothstep(.51,.76,crust);
  rough=clamp(rough+.136*seam-.15*smoothstep(.5,.8,crust),.4,.98);
 }else if(kind==10){
  // 径向坐标独立于 UV，转弯处的脚印和直道连续。
  vec2 d=abs(rqWorld.xz-vec2(-61.,108.));
  float lane=length(vec2(d.x,max(d.y-42.195,0.)))-36.5;
  float worn=step(0.,lane)*step(lane,9.76)*(1.-smoothstep(.12,.48,abs(fract(lane/1.22)-.5)));
  colorIn*=1.-worn*.133*(.32+cloud);
  wet=smoothstep(.631,.81,crust);rough=mix(rough,.32,wet);
  float close=1.-smoothstep(.0019,.022,length(fwidth(pos)));
  float rubber=rqNoise(pos*403.6+.37*grain);
  float voids=rqNoise(pos*217.31+4.73);
  float pits=1.-smoothstep(.298,.455,rubber*.65+.35*voids);
  colorIn*=1.+close*((rubber-.486)*.433-.375*pits);
  nr.xy+=close*vec2(rubber-.5,voids-.5)*.23;
 }else if(kind>=25&&kind<=28){
  // rqUv.x 是窄边之间的有向横距。漆层的不规则边缘、露底和反射按米制尺度计算。
  bool field=kind==27;
  float footprint=length(fwidth(pos));
  float close=1.-smoothstep(.0021,.023,footprint);
  float legible=1.-smoothstep(.015,.095,footprint);
  float fine=rqNoise(pos*453.6+4.521);
  float crag=rqNoise(pos*204.9+vec2(1.774,-.223));
  float smear=rqNoise(pos*22.23+(.5-cloud)*.84);
  float flake=rqNoise(pos*65.24+smear*1.94);
  float nick=(.47*crag+.21*fine+.32*flake)-.48;
  float worn=1.-smoothstep(.28,.472,(.43*smear+.26*patch01+.31*grain)+.69*nick*close);
  float edge=abs(rqUv.x)+(.45*nick+.063*(grain-.5))*close+.058*legible*worn;
  float enamel=1.-smoothstep(.879,1.025,edge);
  if(field){
   colorIn*=vec3(.943,.922,.868)*(.93+close*(.72*nick-.196-.155*worn));
   rough=clamp(.684+.194*nick,.54,.86);
   if(close>.6&&edge>1.051)discard;
  }else{
   // 不透明的旧漆局部粉化。破口直接露出下方的同一块跑道或球场地胶。
   float cut=legible*(.816*worn-.181*grit)+close*(.167-1.11*nick);
   if(cut>1.047||close>.48&&edge>1.018)discard;
   vec3 baseColor=kind==28?vec3(.328,.195,.139):vec3(.317,.067,.056);
   colorIn=mix(colorIn*vec3(1.017,1.049,1.111),baseColor,clamp(.65*worn*legible+.61*close*(1.-enamel),0.,.85));
   colorIn*=1.+close*(.333*(fine-.5)+.42*nick);
   wet=smoothstep(.631,.81,crust);
   rough=clamp(.647-.107*close+.095*(flake-.5)-.232*wet,.297,.836);
  }
  nr.xy+=close*vec2(fine-.5,crag-.5)*.214;
 }else if(kind==11||kind==21){
  if(kind==21&&rqWorld.x>0.&&rqWorld.x<90.&&rqWorld.z>47.&&rqWorld.z<106.4&&rqWorld.y<.045&&up.y>.86){
   // 压低到水面以下的混凝土仍透出粗糙度和砂粒，高处保留干燥的暖灰。
   float depthMM=(.03945-rqWorld.y)*1000.+(patch01-.5)*1.13+(grain-.5)*.52;
   wet=smoothstep(-.68,.17,depthMM+.162*grit);
   float damp=smoothstep(-1.95,-.21,depthMM);
   colorIn*=mix(vec3(1.),vec3(.657,.676,.71),damp);
   colorIn*=mix(vec3(1.),vec3(.48,.447,.402),wet);
   colorIn*=.964+.115*grit;
   rough=mix(rough-.154*damp,.139,wet*wet);
  }else{
   wet=smoothstep(.562,.771,crust);
   colorIn*=1.-.23*wet;
   rough=mix(rough,.23,wet);
   if(kind==11&&rqWorld.x>0.&&rqWorld.x<100.&&rqWorld.z>47.&&rqWorld.z<155.&&rqWorld.y<.089&&up.y>.74){
    // 航拍中球场残留的局部浅水，与 Cycles 使用相同的分布。
    vec2 loc=rqWorld.xz;
    float mass=0.;
    mass=max(mass,1.26-length((loc-vec2(5.54,137.7))/vec2(1.54,0.985)));
    mass=max(mass,1.26-length((loc-vec2(15.84,135.83))/vec2(0.95,0.56)));
    mass=max(mass,1.26-length((loc-vec2(19.27,130.63))/vec2(0.7,1.43)));
    mass=max(mass,1.26-length((loc-vec2(29.36,136.38))/vec2(0.81,0.54)));
    mass=max(mass,1.26-length((loc-vec2(39.68,142.27))/vec2(0.79,1.13)));
    mass=max(mass,1.26-length((loc-vec2(43.8,135.88))/vec2(0.72,0.641)));
    mass=max(mass,1.26-length((loc-vec2(57.45,127.99))/vec2(0.91,1.19)));
    mass=max(mass,1.26-length((loc-vec2(69.22,134.78))/vec2(2.61,1.82)));
    mass=max(mass,1.26-length((loc-vec2(67.82,133.31))/vec2(1.48,1.71)));
    mass=max(mass,1.26-length((loc-vec2(71.17,136.57))/vec2(1.18,0.87)));
    mass=max(mass,1.26-length((loc-vec2(84.83,125.75))/vec2(1.31,0.941)));
    mass=max(mass,1.26-length((loc-vec2(90.31,141.3))/vec2(0.88,1.74)));
    mass=max(mass,1.26-length((loc-vec2(50.97,58.43))/vec2(0.85,1.)));
    mass=max(mass,1.26-length((loc-vec2(53.21,60.26))/vec2(1.13,0.788)));
    float slick=smoothstep(.19,.32,mass+(patch01-.5)*.8+(crust-.5)*.43)*smoothstep(.01,.16,mass);
    colorIn*=mix(vec3(1.),vec3(.284,.309,.349),slick);
    wet=max(wet,slick);
    rough=mix(rough,.125,slick);
   }
  }
 }else if(kind==13){
  float damp=(1.-smoothstep(-.078,.111+patch01*.262,rqWorld.y))*patch01;
  colorIn*=(1.-.72*damp)*(.67+.33*smoothstep(-.046,.031,rqWorld.y));
  rough=mix(rough,.31,damp);
 }else if(kind==15||kind==19){
  float glaze=kind==19?1.:0.;
  float bottom=glaze*.105;
  float h=rqWorld.y-bottom;
  float tide=h-(.024+.034*patch01+.009*grain);
  float mud=(1.-smoothstep(-.023,.04,tide))*(1.-up.y*.64);
  float chalk=(1.-smoothstep(.003,.017,abs(tide)))*grain;
  colorIn*=mix(vec3(1.),vec3(.454,.366,.241),mud);
  colorIn*=.966+.134*chalk+.214*grit;
  colorIn*=mix(vec3(1.),vec3(.876,.806,.69),glaze*smoothstep(.29,.79,crust));
  rough=clamp(rough+.083*chalk-.124*mud,.257,.929);
 }else if(kind==16||kind==17){
  // 铸铁和承压面共享锈斑。凸起钢棱会被车轮反复磨亮。
  float polish=kind==17?1.:0.;
  float rust=smoothstep(.421,.719,.52*grain+.31*patch01+.17*cloud-.19*grit);
  rust*=1.-polish*.78;
  vec3 oxide=vec3(.137,.066,.031)*(.616+.73*grain);
  colorIn=mix(colorIn*(.91+.24*grit+.12*up.y),oxide,rust*.78);
  rough=clamp(.406-.18*polish+.136*(grain-.5)+.26*rust+.09*grit,.182,.747);
  metal=mix(.709+.124*polish,.218,rust);
 }else if(kind==18){
  float chip=smoothstep(.465,.672,.37*patch01+.29*grain+.34*crust-.276*grit);
  colorIn=mix(colorIn*(.802+.199*grain),vec3(.097,.098,.088),chip*.94);
  rough=mix(.61,.873,chip);
 }else if(kind==29||kind==30){
  // 五处橡胶减速带。轮迹沿行驶方向延续，积尘跟着胶面拼缝与垫圈走。
  float endCap=step(.5,rqUv.y),halfSpan=.129-.027*endCap;
  float u=rqUv.x,v=abs(rqUv.y-endCap);
  float dx=max(.0002,max(fwidth(u),fwidth(rqUv.y)));
  float nearRubber=1.-smoothstep(.004,.031,dx);
  float seat=length(vec2(u,v-.079)),edge=halfSpan-v;
  float ring=(1.-smoothstep(.0014,.006+dx,abs(seat-.019)))*nearRubber;
  float seam=(1.-smoothstep(.0008,.0056+dx,edge))*nearRubber;
  float foot=1.-smoothstep(.006,.024,rqWorld.y);
  float flank=max(max(foot,ring),1.-smoothstep(.002,.017,edge));
  vec2 road=rqWorld.xz;
  float across=min(abs(abs(.175+road.y)-4.95),abs(12.331-road.y));
  float lane=1.-smoothstep(.052,.391,abs(across-.855-(.51-rqNoise(road*.246))*.366));
  float wheel=lane*(.32+.68*smoothstep(.29,.67,rqNoise(road*vec2(3.4,57.))));
  float haze=rqNoise(road*5.3+.33*patch01),fine=rqNoise(road*vec2(21.,330.)+grain*2.);
  float shoe=smoothstep(.637,.831,fine)*smoothstep(.42,.67,grain)*nearRubber;
  float dust=smoothstep(.373,.696,.59*haze+.41*grain+.127*flank-.085*wheel);
  float tintYellow=kind==30?1.:0.;
  float worn=smoothstep(.36,.657,.46*grain+.25*grit+.127*flank+.12*wheel);
  colorIn*=mix(1.,.628,wheel)*(.82+.385*haze);
  colorIn=mix(colorIn,vec3(.053,.042,.033),tintYellow*.69*worn*nearRubber);
  colorIn=mix(colorIn,mix(vec3(.19,.146,.107),vec3(.119,.077,.043),tintYellow),.33*shoe);
  colorIn=mix(colorIn,mix(vec3(.173,.148,.106),vec3(.314,.237,.138),tintYellow),dust*(.302+.082*tintYellow));
  colorIn*=1.-.48*seam-.196*ring;
  rough=clamp(rough+.096*dust+.128*grit-.212*wheel-.061*tintYellow,.332,.905);
  metal=0.;
 }else if(kind==20||kind==22){
  float spent=smoothstep(.393,.765,crust-.15*grit+.105*(grain-.5));
  colorIn*=1.-.268*spent+.124*grit;
  rough=clamp(rough-.216*spent,.46,.945);
 }
 // 推导世界投影的切线基。树干沿导出时实测的截面周长和弧长展开。
 vec3 dx=dFdx(eye),dy=dFdy(eye);
 vec2 du=dFdx(c),dv=dFdy(c);
 vec3 q=cross(dy,N),r=cross(N,dx);
 vec3 t=q*du.x+r*dv.x,b=q*du.y+r*dv.y;
 float den=max(dot(t,t),dot(b,b));
 vec2 slope=(nr.xy*2.-1.)*rqParam.y*(1.-wet*.87);
 slope.y*=-1.;
 N=normalize(N+(slope.x*t+slope.y*b)*inversesqrt(max(den,1.e-16)));
}
