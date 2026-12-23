"use strict";
(() => {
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
      if(session===generation){$("wishText").value="";$("wishCharCount").textContent="0 / 400";message("¡Deseo recibido! Brillará en el árbol cuando tu tutoría lo apruebe.",false);}
    }catch(e){if(session===generation)message(e.message,true);}
    finally{sending=false;$("wishSend").disabled=false;}
  });
  window.AlixarWishes=Object.freeze({authenticate,logout,open,close});
})();
