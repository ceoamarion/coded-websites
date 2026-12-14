import * as THREE from 'three';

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
  let time=0,last=0,visible=true,paused=false,progress=reduced.matches?1:0;
  const pointer=new THREE.Vector2(),target=new THREE.Vector2();
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
  function render(now=0){
    const delta=last&&now>=last?Math.min((now-last)/1000,.05):0;last=now;
    if(!paused&&!reduced.matches){time+=delta;progress=Math.min(1,progress+delta/7);pointer.lerp(target,.035);}
    const emerge=smooth((progress-.13)/.57),unfold=smooth((progress-.3)/.65);
    shellMaterial.opacity=1-smooth((progress-.25)/.4);
    for(const {shell,side} of shells){shell.visible=shellMaterial.opacity>.001;shell.position.set(side*emerge*.95,-emerge*.65,-.15);shell.rotation.z=-side*emerge*.5;}
    butterfly.visible=progress>.15;butterfly.scale.setScalar(.54+.46*emerge);butterfly.position.y=-.15+.3*emerge;
    for(const {hinge,side}of wings)hinge.rotation.y=side*(1.5*(1-unfold)+.13+Math.sin(time*1.1)*.075*unfold);
    sculpture.rotation.y=-.12+pointer.x*.22;sculpture.rotation.x=.08+pointer.y*.1;
    sculpture.position.y=Math.sin(time*.65)*.065*emerge;key.position.x=-3+pointer.x*3;
    renderer.render(scene,camera);
  }
  function updateLoop(){last=0;if(reduced.matches)progress=1;renderer.setAnimationLoop(!paused&&!reduced.matches&&visible&&!document.hidden?render:null);render();}
  function resize(){const {width,height}=host.getBoundingClientRect();if(!width||!height)return;renderer.setSize(width,height);camera.aspect=width/height;camera.position.z=Math.max(9.4,8.2/camera.aspect);camera.updateProjectionMatrix();render();}
  new ResizeObserver(resize).observe(host);resize();
  stage.addEventListener('pointermove',e=>{if(reduced.matches||paused||e.pointerType==='touch')return;const r=stage.getBoundingClientRect();target.set((e.clientX-r.left)/r.width*2-1,(e.clientY-r.top)/r.height*2-1);});
  stage.addEventListener('pointerleave',()=>target.set(0,0));
  pause.addEventListener('click',()=>{paused=!paused;pause.textContent=paused?'Resume motion':'Pause motion';pause.setAttribute('aria-pressed',String(paused));updateLoop();});
  replay.addEventListener('click',()=>{progress=0;time=0;paused=false;pause.textContent='Pause motion';pause.setAttribute('aria-pressed','false');updateLoop();});
  function preference(){pause.disabled=reduced.matches;replay.disabled=reduced.matches;pause.textContent=reduced.matches?'Motion reduced':paused?'Resume motion':'Pause motion';updateLoop();}
  reduced.addEventListener('change',preference);document.addEventListener('visibilitychange',updateLoop);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;updateLoop();},{threshold:.01}).observe(stage);
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();renderer.setAnimationLoop(null);stage.classList.remove('is-rendered');pause.hidden=true;replay.hidden=true;});
  preference();stage.classList.add('is-rendered');
}
try{createMetamorphosis()}catch{pause.hidden=true;replay.hidden=true;}
