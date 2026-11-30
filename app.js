import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,createUserWithEmailAndPassword,signInWithEmailAndPassword,onAuthStateChanged,signOut,deleteUser} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,setDoc,getDoc,getDocs,addDoc,deleteDoc,updateDoc,collection,query,where,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ====== 1. PASTE YOUR FIREBASE CONFIG HERE ====== */
const firebaseConfig = {
  apiKey: "AIzaSyC9Fyd1ErKEUmqpSmG9fBSq_LeaZ6rBymU",
  authDomain: "decemberverse-3cf57.firebaseapp.com",
  projectId: "decemberverse-3cf57",
  storageBucket: "decemberverse-3cf57.firebasestorage.app",
  messagingSenderId: "989978061059",
  appId: "1:989978061059:web:789082f1f58a533a116136"
};
/* ================================================ */

const app = initializeApp(firebaseConfig);
const auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
let me = null, meDoc = null, mode = "login";

const toast = t => { const e=$("toast"); e.textContent=t; e.classList.add("on"); setTimeout(()=>e.classList.remove("on"),2600); };
const esc = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const bkey = (m,d) => `${m}-${d}`;
const blocked = () => JSON.parse(localStorage.getItem("dv_block")||"[]");

/* ---------- THREE.JS WORLD ---------- */
const cv = $("bg");
let renderer, scene, camera, boat, ocean, lanternLight, lanternMesh, camTarget = {z:9,y:3.2}, mx=0, my=0, webgl=true;
let yaw=0, pitch=.2, tYaw=0, tPitch=.2, dist=14, dragging=false, lx=0, ly=0;
const mobile = innerWidth < 800, reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
const wave = (x,z,t) => Math.sin(x*.3+t)*.25 + Math.sin(z*.4+t*1.3)*.2;
try {
  renderer = new THREE.WebGLRenderer({canvas:cv,antialias:!mobile});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x07152D); scene.fog = new THREE.FogExp2(0x0B1E3A,.018);
  camera = new THREE.PerspectiveCamera(55,1,.1,500); camera.position.set(0,3.2,14);
  scene.add(new THREE.AmbientLight(0x5a6fa0,.7));
  const moonL = new THREE.DirectionalLight(0xdce7f5,1.1); moonL.position.set(-20,30,-40); scene.add(moonL);
  // stars
  const n = mobile?500:1400, pos = new Float32Array(n*3);
  for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,h=Math.random()*Math.PI*.45+.05,r=200;pos[i*3]=Math.cos(a)*Math.cos(h)*r;pos[i*3+1]=Math.sin(h)*r;pos[i*3+2]=Math.sin(a)*Math.cos(h)*r-50;}
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position",new THREE.BufferAttribute(pos,3));
  const stars = new THREE.Points(sg,new THREE.PointsMaterial({color:0xffffff,size:1.4,sizeAttenuation:false,fog:false})); scene.add(stars);
  // moon
  const moon = new THREE.Mesh(new THREE.SphereGeometry(8,32,32),new THREE.MeshBasicMaterial({color:0xdce7f5,fog:false})); moon.position.set(-60,70,-180); scene.add(moon);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(14,32,32),new THREE.MeshBasicMaterial({color:0xdce7f5,transparent:true,opacity:.12,fog:false})); glow.position.copy(moon.position); scene.add(glow);
  // ocean
  const og = new THREE.PlaneGeometry(260,260,mobile?60:100,mobile?60:100); og.rotateX(-Math.PI/2);
  ocean = new THREE.Mesh(og,new THREE.MeshStandardMaterial({color:0x0B1E3A,roughness:.35,metalness:.4,flatShading:true})); scene.add(ocean);
  // moon reflection strip
  const refl = new THREE.Mesh(new THREE.PlaneGeometry(10,200),new THREE.MeshBasicMaterial({color:0xdce7f5,transparent:true,opacity:.12,fog:false})); refl.rotation.x=-Math.PI/2; refl.position.set(-16,.3,-100); scene.add(refl);
  // boat
  boat = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({color:0x6b4423,roughness:.8});
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3,.6,1.3),wood); boat.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(.65,1.2,4),wood); bow.rotation.z=-Math.PI/2; bow.rotation.x=Math.PI/4; bow.position.set(2.05,0,0); boat.add(bow);
  const stern = bow.clone(); stern.rotation.z=Math.PI/2; stern.position.set(-2.05,0,0); boat.add(stern);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.5,.12,1.1),new THREE.MeshStandardMaterial({color:0x8a5a2e})); seat.position.set(-.6,.4,0); boat.add(seat);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,1.4),wood); pole.position.set(.9,.9,0); boat.add(pole);
  lanternMesh = new THREE.Mesh(new THREE.BoxGeometry(.4,.5,.4),new THREE.MeshBasicMaterial({color:0xF5C66A})); lanternMesh.position.set(.9,1.75,0); boat.add(lanternMesh);
  lanternLight = new THREE.PointLight(0xF5C66A,18,16); lanternLight.position.copy(lanternMesh.position); boat.add(lanternLight);
  boat.scale.setScalar(1.3); scene.add(boat);
  const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}; resize(); addEventListener("resize",resize);
  cv.style.touchAction="none";
