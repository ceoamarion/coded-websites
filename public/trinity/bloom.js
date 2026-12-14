import * as THREE from 'three';

const host = document.querySelector('#bloom-canvas');
const stage = document.querySelector('.bloom-stage');
const pause = document.querySelector('#pause-bloom');
const replay = document.querySelector('#replay-bloom');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function createBloom() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
  camera.position.set(0, 3.8, 8.8);
  camera.lookAt(0, 0.45, 0);
  scene.add(new THREE.HemisphereLight(0xffe8d8, 0x33172a, 2.7));
  const key = new THREE.DirectionalLight(0xffdbc2, 3.6);
  key.position.set(-3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xed93ad, 4);
  rim.position.set(3, 2, -3); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xa2b5d2, 1.5);
  fill.position.set(2, 0, 3); scene.add(fill);

  const sculpture = new THREE.Group();
  sculpture.rotation.z = -0.13;
  scene.add(sculpture);
  const flower = new THREE.Group();
  flower.position.y = 0.1;
  sculpture.add(flower);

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
  sculpture.add(new THREE.Mesh(new THREE.TubeGeometry(curve,40,0.065,12,false),stemMaterial));
  for(let i=0;i<2;i++){
    const leaf=new THREE.Mesh(petalGeometry(1.4,0.36),new THREE.MeshStandardMaterial({color:i?'#626d51':'#7b8061',side:THREE.DoubleSide,roughness:0.5,metalness:0.15}));
    leaf.position.set(-0.16,-1.2+i*0.35,0.06);leaf.rotation.set(0.25,i?2.5:0.5,i?-0.85:1.05);sculpture.add(leaf);
  }

  let time=0,last=0,visible=true,paused=false,reveal=reduced.matches?1:0;
  const target=new THREE.Vector2(),pointer=new THREE.Vector2();
  function render(now=0){
    const delta=last&&now>=last?Math.min((now-last)/1000,0.05):0;last=now;
    if(!paused&&!reduced.matches){time+=delta;reveal=Math.min(1,reveal+delta/4.5);pointer.lerp(target,0.035);}
    const open=1-Math.pow(1-reveal,3);
    for(const p of petals)p.mesh.rotation.x=0.09+(p.angle-0.09)*open+(!paused&&!reduced.matches?Math.sin(time*0.6+p.phase)*0.018:0);
    sculpture.rotation.y=0.28+pointer.x*0.22+Math.sin(time*0.14)*0.05;
    sculpture.rotation.x=pointer.y*0.08;
    sculpture.position.y=Math.sin(time*0.6)*0.045;
    key.position.x=-3+pointer.x*4;
    renderer.render(scene,camera);
  }
  function updateLoop(){last=0;renderer.setAnimationLoop(!paused&&!reduced.matches&&visible&&!document.hidden?render:null);if(reduced.matches)reveal=1;render();}
  function resize(){const {width,height}=host.getBoundingClientRect();renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();render();}
  new ResizeObserver(resize).observe(host);resize();
  stage.addEventListener('pointermove',e=>{if(reduced.matches||paused||e.pointerType==='touch')return;const r=stage.getBoundingClientRect();target.set((e.clientX-r.left)/r.width*2-1,(e.clientY-r.top)/r.height*2-1);});
  stage.addEventListener('pointerleave',()=>target.set(0,0));
  pause.addEventListener('click',()=>{paused=!paused;pause.textContent=paused?'Resume motion':'Pause motion';pause.setAttribute('aria-pressed',String(paused));updateLoop();});
  replay.addEventListener('click',()=>{reveal=0;time=0;paused=false;pause.textContent='Pause motion';pause.setAttribute('aria-pressed','false');updateLoop();});
  function preference(){pause.disabled=reduced.matches;replay.disabled=reduced.matches;pause.textContent=reduced.matches?'Motion reduced':paused?'Resume motion':'Pause motion';updateLoop();}
  reduced.addEventListener('change',preference);document.addEventListener('visibilitychange',updateLoop);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;updateLoop();},{threshold:0.01}).observe(stage);
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();renderer.setAnimationLoop(null);stage.classList.remove('is-rendered');pause.hidden=true;replay.hidden=true;});
  preference();stage.classList.add('is-rendered');
}
try { createBloom(); } catch { stage.classList.add('static-bloom');pause.hidden=true;replay.hidden=true; }
