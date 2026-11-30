import {getApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,doc,getDoc,setDoc,deleteDoc,collection,onSnapshot,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DV = window.DV;
if (DV && DV.webgl) start();

function start(){
  const {THREE,scene,camera,boat} = DV;
  const app = getApp(), auth = getAuth(app), db = getFirestore(app);
  const FRESH = 12*60*1000;       // boat disappears if not refreshed for 12 min
  const BEAT  = 5*60*1000;        // refresh every 5 min

  const wave = (x,z,t) => Math.sin(x*.3+t)*.25 + Math.sin(z*.4+t*1.3)*.2;
  const blocked = () => { try{ return JSON.parse(localStorage.getItem("dv_block")||"[]"); }catch(e){ return []; } };

  // same spot for the same person, on every screen
  function spot(uid){
    let h=0; for(const c of uid) h=(h*31+c.charCodeAt(0))>>>0;
    const r=8+((h%1000)/1000)*22, a=(((h>>>10)%1000)/1000)*Math.PI*2;
    return {x:Math.cos(a)*r, z:Math.sin(a)*r, rot:((h>>>5)%628)/100};
  }

  function makeBoat(color,name){
    const g=new THREE.Group();
    const wood=new THREE.MeshStandardMaterial({color:0x6b4423,roughness:.8});
    g.add(new THREE.Mesh(new THREE.BoxGeometry(3,.6,1.3),wood));
    const bow=new THREE.Mesh(new THREE.ConeGeometry(.65,1.2,4),wood);
    bow.rotation.z=-Math.PI/2; bow.rotation.x=Math.PI/4; bow.position.set(2.05,0,0); g.add(bow);
    const st=bow.clone(); st.rotation.z=Math.PI/2; st.position.set(-2.05,0,0); g.add(st);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,1.4),wood); pole.position.set(.9,.9,0); g.add(pole);
    const lan=new THREE.Mesh(new THREE.BoxGeometry(.4,.5,.4),new THREE.MeshBasicMaterial({color})); lan.position.set(.9,1.75,0); g.add(lan);
    const glow=new THREE.Mesh(new THREE.SphereGeometry(1.4,16,16),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.18,depthWrite:false}));
    glow.position.copy(lan.position); g.add(glow);
    // name label
    const c=document.createElement("canvas"); c.width=512; c.height=128;
    const x=c.getContext("2d"); let size=52;
    x.font=`700 ${size}px Cinzel, serif`;
    while(x.measureText(name).width>480 && size>20){ size-=2; x.font=`700 ${size}px Cinzel, serif`; }
    x.textAlign="center"; x.fillStyle="#F5C66A"; x.shadowColor="#000"; x.shadowBlur=8; x.fillText(name,256,80);
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,fog:false}));
    sp.scale.set(6,1.5,1); sp.position.set(0,3.6,0); g.add(sp);
    g.scale.setScalar(1.3);
    return g;
  }

  // small counter, bottom-left
  const pill=document.createElement("div");
  pill.style.cssText="position:fixed;left:16px;bottom:16px;z-index:15;background:rgba(11,30,58,.85);border:1px solid rgba(245,198,106,.4);color:#DCE7F5;padding:8px 14px;border-radius:999px;font:600 .9rem Nunito,sans-serif;display:none;pointer-events:none";
  document.body.appendChild(pill);

  let mine=null, others={}, lastSnap=null, unsub=null, hb=null, pubFn=null, cx=0, cz=0;

  function sync(snap){
    const now=Date.now(), seen=new Set(), bl=blocked(), myId=auth.currentUser&&auth.currentUser.uid;
    snap.forEach(d=>{
      if(d.id===myId||bl.includes(d.id)) return;
      const p=d.data(), ms=p.t?p.t.toMillis():now;
      if(now-ms>FRESH) return;
      seen.add(d.id);
      const key=p.name+"|"+p.color; let o=others[d.id];
      if(!o||o.key!==key){
        if(o) scene.remove(o.g);
        const s=spot(d.id);
        o={g:makeBoat(p.color||"#F5C66A",p.name||"Traveller"),key,x:s.x,z:s.z,ph:Math.random()*6};
        o.g.position.set(s.x,0,s.z); o.g.rotation.y=s.rot; scene.add(o.g); others[d.id]=o;
      }
    });
    for(const id in others) if(!seen.has(id)){ scene.remove(others[id].g); delete others[id]; }
    const n=Object.keys(others).length+(mine?1:0);
    pill.textContent=`⛵ ${n} traveller${n===1?"":"s"} sailing now`;
  }

  setInterval(()=>{ if(lastSnap) sync(lastSnap); },60000);

  // runs every frame, called from app.js
  DV.hook = t => {
    const d=DV.dest, tx=d?d.x:(mine?mine.x:0), tz=d?d.z:(mine?mine.z:0);
    cx+=(tx-cx)*.03; cz+=(tz-cz)*.03;
    boat.position.set(cx,wave(cx,cz,t)+.3,cz);
    camera.position.x+=cx; camera.position.z+=cz; camera.lookAt(cx,1.2,cz);
    for(const id in others){
      const o=others[id];
      o.g.position.y=wave(o.x,o.z,t)+.3;
      o.g.rotation.z=Math.sin(t*1.1+o.ph)*.05; o.g.rotation.x=Math.cos(t*.9+o.ph)*.04;
    }
  };

  async function getMe(u){
    for(let i=0;i<6;i++){
      try{ const s=await getDoc(doc(db,"users",u.uid)); if(s.exists()) return s.data(); }catch(e){}
      await new Promise(r=>setTimeout(r,1500));
    }
    return null;
  }

  onAuthStateChanged(auth, async u=>{
    clearInterval(hb); if(unsub){ unsub(); unsub=null; }
    for(const id in others){ scene.remove(others[id].g); } others={}; lastSnap=null; pubFn=null;
    if(!u){ mine=null; pill.style.display="none"; return; }
    const me=await getMe(u); if(!me||auth.currentUser!==u) return;
    mine=spot(u.uid);
    pill.style.display="block"; pill.textContent="⛵ 1 traveller sailing now";
    if(me.visible!==false){
      pubFn=()=>setDoc(doc(db,"presence",u.uid),{name:me.name,boatName:me.boatName||"",color:me.color||"#F5C66A",t:serverTimestamp()}).catch(()=>{});
      pubFn(); hb=setInterval(pubFn,BEAT);
    }
    unsub=onSnapshot(collection(db,"presence"),snap=>{ lastSnap=snap; sync(snap); },()=>{});
  });

  addEventListener("pagehide",()=>{ const u=auth.currentUser; if(u&&pubFn) deleteDoc(doc(db,"presence",u.uid)).catch(()=>{}); });
  document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible"&&pubFn) pubFn(); });
}