cv.addEventListener("pointerdown",e=>{dragging=true;lx=e.clientX;ly=e.clientY;cv.setPointerCapture(e.pointerId);});
cv.addEventListener("pointermove",e=>{
  if(!dragging)return;
  tYaw-=(e.clientX-lx)*.006;
  tPitch+=(e.clientY-ly)*.004;
  tPitch=Math.max(.03,Math.min(1.3,tPitch));
  lx=e.clientX;ly=e.clientY;
});
const stopDrag=()=>{dragging=false;};
cv.addEventListener("pointerup",stopDrag);
cv.addEventListener("pointercancel",stopDrag);
cv.addEventListener("wheel",e=>{camTarget.z=Math.max(4,Math.min(18,camTarget.z+e.deltaY*.01));},{passive:true});
  const clock = new THREE.Clock();
  (function loop(){
    requestAnimationFrame(loop);
    const t = clock.getElapsedTime()*(reduce?.3:1), p = og.attributes.position;
    for(let i=0;i<p.count;i++) p.setY(i,wave(p.getX(i),p.getZ(i),t));
    p.needsUpdate=true; og.computeVertexNormals();
    boat.position.y = wave(0,0,t)+.3; boat.rotation.z = Math.sin(t*1.1)*.05; boat.rotation.x = Math.cos(t*.9)*.04;
    lanternLight.intensity = 16+Math.sin(t*5)*2;
    stars.rotation.y = t*.003;
    dist += (camTarget.z-dist)*.03;
yaw += (tYaw-yaw)*.12; pitch += (tPitch-pitch)*.12;
camera.position.set(
  Math.sin(yaw)*Math.cos(pitch)*dist,
  1.2+Math.sin(pitch)*dist,
  Math.cos(yaw)*Math.cos(pitch)*dist
);
camera.lookAt(0,1.2,0);
    if(window.DV && window.DV.hook) window.DV.hook(t);
    renderer.render(scene,camera);
  })();
} catch(e){ webgl=false; document.body.style.background="linear-gradient(#07152D,#263D66)"; }
window.DV = {THREE, scene, camera, boat, webgl, hook:null};
const setLanternColor = c => { if(!webgl)return; lanternMesh.material.color.set(c); lanternLight.color.set(c); };

/* ---------- NAVIGATION ---------- */
function show(v){
  document.querySelectorAll(".view").forEach(x=>x.classList.remove("show"));
  $("v-"+v).classList.add("show"); $("nav").classList.remove("open");
  if(window.innerWidth<800) $("nav").classList.add("hidden");
  if(webgl) camTarget = v==="home"?{z:9,y:3.2}:{z:7,y:2.6};
  ({boat:loadBoat,lanterns:loadWishes,letters:loadLetters,shore:loadShore,twin:loadTwin,map:loadMap,profile:loadProfile,cards:()=>$("cMake").click()})[v]?.();
}
document.querySelectorAll("#nav button").forEach(b=>b.onclick=()=>show(b.dataset.v));
$("menuBtn").onclick=()=>$("nav").classList.toggle("hidden");
$("begin").onclick=()=>{ if(webgl){camTarget={z:5,y:2};} lanternLight && (lanternLight.distance=30); setTimeout(()=>show(me?"boat":"auth"),900); };

