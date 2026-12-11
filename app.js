"use strict";
/* ===== 고칠 곳 ===== */
const CFG={
 start:"2026-03-02", graduation:"2027-01-02", students:[], count:33,
 events:{"2026-12-25":"크리스마스","2027-01-01":"새해","2027-01-02":"졸업식"},
 tt:[["중국어","영어","국어","기가","과학"],
     ["영어","과학","역사","사회","기가"],
     ["기가","창체3","사회","역사","수학"],
     ["국어","국어","미술","수학","영어"],
     ["체육","기가","중국어","국어","체육"],
     ["과학","체육","수학","영어","동3"],
     ["","음악","","과학",""]],
 ttTimes:["09:05","10:00","10:55","11:50","13:45","14:40","15:35"],
 quiz:[["우리 반은 몇 반일까?",["6반","7반","8반","9반"],2],["중학교는 몇 년 다닐까?",["2년","3년","4년","5년"],1],["우리 학교 이름은?",["동탄중","수원중","화성중","오산중"],0]],
 todo:["반 단체 사진 찍기","롤링페이퍼 받기","선생님께 감사 편지 쓰기","사물함·책상 정리하기","교과서·도서관 책 반납","친구들과 연락처 교환","졸업 앨범에 넣을 사진 고르기","고등학교 배정·준비물 확인","추억 기록 10개 쓰기","미래의 나에게 편지 쓰기"]
};
/* ================== */

/* 다른 사이트가 이 페이지를 iframe 으로 덮어씌우는 공격(클릭재킹) 방어 */
if(window.top!==window.self){document.documentElement.hidden=true;try{window.top.location.href=window.location.href}catch(e){}}

const $=s=>document.querySelector(s),pad=n=>String(n).padStart(2,"0");
const esc=s=>String(s).replace(/[&<>"'`]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;","`":"&#96;"}[c]));
const names=CFG.students.length?CFG.students:Array.from({length:CFG.count},(_,i)=>`${i+1}번`);
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const today=()=>{const n=new Date();return `${n.getFullYear()}-${pad(n.getMonth()+1)}-${pad(n.getDate())}`};
const isDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s);
const cid=s=>String(s||"").replace(/\W/g,"").slice(0,20);
const arm=(btn,fn)=>{if(btn.dataset.arm){fn();return}btn.dataset.arm=1;const o=btn.textContent;btn.textContent="정말?";setTimeout(()=>{if(btn.isConnected){delete btn.dataset.arm;btn.textContent=o}},2500)};
const mk=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const nowIso=()=>new Date().toISOString();

/* ----- 서버에서 온 값은 믿지 않고 형식을 다시 검사해요 ----- */
const TAGS=["수업","행사","친구","급식","웃긴 일","기타"];
const cleanTodo=r=>{const done={},custom=[];
 if(r&&typeof r==="object"){
  if(r.done&&typeof r.done==="object")for(const k of Object.keys(r.done).slice(0,80)){const c=cid(k);if(c&&r.done[k])done[c]=1}
  if(Array.isArray(r.custom))for(const x of r.custom.slice(0,30))if(x&&typeof x.t==="string")custom.push({id:cid(x.id)||uid(),t:x.t.slice(0,40)})}
 return {done,custom}};

/* ----- Supabase: 모든 기록은 여기에 저장돼요 (브라우저 저장소는 로그인 토큰만 써요) ----- */
const BUCKET="class-photos",MAX_UP=5;
const SB=(()=>{const c=window.APP_CONFIG||{};
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.SUPABASE_URL||"")||!c.SUPABASE_ANON_KEY||/YOUR-/.test(c.SUPABASE_ANON_KEY)||!window.supabase)return null;
 try{return window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})}catch(e){return null}})();

let CTX=null,CTXP=null;   /* CTX = {user, mem:{nickname,role,banned}|null} */
const isDev=()=>!!(CTX&&CTX.mem&&CTX.mem.role==="developer"&&!CTX.mem.banned);
async function ensureUser(){const {data:{session}}=await SB.auth.getSession();if(session)return session.user;const {data,error}=await SB.auth.signInAnonymously();if(error)throw error;return data.user}
async function getMember(id){const {data,error}=await SB.from("members").select("nickname,role,banned").eq("user_id",id).maybeSingle();if(error)throw error;return data}
const loadCtx=()=>CTXP||(CTXP=(async()=>{const user=await ensureUser();CTX={user,mem:await getMember(user.id)};renderNav();return CTX})().catch(e=>{CTXP=null;throw e}));

