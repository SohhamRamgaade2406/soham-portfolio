const HX=0,HS=1/.584,HY=0,HV=-1/.977,HB=1;
// ---------- rigged hero (FBX skeleton + procedural animation)
function makeHero(fbxRoot,chImg){
 const pivot=new THREE.Group(),inner=new THREE.Group();pivot.add(inner);inner.add(fbxRoot);
 const SC=1.9;inner.scale.setScalar(SC);
 let sm=null;fbxRoot.traverse(o=>{if(o.isSkinnedMesh)sm=o});
 // front-projected skin from the concept art (swap map for the real BaseColor when available)
 const g=sm.geometry,pos=g.attributes.position,uv=new Float32Array(pos.count*2);
 for(let i=0;i<pos.count;i++){const x=pos.getX(i),yy=pos.getZ(i);uv[i*2]=.5+(x-HX)*HS;uv[i*2+1]=(yy-HY)*HV+HB}
 const nrm=g.attributes.normal;for(let i=0;i<pos.count;i++){const yy=pos.getZ(i),nz=-nrm.getY(i);if(yy>.8&&nz<-.1){uv[i*2]=.44+pos.getX(i)*.35;uv[i*2+1]=.05}}
 g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 const cvs=document.createElement('canvas');cvs.width=512;cvs.height=1024;const cx=cvs.getContext('2d');cx.fillStyle='#241c22';cx.fillRect(0,0,512,1024);cx.imageSmoothingQuality='high';cx.drawImage(chImg,0,0,512,1024);
 const id=cx.getImageData(0,0,512,1024),dd=id.data;for(let i=0;i<dd.length;i+=4){if(dd[i]>185&&dd[i+1]>185&&dd[i+2]>185){dd[i]=34;dd[i+1]=14;dd[i+2]=20}}cx.putImageData(id,0,0);
 const tx=new THREE.CanvasTexture(cvs);tx.encoding=THREE.sRGBEncoding;tx.flipY=false;tx.anisotropy=4;
 sm.material=new THREE.MeshStandardMaterial({map:tx,emissiveMap:tx,emissive:0xffffff,emissiveIntensity:.2,roughness:.78,metalness:.05,side:THREE.DoubleSide,skinning:true});
 sm.castShadow=true;sm.receiveShadow=false;sm.frustumCulled=false;
 fbxRoot.updateMatrixWorld(true);
 const b={},rest={};fbxRoot.traverse(o=>{if(o.isBone)b[o.name.replace('mixamorig','')]=o});
 for(const n in b){const o=b[n],pq=new THREE.Quaternion();if(o.parent&&o.parent.isBone)o.parent.getWorldQuaternion(pq);rest[n]={l:o.quaternion.clone(),p:pq.clone(),pi:pq.clone().invert(),pos:o.position.clone()}}
 const q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3();
 // rotate a bone by a delta expressed in model space (x right, y up, z forward); deltas compose down the chain
 const R=(n,x,y,z)=>{const o=b[n],r=rest[n];e.set(x,y,z,'XYZ');q.setFromEuler(e);o.quaternion.copy(r.pi).multiply(q).multiply(r.p).multiply(r.l)};
 const H={pivot,state:{spd:0,air:0,ph:0,t:0},bones:b};
 H.restFootY=0;
 const lerp=(a,c,t)=>a+(c-a)*t,sp3=(s,a)=>s<1?lerp(a[0],a[1],s):lerp(a[1],a[2],Math.min(1,s-1));
 H.updateProcedural=function(dt,speedTarget,airTarget){const s=H.state;
  s.spd+=(speedTarget-s.spd)*Math.min(1,dt*10);s.air+=(airTarget-s.air)*Math.min(1,dt*14);s.t+=dt;
  const w=Math.min(1,s.spd),rate=sp3(s.spd,[3,9,13.5]);s.ph+=dt*rate*(s.spd>.02?1:0);
  const A=sp3(s.spd,[0,.4,.72]),K=sp3(s.spd,[0,.6,1.25]),AS=sp3(s.spd,[0,.38,.7]),EL=sp3(s.spd,[.12,.26,1.2]),LN=sp3(s.spd,[0,.04,.3]),BOB=sp3(s.spd,[0,.022,.05]);
  const ph=s.ph,sL=Math.sin(ph),sR=Math.sin(ph+Math.PI),br=Math.sin(s.t*1.7),ai=s.air,gnd=1-ai;
  // legs
  const leg=(side,sn)=>{const c=Math.cos(side==='L'?ph:ph+Math.PI);
   const th=(-A*sn-.1*sp3(s.spd,[0,0,1]))*gnd+(-.85*ai),kn=(K*(.12+.88*Math.max(0,Math.cos((side==='L'?ph:ph+Math.PI)-.25)))*gnd+1.15*ai);
   R(side==='L'?'LeftUpLeg':'RightUpLeg',th,0,side==='L'?-.04:.04);
   R(side==='L'?'LeftLeg':'RightLeg',kn,0,0);
   R(side==='L'?'LeftFoot':'RightFoot',-(th+kn)*.8+.12*ai,0,0);};
  leg('L',sL);leg('R',sR);
  // hips / spine
  const hb=H.bones.Hips,rp=rest.Hips.pos;hb.position.set(rp.x,rp.y,rp.z-(BOB*(1-Math.abs(Math.cos(ph)))*gnd)/SC);
  R('Hips',LN*.35*(1-ai),-.18*A*sL*gnd,.05*A*sL*gnd);
  R('Spine',LN*.35+.012*br*(1-w),.12*A*sL*gnd,0);R('Spine1',LN*.35+.015*br*(1-w),.1*A*sL*gnd,0);R('Spine2',LN*.3+.02*br*(1-w),.08*A*sL*gnd,0);
  R('Neck',-LN*.45,-.06*A*sL*gnd,0);R('Head',-LN*.4+.015*Math.sin(s.t*.9)*(1-w),0,0);
  // arms: lower from A-pose, swing, bend
  const arm=(side,sn)=>{const L=side==='L',nm=L?'Left':'Right';
   const lower=.55*(L?-1:1);
   R(nm+'Shoulder',0,0,0);
   R(nm+'Arm',-AS*sn*gnd-1.05*ai,0,lower*gnd+(L?.5:-.5)*ai+.03*br*(L?1:-1)*(1-w));
   R(nm+'ForeArm',-(EL+.35*ai+.04*br*(1-w)),0,0);
   R(nm+'Hand',0,0,0);};
  arm('L',sR);arm('R',sL);
  fbxRoot.updateMatrixWorld(true);
  if(ai<.5){let lo=1e9;['LeftFoot','RightFoot','LeftToeBase','RightToeBase'].forEach(n=>{b[n].getWorldPosition(v);lo=Math.min(lo,v.y)});}
 };
 H.anim=(typeof makeAnimController==='function')?makeAnimController(fbxRoot):null;
 // Mixamo clips drive the skeleton; the legacy procedural rig is only a fallback if the clips are unavailable.
 H.update=function(dt,speed,air,x){if(H.anim)return H.anim.update(dt,speed,air,x);
  const nominal=(x&&x.legacy)?speed:(speed<.15?0:(speed>4.6?2:1));return H.updateProcedural(dt,nominal,air?1:0)};
 return H;
}
const $=i=>document.getElementById(i),V=(x,y,z)=>new THREE.Vector3(x,y,z);
let sd=7;const rn=()=>(sd=sd*16807%2147483647)/2147483647,rr=(a,b)=>a+rn()*(b-a);