/* ---------- SOUND (synth, opt-in) ---------- */
let actx, soundOn = localStorage.getItem("dv_sound")==="1" && false;
$("sound").onclick=()=>{
  if(!actx){ actx=new (window.AudioContext||window.webkitAudioContext)();
    const buf=actx.createBuffer(1,actx.sampleRate*2,actx.sampleRate), d=buf.getChannelData(0); for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*.5;
    const src=actx.createBufferSource(); src.buffer=buf; src.loop=true;
    const f=actx.createBiquadFilter(); f.type="lowpass"; f.frequency.value=400;
    const lfo=actx.createOscillator(); lfo.frequency.value=.12; const lg=actx.createGain(); lg.gain.value=200; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    window.vol=actx.createGain(); window.vol.gain.value=0; src.connect(f); f.connect(window.vol); window.vol.connect(actx.destination); src.start(); }
  soundOn=!soundOn; window.vol.gain.value=soundOn?.25:0; $("sound").textContent=soundOn?"🔊":"🔇"; localStorage.setItem("dv_sound",soundOn?"1":"0");
};

/* ---------- AUTH ---------- */
const bm=$("bm"), bd=$("bd");
MONTHS.forEach((m,i)=>bm.add(new Option(m,i+1))); bm.value=12;
const fillDays=()=>{const n=new Date(2024,bm.value,0).getDate();bd.innerHTML="";for(let i=1;i<=n;i++)bd.add(new Option(i,i));}; fillDays(); bm.onchange=fillDays;
$("tLogin").onclick=()=>{mode="login";$("joinFields").classList.add("hidden");$("tLogin").classList.add("on");$("tJoin").classList.remove("on");};
$("tJoin").onclick=()=>{mode="join";$("joinFields").classList.remove("hidden");$("tJoin").classList.add("on");$("tLogin").classList.remove("on");};
$("authGo").onclick=async()=>{
  const email=$("email").value.trim(), pass=$("pass").value; $("authMsg").textContent="";
  try{
    if(mode==="login"){ await signInWithEmailAndPassword(auth,email,pass); }
    else{
      if(!$("name").value.trim()) return $("authMsg").textContent="Please choose a display name.";
      if(!$("age").checked) return $("authMsg").textContent="You must confirm you are 13 or older.";
      const cr=await createUserWithEmailAndPassword(auth,email,pass);
      await setDoc(doc(db,"users",cr.user.uid),{
        name:$("name").value.trim(),month:+bm.value,day:+bd.value,bkey:bkey(bm.value,bd.value),intro:$("intro").value.trim(),
        color:$("color").value,boatName:"The Wandering Star",visible:$("vis").checked,created:serverTimestamp()});
      if($("firstWish").value.trim()) await addDoc(collection(db,"wishes"),{uid:cr.user.uid,name:$("name").value.trim(),text:$("firstWish").value.trim(),color:$("color").value,public:false,approved:false,created:serverTimestamp()});
      toast("Welcome aboard, traveller."); 
      setTimeout(()=>location.reload(),1200);
    }
  }catch(e){ $("authMsg").textContent=e.message.replace("Firebase: ",""); }
};
onAuthStateChanged(auth,async u=>{
  me=u;
  if(u){ const s=await getDoc(doc(db,"users",u.uid)); meDoc=s.exists()?s.data():null;
    if(!meDoc){ return; }
    $("nav").classList.remove("hidden"); if(innerWidth<800)$("nav").classList.add("hidden"); setLanternColor(meDoc.color);
    if($("v-auth").classList.contains("show")) show("boat");
  } else { meDoc=null; if(innerWidth>=800)$("nav").classList.add("hidden"); }
});
const need=()=>{ if(!me||!meDoc){ toast("Please sign in first"); show("auth"); return false;} return true; };

