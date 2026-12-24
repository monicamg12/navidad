/* ALIXAR — actualización del 24/12/2026.
   Incluye el componente de deseos de reserva, los retos y el controlador de la web.
   No contiene códigos ni felicitaciones privadas. */
"use strict";
(() => {
  if (window.AlixarWishes) return;
  const $ = id => document.getElementById(id);
  let proof = null, isOpen = false, timer = null, refreshing = false, sending = false, lastRows = [];
  let generation = 0;
  const encoder = new TextEncoder();
  async function sha256(value) {
    const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(value));
    return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, "0")).join("");
  }
  async function authenticate(code) {
    logout();
    const normalized = code.toUpperCase().replace(/[\s-]/g, "");
    if (normalized !== "DEMO") proof = await sha256("alixar/wishes/v1/" + normalized);
  }
  function logout() {
    generation++;
    proof = null;
    $("wishText").value = "";
    $("wishCharCount").textContent = "0 / 400";
    $("wishAnon").checked = true;
    message("", false);
  }
  function getConfig() {
    const c = window.ALIXAR_SUPABASE || {};
    const url = String(c.url || "").replace(/\/+$/, "");
    const key = String(c.publishableKey || "");
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || /tu-proyecto/i.test(url) ||
        !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key) || key.includes("PEGA_AQUI")) {
      throw new Error("El árbol aún no está conectado a Supabase.");
    }
    return {url, key};
  }
  async function rpc(name, data) {
    const {url, key} = getConfig();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url + "/rest/v1/rpc/" + name, {
        method: "POST",
        headers: {"apikey":key, "Accept":"application/json", "Content-Type":"application/json"},
        body: JSON.stringify(data), signal: controller.signal, cache: "no-store"
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        const m = result && result.message;
        if (m === "ALIXAR_CODIGO") throw new Error("Tu código no está registrado en el árbol. Consulta a tu tutoría.");
        if (m === "ALIXAR_LIMITE") throw new Error("Ya has enviado el máximo de cinco deseos.");
        if (m === "ALIXAR_TEXTO") throw new Error("Escribe un deseo de entre 1 y 400 caracteres.");
        throw new Error("No se pudo conectar con el árbol. Inténtalo más tarde.");
      }
      return result;
    } catch (e) {
      if (e.name === "AbortError") throw new Error("La conexión ha tardado demasiado. Vuelve a intentarlo.");
      if (e instanceof TypeError) throw new Error("No se pudo conectar con el árbol. Comprueba tu conexión.");
      throw e;
    } finally {clearTimeout(timeout);}
  }
  function message(text, error) {
    $("wishSendStatus").textContent = text;
    $("wishSendStatus").classList.toggle("wish-error", Boolean(error));
  }
  function drawStars(rows) {
    const container = $("treeStars");container.replaceChildren();
    // Una estrella por deseo; las primeras 24 se dibujan en el árbol y todos se leen en el muro.
    const positions = [[50,22],[41,34],[58,34],[31,48],[49,47],[66,48],[25,62],[41,61],[58,61],[75,62],[17,76],[34,75],[50,76],[66,75],[83,76],[47,28],[35,43],[54,41],[61,54],[38,54],[30,68],[48,67],[68,67],[77,71]];
    for (let i=0;i<Math.min(rows.length,positions.length);i++) {
      const star=document.createElement("span");star.className="wish-star";
      star.textContent=i%3===0?"✦":"✧";
      star.style.setProperty("--x",positions[i][0]+"%");
      star.style.setProperty("--y",positions[i][1]+"%");
      star.style.setProperty("--delay",((i%7)*0.22)+"s");container.append(star);
    }
  }
  function render(rows) {
    if (JSON.stringify(rows) === JSON.stringify(lastRows) && $("wishCards").children.length === rows.length) {
      $("wishCount").textContent=String(rows.length);$("wishEmpty").hidden=rows.length!==0;return;
    }
    lastRows=rows;
    $("wishCount").textContent=String(rows.length);
    $("wishCards").replaceChildren();
    $("wishEmpty").hidden=rows.length!==0;
    drawStars(rows);
    for(const [i,row] of rows.entries()) {
      const card=document.createElement("article");
      card.className="wish-card";card.style.setProperty("--appear",Math.min(i*45,450)+"ms");
      const star=document.createElement("span");star.className="wish-card-star";star.textContent="✦";star.setAttribute("aria-hidden","true");
      const text=document.createElement("p");text.textContent=String(row.deseo);
      const signature=document.createElement("span");signature.className="wish-signature";signature.textContent=String(row.firma);
      card.append(star,text,signature);$("wishCards").append(card);
    }
  }
  async function refresh() {
    if (refreshing || !isOpen) return;
    refreshing=true;$("wishRefresh").disabled=true;
    if(!lastRows.length)$("wallStatus").textContent="Consultando deseos…";
    try {
      const rows=await rpc("alixar_deseos_publicados", {});
      if(!Array.isArray(rows))throw new Error("No se pudo cargar el muro.");
      if(isOpen){render(rows);$("wallStatus").textContent="Actualizado";}
    } catch(e) {if(isOpen){$("wallStatus").textContent=e.message;$("wishEmpty").hidden=true;}}
    finally{refreshing=false;$("wishRefresh").disabled=false;}
  }
  function open() {
    isOpen=true;
    $("wishGuest").hidden=Boolean(proof);
    $("wishForm").hidden=!proof;
    refresh();
    clearInterval(timer);timer=setInterval(refresh,20000);
  }
  function close(){isOpen=false;clearInterval(timer);timer=null;}
  $("wishText").addEventListener("input",() => {$("wishCharCount").textContent=$("wishText").value.length+" / 400";});
  $("wishRefresh").addEventListener("click",refresh);
  $("wishForm").addEventListener("submit",async e=>{
    e.preventDefault();
    if(sending||!proof)return;
    const text=$("wishText").value.trim();
    if(!text||text.length>400){message("Escribe un deseo de entre 1 y 400 caracteres.",true);return;}
    sending=true;$("wishSend").disabled=true;message("Enviando tu deseo…",false);
    const session=generation;
    try{
      await rpc("alixar_enviar_deseo",{p_proof:proof,p_deseo:text,p_anonimo:$("wishAnon").checked});
      if(session===generation){$("wishText").value="";$("wishCharCount").textContent="0 / 400";message("¡Deseo recibido! Brillará en el árbol cuando Mónica lo apruebe.",false);}
    }catch(e){if(session===generation)message(e.message,true);}
    finally{sending=false;$("wishSend").disabled=false;}
  });
  window.AlixarWishes=Object.freeze({authenticate,logout,open,close});
})();