window.onerror=m=>{if(mode==='load')bootFail('Error: '+m);const e=document.createElement('div');e.id='err';e.textContent='Error: '+m;document.body.appendChild(e)};
const cv=$('cv');let R;try{R=new THREE.WebGLRenderer({canvas:cv,antialias:true,preserveDrawingBuffer:true})}catch(e){document.body.innerHTML='<div style="padding:8vh 8vw;max-width:760px;font:500 1.2rem/1.6 Georgia,serif;color:#e6dccb"><h2 style="font-weight:400;letter-spacing:.2em;margin-bottom:18px">WebGL is required</h2><p>This game renders in 3D with WebGL, which this browser or device did not provide. Try the latest Chrome, Edge or Safari, make sure hardware acceleration is enabled in the browser settings, and update your graphics drivers.</p></div>';throw e}
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.25;R.outputEncoding=THREE.sRGBEncoding;
const S=new THREE.Scene();S.fog=new THREE.FogExp2(0x0d0f1c,.007);
const C=new THREE.PerspectiveCamera(60,1,.1,1200);
let QL=2,HQ=true;function rs(){R.setPixelRatio(QL===2?Math.min(devicePixelRatio,1.5):(QL===1?1:.75));R.setSize(innerWidth,innerHeight);C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix();window.POSTX&&POSTX.resize()}addEventListener('resize',rs);rs();
// ---------- procedural textures
function tex(fn,s=256,srgb=true){const c=document.createElement('canvas');c.width=c.height=s;fn(c.getContext('2d'),s);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;if(srgb)t.encoding=THREE.sRGBEncoding;return t}
function speck(c,s,n,a){for(let i=0;i<n;i++){const v=rn()*90|0;c.fillStyle=`rgba(${v},${v},${v+8},${a})`;c.fillRect(rn()*s,rn()*s,2,2)}}
const stoneT=tex((c,s)=>{c.fillStyle='#2a2830';c.fillRect(0,0,s,s);for(let r=0;r<4;r++){let x=(r%2)*s/8;while(x<s){const w=s/4+rn()*s/9,v=70+rn()*40|0;c.fillStyle=`rgb(${v},${v-2},${v+9})`;c.fillRect(x+2,r*s/4+2,w-4,s/4-4);x+=w}}speck(c,s,3000,.3);c.strokeStyle='#0008';for(let i=0;i<10;i++){c.beginPath();let x=rn()*s,y=rn()*s;c.moveTo(x,y);for(let k=0;k<5;k++)c.lineTo(x+=rr(-14,14),y+=rr(4,16));c.stroke()}for(let i=0;i<14;i++){c.fillStyle='rgba(40,70,40,.25)';c.beginPath();c.arc(rn()*s,rn()*s,rr(5,18),0,7);c.fill()}});
const floorT=tex((c,s)=>{c.fillStyle='#17161b';c.fillRect(0,0,s,s);for(let i=0;i<4;i++)for(let j=0;j<4;j++){const v=60+rn()*38|0;c.fillStyle=`rgb(${v+6},${v-4},${v+2})`;c.fillRect(i*s/4+3,j*s/4+3,s/4-6,s/4-6)}speck(c,s,4000,.35);for(let i=0;i<8;i++){c.fillStyle='rgba(90,20,24,.18)';c.beginPath();c.arc(rn()*s,rn()*s,rr(6,22),0,7);c.fill()}});
const cliffT=tex((c,s)=>{c.fillStyle='#35323a';c.fillRect(0,0,s,s);for(let y=0;y<s;y+=6){const v=40+rn()*40|0;c.fillStyle=`rgb(${v},${v-3},${v+8})`;c.fillRect(0,y,s,5)}speck(c,s,5000,.4);for(let i=0;i<30;i++){c.fillStyle='rgba(50,80,40,.3)';c.fillRect(rn()*s,rn()*s*.4,rr(8,30),3)}});
const glowT=tex((c,s)=>{const g=c.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);g.addColorStop(0,'#fff');g.addColorStop(.25,'#fffa');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,s,s)},128,false);
const sigT=tex((c,s)=>{c.clearRect(0,0,s,s);c.strokeStyle='#ff3a4a';c.shadowColor='#f22';c.shadowBlur=14;c.lineWidth=4;[240,214,180,120,70].forEach((r,i)=>{c.lineWidth=i%2?2:5;c.beginPath();c.arc(s/2,s/2,r,0,7);c.stroke()});c.lineWidth=2;for(let i=0;i<24;i++){const a=i/24*6.283;c.beginPath();c.moveTo(s/2+Math.cos(a)*180,s/2+Math.sin(a)*180);c.lineTo(s/2+Math.cos(a)*214,s/2+Math.sin(a)*214);c.stroke()}for(let i=0;i<3;i++){const a=i*2.094-1.57;c.lineTo(0,0);c.beginPath();c.moveTo(s/2+Math.cos(a)*120,s/2+Math.sin(a)*120);c.lineTo(s/2+Math.cos(a+2.094)*120,s/2+Math.sin(a+2.094)*120);c.lineTo(s/2+Math.cos(a+4.188)*120,s/2+Math.sin(a+4.188)*120);c.closePath();c.stroke()}},512,false);
const skyT=tex((c,s)=>{const g=c.createLinearGradient(0,0,0,s);g.addColorStop(0,'#04050a');g.addColorStop(.5,'#0b0d1c');g.addColorStop(.78,'#251528');g.addColorStop(1,'#0a0a14');c.fillStyle=g;c.fillRect(0,0,s,s);for(let i=0;i<260;i++){c.fillStyle=`rgba(255,230,230,${rn()*.7})`;c.fillRect(rn()*s,rn()*s*.55,1.5,1.5)}},512);
const M=o=>new THREE.MeshStandardMaterial(o);
const stone=M({map:stoneT,bumpMap:stoneT,bumpScale:2,roughness:.92,color:0xc4c0d2}),floorM=M({map:floorT,bumpMap:floorT,bumpScale:2,roughness:.88,color:0xcdbfc8}),
cliffM=M({map:cliffT,bumpMap:cliffT,bumpScale:4,roughness:1,flatShading:true,color:0x9a94a6}),clothM=M({color:0x8a1020,roughness:.9,side:THREE.DoubleSide}),
statueM=M({map:stoneT,roughness:.8,color:0xe0d8e0}),darkM=M({color:0x202026,metalness:.8,roughness:.45}),
winM=new THREE.MeshBasicMaterial({color:0xd8202c,side:THREE.DoubleSide}),flameM=new THREE.MeshBasicMaterial({color:0xff8a30}),
sigM=new THREE.MeshBasicMaterial({map:sigT,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.55});
// ---------- builders
const cols=[],T=[],BN=[],IT=[],FOG=[];
function B(w,h,d,x,y0,z,m=stone,ry=0,rz=0){const g=new THREE.BoxGeometry(w,h,d),u=g.attributes.uv,k=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];for(let i=0;i<24;i++){const f=k[i>>2];u.setXY(i,u.getX(i)*f[0]/3,u.getY(i)*f[1]/3)}const o=new THREE.Mesh(g,m);o.position.set(x,y0+h/2,z);o.rotation.set(0,ry,rz);o.castShadow=o.receiveShadow=true;S.add(o);return o}
function mesh(g,m,x,y,z,sh=true){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=sh;S.add(o);return o}
function glow(x,y,z,sz,col=0xff6a2a,op=.8){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowT,color:col,blending:THREE.AdditiveBlending,depthWrite:false,opacity:op,fog:false}));s.position.set(x,y,z);s.scale.set(sz,sz,1);S.add(s);return s}
function pillar(x,z,h,y0=0,w=1.8,col=true){B(w,h,w,x,y0,z);B(w*1.35,.5,w*1.35,x,y0+h,z);B(w*1.25,.5,w*1.25,x,y0,z);if(col)cols.push({x,z,r:w*.8})}
function spire(x,y,z,r,h){const o=mesh(new THREE.ConeGeometry(r,h,4),stone,x,y+h/2,z);o.rotation.y=.785}
function brazier(x,y,z){mesh(new THREE.CylinderGeometry(.3,.4,1.1,8),darkM,x,y+.55,z);mesh(new THREE.CylinderGeometry(.65,.3,.45,10),darkM,x,y+1.3,z);const f=mesh(new THREE.ConeGeometry(.42,1.2,6),flameM,x,y+1.9,z,false);const g=glow(x,y+2,z,4.5);T.push({x,y:y+2,z,f,g,p:rr(0,6)})}
function banner(x,y,z,ry,h=4.5){const o=mesh(new THREE.PlaneGeometry(1.5,h),clothM,x,y-h/2,z,false);o.rotation.y=ry;BN.push({o,p:rr(0,6),ry});const t=mesh(new THREE.CylinderGeometry(.06,.06,1.8,5),darkM,x,y,z,false);t.rotation.z=1.57;t.rotation.y=ry}
function archG(w,h){const s=new THREE.Shape();s.moveTo(-w/2,0);s.lineTo(-w/2,h*.6);s.quadraticCurveTo(-w/2,h*.92,0,h);s.quadraticCurveTo(w/2,h*.92,w/2,h*.6);s.lineTo(w/2,0);return new THREE.ShapeGeometry(s)}
function rocks(x,z,top,n,sz,spread){for(let i=0;i<n;i++){const r=rr(sz*.6,sz*1.4),dx=rr(-spread,spread),yy=rr(2,sz*5),dz=rr(-spread,spread),sy=rr(1,2);const o=mesh(new THREE.DodecahedronGeometry(r,0),cliffM,x+dx,top-2.3-r*sy*1.05-yy*.6,z+dz);o.scale.set(1,sy,1);o.rotation.set(rn()*3,rn()*3,rn()*3)}}
function wall(x0,x1,z,y0,h=1.3,gap=.25){for(let x=x0;x<x1;x+=2.2){if(rn()<gap)continue;B(2.1,rr(h*.6,h),.8,x,y0,z,stone,rr(-.05,.05));cols.push({x:x+1,z,r:.5})}}
function rubble(x0,x1,zh,y0,n){for(let i=0;i<n;i++){const s=rr(.3,1.2);B(s,s*rr(.4,.9),s*rr(.6,1.3),rr(x0,x1),y0,rr(-zh,zh),rn()<.5?stone:floorM,rn()*3)}}
function slab(x0,x1,zh,top,th=2){B(x1-x0,th,zh*2,(x0+x1)/2,top-th,0,floorM)}
// ---------- level
const GP=[[-12,8,9,0],[8,58,6,0],[70,106,14,5],[106,126,4,5],[126,170,18,5],[170,190,4,5]];
function G(x,z){const a=Math.abs(z);for(const p of GP)if(x>=p[0]&&x<p[1])return a<p[2]?p[3]:null;if(x>=58&&x<70)return a<5?(Math.floor(x-58)+1)*5/12:null;return Math.hypot(x-212,z)<24?5:null}
const hit=(x,z)=>cols.some(c=>Math.hypot(x-c.x,z-c.z)<c.r+.4);
function level1(){GP.slice(0,2).forEach(p=>slab(p[0],p[1],p[2],p[3]));
 [-5.2,5.2].forEach(z=>{pillar(-4,z,12,0,2.4);spire(-4,12.8,z,1.3,4)});
 const ar=mesh(new THREE.TorusGeometry(5.2,.75,8,24,Math.PI),stone,-4,8,0);ar.rotation.y=1.5708;ar.scale.y=1.3;
 B(2.4,5,5,-4,0,-8.5);B(2.2,3,3,-4,0,8.8,stone,.3);wall(-12,-4,-8.5,0,3,.4);wall(-12,-4,8.5,0,2.5,.4);pillar(-10,-7.5,6);pillar(-9,7.5,4);
 for(let x=14;x<58;x+=8)[-1,1].forEach(s=>{if(rn()<.8){pillar(x+rr(-1,1),s*5.6,rr(3,9));if(rn()<.5)banner(x,rr(5,7),s*4.6,s>0?3.14:0)}});
 wall(8,58,5.9,0,1.2,.3);wall(8,58,-5.9,0,1.2,.3);rubble(-10,56,5.5,0,70);
 brazier(-8,0,-6.5);brazier(4,0,6);brazier(26,0,-5);brazier(46,0,5);banner(-4,10,-4,0,6);banner(-4,10,4,0,6);banner(-10,7,-7.5,0);
 rocks(0,0,0,16,5,8);rocks(25,0,0,22,6,7);rocks(48,0,0,18,6,7);
 for(let i=0;i<12;i++){const h=(i+1)*5/12;B(1,h,10,58.5+i,0,0,i%2?stone:floorM)}wall(58,70,5.2,0,1.2,.5);
 IT.push({x:-4,z:0,y:2,k:'Fallen Gate',p:'Inspect the Fallen Gate',h:'The Fallen Gate',b:'Once the sworn threshold of the Elven kingdom, its arch now holds only ash and crimson cloth. Every banner bears the same sigil: an oath that no living hand remembers.'},
 {x:30,z:-4.2,y:1.2,k:'Magical stone',p:'Activate the magical stone',h:'The Ember Stone',b:'The stone drinks your touch and answers. Every brazier along the causeway flares as the old wards wake. The way ahead burns brighter.',fx:'flare'});
 mesh(new THREE.CylinderGeometry(.5,.7,1.2,6),stone,30,.6,-4.2);}
