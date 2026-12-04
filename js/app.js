import { board3d } from './board3d.js';
// engine.js e ai.js são carregados como scripts clássicos (window) — funções globais
const $=s=>document.querySelector(s);
let state=initialState(), sanHistory=[], uciHistory=[], selected=null, validForSelected=[], lastMove=null;
let mode='ai', myColor='w', ws=null, gameId=null, clock={w:300000,b:300000}, clockTimer=null, playing=false, pendingPromo=null, flipped=false, drawOffered=false;

function fmt(ms){ const s=Math.max(0,Math.floor(ms/1000)); return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'); }
function parseTC(tc){ const [m,s]=tc.split('+'); return {base:parseInt(m)*60000, inc:parseInt(s||'0')*1000}; }
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.style.display='block'; setTimeout(()=>t.style.display='none',2800); }
function playSound(kind){ if(!$('#soundOn').checked) return; try{ const ctx=new (window.AudioContext||window.webkitAudioContext)(); const o=ctx.createOscillator(), g=ctx.createGain(); o.frequency.value= kind==='capture'?180: kind==='check'?880:520; o.type='sine'; g.gain.value=0.08; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime+0.12); }catch(e){} }
function speak(text){ if(!$('#ttsOn').checked) return; try{ const u=new SpeechSynthesisUtterance(text); u.lang='pt-BR'; speechSynthesis.speak(u); }catch(e){} }
function updateUI(){
  board3d.renderBoard(state.board, lastMove, validForSelected.map(m=>[...m.to, !!state.board[m.to[0]][m.to[1]]]), selected);
  const st=gameStatus(state);
  $('#turnLabel').textContent='Vez: '+(state.turn==='w'?'Brancas':'Pretas');
  $('#checkLabel').textContent= st.inCheck? '⚠️ XEQUE!':'';
  if(st.inCheck) playSound('check');
  $('#movesList').textContent = sanHistory.length? sanHistory.map((s,i)=> (i%2===0? Math.floor(i/2)+1+'. ':'')+s).join(' ') : 'Nenhum lance ainda.';
  const ev=evaluate(state); const pct= 50 + Math.max(-50, Math.min(50, ev/18)); $('#evalWhite').style.width=pct+'%'; $('#evalLabel').textContent='Avaliação: '+(ev>=0?'+':'')+(ev/100).toFixed(1)+' (Brancas)';
  $('#clockW').classList.toggle('active', state.turn==='w'); $('#clockB').classList.toggle('active', state.turn==='b');
  $('#timeW').textContent=fmt(clock.w); $('#timeB').textContent=fmt(clock.b);
  if(st.over){ playing=false; toast(st.reason==='checkmate'? '♛ XEQUE-MATE! '+(st.winner==='w'?'Brancas vencem!':'Pretas vencem!') : 'Empate: '+st.reason); speak(st.reason==='checkmate'?'Xeque mate':'Empate'); }
}
function startClock(){ clearInterval(clockTimer); clockTimer=setInterval(()=>{ if(!playing) return; const now=Date.now(); clock[state.turn]=Math.max(0, clock[state.turn]-100); if(clock[state.turn]<=0){ playing=false; toast('⏰ Tempo esgotado! '+(state.turn==='w'?'Pretas vencem':'Brancas vencem')); } updateUI(); },100); }
function newGame(){
  state=initialState(); sanHistory=[]; uciHistory=[]; selected=null; validForSelected=[]; lastMove=null; mode=$('#mode').value; const tc=parseTC($('#timeControl').value); clock={w:tc.base,b:tc.base}; clock.inc=tc.inc; playing=true;
  const isAI=mode==='ai'; $('#nameW').textContent= isAI?'Você':'Jogador 1'; $('#nameB').textContent= isAI?'IA Nv '+$('#aiLevel').value : mode==='local'?'Jogador 2':'Oponente';
  if(mode==='online'){ connectOnline(); } else { $('#statusBadge').textContent='● '+(isAI?'Contra IA':'Local'); }
  updateUI(); startClock();
}
function tryMove(from,to,promo=null){
  const legals=legalMoves(state, state.turn);
  const candidates=legals.filter(m=>m.from[0]===from[0]&&m.from[1]===from[1]&&m.to[0]===to[0]&&m.to[1]===to[1]);
  if(!candidates.length) return false;
  if(candidates.length>1 && !promo){ pendingPromo={from,to}; $('#promoBox').style.display='flex'; return true; }
  const move = promo? candidates.find(m=>m.promotion===promo)||candidates[0] : candidates[0];
  const isCap=!!state.board[to[0]][to[1]]||!!move.enPassant;
  const san=moveToSAN(state, move);
  const prevTurn=state.turn;
  state=applyMove(state, move); lastMove=move; sanHistory.push(san); uciHistory.push(rcToSq(...from)+rcToSq(...to)+(move.promotion?move.promotion.toLowerCase():''));
  clock[prevTurn]+= (clock.inc||0);
  if(isCap){ board3d.animateCapture(board3d.rcToXZ(to[0],to[1])); playSound('capture'); } else playSound('move');
  speak(san.replace('+',' xeque ').replace('#',' xeque mate'));
  selected=null; validForSelected=[]; updateUI();
  if(mode==='online' && ws && ws.readyState===1){ ws.send(JSON.stringify({type:'move', uci: uciHistory[uciHistory.length-1]})); }
  else if(mode==='ai' && !gameStatus(state).over){ setTimeout(aiMove, 350); }
  return true;
}
function aiMove(){
  if(mode!=='ai' || state.turn==='w') return;
  const level=parseInt($('#aiLevel').value);
  const r=bestMove(state, level, uciHistory);
  const m=r.move||r; if(!m) return;
  const san=moveToSAN(state,m); const prev=state.turn; state=applyMove(state,m); lastMove=m; sanHistory.push(san); uciHistory.push(rcToSq(...m.from)+rcToSq(...m.to)+(m.promotion?m.promotion.toLowerCase():''));
  clock[prev]+=clock.inc||0; playSound('move'); updateUI();
}
function connectOnline(){
  const base=(window.CHESS_CONFIG?.WORKER_URL||'').replace('https://','wss://').replace('http://','ws://');
  const name=prompt('Seu nome para o ranking?','Jogador')||'Jogador';
  $('#statusBadge').textContent='● Buscando partida...';
  fetch(base.replace('wss://','https://').replace('ws://','http://')+'/api/matchmaking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:name, elo:1200, timeControl:$('#timeControl').value, userId:'u-'+Date.now()})}).then(r=>r.json()).then(d=>{
    if(d.matched){ startWs(d.gameId, 'b'); } else {
      return fetch(base.replace('wss://','https://').replace('ws://','http://')+'/api/create-game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({whiteName:name, timeControl:$('#timeControl').value})}).then(r=>r.json()).then(g=>{ startWs(g.gameId,'w'); toast('Sala criada! Compartilhe o ID: '+g.gameId); });
    }
  }).catch(()=>{ toast('Worker offline — jogando contra IA como fallback'); mode='ai'; aiMove(); });
}
function startWs(id,color){ gameId=id; myColor=color; const base=(window.CHESS_CONFIG?.WORKER_URL||'').replace('https://','wss://'); ws=new WebSocket(base+'/ws/'+id); ws.onmessage=e=>{ const m=JSON.parse(e.data); if(m.type==='welcome'){ myColor=m.color; $('#statusBadge').textContent='● Online — Você é '+(myColor==='w'?'Brancas':'Pretas'); } if(m.type==='move'){ const mv=uciToMove(state, m.uci); if(mv){ const san=moveToSAN(state,mv); state=applyMove(state,mv); lastMove=mv; sanHistory.push(san); uciHistory.push(m.uci); playSound('move'); updateUI(); } } if(m.type==='chat'){ $('#chatBox').innerHTML+='<div><b>'+m.from+':</b> '+m.text+'</div>'; } if(m.type==='game-over'){ playing=false; toast('Fim: '+m.result+' ('+m.reason+')'); } }; ws.onopen=()=>ws.send(JSON.stringify({type:'join', name:$('#nameW').textContent})); }
async function loadLeader(){ try{ const base=(window.CHESS_CONFIG?.WORKER_URL||''); const r=await fetch(base+'/api/leaderboard'); const d=await r.json(); $('#leaderboard').innerHTML=(d.leaderboard||[]).slice(0,10).map((u,i)=>`<div>${i+1}. <b>${u.username}</b> — ${u.elo} ELO (${u.wins}V/${u.draws}E/${u.losses}D)</div>`).join('')||'Sem dados ainda — seja o primeiro!'; }catch(e){ $('#leaderboard').textContent='Ranking offline. Conecte o Worker para ver o ranking global.'; } }