/* ---------- BIRTHDAY MATH ---------- */
function nextBirthday(m,d){
  const now=new Date(), today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const make=y=>{ if(m===2&&d===29&&new Date(y,1,29).getMonth()!==1) return new Date(y,1,28); return new Date(y,m-1,d); };
  let b=make(today.getFullYear()); if(b<today) b=make(today.getFullYear()+1);
  return {date:b,days:Math.round((b-today)/864e5)};
}
const isBirthday=()=>meDoc && nextBirthday(meDoc.month,meDoc.day).days===0;

/* ---------- BOAT ---------- */
function loadBoat(){
  if(!need())return; const nb=nextBirthday(meDoc.month,meDoc.day);
  $("boatName").textContent=meDoc.boatName; $("boatInput").value=meDoc.boatName; $("boatColor").value=meDoc.color;
  $("count").textContent=nb.days===0?"🎂 Today!":nb.days; $("countTxt").textContent=nb.days===0?"Your boat has reached the shore.":`days until your birthday shore (${MONTHS[meDoc.month-1]} ${meDoc.day})`;
}
$("boatColor").oninput=e=>setLanternColor(e.target.value);
$("saveBoat").onclick=async()=>{ if(!need())return;
  const v={boatName:$("boatInput").value.trim()||meDoc.boatName,color:$("boatColor").value};
  await updateDoc(doc(db,"users",me.uid),v); Object.assign(meDoc,v); loadBoat(); toast("Boat saved"); };

/* ---------- WISH LANTERNS ---------- */
let wishData=[];
async function loadWishes(){
  const sky=$("sky"); sky.innerHTML="";
  for(let i=0;i<70;i++){const s=document.createElement("i");s.style.cssText=`position:absolute;left:${Math.random()*100}%;top:${Math.random()*100}%;width:2px;height:2px;background:#fff;opacity:${Math.random()}`;sky.appendChild(s);}
  const snap=await getDocs(query(collection(db,"wishes"),where("public","==",true),where("approved","==",true)));
  wishData=snap.docs.map(d=>d.data()).filter(w=>!blocked().includes(w.uid));
  $("lit").textContent="Lanterns lit: "+wishData.length;
  wishData.forEach(w=>{ const l=document.createElement("div"); l.className="lantern";
    l.style.cssText=`left:${8+Math.random()*84}%;top:${10+Math.random()*60}%;background:${w.color};--c:${w.color};animation-delay:-${Math.random()*9}s`;
    l.onclick=()=>{const p=$("wishPop");p.innerHTML=`“${esc(w.text)}”<br><small>— ${esc(w.name)}</small> <button class="mini" id="x">close</button>`;p.classList.remove("hidden");$("x").onclick=()=>p.classList.add("hidden");};
    sky.appendChild(l); });
  if(me) loadMyWishes();
}
async function loadMyWishes(){
  const s=await getDocs(query(collection(db,"wishes"),where("uid","==",me.uid))); $("myWishes").innerHTML="";
  s.forEach(d=>{const w=d.data(),e=document.createElement("div");
    e.innerHTML=`<p>🏮 ${esc(w.text)} <small>(${w.public?(w.approved?"public":"awaiting approval"):"private"})</small> <button class="mini">edit</button><button class="mini">delete</button></p>`;
    const [ed,del]=e.querySelectorAll("button");
    ed.onclick=async()=>{const t=prompt("Edit wish",w.text); if(t){await updateDoc(doc(db,"wishes",d.id),{text:t.slice(0,140),approved:true}); loadWishes();}};
    del.onclick=async()=>{await deleteDoc(doc(db,"wishes",d.id)); loadWishes();};
    $("myWishes").appendChild(e);});
}
$("openWish").onclick=()=>{ if(need()) $("wishForm").classList.remove("hidden"); };
$("wClose").onclick=()=>$("wishForm").classList.add("hidden");
$("wGo").onclick=async()=>{ const t=$("wText").value.trim(); if(!t)return toast("Write your wish first");
  await addDoc(collection(db,"wishes"),{uid:me.uid,name:meDoc.name,text:t,color:$("wColor").value,public:$("wPub").checked,approved:true,created:serverTimestamp()});
$("wText").value=""; toast("Your lantern is lit ✨"); loadWishes(); };

