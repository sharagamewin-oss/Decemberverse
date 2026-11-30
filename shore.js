import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,getDocs,collection,query,where} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DV = window.DV;
if (DV && DV.webgl) start();

function start(){
  const {THREE,scene,camera,boat} = DV;
  const app = getApp(), auth = getAuth(app), db = getFirestore(app);
  const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const ISLZ = -70, DEST_Z = -52.2;
  const view = document.getElementById("v-shore");
  const cv = document.getElementById("bg");
  const active = () => view.classList.contains("show");
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const blocked = () => { try{ return JSON.parse(localStorage.getItem("dv_block")||"[]"); }catch(e){ return []; } };
  const mat = (c,o) => new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.9},o||{}));
  const glowMat = (c,op) => new THREE.MeshBasicMaterial({color:c,transparent:op!==undefined,opacity:op===undefined?1:op,depthWrite:false});

  function daysTo(m,d){
    const now=new Date(), today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    const make=y=>{ if(m===2&&d===29&&new Date(y,1,29).getMonth()!==1) return new Date(y,1,28); return new Date(y,m-1,d); };
    let b=make(today.getFullYear()); if(b<today) b=make(today.getFullYear()+1);
    return Math.round((b-today)/864e5);
  }

  /* ---------- THE ISLAND ---------- */
  const isl = new THREE.Group(); isl.position.set(0,0,ISLZ); scene.add(isl);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(13,19,2.4,40), mat(0xc9b27c)); isl.add(base);
  const grass = new THREE.Mesh(new THREE.CircleGeometry(9.5,40), mat(0x1f4a38)); grass.rotation.x=-Math.PI/2; grass.position.y=1.22; isl.add(grass);
  const hill = new THREE.Mesh(new THREE.SphereGeometry(4.5,24,12,0,Math.PI*2,0,Math.PI/2), mat(0x23563f)); hill.position.set(0,1.2,-2); hill.scale.y=.5; isl.add(hill);

  // birthday tree on the hill
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.35,.6,3,10), mat(0x5a3b22)); trunk.position.set(0,3.9,-2); isl.add(trunk);
  [[0,7,-2,2.6],[-1.6,6.2,-1.2,1.8],[1.6,6.3,-2.8,1.8],[0,8.4,-2,1.6]].forEach(c=>{
    const s=new THREE.Mesh(new THREE.IcosahedronGeometry(c[3],1), mat(0x2a6a52)); s.position.set(c[0],c[1],c[2]); isl.add(s);
  });
  const fp = new Float32Array(90*3);
  for(let i=0;i<90;i++){ const a=Math.random()*6.283, b=Math.acos(2*Math.random()-1), r=2.2+Math.random()*1.6;
    fp[i*3]=Math.sin(b)*Math.cos(a)*r*1.1; fp[i*3+1]=7+Math.cos(b)*r*.9; fp[i*3+2]=-2+Math.sin(b)*Math.sin(a)*r*1.1; }
  const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.BufferAttribute(fp,3));
  const fairy = new THREE.Points(fg, new THREE.PointsMaterial({color:0xF5C66A,size:.38,transparent:true,opacity:.9,depthWrite:false})); isl.add(fairy);
  const treeLight = new THREE.PointLight(0xF5C66A,14,28); treeLight.position.set(0,7,-1); isl.add(treeLight);

  // little village
  function house(x,z,ry){
    const g=new THREE.Group();
    const body=new THREE.Mesh(new THREE.BoxGeometry(2,1.5,2), mat(0x5b4636)); body.position.y=.75; g.add(body);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(1.9,1.1,4), mat(0x7a3b2e)); roof.position.y=2.05; roof.rotation.y=Math.PI/4; g.add(roof);
    const win=new THREE.Mesh(new THREE.PlaneGeometry(.6,.6), new THREE.MeshBasicMaterial({color:0xFFD27A})); win.position.set(0,.85,1.01); g.add(win);
    const wg=new THREE.Mesh(new THREE.PlaneGeometry(1.6,1.6), glowMat(0xFFB86A,.25)); wg.position.set(0,.85,1.03); g.add(wg);
    g.position.set(x,1.22,z); g.rotation.y=ry; isl.add(g);
  }
  house(-6.2,-1,.35); house(6.2,-2,-.35); house(-4.6,-6.2,.2); house(4.6,-6.4,-.2);
  const villageLight = new THREE.PointLight(0xFFB86A,6,22); villageLight.position.set(0,3,3); isl.add(villageLight);

  // path lanterns
  for(let i=0;i<6;i++) for(const sx of [-1.5,1.5]){
    const post=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,1.1,6), mat(0x3a2a1a)); post.position.set(sx,1.8,7.2-i*1.5); isl.add(post);
    const lamp=new THREE.Mesh(new THREE.SphereGeometry(.2,10,10), glowMat(0xF5C66A)); lamp.position.set(sx,2.45,7.2-i*1.5); isl.add(lamp);
    const lg=new THREE.Mesh(new THREE.SphereGeometry(.55,10,10), glowMat(0xF5C66A,.18)); lg.position.copy(lamp.position); isl.add(lg);
  }

  // wooden gate with two doors
  const gate = new THREE.Group(); gate.position.set(0,1.22,8.3); isl.add(gate);
  const wood = mat(0x6b4423);
  [-2.2,2.2].forEach(x=>{
    const p=new THREE.Mesh(new THREE.BoxGeometry(.5,3.4,.5), wood); p.position.set(x,1.7,0); gate.add(p);
    const l=new THREE.Mesh(new THREE.SphereGeometry(.22,10,10), glowMat(0xF5C66A)); l.position.set(x,3.7,0); gate.add(l);
    const lg=new THREE.Mesh(new THREE.SphereGeometry(.7,10,10), glowMat(0xF5C66A,.2)); lg.position.copy(l.position); gate.add(lg);
  });
  const beam=new THREE.Mesh(new THREE.BoxGeometry(5.4,.45,.5), wood); beam.position.set(0,3.4,0); gate.add(beam);
  const doorL=new THREE.Group(); doorL.position.set(-1.95,0,0); gate.add(doorL);
  const doorR=new THREE.Group(); doorR.position.set(1.95,0,0); gate.add(doorR);
  const dl=new THREE.Mesh(new THREE.BoxGeometry(1.9,2.8,.12), mat(0x8a5a2e)); dl.position.set(.95,1.4,0); doorL.add(dl);
  const dr=new THREE.Mesh(new THREE.BoxGeometry(1.9,2.8,.12), mat(0x8a5a2e)); dr.position.set(-.95,1.4,0); doorR.add(dr);
  let gateOpen=0, gateT=0;

  // floating paper lanterns
  const floaters=[];
  for(let i=0;i<14;i++){
    const m=new THREE.Mesh(new THREE.BoxGeometry(.4,.5,.4), glowMat(0xF5C66A));
    const a=Math.random()*6.283, r=5+Math.random()*9;
    floaters.push({m,x:Math.cos(a)*r,z:Math.sin(a)*r,ph:Math.random()});
    isl.add(m);
  }

  /* ---------- TWIN CONSTELLATION ---------- */
  const twinGroup = new THREE.Group(); isl.add(twinGroup);
  let twinStars=[];
  function label(text,color){
    const c=document.createElement("canvas"); c.width=512; c.height=128;
    const x=c.getContext("2d"); let size=50;
    x.font=`700 ${size}px Cinzel, serif`;
    while(x.measureText(text).width>480&&size>20){ size-=2; x.font=`700 ${size}px Cinzel, serif`; }
    x.textAlign="center"; x.fillStyle=color; x.shadowColor="#000"; x.shadowBlur=8; x.fillText(text,256,80);
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,fog:false}));
    sp.scale.set(5,1.25,1); return sp;
  }
  function star(pos,color,name){
    const g=new THREE.Group(); g.position.set(pos[0],pos[1],pos[2]);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(.45,14,14), glowMat(color)));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(1.3,14,14), glowMat(color,.2)));
    const l=label(name,"#DCE7F5"); l.position.set(0,1.8,0); g.add(l);
    twinGroup.add(g); return g;
  }
  function clearTwins(){ while(twinGroup.children.length) twinGroup.remove(twinGroup.children[0]); twinStars=[]; }

  /* ---------- SCREEN TEXT + PANEL ---------- */
  const css=document.createElement("style");
  css.textContent=`#shoreBox{display:none!important}
#shoreSay{position:fixed;left:0;right:0;top:26%;text-align:center;z-index:12;pointer-events:none;font:700 clamp(1.3rem,5vw,2.8rem) Cinzel,serif;color:#F5C66A;letter-spacing:.08em;text-shadow:0 0 24px rgba(245,198,106,.6);padding:0 16px;opacity:0;transition:opacity 1s}
#shoreUI{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);width:min(92vw,560px);z-index:12;display:none;background:rgba(11,30,58,.88);border:1px solid rgba(245,198,106,.35);border-radius:18px;padding:16px;text-align:center;color:#DCE7F5;backdrop-filter:blur(6px);font-family:Nunito,sans-serif}
#shoreUI h3{margin:0 0 6px;font-family:Cinzel,serif;color:#F5C66A}
#shoreUI p{margin:4px 0}
#shoreUI button{margin:6px 4px 0}`;
  document.head.appendChild(css);
  const sayEl=document.createElement("div"); sayEl.id="shoreSay"; document.body.appendChild(sayEl);
  const ui=document.createElement("div"); ui.id="shoreUI"; document.body.appendChild(ui);
  const say=t=>{ if(t){ sayEl.textContent=t; sayEl.style.opacity="1"; } else sayEl.style.opacity="0"; };
  function setUI(title,lines,btns){
    ui.innerHTML="";
    const h=document.createElement("h3"); h.textContent=title; ui.appendChild(h);
    lines.forEach(l=>{ const p=document.createElement("p"); p.textContent=l; ui.appendChild(p); });
    btns.forEach(b=>{ const e=document.createElement("button"); e.textContent=b[0]; if(b[2]) e.className="gold"; e.onclick=b[1]; ui.appendChild(e); });
    ui.style.display="block";
  }
  const goTwin=()=>{ const b=document.querySelector('#nav [data-v="twin"]'); if(b) b.click(); };

  /* ---------- MEMBER DATA ---------- */
  let meDoc=null;
  onAuthStateChanged(auth, async u=>{
    meDoc=null; if(!u) return;
    for(let i=0;i<6;i++){
      try{ const s=await getDoc(doc(db,"users",u.uid)); if(s.exists()){ meDoc=s.data(); return; } }catch(e){}
      await new Promise(r=>setTimeout(r,1500));
    }
  });

  async function loadTwins(){
    clearTwins();
    const uid=auth.currentUser.uid, bl=blocked();
    const s=await getDocs(query(collection(db,"users"),where("bkey","==",meDoc.bkey),where("visible","==",true)));
    const list=s.docs.filter(d=>d.id!==uid&&!bl.includes(d.id)).slice(0,12);
    const mine=star([0,17,-2],new THREE.Color(meDoc.color||"#F5C66A"),meDoc.name||"You");
    twinStars=[mine];
    const pts=[];
    list.forEach((d,i)=>{
      const u=d.data(), a=(i/list.length)*Math.PI*2, r=9;
      const st=star([Math.cos(a)*r,13+(i%3)*2.2,-2+Math.sin(a)*r*.6],new THREE.Color(u.color||"#B6A3E8"),u.name||"Traveller");
      twinStars.push(st);
      pts.push(0,17,-2, st.position.x,st.position.y,st.position.z);
      if(i>0){ const p=twinStars[i]; pts.push(p.position.x,p.position.y,p.position.z, st.position.x,st.position.y,st.position.z); }
    });
    if(pts.length){
      const lg=new THREE.BufferGeometry(); lg.setAttribute("position",new THREE.BufferAttribute(new Float32Array(pts),3));
      twinGroup.add(new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:0xB6A3E8,transparent:true,opacity:.6})));
    }
    return list.map(d=>d.data().name||"Traveller");
  }

  async function finalPanel(replay){
    let names=[];
    try{ names=await loadTwins(); }catch(e){ setUI("Welcome to your Birthday Shore",["Could not load your twins right now."],[["Replay arrival",replay]]); return; }
    const con=`✦ The ${MONTHS[meDoc.month-1]} ${meDoc.day} Constellation`;
    if(names.length){
      setUI("THE STARS HAVE BROUGHT YOU TOGETHER.",[con,names.join(" · ")],[["Meet my birthday twins",goTwin,true],["Replay arrival",replay]]);
    } else {
      setUI("Welcome to your Birthday Shore",["Your twin's star hasn't appeared in our sky yet.","Perhaps someone is still sailing towards us.",con],[["Replay arrival",replay]]);
    }
  }

  /* ---------- ARRIVAL STORY ---------- */
  let runId=0, played=false, mode=0;
  async function arrival(){
    const tok=++runId, ok=()=>tok===runId&&active();
    played=true; ui.style.display="none"; clearTwins(); gateT=0; mode=0;
    say("YOUR JOURNEY HAS ENDED."); await wait(3600); if(!ok()) return;
    say("YOUR NEW STORY BEGINS."); await wait(3600); if(!ok()) return;
    say(""); mode=1; await wait(2800); if(!ok()) return;
    gateT=1; await wait(2400); if(!ok()) return;
    say("WELCOME TO YOUR BIRTHDAY SHORE."); mode=2; await wait(4000); if(!ok()) return;
    say(""); await finalPanel(arrival);
  }

  async function toggle(on){
    runId++;
    if(!on){ DV.dest=null; ui.style.display="none"; say(""); gateT=0; return; }
    if(!meDoc) return;
    const days=daysTo(meDoc.month,meDoc.day), p=Math.max(0,Math.min(1,1-days/365));
    DV.dest={x:0,z:DEST_Z*p};
    cp.copy(camera.position); L.set(boat.position.x,1.2,boat.position.z);
    sd=14; sy=0; sp=.28; zoom=1; mode=0;
    if(days===0){
      if(played){ gateT=1; mode=2; await finalPanel(arrival); } else arrival();
    } else {
      gateT=0;
      setUI("The shore is still distant",[`${days} day${days===1?"":"s"} until ${MONTHS[meDoc.month-1]} ${meDoc.day}`,`Your boat is ${Math.round(p*100)}% of the way. Drag to look around.`],[["Find my twin",goTwin,true]]);
    }
  }

  /* ---------- CAMERA (own orbit while on the shore page) ---------- */
  const L=new THREE.Vector3(), Lt=new THREE.Vector3(), cp=new THREE.Vector3(), want=new THREE.Vector3();
  let sy=0, sp=.28, sd=14, zoom=1, drag=false, lx=0, ly=0, was=false;
  cv.addEventListener("pointerdown",e=>{ drag=true; lx=e.clientX; ly=e.clientY; });
  cv.addEventListener("pointermove",e=>{ if(!drag||!active()) return; sy-=(e.clientX-lx)*.006; sp=Math.max(.05,Math.min(1.3,sp+(e.clientY-ly)*.004)); lx=e.clientX; ly=e.clientY; });
  addEventListener("pointerup",()=>{ drag=false; });
  cv.addEventListener("wheel",e=>{ if(active()) zoom=Math.max(.5,Math.min(1.8,zoom+e.deltaY*.001)); },{passive:true});

  /* ---------- PER-FRAME ---------- */
  const prev=DV.hook;
  DV.hook = t => {
    if(prev) prev(t);
    fairy.material.opacity=.7+Math.sin(t*3)*.25;
    floaters.forEach(f=>{ f.m.position.set(f.x,2+((t*.04+f.ph)%1)*16,f.z); });
    gateOpen+=(gateT-gateOpen)*.04; doorL.rotation.y=-gateOpen*1.5; doorR.rotation.y=gateOpen*1.5;
    twinStars.forEach((s,i)=>s.scale.setScalar(1+.15*Math.sin(t*2+i)));
    const a=active(); if(a!==was){ was=a; toggle(a); }
    if(!a){ boat.rotation.y+=(0-boat.rotation.y)*.05; return; }
    boat.rotation.y+=(Math.PI/2-boat.rotation.y)*.03;
    let dT=16;
    if(mode===0) Lt.set(boat.position.x,boat.position.y+2.5,boat.position.z-10);
    else if(mode===1){ Lt.set(0,2.6,ISLZ+8.3); dT=10; }
    else { Lt.set(0,5,ISLZ-2); dT=20; }
    L.lerp(Lt,.05); sd+=(dT*zoom-sd)*.05;
    want.set(L.x+Math.sin(sy)*Math.cos(sp)*sd, L.y+Math.sin(sp)*sd, L.z+Math.cos(sy)*Math.cos(sp)*sd);
    cp.lerp(want,.06); camera.position.copy(cp); camera.lookAt(L);
  };
}
