(function(){
'use strict';
var T = THREE;
if(T.ColorManagement) T.ColorManagement.legacyMode=false;

function clamp(v,a,b){return v<a?a:(v>b?b:v);}
function lerp(a,b,t){return a+(b-a)*t;}

/* --------------------------------------------------------- renderer/scene */
var canvas=document.getElementById('c');
var renderer=new T.WebGLRenderer({canvas:canvas,antialias:true,powerPreference:'high-performance'});
var IS_TOUCH=('ontouchstart' in window)||(navigator.maxTouchPoints>0);
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,IS_TOUCH?1.6:2));
renderer.outputEncoding=T.sRGBEncoding;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.0;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;

var scene=new T.Scene();
scene.background=new T.Color(0x08090b);
scene.fog=new T.Fog(0x08090b,13,34);

var camera=new T.PerspectiveCamera(34,1,0.1,150);
var target=new T.Vector3(0,0.62,0);

/* --------------------------------------------------- studio environment */
function softBox(g,cx,cy,w,h,a,col,blur){
  g.save(); g.globalAlpha=a; g.fillStyle=col; g.shadowColor=col; g.shadowBlur=blur;
  g.beginPath(); g.rect(cx-w/2,cy-h/2,w,h); g.fill(); g.fill(); g.restore();
}
function makeEnvTexture(){
  var c=document.createElement('canvas'); c.width=1024; c.height=512;
  var g=c.getContext('2d');
  var grd=g.createLinearGradient(0,0,0,512);
  grd.addColorStop(0,'#3d4652'); grd.addColorStop(0.40,'#161c22'); grd.addColorStop(0.60,'#0b0e12'); grd.addColorStop(1,'#03050a');
  g.fillStyle=grd; g.fillRect(0,0,1024,512);
  softBox(g,512,64,800,130,0.95,'#ffffff',100);
  softBox(g,120,240,100,300,0.62,'#d6e8ff',70);
  softBox(g,905,225,100,320,0.52,'#ffe2c4',70);
  softBox(g,512,292,440,52,0.15,'#8fb6ff',60);
  softBox(g,300,430,320,90,0.08,'#ffffff',80);
  softBox(g,760,420,300,80,0.06,'#ffffff',80);
  return c;
}
var pmrem=new T.PMREMGenerator(renderer);
var envTex=new T.CanvasTexture(makeEnvTexture());
envTex.mapping=T.EquirectangularReflectionMapping;
envTex.encoding=T.sRGBEncoding;
scene.environment=pmrem.fromEquirectangular(envTex).texture;

/* --------------------------------------------------------------- lights */
scene.add(new T.HemisphereLight(0xa8bcd4,0x0b0d10,0.45));
var key=new T.DirectionalLight(0xffffff,3.0);
key.position.set(5,9,6); key.castShadow=true;
var SM=IS_TOUCH?1024:2048; key.shadow.mapSize.set(SM,SM);
key.shadow.camera.left=-7; key.shadow.camera.right=7;
key.shadow.camera.top=7; key.shadow.camera.bottom=-7;
key.shadow.camera.near=0.5; key.shadow.camera.far=34;
key.shadow.bias=-0.0004; key.shadow.normalBias=0.02; key.shadow.radius=3;
scene.add(key);
var rimL=new T.DirectionalLight(0x9dc4ff,1.5); rimL.position.set(-7,3.5,-6); scene.add(rimL);
var rimR=new T.DirectionalLight(0xffd9b8,0.9); rimR.position.set(-3,2.4,7); scene.add(rimR);

/* ----------------------------------------------------------------- floor */
var floor=new T.Mesh(new T.CircleGeometry(32,72),new T.MeshStandardMaterial({color:0x101216,roughness:0.66,metalness:0.0}));
floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; scene.add(floor);

function blobShadowTexture(){
  var c=document.createElement('canvas'); c.width=256; c.height=256;
  var g=c.getContext('2d');
  var rg=g.createRadialGradient(128,128,6,128,128,128);
  rg.addColorStop(0,'rgba(0,0,0,0.9)'); rg.addColorStop(0.42,'rgba(0,0,0,0.42)'); rg.addColorStop(1,'rgba(0,0,0,0)');
  g.fillStyle=rg; g.fillRect(0,0,256,256);
  return new T.CanvasTexture(c);
}
var blob=new T.Mesh(new T.PlaneGeometry(6.6,3.1),new T.MeshBasicMaterial({map:blobShadowTexture(),transparent:true,depthWrite:false,opacity:0.95}));
blob.rotation.x=-Math.PI/2; blob.position.y=0.004; scene.add(blob);