/* ---------- BOTTLE LETTERS ---------- */
async function loadLetters(){
  if(!need())return; const box=$("bottles"); box.innerHTML="";
  const s=await getDocs(query(collection(db,"letters"),where("approved","==",true)));
  let n=0; s.forEach(d=>{const l=d.data();
    if(l.uid===me.uid||l.kind==="future"||blocked().includes(l.uid)) return;
    if(l.kind==="twin"&&l.bkey!==meDoc.bkey) return; n++;
    const e=document.createElement("div"); e.className="bottle"; e.textContent="🍾 A bottle drifts closer... (tap to open)";
    e.onclick=()=>{e.className="";e.innerHTML=`<div class="paper" style="background:${esc(l.paper)}">${esc(l.text)}</div><button class="mini">Report</button>`;
      e.querySelector("button").onclick=async()=>{await addDoc(collection(db,"reports"),{by:me.uid,letter:d.id,created:serverTimestamp()});toast("Reported, thank you");};};
    box.appendChild(e);});
  if(!n) box.innerHTML="<p>No bottles have reached your shore yet.</p>";
  const my=await getDocs(query(collection(db,"letters"),where("uid","==",me.uid))); $("myLetters").innerHTML="";
  my.forEach(d=>{const l=d.data(),e=document.createElement("div"); const locked=l.kind==="future"&&!isBirthday();
    e.innerHTML=`<p><b>${l.kind}</b> · ${l.approved?"delivered":"awaiting review"} · ${locked?"🔒 unlocks on your birthday":esc(l.text)} <button class="mini">delete</button></p>`;
    e.querySelector("button").onclick=async()=>{await deleteDoc(doc(db,"letters",d.id));loadLetters();}; $("myLetters").appendChild(e);});
}
$("lGo").onclick=async()=>{ if(!need())return; const t=$("lText").value.trim(); if(!t)return;
  await addDoc(collection(db,"letters"),{uid:me.uid,kind:$("lKind").value,text:t,paper:$("lPaper").value,bkey:meDoc.bkey,approved:false,created:serverTimestamp()});
  $("lText").value=""; $("lMsg").textContent="Your bottle floats away. It will be delivered after review 🌊"; loadLetters(); };

/* ---------- BIRTHDAY SHORE ---------- */
function loadShore(){
  if(!need())return; const nb=nextBirthday(meDoc.month,meDoc.day), box=$("shoreBox");
  if(nb.days===0){
    box.innerHTML=`<h1 style="font-size:2rem">YOUR JOURNEY HAS ENDED.</h1><p class="sub">YOUR NEW STORY BEGINS.</p><p style="font-size:4rem">🏝️🏮🌳</p><h2>WELCOME TO YOUR BIRTHDAY SHORE.</h2><button class="gold" id="goTwin">Find my birthday twins</button>`;
    $("goTwin").onclick=()=>show("twin"); if(webgl)camTarget={z:4,y:1.5};
  } else box.innerHTML=`<h2>The shore is still distant</h2><p>Your boat will reach the island in <b>${nb.days}</b> days.</p><p style="font-size:3rem">🌊⛵</p><p class="quote">The Birthday Shore opens on ${MONTHS[meDoc.month-1]} ${meDoc.day}. You can still find your twin any time.</p>`;
}

