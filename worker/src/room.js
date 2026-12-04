// ===== Duelo de Reis - Durable Object: 1 sala = 1 partida autoritativa =====
import { initialState, applyMove, uciToMove, moveToSAN, toFEN, gameStatus, toPGN } from './engine.js';

export class GameRoom {
  constructor(state, env){ this.state=state; this.env=env; this.sessions=new Map(); this.game=null; this.timers={}; }
  async fetch(request){
    const url=new URL(request.url);
    if(url.pathname.startsWith('/ws/')){
      if(request.headers.get('Upgrade')!=='websocket') return new Response('Expected websocket',{status:426});
      const [client, server]=Object.values(new WebSocketPair());
      server.accept();
      const id=crypto.randomUUID().slice(0,6);
      this.sessions.set(server, {id, name:'Jogador', color:null});
      server.addEventListener('message', async (ev)=>{ await this.onMessage(server, ev.data); });
      server.addEventListener('close', ()=>{ this.sessions.delete(server); this.broadcast({type:'player-left'}); });
      if(!this.game) this.initGame();
      const sess=this.sessions.get(server);
      const taken=[...this.sessions.values()].map(s=>s.color);
      sess.color = !taken.includes('w')?'w': !taken.includes('b')?'b':'spectator';
      server.send(JSON.stringify({type:'welcome', color:sess.color, fen: toFEN(this.game.state), turn:this.game.state.turn, sanHistory:this.game.san, time:this.game.time, status:this.game.status}));
      this.broadcast({type:'players', count:this.sessions.size});
      return new Response(null,{status:101, webSocket:client});
    }
    return new Response('GameRoom ok');
  }
  initGame(){
    const s=initialState();
    this.game={ state:s, san:[], uci:[], time:{w:300000,b:300000, increment:0, lastMoveAt:Date.now()}, status:'playing', whiteName:'Brancas', blackName:'Pretas', drawOffer:null };
  }
  broadcast(msg, except=null){ const data=JSON.stringify(msg); for(const [ws] of this.sessions){ if(ws!==except){ try{ ws.send(data); }catch(e){} } } }
  applyClock(){
    if(!this.game||this.game.status!=='playing') return;
    const now=Date.now(); const elapsed=now-this.game.time.lastMoveAt;
    const turn=this.game.state.turn;
    this.game.time[turn]=Math.max(0, this.game.time[turn]-elapsed);
    this.game.time.lastMoveAt=now;
    if(this.game.time[turn]<=0){ this.finish(this.game.state.turn==='w'?'0-1':'1-0','timeout'); }
  }
  async finish(result, reason){
    if(!this.game||this.game.status!=='playing') return;
    this.game.status='finished';
    const pgn=toPGN(this.game.san,{white:this.game.whiteName, black:this.game.blackName, result});
    this.game.pgn=pgn;
    try{ await this.env.ASSETS.put(`replays/${this.state.id.toString().slice(0,8)}.pgn`, pgn); }catch(e){}
    try{ await this.env.DB.prepare('UPDATE games SET status=?, result=?, result_reason=?, pgn=?, finished_at=? WHERE id=?').bind('finished',result,reason,pgn,Date.now(), this.state.id.toString().slice(0,8)).run(); }catch(e){}
    this.broadcast({type:'game-over', result, reason, pgn, fen: toFEN(this.game.state)});
  }
  async onMessage(ws, raw){
    let msg; try{ msg=JSON.parse(raw); }catch(e){ return; }
    const sess=this.sessions.get(ws); if(!sess) return;
    if(msg.type==='join'){ sess.name=msg.name||sess.name; this.broadcast({type:'chat', from:'Sistema', text:`${sess.name} entrou (${sess.color==='w'?'Brancas':sess.color==='b'?'Pretas':'Espectador'})`}); return; }
    if(msg.type==='chat'){ this.broadcast({type:'chat', from:sess.name, text:String(msg.text||'').slice(0,300)}); return; }
    if(msg.type==='move'){
      if(!this.game||this.game.status!=='playing') return;
      if(sess.color!==this.game.state.turn){ ws.send(JSON.stringify({type:'error', message:'Não é sua vez'})); return; }
      this.applyClock(); if(this.game.status!=='playing') return;
      const move=uciToMove(this.game.state, String(msg.uci||''));
      if(!move){ ws.send(JSON.stringify({type:'error', message:'Lance ilegal'})); return; }
      const san=moveToSAN(this.game.state, move);
      const fromColor=this.game.state.turn;
      this.game.state=applyMove(this.game.state, move);
      this.game.san.push(san); this.game.uci.push(msg.uci);
      this.game.time[fromColor]+= this.game.time.increment;
      this.game.time.lastMoveAt=Date.now();
      const status=gameStatus(this.game.state);
      this.broadcast({type:'move', uci:msg.uci, san, fen: toFEN(this.game.state), turn:this.game.state.turn, time:this.game.time, status: status.over? status : {over:false, reason: status.reason, inCheck: status.inCheck}});
      if(status.over){ await this.finish(status.result, status.reason); }
      return;
    }
    if(msg.type==='resign'){ await this.finish(sess.color==='w'?'0-1':'1-0','resignation'); return; }
    if(msg.type==='offer-draw'){
      if(this.game.drawOffer && this.game.drawOffer!==sess.color){ await this.finish('1/2-1/2','agreement'); return; }
      this.game.drawOffer=sess.color; this.broadcast({type:'draw-offer', from:sess.color}); return;
    }
    if(msg.type==='accept-draw'){ await this.finish('1/2-1/2','agreement'); return; }
    if(msg.type==='sync'){ ws.send(JSON.stringify({type:'sync', fen: toFEN(this.game.state), turn:this.game.state.turn, sanHistory:this.game.san, time:this.game.time})); return; }
  }
}