function level2(){slab(70,106,14,5);B(36,1,.01,88,5,0,floorM);const s=mesh(new THREE.PlaneGeometry(26,26),sigM,88,5.05,0,false);s.rotation.x=-1.5708;
 for(let a=0;a<12;a++){const t=a/12*6.283;if(a%3==0)brazier(88+Math.cos(t)*12,5,Math.sin(t)*12)}
 [-1,1].forEach(s=>{wall(70,106,s*13.6,5,1.8,.1);B(.01,.01,.01,0,0,0)});
 [[72,-12.5],[72,12.5],[104,-12.5],[104,12.5]].forEach(([x,z],i)=>{pillar(x,z,12+i%2*5,5,2.6);spire(x,22+i%2*5,z,1.8,6);banner(x,16,z+(z>0?-1.5:1.5),0,6)});
 const ar=mesh(new THREE.TorusGeometry(5,.7,8,24,Math.PI),stone,104,5+8,0);ar.rotation.y=1.5708;ar.scale.y=1.4;pillar(104,-5,9,5);pillar(104,5,9,5);spire(104,15,-5,1,6);spire(104,15,5,1,6);
 rocks(88,0,5,34,7,14);const c=mesh(new THREE.ConeGeometry(18,38,7),cliffM,88,-16,0);c.rotation.x=3.1416;rubble(71,105,12,5,35);
 IT.push({x:88,z:0,y:6,k:'Hidden symbol',p:'Examine the hidden symbol',h:'The Oath Sigil',b:'Beneath the dust, concentric rings of an eclipse. The sigil pulses faintly red, an oath carved to bind a guardian who never slept.',fx:'sigil'});}