"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const encoder = new TextEncoder();
  let proof = null, version = 0, loaded = false, loading = false, sending = false, savedAnswer = null;
  async function sha256(value) {
    const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(value));
    return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, "0")).join("");
  }
  async function authenticate(code) {
    logout();
    const id = version;
    const normalized = code.toUpperCase().replace(/[\s-]/g, "");
    if (normalized !== "DEMO") {
      const result = await sha256("alixar/wishes/v1/" + normalized);
      if (id === version) proof = result;
    }
  }
  function logout() {
    version++;
    proof = null; loaded = false; loading = false; sending = false; savedAnswer = null;
    $("challengePanel").hidden = true; $("challengeContent").hidden = true;
    $("challengeRetry").hidden = true; $("challengeHeading").textContent = "Encuentra el bug";
    $("challengeQuestion").textContent = ""; $("challengeCode").replaceChildren();
    $("challengeAnswer").value = ""; $("challengeCount").textContent = "0 / 800";
    $("challengeSend").disabled = false; $("challengeSend").textContent = "Enviar solución";
    message("challengeStatus", ""); message("challengeLoading", "");
  }
  function getConfig() {
    const c = window.ALIXAR_SUPABASE || {};
    const url = String(c.url || "").replace(/\/+$/, "");
    const key = String(c.publishableKey || "");
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) ||
        !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key) || key.includes("PEGA_AQUI")) {
      throw new Error("El reto aún no está conectado a Supabase.");
    }
    return {url, key};
  }
  async function rpc(name, data) {
    const {url, key} = getConfig();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url + "/rest/v1/rpc/" + name, {
        method: "POST",
        headers: {"apikey":key, "Accept":"application/json", "Content-Type":"application/json"},
        body: JSON.stringify(data), signal:controller.signal, cache:"no-store"
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        const error = result && result.message;
        if (result && (result.code === "PGRST202" || result.code === "42883"))
          throw new Error("Los retos aún no están instalados en Supabase. Mónica debe ejecutar el archivo 04_instalar_retos.sql.");
        if (response.status === 401 || response.status === 403)
          throw new Error("Supabase no autoriza el acceso al reto. Revisa la clave pública y los permisos.");
        if(error === "ALIXAR_CODIGO") throw new Error("Tu código no está registrado para el reto.");
        if(error === "ALIXAR_RETO_SIN_ASIGNAR") throw new Error("Todavía no tienes un reto asignado. Consulta a Mónica.");
        if(error === "ALIXAR_RESPUESTA") throw new Error("Escribe una respuesta de entre 1 y 800 caracteres.");
        throw new Error("No se pudo conectar con el reto. Inténtalo más tarde.");
      }
      return result;
    } catch (e) {
      if(e.name === "AbortError") throw new Error("La conexión ha tardado demasiado. Inténtalo de nuevo.");
      if(e instanceof TypeError) throw new Error("No se pudo conectar con el reto. Comprueba tu conexión.");
      throw e;
    } finally {clearTimeout(timeout);}
  }
  function message(id, text, error = false) {
    $(id).textContent = text;
    $(id).classList.toggle("challenge-error", Boolean(error));
  }
  // Resaltado de sintaxis local. Nunca se interpreta ni ejecuta el código del reto.
  function highlight(source) {
    const code = $("challengeCode");
    code.replaceChildren();
    // Se generan nodos de texto y spans: no se inserta HTML del servidor.
    const re = /\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:let|const|if|else|for|in|of|function|return|async|await|throw|new|class|set|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b/g;
    let pos = 0;
    for (const match of source.matchAll(re)) {
      code.append(document.createTextNode(source.slice(pos, match.index)));
      const span = document.createElement("span"), token = match[0];
      span.className = token.startsWith("//") ? "token-comment" :
        /^["'`]/.test(token) ? "token-string" : /^\d/.test(token) ? "token-number" : "token-keyword";
      span.textContent = token;
      code.append(span); pos = match.index + token.length;
    }
    code.append(document.createTextNode(source.slice(pos)));
  }
  function updateCount(){ $("challengeCount").textContent = $("challengeAnswer").value.length + " / 800"; }
  function submitLabel(){ $("challengeSend").textContent = savedAnswer === null ? "Enviar solución" : "Actualizar mi solución"; }
  async function open() {
    if(!proof){$("challengePanel").hidden=true;return;}
    $("challengePanel").hidden=false;
    if(loaded || loading)return;
    const session = version; loading=true;
    $("challengeRetry").hidden=true; $("challengeContent").hidden=true;
    message("challengeLoading", "Descifrando tu reto…");
    try {
      const rows = await rpc("alixar_reto_actual", {p_proof:proof});
      if(session !== version)return;
      if(!Array.isArray(rows) || rows.length!==1)throw new Error("No se ha encontrado tu reto.");
      const row = rows[0];
      $("challengeHeading").textContent = String(row.titulo);
      $("challengeQuestion").textContent = String(row.pregunta);
      highlight(String(row.codigo));
      savedAnswer = typeof row.respuesta === "string" ? row.respuesta : null;
      $("challengeAnswer").value = savedAnswer || "";
      updateCount();submitLabel();
      $("challengeContent").hidden=false;loaded=true;
      message("challengeLoading","");
      message("challengeStatus",savedAnswer===null?"":"Ya has enviado una respuesta. Si quieres, puedes actualizarla.");
    } catch(e) {
      if(session===version){message("challengeLoading",e.message,true);$("challengeRetry").hidden=false;}
    } finally {if(session===version)loading=false;}
  }
  $("challengeRetry").addEventListener("click",open);
  $("challengeAnswer").addEventListener("input", updateCount);
  $("challengeForm").addEventListener("submit",async e=>{
    e.preventDefault();if(!proof||!loaded||sending)return;
    const response = $("challengeAnswer").value.trim();
    if(!response||response.length>800){message("challengeStatus","Escribe una respuesta de entre 1 y 800 caracteres.",true);return;}
    const session=version;sending=true;$("challengeSend").disabled=true;
    message("challengeStatus","Enviando tu solución…");
    try{
      await rpc("alixar_enviar_reto",{p_proof:proof,p_respuesta:response});
      if(session===version){savedAnswer=response;submitLabel();message("challengeStatus","¡Respuesta recibida! Mónica podrá leer tu solución.");}
    }catch(e){if(session===version)message("challengeStatus",e.message,true);}
    finally{if(session===version){sending=false;$("challengeSend").disabled=false;}}
  });
  window.AlixarRetos=Object.freeze({authenticate,logout,open});
})();