/* ------------------------------------------------------------------- car */
var carGroup=new T.Group(); scene.add(carGroup);
var paintMats=[], paintMeshes=[], carReady=false, carDims={x0:-2.5,x1:2.5,y1:1.5};



function setupMaterials(root){
  root.traverse(function(o){
    if(!o.isMesh) return;
    o.castShadow=true; o.receiveShadow=true;
    var mats=Array.isArray(o.material)?o.material:[o.material];
    var isPaint=false;
    mats.forEach(function(m){
      if(m&&/^paint/.test((m.name||'').toLowerCase())) isPaint=true;
      if(!m) return;
      var nm=(m.name||'').toLowerCase();
      m.envMapIntensity=1.15;
      if(nm==='paint'||nm==='paint_body'){
        m.metalness=0.42; m.roughness=0.15; m.envMapIntensity=1.0;
        if('clearcoat' in m){m.clearcoat=1.0; m.clearcoatRoughness=0.045;}
        paintMats.push(m);
      } else if(nm==='panel_gap'||nm==='panel_gap_body'){
        m.color.setHex(0x090a0c); m.metalness=0.2; m.roughness=0.6;
      } else if(nm==='glass'||nm==='mirror_glass'||nm==='lens'||nm==='screen'||nm==='lens_red'){
        if('transmission' in m) m.transmission=0;
        m.transparent=true; m.opacity=nm==='glass'?0.55:0.75;
        if(nm==='glass') m.color.setHex(0x0a0d12);
        m.metalness=Math.min(m.metalness||0,0.4); m.roughness=0.05; m.envMapIntensity=1.5;
      } else if(nm==='tire'){
        m.roughness=0.9; m.metalness=0.0; m.envMapIntensity=0.5;
      } else if(nm==='chrome.001'||nm==='chrome.001_body'||nm==='rim_machined'){
        m.metalness=1.0; m.roughness=0.16;
      }
    });
    if(isPaint) paintMeshes.push(o);
  });
}

/* ---------- height field of the car's flanks, used to hug the decal ---------- */
var HF={nx:200, ny:96, x0:-2.6, x1:2.6, y0:0.02, y1:1.62, L:null, R:null};
function buildHeightField(root){
  var nx=HF.nx, ny=HF.ny;
  var L=new Float32Array(nx*ny), R=new Float32Array(nx*ny);
  for(var i=0;i<L.length;i++){L[i]=-999;R[i]=-999;}
  var v=new T.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(function(o){
    if(!o.isMesh||!o.geometry||!o.geometry.attributes.position) return;
    var nm=(o.material&&o.material.name||'').toLowerCase();
    if(nm==='interior'||nm==='leather'||nm==='fabric'||nm==='screen') return;
    var on=(o.name||'').toLowerCase();
    if(/handle|mirror|repeater|belt|card_|panel_gap|washer|caliper|glass/.test(on)) return;
    var p=o.geometry.attributes.position, cnt=p.count;
    var step=cnt>20000?2:1;
    for(var i=0;i<cnt;i+=step){
      v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
      if(v.x<HF.x0||v.x>HF.x1||v.y<HF.y0||v.y>HF.y1) continue;
      var ix=Math.floor((v.x-HF.x0)/(HF.x1-HF.x0)*nx);
      var iy=Math.floor((v.y-HF.y0)/(HF.y1-HF.y0)*ny);
      if(ix<0||ix>=nx||iy<0||iy>=ny) continue;
      var k=iy*nx+ix;
      if(v.z>L[k]) L[k]=v.z;
      if(v.z<R[k]||R[k]===-999) R[k]=v.z;
      if(-v.z<R[k]*-1){} // no-op
    }
  });
  // fill holes by neighbour average
  function fill(arr){
    for(var pass=0;pass<4;pass++){
      var out=Float32Array.from(arr);
      for(var iy=1;iy<ny-1;iy++){
        for(var ix=1;ix<nx-1;ix++){
          var k=iy*nx+ix;
          if(arr[k]>-900) continue;
          var s=0,n=0;
          for(var dy=-1;dy<=1;dy++)for(var dx=-1;dx<=1;dx++){
            var kk=(iy+dy)*nx+(ix+dx);
            if(arr[kk]>-900){s+=arr[kk];n++;}
          }
          if(n>0) out[k]=s/n;
        }
      }
      arr.set(out);
    }
    for(var i=0;i<arr.length;i++) if(arr[i]<=-900) arr[i]=0;
    return arr;
  }
  HF.L=fill(L); HF.R=fill(R);
  // light smoothing
  function smooth(arr){
    for(var pass=0;pass<2;pass++){
      var out=Float32Array.from(arr);
      for(var iy=1;iy<ny-1;iy++)for(var ix=1;ix<nx-1;ix++){
        var k=iy*nx+ix;
        out[k]=(arr[k]*4+arr[k-1]+arr[k+1]+arr[k-nx]+arr[k+nx])/8;
      }
      arr.set(out);
    }
  }
  smooth(HF.L); smooth(HF.R);
}
function hfSample(field,x,y){
  var fx=(x-HF.x0)/(HF.x1-HF.x0)*(HF.nx-1);
  var fy=(y-HF.y0)/(HF.y1-HF.y0)*(HF.ny-1);
  fx=clamp(fx,0,HF.nx-1.001); fy=clamp(fy,0,HF.ny-1.001);
  var ix=Math.floor(fx), iy=Math.floor(fy), tx=fx-ix, ty=fy-iy;
  var a=field[iy*HF.nx+ix], b=field[iy*HF.nx+ix+1], c=field[(iy+1)*HF.nx+ix], d=field[(iy+1)*HF.nx+ix+1];
  return (a*(1-tx)+b*tx)*(1-ty)+(c*(1-tx)+d*tx)*ty;
}

