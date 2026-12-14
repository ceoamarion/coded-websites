import * as THREE from 'three';
import butterflyMarkup from './assets/butterfly.svg?raw';

const host=document.querySelector('#metamorphosis-canvas');
const stage=document.querySelector('.metamorphosis-stage');
const pause=document.querySelector('#pause-metamorphosis');
const replay=document.querySelector('#replay-metamorphosis');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');

function createMetamorphosis(){
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setClearColor(0,0);
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  renderer.domElement.setAttribute('aria-hidden','true');host.appendChild(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(37,1,0.1,40);
  camera.position.set(0,0.6,9.4);camera.lookAt(0,0.15,0);
  scene.add(new THREE.HemisphereLight(0xffe7d6,0x392034,2.6));
  const key=new THREE.DirectionalLight(0xffd4b0,3.5);key.position.set(-3,4,5);scene.add(key);
  const rim=new THREE.DirectionalLight(0xdfa2c6,3);rim.position.set(3,1,-2);scene.add(rim);
  const fill=new THREE.DirectionalLight(0xd7c2e5,1.8);fill.position.set(3,-1,4);scene.add(fill);
  const sculpture=new THREE.Group();sculpture.rotation.z=-0.13;scene.add(sculpture);
  const garden=new THREE.Group();garden.rotation.x=.62;garden.scale.setScalar(.82);garden.position.set(-.2,-.1,-.55);sculpture.add(garden);
  const flower=new THREE.Group();flower.position.y=.1;garden.add(flower);
  function petalGeometry(length, width) {
    const positions = [], colors = [], indices = [];
    const rows = 48, columns = 24;
    const root = new THREE.Color('#8b3c58'), tip = new THREE.Color('#f1c5a9');
    for (let i=0; i<=rows; i++) {
      const t=i/rows;
      for (let j=0; j<=columns; j++) {
        const u=j/columns*2-1;
        const span=Math.pow(Math.sin(Math.PI*t),0.5);
        positions.push(width*span*u, length*t,
          0.26*Math.sin(Math.PI*t)-0.35*t*t*t+0.3*u*u*span);
        const c=root.clone().lerp(tip, Math.min(1,0.18+t*0.78+Math.abs(u)*0.12));
        colors.push(c.r,c.g,c.b);
        if(i<rows&&j<columns){const a=i*(columns+1)+j,b=a+columns+1;indices.push(a,b,a+1,b,b+1,a+1);}
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
  }
  const material=new THREE.MeshPhysicalMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:0.38,metalness:0.08,clearcoat:0.45,clearcoatRoughness:0.35,sheen:1,sheenColor:new THREE.Color('#f5c1b4'),sheenRoughness:0.7});
  const petals=[];
  [[9,2.8,0.99,1.16],[7,2.28,0.85,0.87],[5,1.65,0.67,0.55],[4,1.07,0.43,0.25]].forEach(([count,length,width,angle],layer)=>{
    const geometry=petalGeometry(length,width);
    for(let i=0;i<count;i++){
      const pivot=new THREE.Group();pivot.rotation.y=i/count*Math.PI*2+layer*0.43;
      const mesh=new THREE.Mesh(geometry,material);
      mesh.position.set(0,layer*0.07,0.12+layer*0.025);
      mesh.rotation.z=Math.sin(i*7)*0.055;
      pivot.add(mesh);flower.add(pivot);petals.push({mesh,angle,phase:i*0.9+layer});
    }
  });
  const stemMaterial=new THREE.MeshStandardMaterial({color:'#6c6c56',metalness:0.38,roughness:0.46});
  const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(0,-2.2,0),new THREE.Vector3(-0.22,-1.4,0.12),new THREE.Vector3(0,-0.6,0),new THREE.Vector3(0,0.25,0)]);
  garden.add(new THREE.Mesh(new THREE.TubeGeometry(curve,40,0.065,12,false),stemMaterial));
  for(let i=0;i<2;i++){
    const leaf=new THREE.Mesh(petalGeometry(1.4,0.36),new THREE.MeshStandardMaterial({color:i?'#626d51':'#7b8061',side:THREE.DoubleSide,roughness:0.5,metalness:0.15}));
    leaf.position.set(-0.16,-1.2+i*0.35,0.06);leaf.rotation.set(0.25,i?2.5:0.5,i?-0.85:1.05);garden.add(leaf);
  }


  const butterfly=new THREE.Group();sculpture.add(butterfly);
  const gold=new THREE.MeshStandardMaterial({color:'#b99270',roughness:0.4,metalness:0.65});
  const wingMaterial=new THREE.MeshPhysicalMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:0.48,metalness:0.2,sheen:1,sheenColor:new THREE.Color('#e9b1c0'),sheenRoughness:0.7,clearcoat:0.35});
  const upper=new THREE.Shape();upper.moveTo(0,0.2);upper.bezierCurveTo(0.5,1.3,1.8,2.35,2.57,2.16);upper.bezierCurveTo(2.92,2.04,2.65,1.05,2.22,0.66);upper.bezierCurveTo(1.62,0.1,0.55,-0.1,0,0.2);
  const lower=new THREE.Shape();lower.moveTo(0,0.12);lower.bezierCurveTo(0.7,0.02,1.95,-0.08,2.1,-0.64);lower.bezierCurveTo(2.15,-1.1,1.31,-1.84,0.85,-1.66);lower.bezierCurveTo(0.18,-1.41,0.06,-0.55,0,0.12);
  function curveZ(x,y){return 0.16*Math.sin(x*1.1)+0.06*y*y;}
  function wing(shape){
    const geo=new THREE.ExtrudeGeometry(shape,{depth:0.025,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:0.018,bevelThickness:0.018,curveSegments:40});
    const pos=geo.attributes.position,colors=[],root=new THREE.Color('#64374c'),mid=new THREE.Color('#b87783'),edge=new THREE.Color('#e7b796');
    for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i);pos.setZ(i,pos.getZ(i)+curveZ(x,y));const t=Math.min(x/2.7,1);const c=t<0.55?root.clone().lerp(mid,t/0.55):mid.clone().lerp(edge,(t-0.55)/0.45);colors.push(c.r,c.g,c.b);}
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();return new THREE.Mesh(geo,wingMaterial);
  }
  function tube(points,radius=0.009,material=gold){const curve=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z??curveZ(x,y)+0.048)));return new THREE.Mesh(new THREE.TubeGeometry(curve,40,radius,6,false),material);}
  const wings=[];
  for(const side of [-1,1]){
    const hinge=new THREE.Group();hinge.position.x=side*0.055;
    const panel=new THREE.Group();panel.scale.x=side;hinge.add(panel);butterfly.add(hinge);wings.push({hinge,side});
    panel.add(wing(upper),wing(lower));
    for(const shape of [upper,lower])panel.add(tube(shape.getPoints(90).map(p=>[p.x,p.y]),0.014));
    const veins=[[[0,.2],[.6,.55],[1.5,1.4],[2.56,2.15]],[[0,.2],[.8,.4],[1.8,.8],[2.64,1.25]],[[.6,.55],[.75,1.15],[1.45,1.95]],[[.85,.72],[1.6,.67],[2.36,.78]],[[0,.06],[.65,-.4],[1.3,-1.55]],[[0,.06],[.8,-.18],[1.94,-.55]],[[.65,-.4],[.7,-.9],[.85,-1.64]]];
    for(const points of veins)panel.add(tube(points,0.008));
    const spotMaterial=new THREE.MeshStandardMaterial({color:'#f1d5ba',roughness:.5,metalness:.25});
    for(const [x,y,s] of [[2.3,1.93,.065],[2.46,1.64,.06],[2.45,1.35,.055],[2.24,1.05,.05],[1.86,-.62,.06],[1.62,-.98,.055],[1.3,-1.27,.05]]){
      const dot=new THREE.Mesh(new THREE.SphereGeometry(s,12,8),spotMaterial);dot.scale.set(1,.65,.2);dot.position.set(x,y,curveZ(x,y)+.067);panel.add(dot);
    }
  }
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.075,1.1,8,16),gold);body.position.y=-.05;butterfly.add(body);
  const thorax=new THREE.Mesh(new THREE.SphereGeometry(.13,20,16),gold);thorax.scale.y=1.8;thorax.position.y=.35;butterfly.add(thorax);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.11,20,16),gold);head.position.y=.64;butterfly.add(head);
  for(const side of [-1,1])butterfly.add(tube([[side*.05,.69,.05],[side*.14,.99,.07],[side*.37,1.2,.07],[side*.45,1.16,.08]],.012));

  // Two sculpted chrysalis halves open and fade as the wings unfold.
  const profile=[new THREE.Vector2(.02,-1.55),new THREE.Vector2(.24,-1.25),new THREE.Vector2(.48,-.7),new THREE.Vector2(.5,.1),new THREE.Vector2(.35,.8),new THREE.Vector2(.15,1.35),new THREE.Vector2(.02,1.55)];
  const shellMaterial=new THREE.MeshPhysicalMaterial({color:'#c4a48a',roughness:.48,metalness:.32,transparent:true,opacity:1,side:THREE.DoubleSide,depthWrite:false});
  const shells=[];
  for(const side of [-1,1]){
    const shell=new THREE.Group();shell.rotation.y=side===1?0:Math.PI;
    shell.add(new THREE.Mesh(new THREE.LatheGeometry(profile,40,0,Math.PI),shellMaterial));
    sculpture.add(shell);shells.push({shell,side});
  }
  // The caterpillar follows the stem, then inches across the front petals.
  const caterpillar=new THREE.Group();sculpture.add(caterpillar);
  const segments=[],feet=[];
  const green=new THREE.MeshStandardMaterial({color:'#a5ae7c',roughness:.55,metalness:.15});
  const dark=new THREE.MeshStandardMaterial({color:'#3f3034',roughness:.5});
  for(let i=0;i<9;i++){
    const segment=new THREE.Mesh(new THREE.SphereGeometry(.115,16,12),green);
    segment.scale.set(1,1,.86);caterpillar.add(segment);segments.push(segment);
    if(i<7)for(const side of [-1,1]){
      const foot=new THREE.Mesh(new THREE.SphereGeometry(.035,8,6),gold);
      caterpillar.add(foot);feet.push({foot,index:i,side});
    }
  }
  const face=new THREE.Group();segments[8].add(face);
  for(const side of [-1,1]){
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.027,10,8),dark);eye.position.set(side*.052,.04,.091);face.add(eye);
    face.add(tube([[side*.04,.07,.05],[side*.08,.2,.06]],.009));
  }
  const crawlPath=new THREE.CatmullRomCurve3([new THREE.Vector3(-.23,-1.9,.1),new THREE.Vector3(-.35,-1,.35),new THREE.Vector3(-.25,-.1,1.1),new THREE.Vector3(.3,.2,1.5),new THREE.Vector3(.85,.25,1.6)]);
  const cocoonAnchor=new THREE.Vector3(.85,.2,1.6);
  // A fine silk spiral wraps around the caterpillar before the chrysalis closes.
  const silkMaterial=new THREE.MeshStandardMaterial({color:'#ecd8b6',transparent:true,opacity:0,roughness:.75});
  const silkPoints=[];
  for(let i=0;i<=400;i++){const t=i/400,a=t*Math.PI*24,r=.18*Math.sin(Math.PI*t)+.025;silkPoints.push(new THREE.Vector3(Math.cos(a)*r,(t-.5)*1.05,Math.sin(a)*r));}
  const silk=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(silkPoints),400,.009,5,false),silkMaterial);silk.position.copy(cocoonAnchor);sculpture.add(silk);
  const visitor=document.createElement('div');visitor.className='butterfly-visitor';visitor.setAttribute('aria-hidden','true');visitor.innerHTML=butterflyMarkup;document.body.appendChild(visitor);
  let time=0,last=0,visible=true,paused=false,finished=false,visitTimer=null,flight=null,visitNumber=0;
  const pointer=new THREE.Vector2(),target=new THREE.Vector2();
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
  function queueVisit(){
    clearTimeout(visitTimer);visitTimer=null;
    if(!finished||paused||reduced.matches||document.hidden||flight)return;
    visitTimer=setTimeout(startVisit,32000);
  }
  function startVisit(){
    if(paused||reduced.matches||document.hidden)return;
    const reverse=visitNumber++%2===1,w=window.innerWidth;
    const from=reverse?w+130:-130,to=reverse?-130:w+130;
    visitor.hidden=false;visitor.classList.add('is-flying');
    const band=visitNumber%2?24:62;
    flight=visitor.animate([
      {transform:'translate('+from+'px,'+band+'vh) rotate(-18deg) scale(.8)',opacity:0},
      {transform:'translate('+(from+(to-from)*.2)+'px,'+(band-7)+'vh) rotate(12deg) scale(.9)',opacity:.65,offset:.22},
      {transform:'translate('+(from+(to-from)*.6)+'px,'+(band+5)+'vh) rotate(-10deg) scale(.85)',opacity:.65,offset:.6},
      {transform:'translate('+to+'px,'+(band-10)+'vh) rotate(18deg) scale(.7)',opacity:0}
    ],{duration:13000,easing:'linear',fill:'forwards'});
    flight.onfinish=()=>{flight.cancel();flight=null;visitor.hidden=true;visitor.classList.remove('is-flying');queueVisit();};
  }
  function stopVisit(){clearTimeout(visitTimer);visitTimer=null;if(flight){flight.cancel();flight=null;}visitor.hidden=true;visitor.classList.remove('is-flying');}
  function render(now=0){
    const delta=last&&now>=last?Math.min((now-last)/1000,.05):0;last=now;
    if(!paused&&!reduced.matches){time+=delta;pointer.lerp(target,.035);}
    const t=reduced.matches?21:time;
    const open=1-Math.pow(1-Math.min(t/4.5,1),3);
    for(const p of petals)p.mesh.rotation.x=.09+(p.angle-.09)*open+Math.sin(t*.6+p.phase)*.012*open;
    garden.rotation.y=.28;
    const crawl=smooth((t-5)/7);
    caterpillar.visible=t>=5&&t<15;
    const wrap=smooth((t-12)/2.8);
    for(let i=0;i<segments.length;i++){
      const u=Math.max(0,Math.min(1,crawl-(8-i)*.025));
      const point=crawlPath.getPoint(u);
      point.z+=Math.sin(t*7-i*.65)*.045*(1-wrap);
      point.lerp(new THREE.Vector3(cocoonAnchor.x+Math.sin(i*.35)*.06,cocoonAnchor.y+(i-4)*.095,cocoonAnchor.z),wrap);
      segments[i].position.copy(point);segments[i].scale.setScalar((.78+Math.sin(i/8*Math.PI)*.22)*(1-smooth((t-14)/1.2)));
    }
    for(const {foot,index,side}of feet){foot.position.copy(segments[index].position);foot.position.x+=side*.1;foot.position.y-=.065;foot.position.z+=.03+Math.sin(t*9-index)*.02;}
    const emerge=smooth((t-17)/3),unfold=smooth((t-18)/3.5),depart=smooth((t-22)/4.5);
    silk.visible=t>=12&&t<20;silkMaterial.opacity=smooth((t-12)/1.8)*(1-emerge)*.85;silk.geometry.setDrawRange(0,Math.floor(silk.geometry.index.count*wrap/3)*3);
    shellMaterial.opacity=smooth((t-13)/2)*(1-smooth((t-18)/2));
    for(const {shell,side}of shells){shell.visible=t>=13&&t<20;shell.scale.setScalar(.35);shell.position.copy(cocoonAnchor);shell.position.x+=side*emerge*.35;shell.position.y-=emerge*.2;shell.rotation.z=-side*emerge*.5;}
    butterfly.visible=(t>=17&&t<27)||reduced.matches;
    butterfly.scale.setScalar((.21+.24*emerge)*(1-depart*.35));
    butterfly.position.copy(cocoonAnchor);butterfly.position.x+=depart*6;butterfly.position.y+=emerge*.18+depart*4+Math.sin(t*8)*.06*depart;butterfly.position.z+=emerge*.2+depart*1.2;
    butterfly.rotation.z=-depart*.6;butterfly.rotation.y=depart*.45;
    for(const {hinge,side}of wings)hinge.rotation.y=side*(1.5*(1-unfold)+.13+(depart?(.5+.5*Math.sin(t*12))*.9:Math.sin(t*1.8)*.07)*unfold);
    sculpture.rotation.y=-.12+pointer.x*.12;sculpture.rotation.x=pointer.y*.06;key.position.x=-3+pointer.x*3;
    if(t>=27&&!finished&&!reduced.matches){finished=true;queueVisit();}
    if(visible)renderer.render(scene,camera);
  }
  function updateLoop(){
    last=0;renderer.setAnimationLoop(!paused&&!reduced.matches&&visible&&!document.hidden?render:null);
    if(paused||document.hidden){clearTimeout(visitTimer);visitTimer=null;flight?.pause();visitor.classList.add('is-paused');}
    else{visitor.classList.remove('is-paused');if(flight)flight.play();else queueVisit();}
    if(reduced.matches)stopVisit();render();
  }
  function resize(){const {width,height}=host.getBoundingClientRect();if(!width||!height)return;renderer.setSize(width,height);camera.aspect=width/height;camera.position.z=Math.max(9.4,9.6/camera.aspect);camera.updateProjectionMatrix();render();}
  new ResizeObserver(resize).observe(host);resize();
  stage.addEventListener('pointermove',e=>{if(reduced.matches||paused||e.pointerType==='touch')return;const r=stage.getBoundingClientRect();target.set((e.clientX-r.left)/r.width*2-1,(e.clientY-r.top)/r.height*2-1);});
  stage.addEventListener('pointerleave',()=>target.set(0,0));
  pause.addEventListener('click',()=>{paused=!paused;pause.textContent=paused?'Resume motion':'Pause motion';pause.setAttribute('aria-pressed',String(paused));updateLoop();});
  replay.addEventListener('click',()=>{stopVisit();finished=false;time=0;paused=false;pause.textContent='Pause motion';pause.setAttribute('aria-pressed','false');updateLoop();});
  function preference(){pause.disabled=reduced.matches;replay.disabled=reduced.matches;pause.textContent=reduced.matches?'Motion reduced':paused?'Resume motion':'Pause motion';updateLoop();}
  reduced.addEventListener('change',preference);document.addEventListener('visibilitychange',updateLoop);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;updateLoop();},{threshold:.01}).observe(stage);
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();renderer.setAnimationLoop(null);stopVisit();stage.classList.remove('is-rendered');pause.hidden=true;replay.hidden=true;});
  visitor.hidden=true;preference();stage.classList.add('is-rendered');
}
try{createMetamorphosis()}catch{pause.hidden=true;replay.hidden=true;}