/* ---------- TWINS ---------- */
async function loadTwin(){
  if(!need())return; $("twinTitle").textContent=`Birthday twins · ${MONTHS[meDoc.month-1]} ${meDoc.day}`;
  const list=$("twinList"); list.innerHTML="";
  const s=await getDocs(query(collection(db,"users"),where("bkey","==",meDoc.bkey),where("visible","==",true)));
  const twins=s.docs.filter(d=>d.id!==me.uid&&!blocked().includes(d.id));
  if(!twins.length){ list.innerHTML="<p>Your twin's star hasn't appeared in our sky yet.<br>Perhaps someone is still sailing towards us.</p>"; return; }
  list.insertAdjacentHTML("beforebegin","");
  twins.forEach(d=>{const u=d.data(),e=document.createElement("div"); e.className="card";
    e.innerHTML=`<p style="font-size:.7rem;letter-spacing:.2em">THE STARS HAVE BROUGHT YOU TOGETHER</p><h4>${esc(u.name)}</h4><small>${MONTHS[u.month-1]} ${u.day} · ✦ The ${MONTHS[u.month-1]} ${u.day} Constellation</small><p>${esc(u.intro)}</p><p style="color:${esc(u.color)}">🏮 sailing in ${esc(u.boatName)}</p><button class="mini">Send a bottle letter</button><button class="mini">Report</button><button class="mini">Block</button>`;
    const [a,r,b]=e.querySelectorAll("button");
    a.onclick=()=>{$("lKind").value="twin";show("letters");};
    r.onclick=async()=>{await addDoc(collection(db,"reports"),{by:me.uid,user:d.id,created:serverTimestamp()});toast("Reported");};
    b.onclick=()=>{localStorage.setItem("dv_block",JSON.stringify([...blocked(),d.id]));e.remove();toast("Blocked");};
    list.appendChild(e);});
}

/* ---------- STAR MAP (real data) ---------- */
async function loadMap(){
  const c=$("galaxy"),x=c.getContext("2d"); c.width=innerWidth; c.height=innerHeight;
  const s=await getDocs(collection(db,"users")), groups={}; s.forEach(d=>{const u=d.data(); (groups[u.bkey]??=[]).push(u);});
  $("mapInfo").textContent=`${s.size} member${s.size===1?"":"s"} · ${Object.keys(groups).length} birthdays`;
  x.fillStyle="#07152D"; x.fillRect(0,0,c.width,c.height);
  const pts=[]; const rnd=k=>{let h=0;for(const ch of k)h=(h*31+ch.charCodeAt(0))>>>0;return[(h%1000)/1000,((h>>>10)%1000)/1000];};
  for(const k in groups){const[a,b]=rnd(k+"x"); const px=60+a*(c.width-120), py=110+b*(c.height-200); pts.push({k,px,py,n:groups[k].length});
    groups[k].forEach((u,i)=>{const ang=i*2.4,r=12+i*5,sx=px+Math.cos(ang)*r,sy=py+Math.sin(ang)*r;
      if(groups[k].length>1){x.strokeStyle="rgba(182,163,232,.5)";x.beginPath();x.moveTo(px,py);x.lineTo(sx,sy);x.stroke();}
      x.fillStyle=u.color||"#F5C66A";x.shadowColor=u.color||"#F5C66A";x.shadowBlur=14;x.beginPath();x.arc(sx,sy,3.5,0,7);x.fill();});}
  x.shadowBlur=0; if(!s.size){x.fillStyle="#DCE7F5";x.font="20px Nunito";x.fillText("The sky is waiting for its first star.",40,160);}
  c.onclick=e=>{const p=pts.find(p=>Math.hypot(p.px-e.clientX,p.py-e.clientY)<40); if(p){const[m,d]=p.k.split("-");toast(`${MONTHS[m-1]} ${d}: ${p.n} member${p.n>1?"s":""}`);}};
}