/* ------------------------------------------------------------ decal system */
var decalMat=new T.MeshStandardMaterial({
  transparent:true, roughness:0.38, metalness:0.0, envMapIntensity:1.05,
  side:T.DoubleSide, polygonOffset:true, polygonOffsetFactor:-6, polygonOffsetUnits:-6, depthWrite:false
});
var DW=48, DH=20;
var decalGeoL=new T.PlaneGeometry(1,1,DW,DH);
var decalGeoR=new T.PlaneGeometry(1,1,DW,DH);
var decalL=new T.Mesh(decalGeoL,decalMat);
var decalR=new T.Mesh(decalGeoR,decalMat);
decalL.renderOrder=2; decalR.renderOrder=2;
decalL.visible=false; decalR.visible=false;
carGroup.add(decalL); carGroup.add(decalR);

var decalState={w:2.05,h:0.70,cx:0.05,cy:0.72,scale:1,dx:0,dy:0,both:true};

function buildDecal(geo,sign){
  var p=geo.attributes.position, nrm=geo.attributes.normal;
  var w=decalState.w*decalState.scale, h=decalState.h*decalState.scale;
  var cx=decalState.cx+decalState.dx, cy=decalState.cy+decalState.dy;
  var field=sign>0?HF.L:HF.R;
  var EPS=0.026, DELTA=0.0015;
  for(var i=0;i<p.count;i++){
    var u=p.getX(i), v=p.getY(i);
    var x=cx+u*w, y=clamp(cy+v*h, HF.y0+0.02, HF.y1-0.02);
    var z=hfSample(field,x,y);
    var zx=hfSample(field,x+DELTA,y), zy=hfSample(field,x,y+DELTA);
    var n=new T.Vector3(-(zx-z)/DELTA,-(zy-z)/DELTA,1).normalize();
    p.setXYZ(i,x,y,sign*(z+EPS));
    if(sign<0) n.set(n.x,n.y,-n.z);
    nrm.setXYZ(i,n.x,n.y,n.z);
  }
  p.needsUpdate=true; nrm.needsUpdate=true;
  geo.computeBoundingSphere();
}
/* ------------------------------------------------ full-body wrap (livery) */
var wrapMat=new T.MeshStandardMaterial({transparent:true,roughness:0.30,metalness:0.05,
  envMapIntensity:1.0,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-8,
  polygonOffsetUnits:-8,depthWrite:false});
var wrapSide=new T.Mesh(new T.BufferGeometry(),wrapMat);
var wrapTop=new T.Mesh(new T.BufferGeometry(),wrapMat);
wrapSide.renderOrder=3; wrapTop.renderOrder=3;
wrapSide.visible=false; wrapTop.visible=false;
wrapSide.frustumCulled=false; wrapTop.frustumCulled=false;
carGroup.add(wrapSide); carGroup.add(wrapTop);
var wrapCache=null;
var WRAP_OFF=0.006;

