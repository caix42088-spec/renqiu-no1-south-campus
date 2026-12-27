// 正交方向光。遮挡物与受光面距离越大，按太阳视角展开的半影越宽。
// 对受光面的深度按坡度补偿，避免低角度投影在地面形成重复暗纹。
// x 为当前正交投影宽度，y 为光源深度范围，z 表示移动时的低成本采样。
uniform vec3 rqSun;
// 供叶片透射使用。直射光和透射光共享一次遮挡估计。
float rqVisibility=1.;
float rqPCSS(sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity,
             float shadowBias, float shadowRadius, vec4 shadowCoord, float widthMeters) {
  vec3 q=shadowCoord.xyz/shadowCoord.w;
  vec3 dx=dFdx(q),dy=dFdy(q);
  if (min(q.x,q.y)<0. || max(q.x,q.y)>1. || q.z>1. || q.z<0.) return 1.;
  float det=dx.x*dy.y-dy.x*dx.y;
  vec2 slope=vec2(0.);
  if(abs(det)>1.e-12) slope=clamp(vec2(dx.z*dy.y-dy.z*dx.y,dx.x*dy.z-dy.x*dx.z)/det,vec2(-4.),vec2(4.));
  vec2 uv=q.xy*shadowMapSize;
  vec2 dz=slope/shadowMapSize;
  float z=q.z+shadowBias;
  float phase=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 a=vec2(cos(phase),sin(phase));
  mat2 spin=mat2(-.737369,.67549,-.67549,-.737369);
  vec2 px=shadowMapSize/max(1.,widthMeters);
  if(shadowRadius<=0.) {
    vec2 center=floor(uv)+.5;
    float depth=texture2D(shadowMap,center/shadowMapSize).r;
    return mix(1.,step(z+dot(center-uv,dz),depth),shadowIntensity);
  }
  int blockers=rqSun.z>.5?5:12;
  int taps=rqSun.z>.5?9:25;
  float search=clamp(shadowRadius*19.,.13,.82);
  float gap=0.,count=0.;
  for(int i=0;i<blockers;++i) {
    vec2 cell=floor(uv+a*(px*search)*sqrt(float(i)/float(blockers)));
    float v=texture2D(shadowMap,(cell+.5)/shadowMapSize).r;
    float delta=z+dot(cell+.5-uv,dz)-v;
    if(delta>0.) { gap+=delta; count+=1.; }
    a=spin*a;
  }
  if(count==0.) return 1.;
  float meters=gap*rqSun.y/count;
  float spread=clamp(meters*shadowRadius,.007,1.34);
  // 不足一个纹素的近接触阴影用四邻域双线性比较，保留树根和箅条轮廓。
  if(px.x*spread<.84){
    vec2 cell=floor(uv-.5)+.5,sub=uv-cell;
    vec4 cmp=vec4(0.);
    for(int i=0;i<4;++i){
      vec2 at=cell+vec2(i%2,i/2);
      cmp[i]=step(z+dot(at-uv,dz),texture2D(shadowMap,at/shadowMapSize).r);
    }
    float coverage=mix(mix(cmp.x,cmp.y,sub.x),mix(cmp.z,cmp.w,sub.x),sub.y);
    float border=min(min(q.x,1.-q.x),min(q.y,1.-q.y));
    return mix(1.,coverage,shadowIntensity*smoothstep(.002,.05,border));
  }
  vec2 radius=px*spread;
  float lit=0.;
  for (int i=0;i<taps;++i) {
    vec2 cell=floor(uv+a*radius*sqrt((float(i)+.5)/float(taps)));
    float v=texture2D(shadowMap,(cell+.5)/shadowMapSize).r;
    lit+=step(z+dot(cell+.5-uv,dz),v);
    a=spin*a;
  }
  float edge=min(min(q.x,1.-q.x),min(q.y,1.-q.y));
  return mix(1.,lit/float(taps),shadowIntensity*smoothstep(.002,.05,edge));
}

// 同一个太阳的远近两次深度投影。第二盏平行光只承载近景深度，没有附加直射。
float rqCascade(sampler2D sm, vec2 size, float strength, float bias, float radius, vec4 coord) {
  #if NUM_DIR_LIGHT_SHADOWS == 2
    vec4 closeCoord=vDirectionalShadowCoord[1];
    vec2 edge=abs(closeCoord.xy/closeCoord.w-.5);
    float blend=1.-smoothstep(.327,.449,max(edge.x,edge.y));
    float fine=1.;
    if(blend>.0) {
      fine=rqPCSS(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,
                  strength,directionalLightShadows[1].shadowBias,radius,closeCoord,48.);
      if(blend>=1.) return fine;
    }
    return mix(rqPCSS(sm,size,strength,bias,radius,coord,rqSun.x),fine,blend);
  #else
    return rqPCSS(sm,size,strength,bias,radius,coord,rqSun.x);
  #endif
}
float getShadow(sampler2D sm, vec2 size, float strength, float bias, float radius, vec4 coord) {
  if(strength<=0.)return 1.;
  rqVisibility=rqCascade(sm,size,strength,bias,radius,coord);
  return rqVisibility;
}