function level3(){slab(106,126,4,5);slab(170,190,4,5);[116,180].forEach(x=>[-3.6,3.6].forEach(z=>{const a=mesh(new THREE.TorusGeometry(9,.8,8,20,Math.PI),stone,x,-5,z);wall(x-10,x+10,z*1.08,5,1.4,.15)}));rocks(116,0,4,18,5,9);rocks(180,0,4,18,5,9);
 for(let x=108;x<126;x+=6)brazier(x,5,3.2);}
function cathedral(){const cx=150,cz=-29,y=5;slab(126,170,18,5);B(30,24,22,cx,y,cz);B(32,1.2,24,cx,y+24,cz,darkM);const roof=mesh(new THREE.ConeGeometry(21,14,4),darkM,cx,y+31,cz);roof.rotation.y=.785;roof.scale.z=.8;
 [-17,17].forEach(o=>{B(7,34,7,cx+o,y,-20);for(let k=0;k<4;k++)spire(cx+o+(k%2?2.6:-2.6),y+34,-20+(k<2?-2.6:2.6),.9,5);spire(cx+o,y+34,-20,2,12)});
 spire(cx,y+38,cz,1.6,16);for(let i=-2;i<=2;i++){const w=mesh(archG(2.6,i==0?15:11),winM,cx+i*5.2,y+2,-17.95,false);}
 const rose=mesh(new THREE.CircleGeometry(3,24),new THREE.MeshBasicMaterial({color:0xff8a40}),cx,y+19,-17.9,false);glow(cx,y+19,-16,14,0xff5a30,.5);glow(cx,y+8,-16,16,0xd0202a,.45);
 for(let i=-1;i<=1;i+=2)for(let k=0;k<4;k++)B(1.6,16,1.6,cx+i*15.5,y,-26+k*4.5,stone);
 for(let i=0;i<4;i++){const x=cx-10+i*6.7;B(1.8,1.2,1.8,x,y,-14);const b=mesh(new THREE.CylinderGeometry(.35,.6,3,8),statueM,x,y+2.7,-14);mesh(new THREE.SphereGeometry(.4,10,8),statueM,x,y+4.6,-14);const sh=mesh(new THREE.BoxGeometry(1.4,.4,.5),statueM,x,y+4,-14);cols.push({x,z:-14,r:1.1})}
 for(let x=130;x<168;x+=7)[-1,1].forEach(s=>{if(rn()<.9){pillar(x,s*16,rr(5,9),5);if(rn()<.5)banner(x,12,s*15,s>0?3.14:0)}});
 for(let x=132;x<168;x+=9){brazier(x,5,-10);brazier(x,5,10)}rubble(127,169,16,5,40);wall(126,170,17.6,5,1.6,.2);wall(126,170,-17.6,5,1.6,.2);
 rocks(148,0,5,40,8,22);const c=mesh(new THREE.ConeGeometry(26,46,8),cliffM,148,-18,0);c.rotation.x=3.1416;
 IT.push({x:140,z:-11,y:2,k:'Ancient statue',p:'Inspect the ancient statue',h:'The Weeping Guardian',b:'Four sentinels of the Elven court, faces worn smooth. Their hands once held the lanterns that guided pilgrims. The cathedral behind them still glows.'});}
function arena(){const c=mesh(new THREE.CylinderGeometry(24,24,2,56),floorM,212,4,0);c.material=floorM;const s=mesh(new THREE.PlaneGeometry(44,44),sigM,212,5.06,0,false);s.rotation.x=-1.5708;s.material=sigM;
 for(let i=0;i<14;i++){const a=i/14*6.283;if(Math.abs(a-3.14)<.2)continue;pillar(212+Math.cos(a)*22.2,Math.sin(a)*22.2,rr(5,13),5,1.8);if(i%2==0)brazier(212+Math.cos(a)*19,5,Math.sin(a)*19)}
 B(18,34,8,242,5,0);const d=mesh(archG(7,14),winM,237.9,5,0,false);d.rotation.y=-1.5708;glow(236,12,0,22,0xff2a3a,.7);[-7,7].forEach(z=>{B(4,40,4,242,5,z*1.3);spire(242,45,z*1.3,2,10)});spire(242,39,0,3,16);cols.push({x:241,z:0,r:3});
 rocks(212,0,5,46,8,22);const k=mesh(new THREE.ConeGeometry(28,50,9),cliffM,212,-20,0);k.rotation.x=3.1416;
 IT.push({x:222,z:0,y:6,k:'Eclipse Arena',p:'Face the Eclipse Arena',h:'The Eclipse Arena',b:'The final ring. Above it the sun is devoured by a red halo, and the great door waits. Whatever guards it has waited a thousand years for you.',fx:'end'});}
function sky(){const d=mesh(new THREE.SphereGeometry(700,24,16),new THREE.MeshBasicMaterial({map:skyT,side:THREE.BackSide,fog:false}),110,0,0,false);
 const ring=mesh(new THREE.TorusGeometry(70,3.2,12,64),new THREE.MeshBasicMaterial({color:0xff2a38,fog:false}),420,150,-110,false);ring.lookAt(110,10,0);const disc=mesh(new THREE.CircleGeometry(68,48),new THREE.MeshBasicMaterial({color:0x020204,fog:false}),420,150,-110,false);disc.lookAt(110,10,0);glow(420,150,-110,320,0xff1a2a,.55);
 for(let i=0;i<16;i++){const o=mesh(new THREE.DodecahedronGeometry(rr(4,10),0),cliffM,rr(-40,260),rr(-30,60),rr(-90,-30)*(i%2?1:-1));o.scale.y=rr(1,2.4);rocks(o.position.x,o.position.z,o.position.y,2,3,3)}
 const ft=tex((c,s)=>{const g=c.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);g.addColorStop(0,'rgba(255,255,255,.7)');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,s,s)},128,false);
 for(let i=0;i<34;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:ft,color:0x5a4a7a,transparent:true,opacity:rr(.15,.3),depthWrite:false}));s.position.set(rr(-30,250),rr(-14,1),rr(-45,45));s.scale.set(rr(40,80),rr(14,26),1);s.userData.x=s.position.x;s.userData.p=rr(0,6);S.add(s);FOG.push(s)}}
