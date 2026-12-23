"use strict";
const $=id=>document.getElementById(id);
const scenes=["loginScene","unlockScene","giftScene","resultScene","wishesScene"];
const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep=ms=>new Promise(r=>setTimeout(r,reduced?Math.min(ms,60):ms));
let current=null,busy=false,soundOn=false,ac;
function scene(id){for(const s of scenes) $(s).hidden=s!==id;window.scrollTo({top:0,behavior:"instant"});if(id!=="wishesScene")window.AlixarWishes?.close();}
const typing="Protocolo de Navidad cargado. Esperando tu código de acceso...";
async function type(){if(reduced){$("typed").textContent=typing;return;} $("typed").textContent="";for(const ch of typing){$("typed").textContent+=ch;await sleep(23);}}
type();
function audio(){if(!soundOn)return null;try{ac??=new (window.AudioContext||window.webkitAudioContext)();ac.resume();return ac;}catch{return null;}}
function chime(notes=[523.25,659.25,783.99],speed=.12){const ctx=audio();if(!ctx)return;notes.forEach((f,i)=>{const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+i*speed;o.type="sine";o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.12,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.45);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.46);});}
$("sound").addEventListener("click",()=>{soundOn=!soundOn;$("sound").setAttribute("aria-pressed",String(soundOn));$("sound").setAttribute("aria-label",soundOn?"Desactivar sonido":"Activar sonido");$("soundLabel").textContent="Sonido: "+(soundOn?"on":"off");if(soundOn)chime([659,880]);});
const enc=new TextEncoder();
const digest=async s=>new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s)));
const hex=x=>Array.from(x,n=>n.toString(16).padStart(2,"0")).join("");
const b64=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0));
async function getRecord(code){
 const normalized=code.toUpperCase().replace(/[\s-]/g,"");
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
  $("code").value="";
  chime([392,523,659]);scene("unlockScene");
  $("progressBar").style.width="0%";
  const steps=[["Verificando código…",18],["Descifrando felicitación…",49],["Preparando tu regalo…",82],["¡Regalo listo!",100]];
  for(const [msg,n] of steps){$("progressText").textContent=msg;$("progressBar").style.width=n+"%";await sleep(650);}
  scene("giftScene");$("openAction").focus({preventScroll:true});
 }catch(err){$("error").textContent="No se ha podido abrir el regalo. Actualiza la página o prueba desde otro navegador.";console.error(err);scene("loginScene");}finally{busy=false;}
});
async function openGift(){
 if(busy||!current)return;busy=true;const button=$("openGift");button.classList.add("opening");chime([523,659,784,1047],.13);burst(150);await sleep(840);
 $("awardIcon").textContent=current.icon;$("awardTitle").textContent=current.title;$("greeting").textContent=current.name?"Para ti, "+current.name+".":"Para ti, futuro dev.";$("personalMessage").textContent=current.message;
 scene("resultScene");burst(170);button.classList.remove("opening");$("download").focus({preventScroll:true});busy=false;
}
$("openGift").addEventListener("click",openGift);$("openAction").addEventListener("click",openGift);
$("restart").addEventListener("click",()=>{current=null;window.AlixarWishes?.logout();$("codeForm").reset();$("error").textContent="";$("downloadStatus").textContent="";scene("loginScene");$("code").focus({preventScroll:true});});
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
 g.textAlign="center";g.fillStyle="#caffdb";g.font="bold 29px monospace";g.fillText("ALIXAR_DEVS  ·  CHRISTMAS 2026",540,115);
 g.fillStyle="#f5d485";g.beginPath();g.arc(540,245,80,0,Math.PI*2);g.fill();g.fillStyle="#164932";g.font="bold 86px system-ui";g.fillText(current.icon,540,274);g.fillStyle="#e0c58c";g.font="25px monospace";g.fillText("RECONOCIMIENTO NAVIDEÑO",540,380);
 g.fillStyle="#b9ffd0";g.font="bold 64px system-ui";let y=wrapText(g,current.title,540,464,880,73)+34;g.strokeStyle="#437b60";g.beginPath();g.moveTo(160,y);g.lineTo(920,y);g.stroke();y+=65;
 g.fillStyle="#edf8ee";g.font="bold 37px system-ui";y=wrapText(g,heading,540,y,880,48)+17;g.font="32px system-ui";g.fillStyle="#cae6d4";y=wrapText(g,current.message,540,y,850,46)+30;y=wrapText(g,closing,540,y,850,46)+54;
 g.fillStyle="#beffd6";g.font="bold 49px system-ui";g.fillText("¡Feliz Navidad!",540,y);g.font="31px system-ui";g.fillText("Con cariño, tu tutoría.",540,y+48);g.fillStyle="#8ac4a3";g.font="22px monospace";g.fillText("2.º DAW  ·  IES ALIXAR  ·  2026/27",540,c.height-85);
 c.toBlob(blob=>{if(!blob){$("downloadStatus").textContent="No se ha podido generar la tarjeta.";return;}const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="AlixarDevs-Navidad-2026.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);$("downloadStatus").textContent="Tarjeta generada. Comprueba tus descargas.";});
});
const canvas=$("sky"),ctx=canvas.getContext("2d");let W,H,dpr,snow=[],confetti=[];
function resize(){dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);snow=Array.from({length:Math.min(105,Math.floor(W/6))},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.7+.3,v:.3+Math.random()*.8,phase:Math.random()*6.28,alpha:.15+Math.random()*.55}));}
function burst(n){if(reduced)return;const colors=["#9affbe","#37ef91","#ffd581","#ecfff2","#ff888e"];for(let i=0;i<n;i++){const angle=Math.random()*Math.PI*2,speed=Math.random()*9+2;confetti.push({x:W/2,y:H*.37,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-4,r:3+Math.random()*5,color:colors[i%colors.length],life:1,rot:Math.random()*7,spin:(Math.random()-.5)*.23});}}
function frame(){ctx.clearRect(0,0,W,H);for(const p of snow){ctx.fillStyle="rgba(176,255,215,"+p.alpha+")";ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();if(!reduced){p.y+=p.v;p.x+=Math.sin(p.phase+p.y*.012)*.25;if(p.y>H+4){p.y=-4;p.x=Math.random()*W;}}}for(const p of confetti){p.x+=p.vx;p.y+=p.vy;p.vy+=.12;p.vx*=.994;p.life-=.009;p.rot+=p.spin;ctx.save();ctx.globalAlpha=Math.max(0,p.life);ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.fillStyle=p.color;ctx.fillRect(-p.r/2,-p.r/2,p.r,p.r*.65);ctx.restore();}confetti=confetti.filter(p=>p.life>0&&p.y<H+30);if(!reduced)requestAnimationFrame(frame);}
resize();addEventListener("resize",()=>{resize();if(reduced)frame();});frame();

// Abrir el muro sin interferir con el regalo ya descifrado.
function showWishes(){scene("wishesScene");window.AlixarWishes.open();$("wishBack").focus({preventScroll:true});}
$("wallFromLogin").addEventListener("click",showWishes);
$("wallFromGift").addEventListener("click",showWishes);
$("wishBack").addEventListener("click",()=>scene(current?"resultScene":"loginScene"));
$("wishSignIn").addEventListener("click",()=>{current=null;window.AlixarWishes.logout();scene("loginScene");$("code").focus({preventScroll:true});});
