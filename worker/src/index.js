// ===== Duelo de Reis — Worker autoritativo =====
import { initialState, applyMove, uciToMove, moveToSAN, toFEN, gameStatus, toPGN, boardKey } from './engine.js';
import { GameRoom } from './room.js';
export { GameRoom };

const TIME_CONTROLS = { '1+0':[60000,0], '2+1':[120000,1000], '3+0':[180000,0], '3+2':[180000,2000], '5+0':[300000,0], '10+0':[600000,0], '15+10':[900000,10000], 'classical':[1800000,30000] };
const K_FACTOR = 32;
function eloDelta(winnerElo, loserElo, score){ const exp=1/(1+Math.pow(10,(loserElo-winnerElo)/400)); return Math.round(K_FACTOR*(score-exp)); }
function corsHeaders(){ return { 'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization','Content-Type':'application/json' }; }
function json(data, status=200){ return new Response(JSON.stringify(data), {status, headers:corsHeaders()}); }

export default {
  async fetch(request, env, ctx){
    const url=new URL(request.url);
    if(request.method==='OPTIONS') return new Response(null,{headers:corsHeaders()});
    if(url.pathname.startsWith('/ws/')){
      const roomId=url.pathname.split('/')[2]||'lobby';
      const id=env.GAME_ROOM.idFromName(roomId);
      const stub=env.GAME_ROOM.get(id);
      return stub.fetch(request);
    }
    if(url.pathname==='/api/health') return json({ok:true, service:'duelo-de-reis', time:Date.now()});
    if(url.pathname==='/api/leaderboard'){
      try{
        const rows=await env.DB.prepare('SELECT username, elo, wins, draws, losses, games_played FROM users ORDER BY elo DESC LIMIT 50').all();
        return json({leaderboard: rows.results||[]});
      }catch(e){ return json({leaderboard:[]}); }
    }
    if(url.pathname==='/api/create-game' && request.method==='POST'){
      const body=await request.json().catch(()=>({}));
      const id=crypto.randomUUID().slice(0,8);
      const tc=TIME_CONTROLS[body.timeControl]||TIME_CONTROLS['5+0'];
      const white=body.whiteName||'Jogador 1', black=body.blackName||'Jogador 2';
      try{
        await env.DB.prepare('INSERT INTO games (id, white_name, black_name, time_control, mode, status, fen, white_time_ms, black_time_ms, increment_ms, started_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
          .bind(id, white, black, body.timeControl||'5+0', body.mode||'online','waiting', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', tc[0], tc[0], tc[1], Date.now(), Date.now()).run();
      }catch(e){}
      return json({gameId:id, ws:`/ws/${id}`, white, black, timeControl:body.timeControl||'5+0'});
    }
    if(url.pathname==='/api/matchmaking' && request.method==='POST'){
      const body=await request.json().catch(()=>({}));
      const tc=body.timeControl||'5+0'; const elo=body.elo||1200;
      try{
        const opp=await env.DB.prepare('SELECT * FROM queue WHERE time_control=? AND ABS(elo-?)<=200 ORDER BY enqueued_at ASC LIMIT 1').bind(tc,elo).first();
        if(opp){
          await env.DB.prepare('DELETE FROM queue WHERE user_id=?').bind(opp.user_id).run();
          const id=crypto.randomUUID().slice(0,8);
          const [ms,inc]=TIME_CONTROLS[tc]||TIME_CONTROLS['5+0'];
          await env.DB.prepare('INSERT INTO games (id, white_name, black_name, time_control, mode, status, fen, white_time_ms, black_time_ms, increment_ms, started_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(id, opp.username, body.username||'Você', tc,'online','playing','rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ms, ms, inc, Date.now(), Date.now()).run();
          return json({matched:true, gameId:id, ws:`/ws/${id}`, color:'b', opponent:opp.username});
        }
        await env.DB.prepare('INSERT OR REPLACE INTO queue (user_id, username, elo, time_control, enqueued_at) VALUES (?,?,?,?,?)').bind(body.userId||crypto.randomUUID(), body.username||'Você', elo, tc, Date.now()).run();
        return json({matched:false, queued:true});
      }catch(e){ return json({matched:false, queued:true, note:'D1 indisponível, usando sala direta'}); }
    }
    if(url.pathname.startsWith('/api/game/')){
      const id=url.pathname.split('/')[3];
      try{ const g=await env.DB.prepare('SELECT * FROM games WHERE id=?').bind(id).first(); if(!g) return json({error:'not found'},404); return json({game:g}); }catch(e){ return json({error:'db'} ,500); }
    }
    if(url.pathname.startsWith('/api/replay/')){
      const id=url.pathname.split('/')[3];
      try{
        const obj=await env.ASSETS.get(`replays/${id}.pgn`);
        if(obj) return new Response(await obj.text(), {headers:{'Content-Type':'application/x-chess-pgn'}});
        const g=await env.DB.prepare('SELECT pgn FROM games WHERE id=?').bind(id).first();
        return new Response(g?.pgn||'', {headers:{'Content-Type':'application/x-chess-pgn'}});
      }catch(e){ return json({error:'replay'} ,404); }
    }
    if(url.pathname.startsWith('/api/assets/')){
      const key=url.pathname.replace('/api/assets/','');
      try{ const obj=await env.ASSETS.get(key); if(!obj) return new Response('Not found',{status:404}); return new Response(obj.body, {headers:{'Content-Type': obj.httpMetadata?.contentType||'application/octet-stream'}}); }catch(e){ return new Response('R2 error',{status:500}); }
    }
    try{ return await env.ASSETS.fetch(request); }catch(e){ return json({error:'not found', hint:'Use Cloudflare Pages para o frontend'},404); }
  }
};