// ---------- lights / player / fx
const dl=new THREE.DirectionalLight(0x8294ff,1.25);dl.castShadow=true;dl.shadow.mapSize.set(2048,2048);Object.assign(dl.shadow.camera,{left:-45,right:45,top:45,bottom:-45,near:1,far:140});dl.shadow.bias=-.0005;S.add(dl,dl.target);
S.add(new THREE.HemisphereLight(0x4a5590,0x2a1418,.85));const rim=new THREE.DirectionalLight(0xff3a3a,.32);rim.position.set(80,24,-60);S.add(rim);
const PL=[];for(let i=0;i<6;i++){const l=new THREE.PointLight(0xff6a30,2,26,2);S.add(l);PL.push(l)}
const spr=new THREE.Group();S.add(spr);let HERO=null,fcur=0,J=null,jt=0,jsi=-1;
const blob=mesh(new THREE.CircleGeometry(.6,16),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.5,depthWrite:false}),0,0,0,false);blob.rotation.x=-1.5708;
const EP=160,eg=new THREE.BufferGeometry(),ea=new Float32Array(EP*3),ev=[];for(let i=0;i<EP;i++){ea.set([rr(-16,16),rr(0,14),rr(-16,16)],i*3);ev.push(rr(.4,1.2))}eg.setAttribute('position',new THREE.BufferAttribute(ea,3));
const emb=new THREE.Points(eg,new THREE.PointsMaterial({size:.16,color:0xff8a3a,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));emb.frustumCulled=false;S.add(emb);
const markers=[];
// ---------- state
const P={x:-8,y:0,z:0,vy:0};let yaw=0,pitch=.3,gr=true,mode='load',tour=null,loop=false,flare=0,done=false,paused=false,panelOpen=false,locked=false,drag=false,cpt={x:-8,z:0,y:0,n:'Fallen Gate'},clock=0,moving=false,fovT=60,photoOn=false,curI=null,sigBoost=0;
const k={};const cps=[{x:-8,n:'Fallen Gate'},{x:82,n:'Sigil Platform'},{x:150,n:'Cathedral Courtyard'},{x:196,n:'Eclipse Arena'}];
const OBJ=[[8,'Pass beneath the Fallen Gate'],[58,'Cross the ruined causeway'],[70,'Climb the grand staircase'],[106,'Awaken the sigil on the platform'],[170,'Cross to the Elven Cathedral Courtyard'],[999,'Reach the Eclipse Arena']];
function toast(t,s=''){const e=$('toast');e.innerHTML=t+(s?`<small>${s}</small>`:'');e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),3200)}
function showPanel(i){panelOpen=true;$('pk').textContent=i.k.toUpperCase();$('ph').textContent=i.h;$('pb').textContent=i.b;$('panel').hidden=false;if(i.fx==='flare'){flare=8;toast('The wards awaken','Torches blaze')}if(i.fx==='sigil')sigBoost=1;i.seen=true;if(i.fx==='end')done=true}
function closePanel(){panelOpen=false;$('panel').hidden=true;if(done&&!closePanel.d){closePanel.d=1;toast('Level Complete','Fallen Gate cleared')}}
function respawn(c=cpt){P.x=c.x;P.z=c.z;P.y=G(c.x,c.z)||0;P.vy=0}
// tour
const WP=[[-34,11,24,-4,6,0,'Fallen Gate','The ruined entrance'],[16,8,-17,34,2,0,'The Ruined Pathway','A causeway of broken stone'],[56,17,24,88,6,0,'The Sigil Platform','Elevated ritual circle'],[92,14,20,104,14,-4,'Gothic Towers','Spires above the abyss'],[134,11,12,150,17,-30,'Elven Cathedral Courtyard','Level 4 preview · environment only'],[184,13,22,212,9,0,'Eclipse Arena','Level 5 preview · environment only'],[40,105,125,112,0,0,'The Complete Environment','One continuous ruin, three landmarks']];
const cpC=new THREE.CatmullRomCurve3(WP.map(w=>V(w[0],w[1],w[2])),false,'centripetal'),clC=new THREE.CatmullRomCurve3(WP.map(w=>V(w[3],w[4],w[5])),false,'centripetal');
let tt=0,tli=-1;const sm=x=>x*x*(3-2*x);
function startTour(lp){J=null;loop=lp;tt=0;tli=-1;setMode('tour');$('end').hidden=true;$('tp').textContent=lp?'Cinematic camera · Esc to return':'Jury presentation · Esc to exit · H hide labels · K capture'}
function tourUpd(dt){if(J)return juryUpd(dt);if(loop)return loopUpd(dt);tt+=dt;const N=WP.length,SEG=8;let seg=Math.floor(tt/SEG);if(seg>=N-1){if(loop){tt=0;seg=0}else{seg=N-1;tt=(N-1)*SEG}}
 const lo=seg>=N-1?SEG:tt-seg*SEG,s=seg>=N-1?1:sm(Math.min(1,Math.max(0,(lo-1.5)/5.5))),u=Math.min(1,(seg+s)/(N-1));C.position.copy(cpC.getPoint(u));C.lookAt(clC.getPoint(u));
 const li=seg>=N-1?N-1:(s<.5?seg:seg+1);if(li!==tli){tli=li;const w=WP[li];$('ls').textContent='0'+(li+1)+' / 0'+N;$('lh').textContent=w[6];$('lp').textContent=w[7];const l=$('lab');l.classList.remove('go');void l.offsetWidth;l.classList.add('go')}
 if(seg>=N-1&&!loop&&tt>=(N-1)*SEG)$('end').hidden=false}
function setMode(m){mode=m;$('hud').hidden=!(m==='play'||m==='photo');$('tour').hidden=!(m==='tour');$('intro').hidden=m!=='intro';$('cross').hidden=m!=='play';$('pause').hidden=m!=='pause';if(m==='tour'||m==='play'||m==='photo')$('intro').hidden=true;if(m!=='play'&&document.pointerLockElement)document.exitPointerLock();spr.visible=blob.visible=(m==='play'||m==='photo'||m==='pause')}
function play(){setMode('play');$('hud').hidden=false;try{const p=cv.requestPointerLock();if(p&&p.catch)p.catch(()=>{})}catch(e){}if(!play.s){play.s=1;respawn();toast('Fallen Gate','Level 01 · Start Area')}}
function pause(){if(mode!=='play')return;setMode('pause');$('hud').hidden=false}
// input
addEventListener('keydown',e=>{const c=e.code;k[c]=true;if(c==='Space'&&!e.repeat)jumpBuf=.12;if(e.key==='Shift'||c==='ShiftLeft'||c==='ShiftRight')k.shift=true;
 if(mode==='intro')return;if(panelOpen){if(c==='KeyE'||c==='Enter'||c==='Escape')closePanel();return}
 if(c==='Escape'){if(mode==='play')pause();else if(mode==='tour'||mode==='photo'){mode==='photo'?(photoOn=false,play()):(J=null,$('panel').hidden=true,$('panel').querySelector('em').style.display='',document.body.classList.remove('nohud'),P.x<-1e8||setMode('intro'),$('intro').hidden=false,mode='intro')}else if(mode==='pause')resume()}
 if(c==='KeyH')document.body.classList.toggle('nohud');
 if(c==='KeyK'&&(mode==='tour'||mode==='photo'))shot();
 if(mode==='play'){if(c==='KeyE'&&curI){showPanel(curI)}if(c==='KeyR'){respawn();toast('Returned to checkpoint',cpt.n)}if(c==='KeyC')startTour(true);if(c==='KeyP'){setMode('photo');photoOn=true;yaw=Math.atan2(C.getWorldDirection(V(0,0,0)).z,C.getWorldDirection(V(0,0,0)).x);toast('Photo mode','WASD/QE move · wheel zoom · H hide HUD · K capture')}if(c==='KeyM')$('map').hidden=!$('map').hidden}
 else if(mode==='photo'&&c==='KeyP'){setMode('play');cv.requestPointerLock&&cv.requestPointerLock();}
 else if(mode==='tour'&&loop&&c==='KeyC'){setMode('play')}
 if(c==='Space')e.preventDefault()});