(()=>{
"use strict";
const $=id=>document.getElementById(id);
const scenes=["loginScene","unlockScene","giftScene","resultScene","wishesScene"];
const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep=ms=>new Promise(r=>setTimeout(r,reduced?Math.min(ms,60):ms));
let current=null,busy=false,soundOn=false,ac;
function scene(id){for(const s of scenes) $(s).hidden=s!==id;window.scrollTo({top:0,behavior:"instant"});if(id!=="wishesScene")window.AlixarWishes?.close();if(id==="resultScene")window.AlixarRetos?.open();}
const typing="Protocolo de Navidad cargado. Esperando tu código de acceso...";
async function type(){if(reduced){$("typed").textContent=typing;return;} $("typed").textContent="";for(const ch of typing){$("typed").textContent+=ch;await sleep(23);}}
type();
function audio(){if(!soundOn)return null;try{ac??=new (window.AudioContext||window.webkitAudioContext)();ac.resume();return ac;}catch{return null;}}
function chime(notes=[523.25,659.25,783.99],speed=.12){const ctx=audio();if(!ctx)return;notes.forEach((f,i)=>{const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+i*speed;o.type="sine";o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.12,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.45);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.46);});}
$("sound").addEventListener("click",()=>{soundOn=!soundOn;$("sound").setAttribute("aria-pressed",String(soundOn));$("sound").setAttribute("aria-label",soundOn?"Desactivar sonido":"Activar sonido");$("soundLabel").textContent="Sonido: "+(soundOn?"on":"off");if(soundOn)chime([659,880]);});
const enc=new TextEncoder();
const localTest = location.protocol === "file:" || ["localhost","127.0.0.1","[::1]"].includes(location.hostname);
const localDemo = {name:"Prueba local",icon:"★",title:"¡Feliz Navidad!",message:"Esta es una felicitación de prueba. Tus felicitaciones reales se leen de records.js en tu proyecto."};
function hasRecords(){return typeof RECORDS !== "undefined" && RECORDS !== null && typeof RECORDS === "object";}

