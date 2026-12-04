import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

let scene, camera, renderer, controls, boardGroup, piecesGroup, highlights=[];
let selected=null, theme='wood', flipped=false;
const SQUARE=1;
export const board3d = {
  init(canvas){ 
    scene=new THREE.Scene(); scene.background=new THREE.Color(0x0f1115); scene.fog=new THREE.Fog(0x0f1115, 18, 30);
    camera=new THREE.PerspectiveCamera(45, canvas.clientWidth/canvas.clientHeight||1, 0.1, 100); camera.position.set(0,8,8);
    renderer=new THREE.WebGLRenderer({canvas, antialias:true}); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    const resize=()=>{ const w=canvas.clientWidth, h=canvas.clientHeight; renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix(); }; resize(); new ResizeObserver(resize).observe(canvas);
    controls=new OrbitControls(camera, renderer.domElement); controls.enableDamping=true; controls.maxPolarAngle=Math.PI/2.1; controls.target.set(0,0,0);
    const hemi=new THREE.HemisphereLight(0xffffff, 0x222222, 0.9); scene.add(hemi);
    const dir=new THREE.DirectionalLight(0xffffff, 1.4); dir.position.set(6,12,6); dir.castShadow=true; dir.shadow.mapSize.set(2048,2048); scene.add(dir);
    const point=new THREE.PointLight(0xf5c518, 12, 20); point.position.set(-5,4,-5); scene.add(point);
    boardGroup=new THREE.Group(); piecesGroup=new THREE.Group(); scene.add(boardGroup, piecesGroup);
    this.buildBoard();
    const animate=()=>{ requestAnimationFrame(animate); controls.update(); renderer.render(scene,camera); }; animate();
    window.__board3d={scene,camera,renderer,controls};
  },
  buildBoard(){
    boardGroup.clear();
    const themes={ wood:{light:0xe8c48a,dark:0x8a5a2b}, marble:{light:0xf5f0e6,dark:0x5a5a6a}, metal:{light:0xd9dee3,dark:0x3a3f4a} };
    const t=themes[theme]||themes.wood;
    const base=new THREE.Mesh(new THREE.BoxGeometry(9.2,0.3,9.2), new THREE.MeshStandardMaterial({color:0x2a2118, roughness:0.6})); base.position.y=-0.15; base.receiveShadow=true; boardGroup.add(base);
    for(let r=0;r<8;r++) for(let c=0;c<8;c++){
      const isLight=(r+c)%2===0;
      const mat=new THREE.MeshStandardMaterial({color:isLight?t.light:t.dark, roughness:0.35, metalness: theme==='metal'?0.4:0.05});
      const sq=new THREE.Mesh(new THREE.BoxGeometry(1,0.12,1), mat); sq.position.set(c-3.5,0,r-3.5); sq.receiveShadow=true; sq.userData={r,c}; boardGroup.add(sq);
    }
  },
  setTheme(v){ theme=v; this.buildBoard(); },
  setFlipped(v){ flipped=v; },
  isFlipped(){ return flipped; },
  clearPieces(){ piecesGroup.clear(); },
  makePiece(type,color){
    const g=new THREE.Group();
    const mat=new THREE.MeshStandardMaterial({color: color==='w'?0xf5f0e6:0x1a1a1a, roughness:0.25, metalness:0.15});
    const accent=new THREE.MeshStandardMaterial({color: color==='w'?0xd4af37:0x333333, roughness:0.3, metalness:0.6});
    const base=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.4,0.18,24), mat); base.position.y=0.09; g.add(base);
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.26,0.5,20), mat); stem.position.y=0.4; g.add(stem);
    if(type==='P'){ const head=new THREE.Mesh(new THREE.SphereGeometry(0.24,20,16), mat); head.position.y=0.78; g.add(head); }
    if(type==='R'){ const top=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.28,0.22,20), mat); top.position.y=0.72; g.add(top); const cren=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.12,0.5), accent); cren.position.y=0.86; g.add(cren); }
    if(type==='N'){ const head=new THREE.Mesh(new THREE.ConeGeometry(0.22,0.55,12), mat); head.position.y=0.85; head.rotation.x=-0.4; g.add(head); const ear=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.3,0.12), accent); ear.position.set(0,1.05,-0.1); g.add(ear); }
    if(type==='B'){ const bulb=new THREE.Mesh(new THREE.SphereGeometry(0.26,20,16), mat); bulb.position.y=0.85; g.add(bulb); const tip=new THREE.Mesh(new THREE.ConeGeometry(0.08,0.25,10), accent); tip.position.y=1.12; g.add(tip); }
    if(type==='Q'){ const crown=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.32,0.35,16), mat); crown.position.y=0.85; g.add(crown); for(let i=0;i<6;i++){ const a=i/6*Math.PI*2; const s=new THREE.Mesh(new THREE.SphereGeometry(0.07,10,8), accent); s.position.set(Math.cos(a)*0.22,1.05,Math.sin(a)*0.22); g.add(s); } }
    if(type==='K'){ const crown=new THREE.Mesh(new THREE.CylinderGeometry(0.24,0.34,0.4,16), mat); crown.position.y=0.88; g.add(crown); const v=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.28,0.08), accent); v.position.y=1.22; g.add(v); const h=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.08,0.08), accent); h.position.y=1.26; g.add(h); }
    g.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; }});
    return g;
  },
  renderBoard(board, lastMove=null, validMoves=[], sel=null){
    this.clearPieces(); highlights.forEach(h=>scene.remove(h)); highlights=[];
    for(let r=0;r<8;r++) for(let c=0;c<8;c++){ const p=board[r][c]; if(!p) continue; const mesh=this.makePiece(p[1], p[0]); const [x,z]=this.rcToXZ(r,c); mesh.position.set(x,0.06,z); mesh.userData={r,c,piece:p}; piecesGroup.add(mesh); }
    if(lastMove){ [lastMove.from,lastMove.to].forEach(([r,c])=>{ const [x,z]=this.rcToXZ(r,c); const ring=new THREE.Mesh(new THREE.RingGeometry(0.3,0.42,32), new THREE.MeshBasicMaterial({color:0xf5c518, transparent:true, opacity:0.7, side:THREE.DoubleSide})); ring.rotation.x=-Math.PI/2; ring.position.set(x,0.09,z); scene.add(ring); highlights.push(ring); }); }
    validMoves.forEach(([r,c,isCap])=>{ const [x,z]=this.rcToXZ(r,c); const dot=new THREE.Mesh(new THREE.CircleGeometry(isCap?0.38:0.16,24), new THREE.MeshBasicMaterial({color:isCap?0xff4444:0x22ff88, transparent:true, opacity:0.85})); dot.rotation.x=-Math.PI/2; dot.position.set(x,0.09,z); scene.add(dot); highlights.push(dot); });
    if(sel){ const [x,z]=this.rcToXZ(sel[0],sel[1]); const ring=new THREE.Mesh(new THREE.RingGeometry(0.42,0.5,32), new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:0.9, side:THREE.DoubleSide})); ring.rotation.x=-Math.PI/2; ring.position.set(x,0.09,z); scene.add(ring); highlights.push(ring); }
  },
  rcToXZ(r,c){ const rr=flipped?7-r:r; const cc=flipped?7-c:c; return [cc-3.5, rr-3.5]; },
  xzToRC(x,z){ let c=Math.round(x+3.5), r=Math.round(z+3.5); if(flipped){ r=7-r; c=7-c; } return [r,c]; },
  setCamera(preset){
    if(preset==='top'){ camera.position.set(0,13,0.01); }
    else if(preset==='cinematic'){ camera.position.set(-6,4,7); }
    else { camera.position.set(0,8,8); }
    controls.target.set(0,0,0);
  },
  pickSquare(event, canvas){
    const rect=canvas.getBoundingClientRect(); const mx=((event.clientX-rect.left)/rect.width)*2-1; const my=-((event.clientY-rect.top)/rect.height)*2+1;
    const ray=new THREE.Raycaster(); ray.setFromCamera({x:mx,y:my}, camera);
    const hits=ray.intersectObjects(boardGroup.children);
    if(!hits.length) return null; const o=hits[0].object; if(o.userData.r===undefined) return null; return [o.userData.r, o.userData.c];
  },
  animateCapture(pos){ const geo=new THREE.BufferGeometry(); const pts=[]; for(let i=0;i<30;i++) pts.push(pos[0]+(Math.random()-0.5), 0.5+Math.random(), pos[1]+(Math.random()-0.5)); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts,3)); const m=new THREE.Points(geo, new THREE.PointsMaterial({color:0xffcc00, size:0.12})); scene.add(m); setTimeout(()=>scene.remove(m),600); }
};