addEventListener('keyup',e=>{k[e.code]=false;if(e.key==='Shift'||e.code==='ShiftLeft'||e.code==='ShiftRight')k.shift=false});addEventListener('blur',()=>{for(const c in k)k[c]=false;if(mode==='play')pause()});
addEventListener('mousemove',e=>{if(!(locked||drag)||(mode!=='play'&&mode!=='photo')||panelOpen)return;const cx_=window.CAMX,ms=cx_?cx_.sens:1,pl=cx_?cx_.pitchLim():[-.3,1.2];yaw+=e.movementX*.0025*ms;pitch=Math.max(pl[0],Math.min(pl[1],pitch+e.movementY*.002*ms*(cx_&&cx_.invY?-1:1)))});
cv.addEventListener('mousedown',()=>{drag=true;if(mode==='play'&&!locked)try{cv.requestPointerLock()}catch(e){}});addEventListener('mouseup',()=>drag=false);
addEventListener('wheel',e=>{if(mode==='photo'){fovT=Math.max(20,Math.min(90,fovT+e.deltaY*.03))}});
document.addEventListener('pointerlockchange',()=>{const was=locked;locked=document.pointerLockElement===cv;if(was&&!locked&&mode==='play'){panelOpen?0:pause()}});
function resume(){setMode('play');try{const p=cv.requestPointerLock();if(p&&p.catch)p.catch(()=>{})}catch(e){}}
function shot(){(window.POSTX?POSTX.render():R.render(S,C));const a=document.createElement('a');a.download='fallen-gate.png';a.href=cv.toDataURL('image/png');a.click();toast('Captured')}
addEventListener('mousedown',()=>{if(mode==='intro')$('intro').classList.add('sk')});addEventListener('keydown',()=>{if(mode==='intro')$('intro').classList.add('sk')});
$('bPlay').onclick=()=>{play()};$('bTour').onclick=()=>startJury();$('bRe').onclick=()=>startJury();$('bEn').onclick=()=>{J=null;$('panel').hidden=true;$('panel').querySelector('em').style.display='';respawn(cps[0]);play()};
$('bRes').onclick=resume;$('bRst').onclick=()=>{cpt=Object.assign({y:0,z:0},cps[0]);done=false;closePanel.d=0;respawn();resume();toast('Level restarted')};$('bMenu').onclick=()=>{setMode('intro')};
function applyQuality(){HQ=QL>0;dl.castShadow=QL>0;if(dl.shadow.map){dl.shadow.map.dispose();dl.shadow.map=null}dl.shadow.mapSize.set(QL===2?2048:1024,QL===2?2048:1024);PL.forEach((l,i)=>l.visible=i<[2,4,6][QL]);emb.visible=QL>0;$('bQ').textContent='Quality: '+['Low','Medium','High'][QL];S.traverse(o=>{if(o.material)o.material.needsUpdate=true});window.POSTX&&POSTX.quality(QL);rs()}
$('bQ').onclick=()=>{QL=(QL+2)%3;applyQuality()};
$('panel').onclick=()=>closePanel();
// map
const mc=$('map'),mx=mc.getContext('2d');function drawMap(){mx.clearRect(0,0,520,140);const X=x=>(x+12)/260*500+10,Z=z=>70+z*1.4;mx.fillStyle='#8a889266';GP.forEach(p=>mx.fillRect(X(p[0]),Z(-p[2]),X(p[1])-X(p[0]),p[2]*2.8));mx.fillRect(X(58),Z(-5),X(70)-X(58),14);mx.beginPath();mx.arc(X(212),70,34,0,7);mx.fill();mx.font='16px sans-serif';mx.fillStyle='#ff9a45';[[-4,'Gate'],[148,'Cathedral'],[212,'Arena']].forEach(a=>mx.fillText(a[1],X(a[0])-20,20));mx.fillStyle='#ff2a3a';mx.beginPath();mx.arc(X(P.x),Z(P.z),6,0,7);mx.fill()}
// loop
let last=performance.now();
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1e3);last=now;clock+=dt;
 if(mode==='load'){(window.POSTX?POSTX.render():R.render(S,C));return}
 if(mode==='intro'){C.position.set(-34+Math.sin(clock*.12)*6,10+Math.sin(clock*.2)*1.5,20+Math.cos(clock*.1)*3);C.lookAt(70,14,-2)}
 else if(mode==='tour')tourUpd(dt);
 else if(mode==='gdd'&&window.gddFrame)gddFrame(dt);
 else if(mode==='play'&&!panelOpen)upd(dt);
 else if(mode==='photo'&&!panelOpen){const f=(k.KeyW?1:0)-(k.KeyS?1:0),r=(k.KeyD?1:0)-(k.KeyA?1:0),u=(k.KeyE?1:0)-(k.KeyQ?1:0),sp=(k.shift?30:10)*dt;C.position.x+=(Math.cos(yaw)*f-Math.sin(yaw)*r)*sp;C.position.z+=(Math.sin(yaw)*f+Math.cos(yaw)*r)*sp;C.position.y+=u*sp;C.lookAt(C.position.x+Math.cos(yaw)*Math.cos(pitch),C.position.y-Math.sin(pitch),C.position.z+Math.sin(yaw)*Math.cos(pitch))}
 if(mode==='play'||mode==='pause'){C.fov=window.CAMX?CAMX.fov():60;}else C.fov+=(fovT-C.fov)*.1;if(mode!=='photo')fovT=60;C.updateProjectionMatrix();
 const fx=(mode==='play'||mode==='pause')?P:{x:C.position.x,y:C.position.y*.3,z:C.position.z};
 flare=Math.max(0,flare-dt);const fb=1+Math.min(1,flare)*1.2;
 T.forEach(t=>{t._d=(t.x-fx.x)**2+(t.z-fx.z)**2;const f=.85+.3*Math.sin(clock*13+t.p)+.15*Math.sin(clock*23.7+t.p*2);t.f.scale.set(f*fb*.9,f*fb,f*fb*.9);t.g.material.opacity=.55*f*fb});
 T.sort((a,b)=>a._d-b._d);PL.forEach((l,i)=>{const t=T[i];if(t){l.position.set(t.x,t.y+.3,t.z);l.intensity=(1.7+.8*Math.sin(clock*13+t.p))*fb*(i<2?1.2:1)}});
 BN.forEach(b=>{b.o.rotation.y=b.ry+Math.sin(clock*1.5+b.p)*.12;b.o.rotation.x=Math.sin(clock*1.9+b.p)*.05});
 FOG.forEach(s=>{s.position.x=s.userData.x+Math.sin(clock*.05+s.userData.p)*8});
 markers.forEach(m=>{m.rotation.y=clock*1.5;m.position.y=m.userData.y+Math.sin(clock*2)*.2;m.visible=!m.userData.i.seen||m.userData.i.fx==='end'});
 sigBoost&&(sigM.opacity=.8+.2*Math.sin(clock*3))||(sigM.opacity=.5+.12*Math.sin(clock*1.5));
 dl.position.set(fx.x-30,fx.y+55,fx.z+25);dl.target.position.set(fx.x,fx.y,fx.z);
 const pa=eg.attributes.position;for(let i=0;i<EP;i++){let y=pa.getY(i)+ev[i]*dt;if(y>14)y=0;pa.setY(i,y);pa.setX(i,pa.getX(i)+Math.sin(clock+i)*.004)}pa.needsUpdate=true;emb.position.set(fx.x,(mode==='play'?P.y:fx.y)-1,fx.z);
 if(mode==='play'||mode==='pause')drawMap();
 (window.POSTX?POSTX.render():R.render(S,C))}
