(() => {
  const $ = id => document.getElementById(id);
  const sections = ["home","lobby","game"];
  let db=null, auth=null, uid=null, roomId=null, isHost=false, roomRef=null, roomListener=null, playerListener=null, currentRoom=null;
  const config = window.FIREBASE_CONFIG || {};
  const configured = config.apiKey && !config.apiKey.startsWith("BU_YERGA") && config.projectId && !config.projectId.startsWith("BU_YERGA");

  function show(name){sections.forEach(s=>$(s).classList.toggle("hidden",s!==name));}
  function error(id,msg){$(id).textContent=msg||"";}
  function cleanName(){return $("playerName").value.trim().slice(0,18);}
  function code(){return Math.random().toString(36).slice(2,8).toUpperCase();}
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function setOnlineStatus(){ $("lobbyNote").textContent = "Kamida 4 o‘yinchi kerak. Xona egasi o‘yinni boshlaydi."; }

  if(configured && window.firebase){
    try{
      firebase.initializeApp(config); auth=firebase.auth(); db=firebase.database();
      auth.signInAnonymously().catch(e=>console.error(e));
      auth.onAuthStateChanged(user=>{if(user) uid=user.uid;});
    }catch(e){console.error("Firebase sozlamasi:",e);}
  }

  function requireReady(){
    if(!configured || !db || !auth) {error("homeError","Online rejimni yoqish uchun firebase-config.js fayliga Firebase sozlamalarini kiritish kerak. README_UZ.txt faylida yo‘riqnoma bor.");return false;}
    if(!uid){error("homeError","Ulanish tayyorlanmoqda. Bir necha soniyadan keyin qayta urinib ko‘ring.");return false;}
    return true;
  }

  function attachRoom(id){
    roomId=id; roomRef=db.ref("rooms/"+id);
    if(roomListener) roomRef.off("value",roomListener);
    roomListener=snap=>{
      currentRoom=snap.val();
      if(!currentRoom){error("lobbyError","Xona topilmadi yoki yopilgan.");return;}
      $("roomCode").textContent=id;
      const players=Object.values(currentRoom.players||{});
      $("playerCount").textContent=players.length+"/12";
      $("playersList").innerHTML=players.map((p,i)=>`<li><span class="avatar">${escapeHtml((p.name||"?")[0].toUpperCase())}</span>${escapeHtml(p.name||"O‘yinchi")} ${p.uid===currentRoom.host?'<span class="host">BOSHLovchi</span>':''}</li>`).join("");
      $("startGame").classList.toggle("hidden",uid!==currentRoom.host);
      if(currentRoom.status==="started") showGame(currentRoom);
      else show("lobby");
      setOnlineStatus();
    };
    roomRef.on("value",roomListener);
    if(playerListener) roomRef.child("players").off("value",playerListener);
    playerListener=roomRef.child("players").on("value",()=>{});
    const inviteUrl=location.href.split("?")[0]+"?room="+id;
    $("qrcode").innerHTML="";
    if(window.QRCode) new QRCode($("qrcode"),{text:inviteUrl,width:74,height:74});
  }

  async function createRoom(){
    error("homeError","");
    const name=cleanName();
    if(!name){error("homeError","Avval ismingizni kiriting.");return;}
    if(!requireReady())return;
    const id=code();
    const room={host:uid,status:"waiting",createdAt:Date.now(),players:{[uid]:{uid,name,joinedAt:Date.now()}}};
    try{await db.ref("rooms/"+id).set(room);isHost=true;attachRoom(id);}
    catch(e){error("homeError","Xona yaratilmadi: "+e.message);}
  }

  async function joinRoom(){
    error("homeError","");
    const name=cleanName(), id=$("roomCodeInput").value.trim().toUpperCase();
    if(!name){error("homeError","Avval ismingizni kiriting.");return;}
    if(!/^[A-Z0-9]{6}$/.test(id)){error("homeError","6 belgili xona kodini kiriting.");return;}
    if(!requireReady())return;
    const ref=db.ref("rooms/"+id);
    try{
      const snap=await ref.get(), room=snap.val();
      if(!room){error("homeError","Bunday xona topilmadi.");return;}
      if(room.status!=="waiting"){error("homeError","Bu o‘yin allaqachon boshlangan.");return;}
      const players=Object.keys(room.players||{});
      if(!room.players?.[uid] && players.length>=12){error("homeError","Xona to‘la (12/12).");return;}
      await ref.child("players/"+uid).set({uid,name,joinedAt:Date.now()});
      isHost=false;attachRoom(id);
    }catch(e){error("homeError","Xonaga kirib bo‘lmadi: "+e.message);}
  }

  function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
  async function startGame(){
    if(!isHost || !roomRef || !currentRoom)return;
    const players=Object.values(currentRoom.players||{});
    if(players.length<4){error("lobbyError","O‘yinni boshlash uchun kamida 4 o‘yinchi kerak.");return;}
    if(players.length>12){error("lobbyError","Maksimal 12 o‘yinchi.");return;}
    const roles=players.map((p,i)=>({uid:p.uid,role:"Tinch aholi"}));
    const mafiaCount=players.length>=8?2:1;
    const roleNames=["Mafia","Komissar","Doktor"];
    const shuffled=shuffle([...roles]);
    for(let i=0;i<mafiaCount;i++)shuffled[i].role=i===0?"Don":"Mafia";
    shuffled[mafiaCount].role="Komissar";
    shuffled[mafiaCount+1].role="Doktor";
    const privateRoles={};
    shuffled.forEach(x=>privateRoles[x.uid]={role:x.role});
    try{
      await roomRef.update({status:"started",startedAt:Date.now(),privateRoles,publicPlayers:players.map(p=>({uid:p.uid,name:p.name}))});
    }catch(e){error("lobbyError","O‘yinni boshlashda xatolik: "+e.message);}
  }

  function showGame(room){
    show("game");
    $("phasePill").textContent="O‘YIN BOSHLANDI";
    const role=room.privateRoles?.[uid]?.role||"Rol topilmadi";
    $("myRole").textContent=role.toUpperCase();
    const descriptions={Don:"Mafia jamoasining yetakchisi.",Mafia:"Mafia jamoasidasiz. Jamoangiz bilan sir saqlang.",Komissar:"Har kecha bir o‘yinchini tekshirish vazifasi sizda.",Doktor:"Har kecha bir o‘yinchini himoya qilish vazifasi sizda.","Tinch aholi":"Shubhali o‘yinchilarni muhokama qiling va ovoz bering."};
    $("roleDescription").textContent=descriptions[role]||"";
    $("gamePlayers").innerHTML=(room.publicPlayers||[]).map(p=>`<li><span class="avatar">${escapeHtml((p.name||"?")[0].toUpperCase())}</span>${escapeHtml(p.name||"O‘yinchi")}</li>`).join("");
  }

  async function leaveRoom(){
    if(roomRef&&uid){try{await roomRef.child("players/"+uid).remove();}catch(e){}}
    if(roomRef&&roomListener)roomRef.off("value",roomListener);
    roomRef=null;roomId=null;currentRoom=null;isHost=false;show("home");
  }
  $("createRoom").addEventListener("click",createRoom);
  $("joinRoom").addEventListener("click",joinRoom);
  $("startGame").addEventListener("click",startGame);
  $("leaveRoom").addEventListener("click",leaveRoom);
  $("backHome").addEventListener("click",leaveRoom);
  $("copyCode").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(roomId||"");$("copyCode").textContent="✓";setTimeout(()=>$("copyCode").textContent="⧉",1200);}catch(e){error("lobbyError","Kodni qo‘lda nusxalang.");}});
  $("roomCodeInput").addEventListener("input",e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""));
  const params=new URLSearchParams(location.search), invitedRoom=params.get("room");
  if(invitedRoom){$("roomCodeInput").value=invitedRoom.toUpperCase();$("playerName").focus();}
})();