/* 반 코드를 입력해 입장한 사람만 아래 기능을 쓸 수 있어요 */
async function gate(b,fn){
 if(!SB){b.append(mk("p","sm","이 기능은 Supabase 연결이 필요해요. config.js 에 주소와 키를 넣고 supabase_setup.sql 을 실행하면 열려요."));return}
 b.append(mk("p","sm","불러오는 중…"));
 try{await loadCtx()}catch(e){if(b.isConnected)b.replaceChildren(mk("p","err","연결에 실패했어요. 잠시 뒤 다시 시도해 주세요."));return}
 if(!b.isConnected)return;
 const go=()=>{b.replaceChildren();return fn(b)};
 if(!CTX.mem){joinForm(b,go);return}
 if(CTX.mem.banned){b.replaceChildren(mk("p","err","이용이 제한된 계정이에요. 궁금한 점은 개발자에게 물어보세요."));return}
 return go()}

function joinForm(b,done){
 b.innerHTML=`<p>8반 친구만 들어올 수 있어요. 반 코드를 입력해 주세요.</p><div class="row"><input id="jc" type="password" maxlength="100" placeholder="반 코드" autocomplete="off" class="grow"><input id="jn" maxlength="12" placeholder="닉네임" class="w110"><button id="jb">입장</button></div><p class="err" id="je" role="alert"></p>`;
 b.querySelector("#jb").onclick=async e=>{const btn=e.target,m=b.querySelector("#je");m.textContent="";btn.disabled=true;
  try{const {data,error}=await SB.rpc("join_class",{p_code:b.querySelector("#jc").value,p_nick:b.querySelector("#jn").value.trim().slice(0,12)});
   if(error){m.textContent=/too many/i.test(error.message)?"너무 많이 틀렸어요. 10분 뒤에 다시 해보세요.":/locked/i.test(error.message)?"지금은 입장이 잠시 막혀 있어요. 10분 뒤에 다시 해보세요.":/full/i.test(error.message)?"정원이 가득 찼어요. 개발자에게 물어보세요.":/banned/i.test(error.message)?"이용이 제한된 계정이에요.":"입장하지 못했어요.";btn.disabled=false;return}
   if(data!==true){m.textContent="코드가 달라요.";btn.disabled=false;return}
   b.querySelector("#jc").value="";CTX.mem=await getMember(CTX.user.id);renderNav();
   if(!CTX.mem){m.textContent="입장하지 못했어요.";btn.disabled=false;return}
   if(CTX.mem.banned){b.replaceChildren(mk("p","err","이용이 제한된 계정이에요."));return}
   done()
  }catch(er){m.textContent="입장하지 못했어요.";btn.disabled=false}}}

/* ----- 사진: 작은 WEBP 로 줄이기 (큰 사진 1024px + 목록용 작은 사진 280px) ----- */
const thumbPath=p=>p.replace(/(\.[a-z]+)$/,"_t$1");
const toBlob=(c,t,q)=>new Promise(r=>c.toBlob(r,t,q));
async function encode(bm,side,qs,goal,hard){
 const s=Math.min(1,side/Math.max(bm.width,bm.height)),c=document.createElement("canvas");
 c.width=Math.max(1,Math.round(bm.width*s));c.height=Math.max(1,Math.round(bm.height*s));
 const g=c.getContext("2d");g.imageSmoothingQuality="high";g.drawImage(bm,0,0,c.width,c.height);   /* 다시 그리면 EXIF(위치 정보 등)가 모두 사라져요 */
 for(const t of ["image/webp","image/jpeg"]){          /* WEBP 를 못 만드는 브라우저(일부 사파리)는 JPEG 로 */
  let last=null;
  for(const q of qs){const bl=await toBlob(c,t,q);if(!bl||bl.type!==t){last=null;break}last=bl;if(bl.size<=goal)return {bl,ext:t==="image/webp"?"webp":"jpg"}}
  if(last&&last.size<=hard)return {bl:last,ext:t==="image/webp"?"webp":"jpg"}}
 throw new Error("size")}
async function shrink(file){
 let bm;try{bm=await createImageBitmap(file,{imageOrientation:"from-image"})}catch(e){bm=await createImageBitmap(file)}
 try{const main=await encode(bm,1024,[.7,.6,.5,.42],150*1024,400*1024);
  let thumb=null;try{thumb=await encode(bm,280,[.6,.5,.4],20*1024,80*1024)}catch(e){}
  return {main,thumb:thumb&&thumb.ext===main.ext?thumb:null}}
 finally{bm.close&&bm.close()}}
const safeUrl=u=>typeof u==="string"&&/^https:\/\/[a-z0-9-]+\.supabase\.co\//.test(u)?u:"";
function lightbox(src,alt){const o=mk("div","lb"),im=mk("img");im.src=src;im.alt=alt||"";im.referrerPolicy="no-referrer";o.append(im);
 const k=e=>{if(e.key==="Escape")close()},close=()=>{o.remove();removeEventListener("keydown",k)};
 o.onclick=close;addEventListener("keydown",k);document.body.append(o)}

const URLC=new Map();   /* 사진 주소를 잠깐 기억해서 같은 사진을 또 받지 않아요 */
let FLUSH=null;   /* 화면을 옮기기 전에 저장하지 못한 내용을 먼저 저장해요 */