let mvd=[0,1],spdCur=0,spdMeas=0,stam=100,stamHold=0,exhausted=false,jumpBuf=0,lastLv=0;
const WALK_V=window.HERO_WALK_SPEED||2.7,RUN_V=window.HERO_RUN_SPEED||6.6;
function setLevelHud(lv){$('lvs').textContent='Level 0'+lv.n;$('lvn').textContent=lv.name;$('lvt').textContent=lv.status}
function upd(dt){let f=(k.KeyW?1:0)-(k.KeyS?1:0),r=(k.KeyD?1:0)-(k.KeyA?1:0);if(window.PADX){f=Math.max(-1,Math.min(1,f+PADX.f));r=Math.max(-1,Math.min(1,r+PADX.r))}moving=false;const ox=P.x,oz=P.z;
 const mv=(dx,dz)=>{const nx=P.x+dx,nz=P.z+dz,g=G(nx,nz);if(g!==null&&!hit(nx,nz)&&g-P.y<1.3){P.x=nx;P.z=nz}};
 const wantRun=!!k.shift&&(f||r)&&!exhausted&&stam>0;
 if(f||r){const l=Math.hypot(f,r);f/=l;r/=l;mvd=[Math.cos(yaw)*f-Math.sin(yaw)*r,Math.sin(yaw)*f+Math.cos(yaw)*r];moving=true}
 spdCur+=((moving?(wantRun?RUN_V:WALK_V):0)-spdCur)*Math.min(1,dt*7);
 if(moving){const sp=spdCur*dt;mv(mvd[0]*sp,0);mv(0,mvd[1]*sp)}
 spdMeas+=(Math.hypot(P.x-ox,P.z-oz)/Math.max(dt,1e-3)-spdMeas)*Math.min(1,dt*12);if(!moving&&spdMeas<.05)spdMeas=0;
 // stamina: sprint drains, jump costs, regenerates after a short pause
 if(wantRun&&moving){stam-=16*dt;stamHold=.7;if(stam<=0){stam=0;exhausted=true}}else{stamHold-=dt;if(stamHold<=0)stam=Math.min(100,stam+24*dt)}
 if(exhausted&&stam>25)exhausted=false;$('stf').style.width=stam+'%';$('stf').parentNode.classList.toggle('low',exhausted);
 jumpBuf=Math.max(0,jumpBuf-dt);
 const g=G(P.x,P.z)??0;
 if(jumpBuf>0&&gr&&P.y<=g+.05){P.vy=7.5;gr=false;jumpBuf=0;stam=Math.max(0,stam-8);stamHold=.7}
 if(P.vy<=0&&gr&&P.y>=g&&P.y-g<=.6){P.y+=(g-P.y)*Math.min(1,dt*30);if(P.y-g<.02)P.y=g}   // step-down snap: stairs never read as a fall
 else if(P.vy>0||P.y>g+.02){P.vy-=22*dt;P.y+=P.vy*dt;if(P.y<=g&&P.vy<=0){P.y=g;P.vy=0;gr=true}else gr=false}
 else{P.y+=(g-P.y)*Math.min(1,dt*18);gr=true}
 if(P.y<-40)respawn();
 if(window.CAMX&&CAMX.fppFace()){let da=(1.5708-yaw)-fcur;da=Math.atan2(Math.sin(da),Math.cos(da));fcur+=da*Math.min(1,dt*12)}else if(moving){let da=Math.atan2(mvd[0],mvd[1])-fcur;da=Math.atan2(Math.sin(da),Math.cos(da));fcur+=da*Math.min(1,dt*12)}
 HERO.pivot.rotation.y=fcur;HERO.update(dt,spdMeas,!gr,{vy:P.vy});spr.position.set(P.x,P.y,P.z);blob.position.set(P.x,P.y+.03,P.z);
 const lv=levelOfX(P.x);if(lv.n!==lastLv){const first=lastLv===0;lastLv=lv.n;setLevelHud(lv);if(!first)toast('Level 0'+lv.n+' · '+lv.name,lv.role)}
 if(!(window.CAMX&&CAMX.update(dt))){const tx=P.x,ty=P.y+1.7,tz=P.z,d=6.5,cp=Math.cos(pitch);let cx=tx-Math.cos(yaw)*cp*d,cz=tz-Math.sin(yaw)*cp*d,cy=ty+Math.sin(pitch)*d;{let dd=1;for(let s=1;s<=10;s++){const t=s/10;if(hit(tx+(cx-tx)*t,tz+(cz-tz)*t)){dd=Math.max(.25,t-.12);break}}if(dd<1){cx=tx+(cx-tx)*dd;cz=tz+(cz-tz)*dd;cy=ty+(cy-ty)*dd}}const gc=G(cx,cz);if(gc!==null)cy=Math.max(cy,gc+.6);C.position.lerp(V(cx,cy,cz),Math.min(1,dt*14));C.lookAt(tx,ty,tz);}
 curI=null;let bd=3.6;IT.forEach(i=>{const dd=Math.hypot(i.x-P.x,i.z-P.z);if(dd<bd&&Math.abs((G(i.x,i.z)||0)-P.y)<4){bd=dd;curI=i}});$('prompt').hidden=!curI;if(curI)$('pt').textContent=curI.p;
 cps.forEach((c,i)=>{if(Math.abs(P.x-c.x)<4&&Math.abs(P.z)<12&&c.n!==cpt.n&&i>cps.findIndex(q=>q.n===cpt.n)){cpt={x:c.x,z:0,y:0,n:c.n};toast('Checkpoint reached',c.n)}});
 const o=OBJ.find(a=>P.x<a[0]);if($('ot').textContent!==o[1])$('ot').textContent=o[1]}
// boot
function loadHero(){const im=new Image();im.onerror=()=>bootFail('Could not decode the character texture.');im.onload=()=>{try{const bin=Uint8Array.from(atob(window.HERO_FBX_B64),c=>c.charCodeAt(0)).buffer;const lm=new THREE.LoadingManager();lm.setURLModifier(()=>'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAACAkQBADs=');HERO=makeHero(new THREE.FBXLoader(lm).parse(bin,''),im);spr.add(HERO.pivot)}catch(e){bootFail('Character failed to load: '+e.message)}};im.src=window.HERO_ALBEDO_URL}
function bootFail(m){bootFail.m=m;$('lt').textContent=m;$('lt').style.color='#ff6a6a';$('lt').style.letterSpacing='.1em';document.querySelector('#load .sig').style.animation='none'}
async function boot(){const st=[level1,level2,level3,cathedral,arena,sky,loadHero];const msg=['Raising the gate','Climbing the sigil platform','Spanning the bridges','Lighting the cathedral','Eclipsing the arena','Gathering the fog','Rigging the hero'];
 for(let i=0;i<st.length;i++){$('lt').textContent=msg[i];$('lb').style.width=(i+1)/st.length*100+'%';await new Promise(r=>setTimeout(r,40));st[i]()}
 {let w=0;while(!HERO&&!bootFail.m&&w<400){await new Promise(r=>setTimeout(r,30));w++}if(!HERO){bootFail(bootFail.m||'Loading timed out. Please reload the page.');return}}
 IT.forEach(i=>{const m=mesh(new THREE.OctahedronGeometry(.28),new THREE.MeshBasicMaterial({color:0xff3040,fog:false}),i.x,(G(i.x,i.z)||0)+i.y+.8,i.z,false);m.userData={y:m.position.y,i};markers.push(m);glow(i.x,m.position.y,i.z,2.4,0xff2a3a,.5)});
 spr.visible=blob.visible=false;mode='intro';$('load').style.transition='opacity 1s';$('load').style.opacity=0;setTimeout(()=>$('load').hidden=true,1000);setMode('intro');applyQuality();lastLv=0;setLevelHud(LEVELS[0]);}
// ---------- jury presentation (10 parts) + seamless cinematic loop
const cpL=new THREE.CatmullRomCurve3(WP.map(w=>V(w[0],w[1],w[2])),true,'centripetal'),clL=new THREE.CatmullRomCurve3(WP.map(w=>V(w[3],w[4],w[5])),true,'centripetal');
function setLab(a,b,c){$('ls').textContent=a;$('lh').textContent=b;$('lp').textContent=c;const l=$('lab');l.classList.remove('go');void l.offsetWidth;l.classList.add('go')}
function loopUpd(dt){tt+=dt;const N=WP.length,SEG=8,cy=tt%(N*SEG),seg=Math.floor(cy/SEG),lo=cy-seg*SEG,s=sm(Math.min(1,Math.max(0,(lo-1.5)/5.5))),u=((seg+s)/N)%1;
 C.position.copy(cpL.getPoint(u));C.lookAt(clL.getPoint(u));const li=(s<.5?seg:seg+1)%N;if(li!==tli){tli=li;const w=WP[li];setLab('0'+(li+1)+' / 0'+N,w[6],w[7])}}