document.addEventListener('DOMContentLoaded', ()=>{
  const canvas=$('#scene'); board3d.init(canvas); board3d.setCamera('classic');
  let pendingConfirm=null;
  canvas.addEventListener('click', e=>{
    if(!playing) return; if(mode==='ai' && state.turn==='b') return; if(mode==='online' && myColor!==state.turn) return;
    const sq=board3d.pickSquare(e, canvas); if(!sq) return;
    if(selected && validForSelected.some(m=>m.to[0]===sq[0]&&m.to[1]===sq[1])){
      if($('#confirmMove').checked && !pendingConfirm){ pendingConfirm=sq; toast('Toque de novo para confirmar o lance'); setTimeout(()=>pendingConfirm=null,2500); return; }
      pendingConfirm=null; tryMove(selected, sq); return;
    }
    const piece=state.board[sq[0]][sq[1]];
    if(piece && piece[0]===state.turn){ selected=sq; validForSelected=legalMoves(state).filter(m=>m.from[0]===sq[0]&&m.from[1]===sq[1]); updateUI(); }
    else { selected=null; validForSelected=[]; updateUI(); }
  });
  $('#promoBox').addEventListener('click', e=>{ const b=e.target.closest('button'); if(!b||!pendingPromo) return; const promo=b.dataset.p; $('#promoBox').style.display='none'; tryMove(pendingPromo.from, pendingPromo.to, promo); pendingPromo=null; });
  $('#btnPlay').onclick=newGame; $('#btnNew').onclick=newGame;
  $('#boardTheme').onchange=e=>{ board3d.setTheme(e.target.value); updateUI(); };
  $('#cameraPreset').onchange=e=>board3d.setCamera(e.target.value);
  $('#btnFlip').onclick=()=>{ flipped=!flipped; board3d.setFlipped(flipped); updateUI(); };
  $('#btnHint').onclick=()=>{ if(mode!=='ai'&&mode!=='local'){ toast('Dica só no modo treino (IA/Local)'); return; } const h=hint(state, 5, uciHistory); if(h){ $('#hintBox').textContent='💡 Melhor lance: '+h.uci+' — '+h.reason; speak(h.reason); } };
  $('#btnResign').onclick=()=>{ if(ws) ws.send(JSON.stringify({type:'resign'})); playing=false; toast('Você abandonou.'); };
  $('#btnDraw').onclick=()=>{ if(ws) ws.send(JSON.stringify({type:'offer-draw'})); else { toast('Empate por acordo (local)'); playing=false; } };
  $('#btnCopyPGN').onclick=()=>{ const pgn=toPGN(sanHistory,{white:$('#nameW').textContent, black:$('#nameB').textContent, result: gameStatus(state).result}); navigator.clipboard.writeText(pgn).then(()=>toast('PGN copiado!')); };
  $('#btnChat').onclick=()=>{ const t=$('#chatInput').value.trim(); if(!t) return; if(ws) ws.send(JSON.stringify({type:'chat', text:t})); else $('#chatBox').innerHTML+='<div><b>Você:</b> '+t+'</div>'; $('#chatInput').value=''; };
  $('#btnLeader').onclick=loadLeader;
  newGame(); loadLeader();
});