const APPS={
log:{t:"추억 기록장",d:"기억나는 순간을 날짜와 함께 남겨요 (나만 볼 수 있어요)",async r(b){await gate(b,async()=>{
 let flt="전체",rows=[];
 b.innerHTML=`<div class="row"><input type="date" id="ld" class="w160"><input id="lt" placeholder="제목" maxlength="40" class="grow"><select id="lg">${TAGS.map(t=>`<option>${t}</option>`).join("")}</select></div><textarea id="lb" placeholder="그날 어떤 일이 있었는지 적어보세요" maxlength="400" rows="3" class="w100"></textarea><div class="row"><button id="la">기록하기</button><button class="g" id="lc">전체 복사</button></div><p class="err" id="le" role="alert"></p><textarea id="lx" hidden readonly rows="6" class="w100"></textarea><div class="chips" id="lf"></div><div id="ll"></div>`;
 b.querySelector("#ld").value=today();
 const le=b.querySelector("#le");
 const draw=()=>{
  b.querySelector("#lf").innerHTML=["전체",...TAGS].map(t=>`<button class="g${t===flt?" on":""}" data-f="${esc(t)}">${esc(t)}</button>`).join("");
  const v=rows.filter(x=>flt==="전체"||x.tag===flt);
  b.querySelector("#ll").innerHTML=v.map(x=>`<div class="ent"><time>${esc(String(x.day).replace(/-/g,"."))}</time><h3><span class="tg">${esc(x.tag)}</span>${esc(x.title)}</h3><p>${esc(x.body)}</p><button class="x" data-del="${esc(x.id)}">삭제</button></div>`).join("")||'<p class="sm">아직 기록이 없어요. 첫 추억을 남겨보세요.</p>'};
 const load=async()=>{const {data,error}=await SB.from("memories").select("id,day,tag,title,body").order("day",{ascending:false}).order("created_at",{ascending:false}).limit(300);
  if(!b.isConnected)return;if(error){le.textContent="기록을 불러오지 못했어요.";return}rows=data||[];draw()};
 b.onclick=async e=>{const t=e.target,d=t.dataset;
  if(d.f){flt=d.f;draw()}
  if(d.del)arm(t,async()=>{const {error}=await SB.from("memories").delete().eq("id",d.del);le.textContent=error?"삭제하지 못했어요.":"";await load()});
  if(t.id==="la"){const dt=b.querySelector("#ld").value,ti=b.querySelector("#lt").value.trim();if(!isDate(dt)||!ti)return;
   t.disabled=true;le.textContent="";
   const {error}=await SB.from("memories").insert({day:dt,tag:b.querySelector("#lg").value,title:ti.slice(0,40),body:b.querySelector("#lb").value.trim().slice(0,400)});
   t.disabled=false;if(error){le.textContent="저장하지 못했어요. (최대 300개까지예요)";return}
   b.querySelector("#lt").value="";b.querySelector("#lb").value="";await load()}
  if(t.id==="lc"){const txt=[...rows].reverse().map(x=>`[${x.day}] (${x.tag}) ${x.title}\n${x.body}`).join("\n\n"),x=b.querySelector("#lx");x.hidden=false;x.value=txt||"기록이 없어요";x.select();try{navigator.clipboard.writeText(txt)}catch(er){}}};
 await load()})}},

pic:{t:"사진첩",d:"반 친구들만 볼 수 있는 비공개 사진첩",async r(b){await gate(b,async()=>{
 b.innerHTML=`<div class="row"><label class="btn">사진 고르기<input id="pf" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden></label><input id="pc" maxlength="60" placeholder="설명 (선택)" class="grow"><button id="pu" disabled>올리기</button></div><p class="sm" id="pm">한 번에 ${MAX_UP}장까지. 올리면 바로 친구들에게 보여요. 용량을 줄이려고 작은 WEBP 사진으로 바꿔 올리고, 위치 정보 등은 자동으로 지워져요.</p><div class="pics" id="pl"></div>`;
 let files=[];const pf=b.querySelector("#pf"),pu=b.querySelector("#pu"),pm=b.querySelector("#pm");
 pf.onchange=()=>{files=[...pf.files].filter(f=>/^image\/(jpeg|png|webp)$/.test(f.type)&&f.size<=15e6).slice(0,MAX_UP);pu.disabled=!files.length;pm.textContent=files.length?`${files.length}장 선택됨`:"올릴 수 있는 사진이 없어요 (JPG·PNG·WEBP, 15MB 이하)"};
 pu.onclick=async()=>{pu.disabled=true;let ok=0,bad=0;const cap=b.querySelector("#pc").value.trim().slice(0,60);
  for(const f of files){try{pm.textContent=`줄여서 올리는 중… ${ok+bad+1}/${files.length}`;
    const {main,thumb}=await shrink(f),path=`${CTX.user.id}/${crypto.randomUUID()}.${main.ext}`;
    const up=await SB.storage.from(BUCKET).upload(path,main.bl,{contentType:main.bl.type,upsert:false});if(up.error)throw up.error;
    if(thumb)await SB.storage.from(BUCKET).upload(thumbPath(path),thumb.bl,{contentType:thumb.bl.type,upsert:false});
    const ins=await SB.from("photos").insert({path,caption:cap});
    if(ins.error){await SB.storage.from(BUCKET).remove([path,thumbPath(path)]);throw ins.error}
    ok++}catch(e){bad++}}
  pm.textContent=ok?`${ok}장을 올렸어요.${bad?` (${bad}장은 올리지 못했어요 · 한 사람당 20장, 10분에 10장까지예요)`:""}`:"사진을 올리지 못했어요. 한 사람당 20장, 10분에 10장까지예요.";
  files=[];pf.value="";load()};
 let lim=24;
 async function load(){const box=b.querySelector("#pl");
  const {data,error}=await SB.from("photos").select("id,path,caption,user_id").order("created_at",{ascending:false}).limit(lim);
  if(!b.isConnected)return;if(error){box.replaceChildren(mk("p","err","사진을 불러오지 못했어요."));return}
  const need=data.flatMap(p=>[p.path,thumbPath(p.path)]).filter(x=>{const c=URLC.get(x);return !c||c.exp<Date.now()+6e5});
  if(need.length){const r=await SB.storage.from(BUCKET).createSignedUrls(need,3600);(r.data||[]).forEach(x=>{if(x&&x.path&&x.signedUrl)URLC.set(x.path,{u:x.signedUrl,exp:Date.now()+36e5})})}
  const urls={};data.forEach(p=>[p.path,thumbPath(p.path)].forEach(x=>{const c=URLC.get(x);if(c)urls[x]=c.u}));
  if(!b.isConnected)return;
  box.textContent="";if(!data.length)box.textContent="아직 올라온 사진이 없어요";
  data.forEach(p=>{const f=mk("figure","ph"),full=safeUrl(urls[p.path]),th=safeUrl(urls[thumbPath(p.path)])||full;
   if(th){const im=mk("img");im.src=th;im.alt=p.caption||"추억 사진";im.loading="lazy";im.decoding="async";im.referrerPolicy="no-referrer";if(full)im.onclick=()=>lightbox(full,im.alt);f.append(im)}
   const c=mk("figcaption");c.append((typeof p.caption==="string"?p.caption:"").slice(0,60));
   if(p.user_id===CTX.user.id||isDev()){const x=mk("button","x","삭제");x.onclick=()=>arm(x,async()=>{const r=await SB.from("photos").delete().eq("id",p.id);if(!r.error)await SB.storage.from(BUCKET).remove([p.path,thumbPath(p.path)]);load()});c.append(x)}
   f.append(c);box.append(f)});
  if(data.length>=lim){const mb=mk("button","g","더 보기");mb.onclick=()=>{lim+=24;load()};box.append(mb)}}
 load()})}},

roll:{t:"롤링페이퍼",d:"친구에게 남기는 한마디 (반 친구들에게 보여요)",async r(b){await gate(b,async()=>{
 b.innerHTML=`<div class="row"><input placeholder="이름" maxlength="10" class="w110"><input placeholder="한마디" maxlength="80" class="grow"><button>남기기</button></div><p class="err" role="alert"></p><div class="l"></div>`;
 const l=b.querySelector(".l"),er=b.querySelector(".err"),btn=b.querySelector("button");
 const s=async()=>{const {data,error}=await SB.from("rolling_notes").select("id,user_id,signer,body").order("created_at",{ascending:false}).limit(100);
  if(!b.isConnected)return;if(error){er.textContent="불러오지 못했어요.";return}
  l.textContent="";
  data.forEach(n=>{const d=mk("div","note");d.append(String(n.body).slice(0,80)+" ");d.append(mk("b",null,"— "+(String(n.signer||"").slice(0,10)||"익명")));
   if(n.user_id===CTX.user.id||isDev()){const x=mk("button","x","삭제");x.onclick=()=>arm(x,async()=>{await SB.from("rolling_notes").delete().eq("id",n.id);s()});d.append(x)}
   l.append(d)});
  if(!data.length)l.textContent="첫 번째로 남겨보세요"};
 btn.onclick=async()=>{const i=b.querySelectorAll("input"),t=i[1].value.trim().slice(0,80);if(!t)return;btn.disabled=true;er.textContent="";
  const {error}=await SB.from("rolling_notes").insert({signer:i[0].value.trim().slice(0,10),body:t});btn.disabled=false;
  if(error){er.textContent="남기지 못했어요. (한 사람당 30개까지, 10분에 10개까지예요)";return}i[1].value="";s()};
 await s()})}},

cap:{t:"타임캡슐",d:"미래의 나에게 편지를 봉인해요 (열 날짜 전에는 서버도 내용을 주지 않아요)",async r(b){await gate(b,async()=>{
 b.innerHTML=`<div class="row">열어볼 날<input type="date" id="cd" class="w160"></div><textarea id="ct" rows="5" maxlength="1000" placeholder="1년 뒤, 5년 뒤의 나에게" class="w100"></textarea><div class="row"><button id="cs">봉인하기</button></div><p class="sm">나만 볼 수 있어요. 열 날짜가 되기 전에는 내용이 서버에서 내려오지도 않아요.</p><p class="err" id="ce" role="alert"></p><div id="cl"></div>`;
 const cd=b.querySelector("#cd"),ce=b.querySelector("#ce"),n=new Date();n.setDate(n.getDate()+1);cd.min=`${n.getFullYear()}-${pad(n.getMonth()+1)}-${pad(n.getDate())}`;cd.value=`${n.getFullYear()+1}-${pad(n.getMonth()+1)}-${pad(n.getDate())}`;
 const draw=async()=>{const {data,error}=await SB.rpc("my_capsules");if(!b.isConnected)return;if(error){ce.textContent="불러오지 못했어요.";return}
  b.querySelector("#cl").innerHTML=(data||[]).map(x=>{const open=typeof x.body==="string";return `<div class="card mt"><b>${esc(String(x.open_at).replace(/-/g,"."))}</b> ${open?"· 열렸어요":"· 봉인됨"}<p class="pre">${open?esc(x.body):"아직 열 수 없어요."}</p><button class="x" data-del="${esc(x.id)}">삭제</button></div>`}).join("")};
 b.onclick=async e=>{const t=e.target,d=t.dataset;
  if(d.del)arm(t,async()=>{await SB.from("capsules").delete().eq("id",d.del);draw()});
  if(t.id==="cs"){const tx=b.querySelector("#ct").value.trim().slice(0,1000);if(!tx||!isDate(cd.value)||cd.value<cd.min)return;
   t.disabled=true;ce.textContent="";const {error}=await SB.from("capsules").insert({open_at:cd.value,body:tx});t.disabled=false;
   if(error){ce.textContent="봉인하지 못했어요. (30개까지, 내일 이후 날짜만 가능해요)";return}
   b.querySelector("#ct").value="";draw()}};
 await draw()})}},

todo:{t:"졸업 준비",d:"졸업 전에 해야 할 일을 하나씩 지워가요 (나만 볼 수 있어요)",async r(b){await gate(b,async()=>{
 const {data:row}=await SB.from("user_state").select("todo").eq("user_id",CTX.user.id).maybeSingle();
 if(!b.isConnected)return;
 let s=cleanTodo(row&&row.todo),q=Promise.resolve();
 b.innerHTML=`<div class="row"><b id="tp"></b><div class="bar grow"><i id="tb"></i></div></div><div id="tl"></div><div class="row"><input id="ti" maxlength="40" placeholder="할 일 추가" class="grow"><button id="ta">추가</button></div><p class="err" id="te" role="alert"></p>`;
 const te=b.querySelector("#te");
 const save=()=>{const snap=cleanTodo(s);q=q.then(async()=>{const {error}=await SB.from("user_state").upsert({user_id:CTX.user.id,todo:snap,updated_at:nowIso()},{onConflict:"user_id"});te.textContent=error?"저장하지 못했어요. 새로고침하면 마지막으로 저장된 상태로 돌아가요.":""})};
 const draw=()=>{const L=[...CFG.todo.map((t,i)=>({id:"d"+i,t,c:0})),...s.custom.map(x=>({...x,c:1}))],dn=L.filter(x=>s.done[x.id]).length;
  b.querySelector("#tp").textContent=`${dn} / ${L.length}`;b.querySelector("#tb").style.width=(L.length?dn/L.length*100:0)+"%";
  b.querySelector("#tl").innerHTML=L.map(x=>`<div class="todo${s.done[x.id]?" dn":""}"><input type="checkbox" data-c="${esc(x.id)}"${s.done[x.id]?" checked":""}><span>${esc(x.t)}</span>${x.c?`<button class="x" data-del="${esc(x.id)}">삭제</button>`:""}</div>`).join("")};
 b.onchange=e=>{const c=e.target.dataset.c;if(!c)return;if(e.target.checked)s.done[c]=1;else delete s.done[c];save();draw()};
 b.onclick=e=>{const d=e.target.dataset;
  if(d.del)arm(e.target,()=>{s.custom=s.custom.filter(x=>x.id!==d.del);delete s.done[d.del];save();draw()});
  if(e.target.id==="ta"){const t=b.querySelector("#ti").value.trim().slice(0,40);if(!t||s.custom.length>=30)return;s.custom.push({id:uid(),t});b.querySelector("#ti").value="";save();draw()}};
 draw()})}},

cal:{t:"달력",d:"학급 일정",r(b){let y=new Date().getFullYear(),m=new Date().getMonth();
 b.innerHTML=`<div class="row"><button class="g" data-d="-1">←</button><b id="cm" class="serif grow ctr fs"></b><button class="g" data-d="1">→</button></div><div class="cg"></div><div class="card mt" id="ci">날짜를 눌러보세요</div>`;
 const g=b.querySelector(".cg"),inf=b.querySelector("#ci"),ct=b.querySelector("#cm");
 const draw=()=>{ct.textContent=`${y}년 ${m+1}월`;const f=new Date(y,m,1).getDay(),tk=today();
  let h="일월화수목금토".split("").map((x,i)=>`<div class="h${i?"":" s"}">${x}</div>`).join("");
  for(let i=0;i<42;i++){const d=new Date(y,m,i-f+1),k=`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
   h+=`<div data-k="${k}" class="${d.getMonth()!==m?"o ":""}${d.getDay()?"":"s "}${k===tk?"t ":""}${CFG.events[k]?"e":""}">${d.getDate()}</div>`}
  g.innerHTML=h};
 b.onclick=e=>{const d=e.target.dataset;if(d.d){m+=+d.d;if(m>11){m=0;y++}if(m<0){m=11;y--}draw()}if(d.k)inf.textContent=d.k.replace(/-/g,".")+"  "+(CFG.events[d.k]||"일정 없음")};draw()}},

tt:{t:"시간표",d:"우리 반 시간표예요. 화·목은 7교시까지 있어요",r(b){const w=new Date().getDay(),c=w>0&&w<6?w-1:-1;
 b.innerHTML=`<table><tr><th></th>${"월화수목금".split("").map((x,i)=>`<th${i===c?' class="now"':""}>${x}</th>`).join("")}</tr>${CFG.tt.map((r,p)=>`<tr><th>${p+1}<br><small>${esc(CFG.ttTimes[p]||"")}</small></th>${r.map((s,i)=>{const [a,t]=String(s).split("|");return `<td${i===c?' class="now"':""}>${esc(a||"")}${t?`<br><small>${esc(t)}</small>`:""}</td>`}).join("")}</tr>`).join("")}</table>`}},

draw:{t:"뽑기·팀·자리",d:"발표 순서, 청소 당번, 팀 편성",r(b){
 b.innerHTML=`<div class="out">?</div><div class="row"><button data-a="one">한 명 뽑기</button><button class="g" data-a="seat">자리 섞기</button></div><div class="row">팀 수<input type="number" min="2" max="10" value="4" class="w76"><button class="g" data-a="team">팀 나누기</button></div><div class="res"></div>`;
 const o=b.querySelector(".out"),res=b.querySelector(".res");
 b.onclick=e=>{const a=e.target.dataset.a;if(!a)return;
  if(a==="one"){let n=0;const t=setInterval(()=>{o.textContent=names[Math.random()*names.length|0];if(++n>16)clearInterval(t)},70)}
  if(a==="team"){const k=Math.max(2,Math.min(10,+b.querySelector("input").value||2)),T=Array.from({length:k},()=>[]);shuf(names).forEach((n,i)=>T[i%k].push(n));res.innerHTML=T.map((t,i)=>`<div class="team card"><b>${i+1}팀</b><br>${t.map(esc).join("<br>")}</div>`).join("")}
  if(a==="seat"){res.innerHTML=`<div class="card board">칠판</div><div class="seat">${shuf(names).map(n=>`<div class="card">${esc(n)}</div>`).join("")}</div>`}}}},

timer:{t:"타이머",d:"타이머와 스톱워치",r(b){
 b.innerHTML=`<div class="out">00:00</div><div class="row"><input type="number" min="1" max="180" value="5" class="w80">분<button data-a="cd">타이머</button><button class="g" data-a="sw">스톱워치</button><button class="g" data-a="st">정지</button></div>`;
 const o=b.querySelector(".out");let T=null,t0=0,end=0,mode="";const f=s=>`${pad(s/60|0)}:${pad(s%60|0)}`;
 b.onclick=e=>{const a=e.target.dataset.a;if(!a)return;clearInterval(T);if(a==="st")return;mode=a;t0=Date.now();end=t0+Math.max(1,Math.min(180,+b.querySelector("input").value||1))*6e4;
  T=setInterval(()=>{if(!b.isConnected){clearInterval(T);return}
   if(mode==="sw")o.textContent=f((Date.now()-t0)/1e3);else{const r=Math.ceil((end-Date.now())/1e3);if(r<=0){o.textContent="시간 끝!";clearInterval(T)}else o.textContent=f(r)}},200)}}},

react:{t:"반응속도",d:"초록색이 되는 순간 눌러요 (입장한 친구는 최고 기록이 저장돼요)",async r(b){
 b.innerHTML=`<div class="zone">눌러서 시작</div><p class="sm" id="bs"></p>`;const z=b.firstChild,bs=b.lastChild;let st=0,tm,ph=0,best=0,can=false;
 const show=()=>{bs.textContent=best>0?`최고 기록 ${best}ms`:(can?"":"반 친구로 입장하면(사진첩 등) 최고 기록이 저장돼요")};
 if(SB){try{const {data:{session}}=await SB.auth.getSession();   /* 이미 로그인된 사람만 확인해요 (계정을 새로 만들지 않아요) */
   if(session){await loadCtx();if(CTX.mem&&!CTX.mem.banned){can=true;const {data}=await SB.from("user_state").select("react_best").eq("user_id",CTX.user.id).maybeSingle();best=data&&data.react_best>0?data.react_best:0}}}catch(e){}}
 if(!b.isConnected)return;show();
 z.onclick=()=>{if(ph===0){ph=1;z.className="zone wt";z.textContent="초록색이 되면 클릭!";tm=setTimeout(()=>{ph=2;z.className="zone go";z.textContent="지금!";st=performance.now()},1000+Math.random()*2500)}
  else if(ph===1){clearTimeout(tm);ph=0;z.className="zone";z.textContent="너무 빨라요. 다시 시작"}
  else{const ms=Math.round(performance.now()-st);ph=0;z.className="zone";z.textContent=`${ms}ms · 다시 하기`;
   if(ms>0&&ms<=10000&&(!(best>0)||ms<best)){best=ms;show();if(can)SB.from("user_state").upsert({user_id:CTX.user.id,react_best:ms,updated_at:nowIso()},{onConflict:"user_id"}).then(()=>{},()=>{})}}}}},

quiz:{t:"8반 퀴즈",d:"우리 반 상식 테스트",r(b){let q=0,sc=0;
 const s=()=>{if(q>=CFG.quiz.length){b.innerHTML=`<div class="out">${sc} / ${CFG.quiz.length}</div><button>다시 하기</button>`;b.querySelector("button").onclick=()=>{q=0;sc=0;s()};return}
  const [t,o]=CFG.quiz[q];b.innerHTML=`<p><b>Q${q+1}.</b> ${esc(t)}</p>`+o.map((x,i)=>`<button class="qo" data-i="${i}">${esc(x)}</button>`).join("")};
 b.onclick=e=>{const i=e.target.dataset.i;if(i==null)return;if(+i===CFG.quiz[q][2])sc++;q++;s()};s()}},

memo:{t:"메모장",d:"자동 저장되는 메모 (나만 볼 수 있어요)",async r(b){await gate(b,async()=>{
 b.innerHTML=`<textarea class="ta" maxlength="5000" placeholder="아무거나 적어두세요" disabled></textarea><p class="sm" id="ms"></p>`;
 const t=b.firstChild,ms=b.lastChild;
 const {data}=await SB.from("user_state").select("memo").eq("user_id",CTX.user.id).maybeSingle();
 if(!b.isConnected)return;
 t.value=data&&typeof data.memo==="string"?data.memo.slice(0,5000):"";t.disabled=false;
 let tm=0,dirty=false;
 const save=async()=>{clearTimeout(tm);if(!dirty)return;dirty=false;ms.textContent="저장 중…";
  const {error}=await SB.from("user_state").upsert({user_id:CTX.user.id,memo:t.value.slice(0,5000),updated_at:nowIso()},{onConflict:"user_id"});
  if(error)dirty=true;ms.textContent=error?"저장하지 못했어요. 잠시 뒤 다시 시도할게요.":"저장됨";if(error)tm=setTimeout(save,5000)};
 t.oninput=()=>{dirty=true;ms.textContent="";clearTimeout(tm);tm=setTimeout(save,800)};
 FLUSH=save})}},

dev:{t:"개발자",d:"개발자 전용 관리 도구",async r(b){await gate(b,async()=>{
 if(!isDev()){
  b.innerHTML=`<p>개발자 코드가 있으면 입력해 주세요.</p><div class="row"><input id="dc" type="password" maxlength="100" placeholder="개발자 코드" autocomplete="off" class="grow"><button id="db">확인</button></div><p class="err" id="de" role="alert"></p>`;
  b.querySelector("#db").onclick=async e=>{const btn=e.target,m=b.querySelector("#de");m.textContent="";btn.disabled=true;
   try{const {data,error}=await SB.rpc("become_developer",{p_code:b.querySelector("#dc").value});
    if(error){m.textContent=/too many|locked/i.test(error.message)?"너무 많이 틀렸어요. 1시간 뒤에 다시 해보세요.":/limit/i.test(error.message)?"개발자 자리가 가득 찼어요.":"확인하지 못했어요.";btn.disabled=false;return}
    if(data!==true){m.textContent="코드가 달라요.";btn.disabled=false;return}
    CTX.mem=await getMember(CTX.user.id);renderNav();view("dev")
   }catch(er){m.textContent="확인하지 못했어요.";btn.disabled=false}};
  return}
 b.innerHTML=`<p class="sm">개발자는 모든 사진·롤링페이퍼를 지울 수 있고(각 화면의 삭제 버튼), 멤버를 차단할 수 있어요. 남의 글을 지우거나 차단하면 아래 활동 기록에 남아요. 개인 기록장·메모·타임캡슐은 개발자도 볼 수 없어요.</p><h3 class="h3">멤버</h3><div id="dm" class="sm">불러오는 중…</div><h3 class="h3">활동 기록</h3><div id="da" class="sm">불러오는 중…</div><div class="row"><button class="g" id="dl">개발자 권한 내려놓기</button></div><p class="err" id="de" role="alert"></p>`;
 const de=b.querySelector("#de"),LAB={ban:"차단",unban:"차단 해제",become_developer:"개발자 등록",delete_photos:"사진 삭제",delete_rolling_notes:"롤링페이퍼 삭제"};
 const load=async()=>{
  const m=await SB.from("members").select("user_id,nickname,joined_at,role,banned").order("joined_at");
  if(!b.isConnected)return;
  const dm=b.querySelector("#dm"),nick={};dm.textContent="";
  if(m.error){dm.textContent="멤버를 불러오지 못했어요.";return}
  m.data.forEach(x=>{nick[x.user_id]=String(x.nickname).slice(0,12);
   const r=mk("div","row"),n=mk("span","grow",`${String(x.nickname).slice(0,12)} · ${String(x.joined_at).slice(0,10)}`);r.append(n);
   if(x.role==="developer")r.append(mk("span","badge ok","개발자"));
   if(x.banned)r.append(mk("span","badge","차단됨"));
   if(x.role!=="developer"&&x.user_id!==CTX.user.id){const bt=mk("button","g",x.banned?"차단 해제":"차단");
    bt.onclick=()=>arm(bt,async()=>{const {error}=await SB.rpc("dev_set_ban",{p_user:x.user_id,p_banned:!x.banned});de.textContent=error?"처리하지 못했어요.":"";load()});r.append(bt)}
   dm.append(r)});
  const a=await SB.from("dev_audit").select("at,action,target").order("at",{ascending:false}).limit(30);
  const da=b.querySelector("#da");da.textContent="";
  if(a.error){da.textContent="기록을 불러오지 못했어요.";return}
  a.data.forEach(x=>da.append(mk("div",null,`${String(x.at).slice(5,16).replace("T"," ")} · ${LAB[x.action]||x.action}${x.target&&nick[x.target]?` · ${nick[x.target]}`:""}`)));
  if(!a.data.length)da.textContent="아직 기록이 없어요"};
 b.querySelector("#dl").onclick=e=>arm(e.target,async()=>{const {error}=await SB.rpc("leave_developer");if(error){de.textContent="처리하지 못했어요.";return}CTX.mem.role="member";renderNav();location.hash="log"});
 await load()})}}
};
const GROUPS=[["추억",["log","pic","roll","cap"]],["졸업 준비",["todo","cal","tt"]],["도구",["draw","timer","react","quiz","memo"]]];

let CUR="";
function renderNav(){
 const g=isDev()?[...GROUPS,["관리",["dev"]]]:GROUPS;
 $("#nav").innerHTML=g.map(([n,ids])=>`<h6>${esc(n)}</h6>`+ids.map(id=>`<button type="button" data-id="${id}">${esc(APPS[id].t)}</button>`).join("")).join("");
 document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("on",x.dataset.id===CUR))}

function view(id){
 if(!APPS[id])id="log";
 CUR=id;if(FLUSH){const f=FLUSH;FLUSH=null;f()}
 document.querySelectorAll("#nav button").forEach(x=>x.classList.toggle("on",x.dataset.id===id));
 $("#pt").textContent=APPS[id].t;$("#pd").textContent=APPS[id].d;
 const d=document.createElement("div");$("#pb").replaceChildren(d);
 Promise.resolve().then(()=>APPS[id].r(d)).catch(()=>{d.textContent="문제가 생겼어요. 새로고침해 주세요."})}
renderNav();
$("#nav").onclick=e=>{const id=e.target.dataset.id;if(!id)return;if(location.hash.slice(1)===id)view(id);else location.hash=id};
addEventListener("hashchange",()=>view(location.hash.slice(1)));
addEventListener("pagehide",()=>{if(FLUSH)FLUSH()});

(()=>{const n=new Date();n.setHours(0,0,0,0);const g=new Date(CFG.graduation+"T00:00:00"),s=new Date(CFG.start+"T00:00:00"),d=Math.round((g-n)/864e5);
 $("#ddl").textContent=d>0?`졸업까지 · ${CFG.graduation.replace(/-/g,".")}`:"졸업";$("#ddn").textContent=d>0?`D-${d}`:"축하해!";
 const p=Math.max(0,Math.min(100,(n-s)/(g-s)*100));$("#ddb").style.width=p+"%";$("#ddp").textContent=`3학년의 ${Math.round(p)}%가 지나갔어요`})();
$("#th").onclick=()=>{const r=document.documentElement,dk=r.dataset.theme?r.dataset.theme==="dark":matchMedia("(prefers-color-scheme: dark)").matches;r.dataset.theme=dk?"light":"dark"};
view(location.hash.slice(1));