function buildWrapCache(){
  if(!paintMeshes.length) return;
  var SP=[],SN=[],SC=[],TP=[],TN=[];
  var a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  var e1=new T.Vector3(),e2=new T.Vector3(),fn=new T.Vector3(),vn=new T.Vector3();
  var nm=new T.Matrix3();
  paintMeshes.forEach(function(mesh){
    var g=mesh.geometry; if(!g||!g.attributes.position) return;
    var geo=g.index?g.toNonIndexed():g;
    var p=geo.attributes.position, na=geo.attributes.normal;
    if(!na) return;
    mesh.updateMatrixWorld(true);
    nm.getNormalMatrix(mesh.matrixWorld);
    for(var i=0;i<p.count;i+=3){
      a.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(p,i+1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(p,i+2).applyMatrix4(mesh.matrixWorld);
      e1.subVectors(b,a); e2.subVectors(c,a); fn.crossVectors(e1,e2);
      if(fn.lengthSq()<1e-12) continue;
      fn.normalize();
      var top=Math.abs(fn.y)>0.62;
      var cls=top?1:(Math.abs(fn.z)>0.62?2:3);
      var vs=[a,b,c];
      for(var k=0;k<3;k++){
        vn.fromBufferAttribute(na,i+k).applyMatrix3(nm);
        if(vn.lengthSq()<1e-12) vn.copy(fn);
        vn.normalize();
        var px=vs[k].x+vn.x*WRAP_OFF, py=vs[k].y+vn.y*WRAP_OFF, pz=vs[k].z+vn.z*WRAP_OFF;
        if(top){ TP.push(px,py,pz); TN.push(vn.x,vn.y,vn.z); }
        else { SP.push(px,py,pz); SN.push(vn.x,vn.y,vn.z); SC.push(cls); }
      }
    }
  });
  function mk(pos,nrm,cls){
    var geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3));
    geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(nrm),3));
    geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(pos.length/3*2),2));
    return geo;
  }
  wrapSide.geometry=mk(SP,SN,SC);
  wrapTop.geometry=mk(TP,TN,null);
  wrapCache={side:{pos:SP,cls:SC},top:{pos:TP}};
}

function updateWrapUVs(){
  if(!wrapCache) return;
  var Wm=decalState.w*decalState.scale, Hm=decalState.h*decalState.scale;
  var dx=decalState.dx, cy=decalState.cy+decalState.dy;
  var P=wrapMat.userData.uv||null;
  function fill(mesh,pos,cls){
    var uv=mesh.geometry.attributes.uv, arr=uv.array;
    for(var i=0,n=pos.length/3;i<n;i++){
      var x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2],u,v;
      var c=cls?cls[i]:1;
      if(c===1){ u=(x-dx)/Wm+0.5; u=u-Math.floor(u); v=(z)/(Hm*2.15)+0.5; }
      else if(c===2){ u=(x-dx)/Wm+0.5; v=(y-cy)/Hm+0.5; }
      else { u=z/Wm+0.5; v=(y-cy)/Hm+0.5; }
      if(P){ u=P.pu+u*P.su; v=P.pv+v*P.sv; }
      arr[i*2]=u; arr[i*2+1]=v;
    }
    uv.needsUpdate=true;
  }
  fill(wrapSide,wrapCache.side.pos,wrapCache.side.cls);
  fill(wrapTop,wrapCache.top.pos,null);
}

function refreshDecal(){
  decalL.visible=false; decalR.visible=false;
  if(!wrapMat.map){wrapSide.visible=false;wrapTop.visible=false;return;}
  if(!wrapCache) buildWrapCache();
  updateWrapUVs();
  wrapSide.visible=true;
  wrapTop.visible=decalState.both;
}

