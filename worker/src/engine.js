// ===== Duelo de Reis — Motor FIDE 100% (Worker) =====
export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export function emptyBoard(){ return Array.from({length:8},()=>Array(8).fill('')); }
export function cloneBoard(b){ return b.map(r=>[...r]); }
export function inside(r,c){ return r>=0&&r<8&&c>=0&&c<8; }
export function sqToRC(sq){ const c=sq.charCodeAt(0)-97; const r=8-parseInt(sq[1]); return [r,c]; }
export function rcToSq(r,c){ return String.fromCharCode(97+c)+(8-r); }
export function parseFEN(fen){
  const [placement, turn, cast, ep, half, full] = fen.split(' ');
  const board = emptyBoard();
  placement.split('/').forEach((rowStr, r)=>{
    let c=0;
    for(const ch of rowStr){ if(/\d/.test(ch)){ c+=parseInt(ch); } else { board[r][c]=(ch===ch.toUpperCase()?'w':'b')+ch.toUpperCase(); c++; } }
  });
  const castling={K:cast.includes('K'),Q:cast.includes('Q'),k:cast.includes('k'),q:cast.includes('q')};
  return { board, turn, castling, enPassant: ep==='-'?null:sqToRC(ep), halfmove:parseInt(half||'0'), fullmove:parseInt(full||'1'), history:[], positionCounts:{} };
}
export function boardKey(state){
  let s=''; for(let r=0;r<8;r++) for(let c=0;c<8;c++) s+= state.board[r][c]||'.';
  s+= state.turn + JSON.stringify(state.castling) + JSON.stringify(state.enPassant); return s;
}
export function toFEN(state){
  let rows=[]; for(let r=0;r<8;r++){ let row=''; let empty=0;
    for(let c=0;c<8;c++){ const p=state.board[r][c]; if(!p) empty++; else { if(empty){row+=empty;empty=0;} row+= p[0]==='w'?p[1]:p[1].toLowerCase(); } } if(empty) row+=empty; rows.push(row); }
  let cast=''; if(state.castling.K)cast+='K'; if(state.castling.Q)cast+='Q'; if(state.castling.k)cast+='k'; if(state.castling.q)cast+='q'; if(!cast)cast='-';
  return `${rows.join('/')} ${state.turn} ${cast} ${state.enPassant?rcToSq(...state.enPassant):'-'} ${state.halfmove} ${state.fullmove}`;
}
export function initialState(){ const s=parseFEN(START_FEN); const k=boardKey(s); s.history=[k]; s.positionCounts={[k]:1}; return s; }
export function findKing(board,color){ for(let r=0;r<8;r++) for(let c=0;c<8;c++) if(board[r][c]===color+'K') return [r,c]; return null; }
export function isAttacked(board,r,c,byColor){
  const dir = byColor==='w'?1:-1;
  for(const dc of [-1,1]){ const rr=r+dir, cc=c+dc; if(inside(rr,cc)&&board[rr][cc]===byColor+'P') return true; }
  for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){ const rr=r+dr,cc=c+dc; if(inside(rr,cc)&&board[rr][cc]===byColor+'N') return true; }
  const dirsDiag=[[-1,-1],[-1,1],[1,-1],[1,1]], dirsLine=[[-1,0],[1,0],[0,-1],[0,1]];
  for(const [dr,dc] of dirsDiag){ let rr=r+dr,cc=c+dc; while(inside(rr,cc)){ const p=board[rr][cc]; if(p){ if(p[0]===byColor&&(p[1]==='B'||p[1]==='Q')) return true; break; } rr+=dr; cc+=dc; } }
  for(const [dr,dc] of dirsLine){ let rr=r+dr,cc=c+dc; while(inside(rr,cc)){ const p=board[rr][cc]; if(p){ if(p[0]===byColor&&(p[1]==='R'||p[1]==='Q')) return true; break; } rr+=dr; cc+=dc; } }
  for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++){ if(!dr&&!dc)continue; const rr=r+dr,cc=c+dc; if(inside(rr,cc)&&board[rr][cc]===byColor+'K') return true; }
  return false;
}
export function inCheck(board,color){ const k=findKing(board,color); if(!k) return false; return isAttacked(board,k[0],k[1], color==='w'?'b':'w'); }
function pseudoMoves(state,color){
  const {board, castling, enPassant}=state; const moves=[]; const opp=color==='w'?'b':'w';
  const push=(from,to,extra={})=>moves.push({from,to,...extra});
  for(let r=0;r<8;r++) for(let c=0;c<8;c++){
    const p=board[r][c]; if(!p||p[0]!==color) continue; const t=p[1]; const from=[r,c];
    if(t==='P'){
      const dir=color==='w'?-1:1; const startRow=color==='w'?6:1; const promoRow=color==='w'?0:7;
      const one=[r+dir,c];
      if(inside(...one)&&!board[one[0]][one[1]]){
        if(one[0]===promoRow){ for(const pr of ['Q','R','B','N']) push(from,one,{promotion:pr}); }
        else { push(from,one); const two=[r+2*dir,c]; if(r===startRow&&!board[two[0]][two[1]]) push(from,two,{double:true}); }
      }
      for(const dc of [-1,1]){ const to=[r+dir,c+dc]; if(!inside(...to)) continue; const target=board[to[0]][to[1]];
        if(target&&target[0]===opp){ if(to[0]===promoRow){ for(const pr of ['Q','R','B','N']) push(from,to,{promotion:pr}); } else push(from,to); }
        if(enPassant&&enPassant[0]===to[0]&&enPassant[1]===to[1]) push(from,to,{enPassant:true});
      }
    }
    if(t==='N'||t==='K'){
      const deltas=t==='N'?[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]:[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
      for(const [dr,dc] of deltas){ const to=[r+dr,c+dc]; if(!inside(...to)) continue; const tg=board[to[0]][to[1]]; if(!tg||tg[0]===opp) push(from,to); }
      if(t==='K'){
        const row=color==='w'?7:0;
        if(r===row&&c===4&&!inCheck(board,color)){
          const canK=color==='w'?castling.K:castling.k, canQ=color==='w'?castling.Q:castling.q;
          if(canK&&!board[row][5]&&!board[row][6]&&board[row][7]===(color+'R')&&!isAttacked(board,row,5,opp)&&!isAttacked(board,row,6,opp)) push(from,[row,6],{castle:'K'});
          if(canQ&&!board[row][3]&&!board[row][2]&&!board[row][1]&&board[row][0]===(color+'R')&&!isAttacked(board,row,3,opp)&&!isAttacked(board,row,2,opp)) push(from,[row,2],{castle:'Q'});
        }
      }
    }
    if(t==='B'||t==='R'||t==='Q'){
      const dirs=[]; if(t!=='R') dirs.push(...[[-1,-1],[-1,1],[1,-1],[1,1]]); if(t!=='B') dirs.push(...[[-1,0],[1,0],[0,-1],[0,1]]);
      for(const [dr,dc] of dirs){ let rr=r+dr,cc=c+dc; while(inside(rr,cc)){ const tg=board[rr][cc]; if(!tg) push(from,[rr,cc]); else { if(tg[0]===opp) push(from,[rr,cc]); break; } rr+=dr; cc+=dc; } }
    }
  }
  return moves;
}
export function legalMoves(state,color=state.turn){
  return pseudoMoves(state,color).filter(m=>{ const ns=applyMove(state,m,{test:true}); return !inCheck(ns.board,color); });
}
export function applyMove(state,move,opts={}){
  const ns={ board: cloneBoard(state.board), turn: state.turn, castling:{...state.castling}, enPassant:null, halfmove: state.halfmove, fullmove: state.fullmove, history:[...(state.history||[])], positionCounts:{...(state.positionCounts||{})} };
  const [fr,fc]=move.from, [tr,tc]=move.to; const piece=ns.board[fr][fc]; const color=piece[0];
  const isCapture=!!ns.board[tr][tc]||!!move.enPassant;
  if(move.enPassant) ns.board[fr][tc]='';
  if(move.castle){ const row=fr; if(move.castle==='K'){ ns.board[row][5]=ns.board[row][7]; ns.board[row][7]=''; } else { ns.board[row][3]=ns.board[row][0]; ns.board[row][0]=''; } }
  ns.board[tr][tc]= move.promotion? color+move.promotion : piece; ns.board[fr][fc]='';
  if(piece[1]==='K'){ if(color==='w'){ns.castling.K=false;ns.castling.Q=false;} else {ns.castling.k=false;ns.castling.q=false;} }
  if(piece[1]==='R'){ if(fr===7&&fc===0) ns.castling.Q=false; if(fr===7&&fc===7) ns.castling.K=false; if(fr===0&&fc===0) ns.castling.q=false; if(fr===0&&fc===7) ns.castling.k=false; }
  if(tr===7&&tc===0) ns.castling.Q=false; if(tr===7&&tc===7) ns.castling.K=false; if(tr===0&&tc===0) ns.castling.q=false; if(tr===0&&tc===7) ns.castling.k=false;
  if(move.double) ns.enPassant=[fr+(color==='w'?-1:1), fc];
  if(piece[1]==='P'||isCapture) ns.halfmove=0; else ns.halfmove++;
  if(state.turn==='b') ns.fullmove++;
  ns.turn= state.turn==='w'?'b':'w';
  if(!opts.test){ const k=boardKey(ns); ns.history.push(k); ns.positionCounts[k]=(ns.positionCounts[k]||0)+1; }
  return ns;
}
export function moveToSAN(state,move){
  const piece=state.board[move.from[0]][move.from[1]]; const isCapture=!!state.board[move.to[0]][move.to[1]]||!!move.enPassant;
  const ns=applyMove(state,move,{test:true}); const oppInCheck=inCheck(ns.board, ns.turn); const oppMoves=legalMoves(ns,ns.turn); const isMate=oppInCheck&&oppMoves.length===0;
  if(move.castle) return (move.castle==='K'?'O-O':'O-O-O')+(isMate?'#':oppInCheck?'+':'');
  let san=''; if(piece[1]==='P'){ if(isCapture) san+=rcToSq(...move.from)[0]+'x'; san+=rcToSq(...move.to); if(move.promotion) san+='='+move.promotion; }
  else { san+=piece[1]; const others=legalMoves(state,state.turn).filter(m=>{ const p=state.board[m.from[0]][m.from[1]]; return p===piece&&m.to[0]===move.to[0]&&m.to[1]===move.to[1]&&!(m.from[0]===move.from[0]&&m.from[1]===move.from[1]); });
    if(others.length){ const sameFile=others.some(m=>m.from[1]===move.from[1]); const sameRank=others.some(m=>m.from[0]===move.from[0]); if(!sameFile) san+=rcToSq(...move.from)[0]; else if(!sameRank) san+=rcToSq(...move.from)[1]; else san+=rcToSq(...move.from); }
    if(isCapture) san+='x'; san+=rcToSq(...move.to); }
  if(isMate) san+='#'; else if(oppInCheck) san+='+'; return san;
}
export function uciToMove(state,uci){
  const from=sqToRC(uci.slice(0,2)); const to=sqToRC(uci.slice(2,4)); const promo=uci[4]?.toUpperCase();
  const legals=legalMoves(state); let m=legals.find(x=>x.from[0]===from[0]&&x.from[1]===from[1]&&x.to[0]===to[0]&&x.to[1]===to[1]&&(!promo||x.promotion===promo));
  if(!m&&uci.length===4){ if(uci==='e1h1'||uci==='e8h8') m=legals.find(x=>x.castle==='K'); if(uci==='e1a1'||uci==='e8a8') m=legals.find(x=>x.castle==='Q'); }
  return m||null;
}
export function insufficientMaterial(board){
  const pieces=[]; for(let r=0;r<8;r++) for(let c=0;c<8;c++) if(board[r][c]&&board[r][c][1]!=='K') pieces.push(board[r][c]);
  if(pieces.length===0) return true; if(pieces.length===1&&(pieces[0][1]==='B'||pieces[0][1]==='N')) return true;
  if(pieces.length===2&&pieces.every(p=>p[1]==='B')) return true; return false;
}
export function gameStatus(state){
  const moves=legalMoves(state,state.turn); const check=inCheck(state.board,state.turn);
  if(moves.length===0){ if(check) return {over:true,result:state.turn==='w'?'0-1':'1-0',reason:'checkmate',winner:state.turn==='w'?'b':'w'}; return {over:true,result:'1/2-1/2',reason:'stalemate',winner:null}; }
  if(state.halfmove>=100) return {over:true,result:'1/2-1/2',reason:'fifty',winner:null};
  const k=boardKey(state); if((state.positionCounts[k]||0)>=3) return {over:true,result:'1/2-1/2',reason:'repetition',winner:null};
  if(insufficientMaterial(state.board)) return {over:true,result:'1/2-1/2',reason:'insufficient',winner:null};
  return {over:false,result:'*',reason:check?'check':'ongoing',winner:null,inCheck:check};
}
export function evaluateMaterial(board){ const vals={P:100,N:320,B:330,R:500,Q:900,K:0}; let s=0; for(let r=0;r<8;r++) for(let c=0;c<8;c++){ const p=board[r][c]; if(!p) continue; s+= p[0]==='w'?vals[p[1]]:-vals[p[1]]; } return s; }
export function toPGN(movesSAN, meta={}){
  const headers=[`[Event "${meta.event||'Duelo de Reis'}"]`,`[Site "Duelo de Reis - Cloudflare"]`,`[Date "${new Date().toISOString().slice(0,10).replace(/-/g,'.')}"]`,`[White "${meta.white||'Brancas'}"]`,`[Black "${meta.black||'Pretas'}"]`,`[Result "${meta.result||'*'}"]`];
  let body=''; movesSAN.forEach((san,i)=>{ if(i%2===0) body+=`${Math.floor(i/2)+1}. `; body+=san+' '; }); body+=meta.result||'*';
  return headers.join('\n')+'\n\n'+body;
}