/* ---------- GREETING CARDS ---------- */
const THEMES={"Midnight Ocean":["#07152D","#263D66"],"Golden Stars":["#3a2a0a","#b8934f"],"Moonlight Wishes":["#1b2540","#DCE7F5"],"December Snow":["#263D66","#e8f0fa"],"Shooting Stars":["#07152D","#B6A3E8"],"Magical Lanterns":["#0B1E3A","#E8BBD0"]};
function wrap(x,t,px,py,w,lh){let l="";for(const wd of t.split(" ")){const test=l+wd+" ";if(x.measureText(test).width>w&&l){x.fillText(l,px,py);l=wd+" ";py+=lh;}else l=test;}x.fillText(l,px,py);}
$("cMake").onclick=()=>{
  const c=$("cardCv"),x=c.getContext("2d"),[a,b]=THEMES[$("cTheme").value];
  const g=x.createLinearGradient(0,0,0,500);g.addColorStop(0,a);g.addColorStop(1,b);x.fillStyle=g;x.fillRect(0,0,800,500);
  for(let i=0;i<60;i++){x.fillStyle=`rgba(255,255,255,${Math.random()})`;x.fillRect(Math.random()*800,Math.random()*300,2,2);}
  x.strokeStyle="#F5C66A";x.lineWidth=4;x.strokeRect(20,20,760,460);x.lineWidth=1;x.strokeRect(32,32,736,436);
  x.textAlign="center";x.fillStyle="#F5C66A";x.font="700 40px Cinzel, serif";x.fillText("Happy Birthday",400,110);
  x.fillStyle="#DCE7F5";x.font="28px Cinzel, serif";x.fillText($("cTo").value||"dear traveller",400,160);
  x.font="34px Caveat, cursive";wrap(x,$("cMsg").value||"May your lantern light the way.",400,230,600,44);
  x.font="50px serif";x.fillText("🏮",400,430);
};
$("cDl").onclick=async()=>{const a=document.createElement("a");a.download="birthday-card.png";a.href=$("cardCv").toDataURL();a.click();
  if(me) await addDoc(collection(db,"greetingCards"),{uid:me.uid,theme:$("cTheme").value,to:$("cTo").value,msg:$("cMsg").value,created:serverTimestamp()});};
$("cShare").onclick=()=>{$("cardCv").toBlob(async b=>{const f=new File([b],"card.png",{type:"image/png"});
  if(navigator.canShare?.({files:[f]})) navigator.share({files:[f],title:"Birthday card"}); else toast("Sharing isn't supported here. Use Download.");});};

/* ---------- PROFILE ---------- */
async function loadProfile(){
  if(!need())return; const nb=nextBirthday(meDoc.month,meDoc.day);
  $("pInfo").innerHTML=`<p><b>${esc(meDoc.name)}</b> · ${MONTHS[meDoc.month-1]} ${meDoc.day} · ⛵ ${esc(meDoc.boatName)} · <span style="color:${esc(meDoc.color)}">🏮</span> · ${nb.days} days to go</p>`;
  $("pName").value=meDoc.name;$("pIntro").value=meDoc.intro;$("pVis").checked=meDoc.visible;
  const s=await getDocs(query(collection(db,"greetingCards"),where("uid","==",me.uid))); $("myCards").innerHTML="";
  s.forEach(d=>{const c=d.data();$("myCards").innerHTML+=`<p>🎂 ${esc(c.theme)} → ${esc(c.to)}</p>`;});
}
$("pSave").onclick=async()=>{const v={name:$("pName").value.trim()||meDoc.name,intro:$("pIntro").value.trim(),visible:$("pVis").checked};
  await updateDoc(doc(db,"users",me.uid),v);Object.assign(meDoc,v);toast("Saved");loadProfile();};
async function wipe(){for(const col of ["wishes","letters","greetingCards"]){const s=await getDocs(query(collection(db,col),where("uid","==",me.uid)));for(const d of s.docs)await deleteDoc(d.ref);}}
$("pDelContent").onclick=async()=>{if(confirm("Delete all your wishes, letters and cards?")){await wipe();toast("Deleted");loadProfile();}};
$("pLogout").onclick=async()=>{await signOut(auth);show("home");};
$("pDelete").onclick=async()=>{ if(!confirm("Delete your account forever?"))return;
  try{await wipe();await deleteDoc(doc(db,"users",me.uid));await deleteUser(me);show("home");toast("Account deleted");}
  catch(e){toast("Please log in again, then retry.");} };