/* ------------------------------------------------------------ default art */
function defaultDesign(){
  var svg='<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="480" viewBox="0 0 1400 480">'+
  '<defs>'+
  '<linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3b21"/><stop offset="0.55" stop-color="#ff7a18"/><stop offset="1" stop-color="#ffd23f"/></linearGradient>'+
  '<linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c9ced8"/></linearGradient>'+
  '</defs>'+
  '<g opacity="0.98">'+
  '<path d="M0 300 L300 90 L390 90 L90 300 Z" fill="url(#g1)"/>'+
  '<path d="M110 400 L410 190 L470 190 L170 400 Z" fill="#ffffff" opacity="0.92"/>'+
  '<path d="M250 430 L520 250 L560 250 L290 430 Z" fill="url(#g1)" opacity="0.8"/>'+
  '</g>'+
  '<g transform="translate(700,60)">'+
  '<path d="M0 90 L34 46 L68 90 Z" fill="url(#g1)"/>'+
  '<circle cx="34" cy="150" r="58" fill="none" stroke="url(#g2)" stroke-width="7"/>'+
  '<path d="M12 150 L56 150 M34 128 L34 172" stroke="url(#g2)" stroke-width="7"/>'+
  '</g>'+
  '<text x="820" y="210" font-family="Helvetica,Arial,sans-serif" font-size="132" font-weight="800" letter-spacing="4" fill="url(#g2)">CUSTOM</text>'+
  '<text x="822" y="330" font-family="Helvetica,Arial,sans-serif" font-size="132" font-weight="800" letter-spacing="14" fill="url(#g1)">LIVERY</text>'+
  '<text x="826" y="392" font-family="Helvetica,Arial,sans-serif" font-size="34" font-weight="600" letter-spacing="10" fill="#9aa2ad">STUDIO · CAIRO</text>'+
  '</svg>';
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
var texLoader=new T.TextureLoader();
function padTexture(src){
  var iw=src.width||src.videoWidth||1, ih=src.height||src.videoHeight||1;
  var pad=Math.max(2,Math.round(Math.max(iw,ih)*0.03));
  var c=document.createElement('canvas');
  c.width=iw+pad*2; c.height=ih+pad*2;
  var g=c.getContext('2d');
  g.clearRect(0,0,c.width,c.height);
  g.drawImage(src,pad,pad,iw,ih);
  var t=new T.CanvasTexture(c);
  t.encoding=T.sRGBEncoding;
  t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  t.needsUpdate=true;
  t.userData={pu:pad/c.width,su:iw/c.width,pv:pad/c.height,sv:ih/c.height};
  return t;
}
function applyTexture(url,aspect){
  texLoader.load(url,function(tex){
    tex.encoding=T.sRGBEncoding;
    tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    var padded=padTexture(tex.image||tex);
    decalMat.map=padded; decalMat.needsUpdate=true;
    wrapMat.map=padded; wrapMat.needsUpdate=true;
    wrapMat.userData.uv=padded.userData;
    if(aspect&&aspect>0){
      decalState.w=2.05;
      decalState.h=clamp(decalState.w/aspect,0.2,1.2);
      if(decalState.h>=1.2){decalState.h=1.2; decalState.w=decalState.h*aspect;}
    }
    refreshDecal();
    document.getElementById('decalCtl').classList.add('show');
  });
}

/* -------------------------------------------------------------- interaction */
var az=0.95, pol=1.28, dist=1.0, distTarget=1.0;
var dragging=false, lastX=0, lastY=0, pointers={}, pinchStart=0, pinchDist0=0, autoSpin=true;
var velAz=0, velPol=0;
var hintEl=document.getElementById('hint');

canvas.addEventListener('pointerdown',function(e){
  canvas.setPointerCapture(e.pointerId);
  pointers[e.pointerId]={x:e.clientX,y:e.clientY};
  var n=Object.keys(pointers).length;
  if(n===1){dragging=true;lastX=e.clientX;lastY=e.clientY;velAz=0;velPol=0;autoSpin=false;hintEl.style.opacity=0;}
  else if(n===2){
    var ids=Object.keys(pointers);
    pinchStart=Math.hypot(pointers[ids[0]].x-pointers[ids[1]].x,pointers[ids[0]].y-pointers[ids[1]].y);
    pinchDist0=distTarget;
  }
});
canvas.addEventListener('pointermove',function(e){
  if(!pointers[e.pointerId])return;
  pointers[e.pointerId]={x:e.clientX,y:e.clientY};
  var ids=Object.keys(pointers);
  if(ids.length===2){
    var d=Math.hypot(pointers[ids[0]].x-pointers[ids[1]].x,pointers[ids[0]].y-pointers[ids[1]].y);
    if(pinchStart>0) distTarget=clamp(pinchDist0*(pinchStart/Math.max(d,1)),0.72,1.9);
    return;
  }
  if(!dragging)return;
  var dx=e.clientX-lastX, dy=e.clientY-lastY;
  lastX=e.clientX; lastY=e.clientY;
  az-=dx*0.0072; pol=clamp(pol-dy*0.0055,0.45,1.50);
  velAz=-dx*0.0072; velPol=-dy*0.0055;
});
function endPointer(e){ delete pointers[e.pointerId]; if(Object.keys(pointers).length===0){dragging=false;pinchStart=0;} }
canvas.addEventListener('pointerup',endPointer);
canvas.addEventListener('pointercancel',endPointer);
canvas.addEventListener('wheel',function(e){
  e.preventDefault(); distTarget=clamp(distTarget+e.deltaY*0.0009,0.72,1.9); autoSpin=false;
},{passive:false});

function fitCamera(){
  var w=canvas.clientWidth||window.innerWidth, h=canvas.clientHeight||window.innerHeight;
  var aspect=w/Math.max(h,1);
  camera.aspect=aspect;
  var vFov=camera.fov*Math.PI/180, hFov=2*Math.atan(Math.tan(vFov/2)*aspect);
  var portrait=aspect<0.85;
  var halfW=portrait?2.42:2.55, halfH=0.95;
  var d=Math.max(halfW/Math.tan(hFov/2), halfH/Math.tan(vFov/2))*(portrait?0.94:1.10);
  camera.userData.fit=d;
  target.y = portrait ? 0.46 : 0.58;
  camera.updateProjectionMatrix();
  renderer.setSize(w,h,false);
}

/* ------------------------------------------------------------------- ui */
var COLORS=[
  {n:'أسود',c:0x0d1013},{n:'أبيض',c:0xe9ebee},{n:'فضي',c:0x8f959e},
  {n:'أحمر',c:0x8e1120},{n:'أزرق',c:0x123a72},{n:'أخضر',c:0x1e4a3a}
];
var swWrap=document.getElementById('swatches');
function setPaint(hex){
  paintMats.forEach(function(m){m.color.setHex(hex);});
}
COLORS.forEach(function(col,i){
  var b=document.createElement('div');
  b.className='sw'+(i===0?' on':'');
  b.style.background='#'+col.c.toString(16).padStart(6,'0');
  b.addEventListener('click',function(){
    setPaint(col.c);
    var els=swWrap.querySelectorAll('.sw');
    for(var k=0;k<els.length;k++) els[k].classList.remove('on');
    b.classList.add('on');
  });
  swWrap.appendChild(b);
});
document.getElementById('file').addEventListener('change',function(e){
  var f=e.target.files&&e.target.files[0]; if(!f)return;
  var fr=new FileReader();
  fr.onload=function(){
    var img=new Image();
    img.onload=function(){ applyTexture(fr.result,img.width/img.height); };
    img.src=fr.result;
  };
  fr.readAsDataURL(f);
});
document.getElementById('uploadBtn').addEventListener('click',function(){document.getElementById('file').click();});
document.getElementById('resetBtn').addEventListener('click',function(){
  decalState.scale=1;decalState.dx=0;decalState.dy=0;decalState.both=true;
  document.getElementById('sScale').value=1;document.getElementById('sX').value=0;document.getElementById('sY').value=0;
  document.getElementById('both').checked=true;
  setPaint(COLORS[0].c);
  var els=swWrap.querySelectorAll('.sw');
  for(var k=0;k<els.length;k++) els[k].classList.toggle('on',k===0);
  refreshDecal();
});
document.getElementById('clearBtn').addEventListener('click',function(){
  decalMat.map=null; decalMat.needsUpdate=true;
  wrapMat.map=null; wrapMat.needsUpdate=true;
  decalL.visible=false; decalR.visible=false; wrapSide.visible=false; wrapTop.visible=false;
  document.getElementById('decalCtl').classList.remove('show');
});
document.getElementById('sScale').addEventListener('input',function(e){decalState.scale=parseFloat(e.target.value);refreshDecal();});
document.getElementById('sX').addEventListener('input',function(e){decalState.dx=parseFloat(e.target.value);refreshDecal();});
document.getElementById('sY').addEventListener('input',function(e){decalState.dy=parseFloat(e.target.value);refreshDecal();});
document.getElementById('both').addEventListener('change',function(e){decalState.both=e.target.checked;refreshDecal();});

/* ------------------------------------------------------------------ loop */
var lastT=performance.now(), started=false;
window.addEventListener('resize',fitCamera);
window.addEventListener('orientationchange',function(){setTimeout(fitCamera,180);});

var _fN=0,_fT=0,_qDone=0;
function adaptQuality(dt){
  _fN++; _fT+=dt;
  if(_fN<90) return;
  var fps=_fN/_fT;
  if(fps<34 && _qDone<2){
    _qDone++;
    if(_qDone===1){
      renderer.setPixelRatio(1.0); fitCamera();
    } else {
      key.castShadow=false; renderer.shadowMap.enabled=false;
      scene.traverse(function(o){ if(o.isMesh) o.castShadow=false; });
    }
  }
  _fN=0; _fT=0;
}
function frame(now){
  var dt=Math.min((now-lastT)/1000,0.05); lastT=now;
  if(!dragging){
    if(autoSpin) az+=dt*0.15;
    else { az+=velAz; pol=clamp(pol+velPol,0.45,1.50); velAz*=0.93; velPol*=0.93; }
  }
  dist=lerp(dist,distTarget,0.12);
  var d=(camera.userData.fit||9)*dist;
  camera.position.set(
    target.x+d*Math.sin(pol)*Math.cos(az),
    target.y+d*Math.cos(pol),
    target.z+d*Math.sin(pol)*Math.sin(az)
  );
  camera.lookAt(target);
  renderer.render(scene,camera);
  adaptQuality(dt);
  if(!started&&carReady){started=true;document.getElementById('loader').classList.add('gone');}
  requestAnimationFrame(frame);
}

/* ---------------------------------------------------------------- boot */
(function(){
  var h=(location.hash||'').replace(/^#/,''), q={};
  h.split('&').forEach(function(kv){var a=kv.split('=');if(a[0])q[a[0]]=a[1];});
  window.__q=q;
  if(q.ui==='0'){['top','panel','hint'].forEach(function(id){var e=document.getElementById(id);if(e)e.style.display='none';});}
  if(q.az)az=parseFloat(q.az);
  if(q.pol)pol=parseFloat(q.pol);
  if(q.dist)distTarget=dist=parseFloat(q.dist);
  if(q.spin==='0')autoSpin=false;
  if(q.scale)window.__scale=parseFloat(q.scale);
})();
fitCamera();
requestAnimationFrame(frame);

var loader=new T.GLTFLoader();
Promise.all(['car1.b64','car2.b64','car3.b64'].map(function(n){return fetch(n).then(function(r){return r.text();}).then(window.__b64ToBuf);})).then(function(parts){
  var total=parts.reduce(function(a,p){return a+p.byteLength;},0);
  var out=new Uint8Array(total), off=0;
  parts.forEach(function(p){out.set(new Uint8Array(p),off); off+=p.byteLength;});
  return window.__gunzip(out.buffer);
}).then(function(buf){
loader.parse(buf,'',function(gltf){
  var model=gltf.scene;
  // measure, then rotate so the car's length runs along X
  var box=new T.Box3().setFromObject(model);
  var size=new T.Vector3(); box.getSize(size);
  if(size.z>size.x) model.rotation.y=Math.PI/2;
  model.updateMatrixWorld(true);
  box.setFromObject(model); box.getSize(size);
  var c=new T.Vector3(); box.getCenter(c);
  model.position.x-=c.x; model.position.z-=c.z; model.position.y-=box.min.y;
  model.updateMatrixWorld(true);
  box.setFromObject(model); box.getSize(size);
  carDims={x0:-size.x/2,x1:size.x/2,y1:size.y};

  setupMaterials(model);
  carGroup.add(model);
  var q=window.__q||{};
  var ci=q.color?clamp(parseInt(q.color,10),0,COLORS.length-1):0;
  setPaint(COLORS[ci].c);
  var els=swWrap.querySelectorAll('.sw');
  for(var k=0;k<els.length;k++) els[k].classList.toggle('on',k===ci);
  buildWrapCache();
  carReady=true;
  if(window.__scale){decalState.scale=window.__scale;
    document.getElementById('sScale').value=String(window.__scale);}
  applyTexture(defaultDesign(),1400/480);
},function(err){
  console.log('GLTF error',err);
  document.getElementById('loader').textContent='حصل خطأ في تحميل الموديل';
});
}).catch(function(e){
  console.log('fetch error',e);
  document.getElementById('loader').textContent='حصل خطأ في تحميل الموديل';
});
setTimeout(function(){hintEl.style.opacity=0;},8000);
})();
