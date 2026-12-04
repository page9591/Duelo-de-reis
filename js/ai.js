// ===== Duelo de Reis — IA Minimax + Alfa-Beta + Iterative Deepening =====
// Níveis: 1=800, 2=1000, 3=1200, 4=1400, 5=1600, 6=1800, 7=2100, 8=2400 (Mestre)

const PST = {
  P: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  N: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  B: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  R: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 5,10,10,10,10,10,10,5],
  Q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  K: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
  Ke: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50]
};
const VAL={P:100,N:320,B:330,R:500,Q:900,K:20000};
const OPENING_BOOK = {
  'start': ['e2e4','d2d4','c2c4','g1f3'],
  'e2e4': ['e7e5','c7c5','e7e6','c7c6'],
  'e2e4 e7e5': ['g1f3','f1c4','d2d4'],
  'e2e4 c7c5': ['g1f3','d2d4'],
  'd2d4 d7d5': ['c2c4','g1f3'],
  'd2d4 g8f6': ['c2c4','g1f3'],
};
function pstVal(piece,r,c,isEndgame){
  const idx = piece[0]==='w'? r*8+c : (7-r)*8+c;
  if(piece[1]==='K') return isEndgame? PST.Ke[idx]:PST.K[idx];
  return PST[piece[1]]? PST[piece[1]][idx]:0;
}
function evaluate(state){
  let score=evaluateMaterial(state.board);
  let whitePawns=[], blackPawns=[];
  for(let r=0;r<8;r++) for(let c=0;c<8;c++){
    const p=state.board[r][c]; if(!p) continue;
    const end = evaluateMaterial(state.board)<1500;
    const pv=pstVal(p,r,c,end);
    score+= p[0]==='w'? pv : -pv;
    if(p[1]==='P'){ (p[0]==='w'?whitePawns:blackPawns).push([r,c]); }
  }
  const pawnStruct=(pawns,color)=>{
    let s=0; const byFile={};
    pawns.forEach(([r,c])=>{ byFile[c]=(byFile[c]||0)+1; });
    Object.values(byFile).forEach(n=>{ if(n>1) s-=12*(n-1); });
    pawns.forEach(([r,c])=>{
      const isolated=!pawns.some(([,cc])=>Math.abs(cc-c)===1); if(isolated) s-=10;
      const passed = color==='w' ? !blackPawns.some(([rr,cc])=>Math.abs(cc-c)<=1&&rr<r) : !whitePawns.some(([rr,cc])=>Math.abs(cc-c)<=1&&rr>r);
      if(passed) s+= 15 + (color==='w'?(6-r)*4:(r-1)*4);
    }); return s;
  };
  score+= pawnStruct(whitePawns,'w') - pawnStruct(blackPawns,'b');
  let wB=0,bB=0; for(let r=0;r<8;r++) for(let c=0;c<8;c++){ const p=state.board[r][c]; if(p==='wB')wB++; if(p==='bB')bB++; }
  if(wB>=2) score+=30; if(bB>=2) score-=30;
  const mobW=legalMoves(state,'w').length, mobB=legalMoves(state,'b').length; score+= (mobW-mobB)*2;
  for(const [r,c] of [[3,3],[3,4],[4,3],[4,4]]){ const p=state.board[r][c]; if(p) score+= p[0]==='w'?12:-12; }
  return state.turn==='w'? score : -score;
}
const TT=new Map();
let nodes=0, stopAt=0;
function orderMoves(state,moves){
  return moves.map(m=>{ let s=0; const cap=state.board[m.to[0]][m.to[1]]; if(cap) s=10*VAL[cap[1]]-VAL[state.board[m.from[0]][m.from[1]][1]]; if(m.promotion) s+=900; return {m,s}; }).sort((a,b)=>b.s-a.s).map(x=>x.m);
}
function search(state,depth,alpha,beta,ply){
  if(Date.now()>stopAt) return evaluate(state);
  if(depth===0) return evaluate(state);
  const key=boardKey(state)+'|'+depth;
  if(TT.has(key)) return TT.get(key);
  nodes++;
  const moves=orderMoves(state, legalMoves(state));
  if(moves.length===0){ if(inCheck(state.board,state.turn)) return -99999+ply; return 0; }
  let best=-Infinity;
  for(const m of moves){
    const ns=applyMove(state,m);
    const sc=-search(ns,depth-1,-beta,-alpha,ply+1);
    if(sc>best) best=sc; if(sc>alpha) alpha=sc; if(alpha>=beta) break;
    if(Date.now()>stopAt) break;
  }
  TT.set(key,best); if(TT.size>8000) TT.clear();
  return best;
}
function bestMove(state, level=4, uciHistory=[]){
  nodes=0; TT.clear();
  const moves=legalMoves(state);
  if(!moves.length) return null;
  const histKey=uciHistory.join(' ');
  const book = OPENING_BOOK[histKey] || (uciHistory.length===0? OPENING_BOOK['start']:null);
  if(book && uciHistory.length<6){
    const cand=book.map(u=>{ const f=u.slice(0,2), t=u.slice(2,4); const from=[8-parseInt(f[1]), f.charCodeAt(0)-97]; const to=[8-parseInt(t[1]), t.charCodeAt(0)-97]; return moves.find(m=>m.from[0]===from[0]&&m.from[1]===from[1]&&m.to[0]===to[0]&&m.to[1]===to[1]); }).filter(Boolean);
    if(cand.length && level<7) return cand[Math.floor(Math.random()*cand.length)];
  }
  const depthByLevel={1:1,2:1,3:2,4:2,5:3,6:3,7:4,8:4};
  const timeByLevel={1:250,2:400,3:700,4:1000,5:1500,6:2200,7:3000,8:4000};
  const maxDepth=depthByLevel[level]||2; stopAt=Date.now()+timeByLevel[level];
  let best=moves[0], bestScore=-Infinity;
  const blunderChance={1:0.35,2:0.22,3:0.12,4:0.06,5:0.02,6:0.01,7:0,8:0}[level]||0;
  if(Math.random()<blunderChance && moves.length>2){ return moves[Math.floor(Math.random()*moves.length)]; }
  const ordered=orderMoves(state,moves);
  for(let d=1; d<=maxDepth; d++){
    let alpha=-Infinity; let curBest=ordered[0];
    for(const m of ordered){
      const ns=applyMove(state,m); const sc=-search(ns,d-1,-Infinity,Infinity,1);
      if(sc>alpha){ alpha=sc; curBest=m; }
      if(Date.now()>stopAt) break;
    }
    if(Date.now()<=stopAt){ best=curBest; bestScore=alpha; }
    if(Date.now()>stopAt) break;
  }
  return { move:best, score:bestScore, nodes };
}
function hint(state, level=5, uciHistory=[]){
  const r=bestMove(state,level,uciHistory);
  if(!r) return null; const m=r.move||r;
  const from=rcToSq(...m.from), to=rcToSq(...m.to);
  let reason='Melhor lance por material + posição.';
  if(m.promotion) reason='Promoção! Coroe com a Dama para máximo ataque.';
  else if(state.board[m.to[0]][m.to[1]]) reason='Captura vantajosa: ganhe material mantendo a segurança do Rei.';
  else if(m.castle) reason='Roque: tire o Rei do centro e conecte as Torres.';
  else if(m.from[0]===6||m.from[0]===1) reason='Avance central: controle o centro e abra linhas para as peças.';
  return { uci: from+to+(m.promotion?m.promotion.toLowerCase():''), san: from+'-'+to, reason, score:r.score??0 };
}