const digest=async s=>new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s)));
const hex=x=>Array.from(x,n=>n.toString(16).padStart(2,"0")).join("");
const b64=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0));
async function getRecord(code){
 const normalized=code.toUpperCase().replace(/[\s-]/g,"");
 if (!hasRecords()) {
  if (localTest && normalized==="DEMO") return localDemo;
  throw new Error("No se ha cargado records.js. Debe estar junto a index.html y contener tus códigos originales.");
 }
 if (!window.crypto || !window.crypto.subtle) throw new Error("El navegador no permite descifrar regalos en esta dirección. Abre la página publicada con HTTPS o prueba en localhost.");
 const keyId=hex(await digest("lookup/"+normalized));
 if(!Object.prototype.hasOwnProperty.call(RECORDS,keyId))return null;
 const r=RECORDS[keyId];
 const key=await crypto.subtle.importKey("raw",await digest("alixar/christmas/2026/"+normalized),{name:"AES-GCM"},false,["decrypt"]);
 const data=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64(r.iv)},key,b64(r.data));
 return JSON.parse(new TextDecoder().decode(data));
}
$("code").addEventListener("input",()=>{$("error").textContent="";});
$("codeForm").addEventListener("submit",async e=>{
 e.preventDefault();if(busy)return;busy=true;
 try{
  const code=$("code").value.trim();
  current=await getRecord(code);
  if(!current){$("error").textContent="Código no válido. Comprueba los caracteres e inténtalo de nuevo.";$("code").focus();const f=document.querySelector(".code-field");f.classList.remove("shake");void f.offsetWidth;f.classList.add("shake");return;}
  try{await window.AlixarWishes?.authenticate(code);}catch{window.AlixarWishes?.logout();}
  try{await window.AlixarRetos?.authenticate(code);}catch{window.AlixarRetos?.logout();}
  $("code").value="";
  chime([392,523,659]);scene("unlockScene");
  $("progressBar").style.width="0%";
  const steps=[["Verificando código…",18],["Descifrando felicitación…",49],["Preparando tu regalo…",82],["¡Regalo listo!",100]];
  for(const [msg,n] of steps){$("progressText").textContent=msg;$("progressBar").style.width=n+"%";await sleep(650);}
  scene("giftScene");$("openAction").focus({preventScroll:true});
 }catch(err){$("error").textContent=err.message && /^(No se ha cargado records\.js|El navegador no permite)/.test(err.message) ? err.message : "No se ha podido abrir el regalo. Comprueba que records.js es el original y que estás utilizando un navegador actualizado.";console.error(err);scene("loginScene");}finally{busy=false;}
});
async function openGift(){
 if(busy||!current)return;busy=true;const button=$("openGift");button.classList.add("opening");chime([523,659,784,1047],.13);burst(150);await sleep(840);
 $("awardIcon").textContent=current.icon;$("awardTitle").textContent=current.title;$("greeting").textContent=current.name?"Para ti, "+current.name+".":"Para ti, futuro dev.";$("personalMessage").textContent=current.message;
 scene("resultScene");burst(170);button.classList.remove("opening");$("download").focus({preventScroll:true});busy=false;
}
$("openGift").addEventListener("click",openGift);$("openAction").addEventListener("click",openGift);
$("restart").addEventListener("click",()=>{current=null;window.AlixarWishes?.logout();window.AlixarRetos?.logout();$("codeForm").reset();$("error").textContent="";$("downloadStatus").textContent="";scene("loginScene");$("code").focus({preventScroll:true});});
function textLines(ctx,text,maxWidth){
 const result=[];
 for(const paragraph of String(text).split(/\n/)){
  let row="";
  for(const word of paragraph.split(/\s+/)){
   const combined=row?row+" "+word:word;
   if(ctx.measureText(combined).width>maxWidth&&row){result.push(row);row="";}
   if(ctx.measureText(word).width>maxWidth){for(const char of word){if(row&&ctx.measureText(row+char).width>maxWidth){result.push(row);row="";}row+=char;}}
   else row=row?row+" "+word:word;
  }
  result.push(row);
 }
 return result;
}
function wrapText(ctx,text,x,y,maxWidth,lineHeight){for(const line of textLines(ctx,text,maxWidth)){ctx.fillText(line,x,y);y+=lineHeight;}return y;}
$("download").addEventListener("click",()=>{
 if(!current)return;
 const c=document.createElement("canvas");c.width=1080;c.height=1350;const g=c.getContext("2d");
 const heading=current.name?"Para ti, "+current.name+".":"Para ti, futuro dev.";
 const closing="Que 2027 venga cargado de nuevos retos, ilusión y muchos motivos para sentirte orgulloso de tu camino.";
 g.font="bold 64px system-ui";let total=464+textLines(g,current.title,880).length*73+34+65;
 g.font="bold 37px system-ui";total+=textLines(g,heading,880).length*48+17;
 g.font="32px system-ui";total+=(textLines(g,current.message,850).length+textLines(g,closing,850).length)*46+30+54;
 c.height=Math.max(1350,total+205);
 const bg=g.createLinearGradient(0,0,1080,c.height);bg.addColorStop(0,"#153f31");bg.addColorStop(1,"#071510");g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);g.strokeStyle="#74c89a";g.lineWidth=3;g.strokeRect(40,40,1000,c.height-80);
 g.textAlign="center";g.fillStyle="#caffdb";g.font="bold 29px monospace";g.fillText(document.querySelector(".brand strong").textContent.trim()+"  ·  CHRISTMAS 2026",540,115);
 g.fillStyle="#f5d485";g.beginPath();g.arc(540,245,80,0,Math.PI*2);g.fill();g.fillStyle="#164932";g.font="bold 86px system-ui";g.fillText(current.icon,540,274);g.fillStyle="#e0c58c";g.font="25px monospace";g.fillText("RECONOCIMIENTO NAVIDEÑO",540,380);
 g.fillStyle="#b9ffd0";g.font="bold 64px system-ui";let y=wrapText(g,current.title,540,464,880,73)+34;g.strokeStyle="#437b60";g.beginPath();g.moveTo(160,y);g.lineTo(920,y);g.stroke();y+=65;
 g.fillStyle="#edf8ee";g.font="bold 37px system-ui";y=wrapText(g,heading,540,y,880,48)+17;g.font="32px system-ui";g.fillStyle="#cae6d4";y=wrapText(g,current.message,540,y,850,46)+30;y=wrapText(g,closing,540,y,850,46)+54;
 g.fillStyle="#beffd6";g.font="bold 49px system-ui";g.fillText("¡Feliz Navidad!",540,y);g.font="31px system-ui";g.fillText(document.querySelector(".signature span").textContent,540,y+48);g.fillStyle="#8ac4a3";g.font="22px monospace";g.fillText("2.º DAW  ·  IES ALIXAR  ·  2026/27",540,c.height-85);
 c.toBlob(blob=>{if(!blob){$("downloadStatus").textContent="No se ha podido generar la tarjeta.";return;}const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="Alixar-Navidad-2026.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);$("downloadStatus").textContent="Tarjeta generada. Comprueba tus descargas.";});
});
const canvas=$("sky"),ctx=canvas.getContext("2d");let W,H,dpr,snow=[],confetti=[];
function resize(){dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);snow=Array.from({length:Math.min(105,Math.floor(W/6))},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.7+.3,v:.3+Math.random()*.8,phase:Math.random()*6.28,alpha:.15+Math.random()*.55}));}
function burst(n){if(reduced)return;const colors=["#9affbe","#37ef91","#ffd581","#ecfff2","#ff888e"];for(let i=0;i<n;i++){const angle=Math.random()*Math.PI*2,speed=Math.random()*9+2;confetti.push({x:W/2,y:H*.37,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-4,r:3+Math.random()*5,color:colors[i%colors.length],life:1,rot:Math.random()*7,spin:(Math.random()-.5)*.23});}}
function frame(){ctx.clearRect(0,0,W,H);for(const p of snow){ctx.fillStyle="rgba(176,255,215,"+p.alpha+")";ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();if(!reduced){p.y+=p.v;p.x+=Math.sin(p.phase+p.y*.012)*.25;if(p.y>H+4){p.y=-4;p.x=Math.random()*W;}}}for(const p of confetti){p.x+=p.vx;p.y+=p.vy;p.vy+=.12;p.vx*=.994;p.life-=.009;p.rot+=p.spin;ctx.save();ctx.globalAlpha=Math.max(0,p.life);ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.fillStyle=p.color;ctx.fillRect(-p.r/2,-p.r/2,p.r,p.r*.65);ctx.restore();}confetti=confetti.filter(p=>p.life>0&&p.y<H+30);if(!reduced)requestAnimationFrame(frame);}
resize();addEventListener("resize",()=>{resize();if(reduced)frame();});frame();

// Abrir el muro sin interferir con el regalo ya descifrado.
function showWishes(){scene("wishesScene");if(window.AlixarWishes){window.AlixarWishes.open();}else{$("wallStatus").textContent="No se ha podido cargar el árbol de deseos. Actualiza la página.";$("wishForm").hidden=true;$("wishGuest").hidden=false;}$("wishBack").focus({preventScroll:true});}
$("wallFromLogin").addEventListener("click",showWishes);
$("wallFromGift").addEventListener("click",showWishes);
$("wishBack").addEventListener("click",()=>scene(current?"resultScene":"loginScene"));
$("wishSignIn").addEventListener("click",()=>{current=null;window.AlixarWishes?.logout();window.AlixarRetos?.logout();scene("loginScene");$("code").focus({preventScroll:true});});

// Habilitar el acceso solo cuando todos los manejadores han quedado registrados.
$("unlockButton").disabled=false;
$("error").textContent = hasRecords() ? "" : (localTest
  ? "Prueba local: escribe DEMO. Para usar tus códigos reales, copia tu records.js original aquí."
  : "Falta records.js. Vuelve a subir tu archivo original a la misma carpeta que index.html.");
window.AlixarReady=true;

})();