const L=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),HP=[-8,0,0];
const JS=[
{d:6,h:'Enter the Fallen Gate',p:'Dark fantasy action game · Level 01',a:[-46,13,30],b:[-30,9,17],la:[-4,7,0],lb:[-4,6,0]},
{d:7,h:'The Concept',p:'A ruined Elven threshold above an abyss: one playable level, five landmarks',a:[-20,14,-22],b:[10,12,-22],la:[0,4,0],lb:[30,2,0]},
{d:7,h:'Opening Environment',p:'Gate, causeway, braziers, banners and fog',a:[-34,12,27],b:[34,11,23],la:[-4,6,0],lb:[44,2,0]},
{d:8,h:'The Hero',p:'Rigged 3D character · 65-bone skeleton',hero:t=>({x:-8,z:0,yaw:.5+t*.15,spd:0,air:0}),cam:(t,u)=>{const g=-.5+u*3.4;return[[-8+Math.sin(g)*4.2,1.7,Math.cos(g)*4.2],[-8,1.15,0]]}},
{d:12,h:'Character Animation',p:t=>['Idle: breathing','Walk cycle','Run cycle: sprint lean','Jump: airborne pose'][Math.min(3,t/3|0)],
 hero:t=>{const i=Math.min(3,t/3|0),hp=i==3?Math.max(0,Math.sin(((t-9)%1.5)/1.5*Math.PI)):0;return{x:-8,z:0,y:hp*1.1,yaw:1.5708,spd:[0,1,2,1][i],air:hp>.05?1:0}},cam:()=>[[-8,2.1,5.4],[-8,1.0,0]]},
{d:10,h:'Gameplay',p:'Third-person movement, sprint and jump along the causeway',hero:t=>{const hp=t>4&&t<5.2?Math.sin((t-4)/1.2*Math.PI):0;return{x:-10+t*5.6,z:0,y:hp*1.1,yaw:1.5708,spd:1.4,air:hp>.05?1:0}},cam:(t)=>{const x=-10+t*5.6;return[[x-6.5,3.4,1.6],[x+2,1.4,0]]}},
{d:7,h:'One Continuous Level',p:'Gate, causeway, stairs, sigil platform, cathedral, arena',a:[-10,40,40],b:[110,48,38],la:[0,0,0],lb:[110,0,0]},
{d:9,h:'Mechanics',p:'',panel:1,a:[-14,5,14],b:[-2,7,11],la:[-4,6,0],lb:[-4,6,0]},
{d:24,h:'',p:'',tour:1},
{d:7,h:'Enter the Fallen Gate',p:'Thank you',a:[40,105,125],b:[60,70,95],la:[112,0,0],lb:[112,0,0],end:1}];
const JT=JS.reduce((a,s)=>a+s.d,0);
function startJury(){J=true;jt=0;jsi=-1;loop=false;tli=-1;setMode('tour');$('end').hidden=true;$('tp').textContent='Jury presentation · Esc to exit · H hide labels · K capture'}
function juryUpd(dt){jt=Math.min(JT,jt+dt);let i=0,a=0;while(i<JS.length-1&&jt>=a+JS[i].d){a+=JS[i].d;i++}const s=JS[i],t=Math.min(s.d,jt-a),u=t/s.d,e=sm(u);
 let pos,look;
 if(s.tour){const N=WP.length,v=u*(N-1);pos=cpC.getPoint(u);look=clC.getPoint(u);const wi=Math.min(N-1,Math.round(v));if(wi!==s.wi){s.wi=wi;setLab('09 / 10 · '+WP[wi][6],'Final Cinematic',WP[wi][7].replace('Level 4 · Elite troops','Level 4 preview: environment only').replace('Level 5 · Boss fight','Level 5 preview: environment only'))}}
 else if(s.cam){[pos,look]=s.cam(t,u);pos=V(...pos);look=V(...look)}
 else{pos=V(...L(s.a,s.b,e));look=V(...L(s.la,s.lb,e))}
 C.position.copy(pos);C.lookAt(look);
 if(i!==jsi){jsi=i;s.pk=null;s.wi=-1;const pn=$('panel');pn.hidden=!s.panel;if(s.panel){$('pk').textContent='MECHANICS';$('ph').textContent='Implemented in this build';$('pb').textContent='WASD move · Shift sprint · Space jump · E interact (5 points, the Ember Stone wakes the braziers) · checkpoints · objective tracker · minimap · photo mode · cinematic camera · V first / third person · procedural score + ambience · gamepad';pn.querySelector('em').style.display='none'}
  if(!s.tour)setLab('0'+(i+1)+' / 10',s.h,typeof s.p==='function'?s.p(0):s.p);if(i===9)setLab('10 / 10',s.h,s.p);$('end').hidden=!s.end}
 if(typeof s.p==='function'){const pt=s.p(t);if(pt!==s.pk){s.pk=pt;$('lp').textContent=pt}}
 if(s.hero){const h=s.hero(t);{const vyd=(h.y||0)-(juryUpd.py||0);juryUpd.py=h.y||0;HERO.update(dt,h.spd,!!h.air,{legacy:true,vy:vyd/Math.max(dt,1e-3)})}spr.visible=blob.visible=true;spr.position.set(h.x,h.y||0,h.z);blob.position.set(h.x,.03,h.z);fcur=h.yaw;HERO.pivot.rotation.y=fcur}else spr.visible=blob.visible=false}

boot().catch(e=>bootFail('Startup error: '+e.message));requestAnimationFrame(frame);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause();last=performance.now()});

// ---------- menus: level select, controls, GDD entry
function showSheet(id,on){$(id).hidden=!on}
function buildLevelCards(){const box=$('lvcards');box.innerHTML='';LEVELS.forEach(L=>{const c=document.createElement('button');c.className='lvcard alt';c.innerHTML='<img alt="" loading="lazy" src="'+L.img+'"><span class="n">Level 0'+L.n+'</span><b>'+L.name+'</b><small>'+L.role+'</small><i class="st '+(L.status==='Playable'||L.status.indexOf('playable')>=0?'ok':'bp')+'">'+L.status+'</i>';
 c.onclick=()=>teleportToLevel(L);box.appendChild(c)})}
function teleportToLevel(L){showSheet('lvsel',false);const was=mode;cpt={x:L.spawn.x,z:L.spawn.z,y:0,n:L.name};
 if(was==='intro'){play();respawn(cpt)}else{respawn(cpt);resume()}toast('Level 0'+L.n,L.name);lastLv=0}
buildLevelCards();
$('bLv').onclick=()=>showSheet('lvsel',true);$('bLv2').onclick=()=>showSheet('lvsel',true);$('bLvX').onclick=()=>showSheet('lvsel',false);
$('bCtl').onclick=()=>showSheet('ctlp',true);$('bCtlX').onclick=()=>showSheet('ctlp',false);
$('bGdd').onclick=()=>{if(window.openGDD)openGDD()};
addEventListener('keydown',e=>{if((!$('lvsel').hidden||!$('ctlp').hidden)){if(e.code==='Escape'){showSheet('lvsel',false);showSheet('ctlp',false);e.stopImmediatePropagation();e.preventDefault()}else e.stopImmediatePropagation()}},true);
window.__dbg=()=>({mode,P:{x:P.x,y:P.y,z:P.z,vy:P.vy},gr,anim:HERO&&HERO.anim?HERO.anim.state:'procedural',stam:Math.round(stam),spd:+spdMeas.toFixed(2),level:lastLv});
