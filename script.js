/* script.js - Caro 20x20
 * Features:
 * - 20x20 board
 * - Player color selection
 * - Dark/light theme
 * - Background music + sounds
 * - Simple AI: immediate win -> block -> vicinity random
 * - Save history to localStorage
 * - Win detection (5 in a row) with highlight
 */

const SIZE = 20;
const WIN_LEN = 5;

const boardEl = document.getElementById('board');
const turnText = document.getElementById('turnText');
const modeSelect = document.getElementById('modeSelect');
const playerPiece = document.getElementById('playerPiece');
const playerColor = document.getElementById('playerColor');
const themeToggle = document.getElementById('themeToggle');
const musicToggle = document.getElementById('musicToggle');
const restartBtn = document.getElementById('restartBtn');
const resultModal = document.getElementById('resultModal');
const resultTitle = document.getElementById('resultTitle');
const resultMsg = document.getElementById('resultMsg');
const playAgain = document.getElementById('playAgain');
const closeModal = document.getElementById('closeModal');
const volRange = document.getElementById('vol');
const historyList = document.getElementById('historyList');
const clearHistory = document.getElementById('clearHistory');
const showCoords = document.getElementById('showCoords');

const bgm = document.getElementById('bgm');
const clickSound = document.getElementById('clickSound');
const winSound = document.getElementById('winSound');
const loseSound = document.getElementById('loseSound');

let board = []; // 2D array
let turn = 'X';
let gameOver = false;
let history = loadHistory();
let musicOn = false;

function init(){
  // board grid styling
  boardEl.style.gridTemplateColumns = `repeat(${SIZE}, auto)`;
  boardEl.innerHTML = '';
  board = Array.from({length: SIZE}, ()=> Array(SIZE).fill(''));

  for(let r=0;r<SIZE;r++){
    for(let c=0;c<SIZE;c++){
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.r = r; cell.dataset.c = c;
      cell.addEventListener('click', onCellClick);
      if(showCoords.checked){
        const coord = document.createElement('span'); coord.className='coord';
        coord.textContent = `${r+1},${c+1}`;
        cell.appendChild(coord);
      }
      boardEl.appendChild(cell);
    }
  }
  gameOver = false;
  turn = 'X';
  updateTurnText();
  renderColors();
}

function onCellClick(e){
  if(gameOver) return;
  const el = e.currentTarget;
  const r = +el.dataset.r, c = +el.dataset.c;
  if(board[r][c]) return;
  playClick();
  makeMove(r,c,turn);
  if(modeSelect.value === 'pve' && !gameOver){
    // AI move after slight delay (feel natural)
    setTimeout(()=> aiMove(), 250);
  }
}

function makeMove(r,c,who){
  board[r][c] = who;
  const idx = r*SIZE + c;
  const cell = boardEl.children[idx];
  cell.textContent = who;
if (who === 'O') {
  cell.style.color = '#ff3b30';
}
else if (who === 'X') {
  cell.style.color = playerColor.value;
}

  // check win
  const winCells = checkWinFrom(r,c,who);
  if(winCells){
    gameOver = true;
    highlightWin(winCells);
    onGameEnd(who);
  } else {
    // check draw
    if(board.flat().every(v=>v)) {
      gameOver = true;
      onGameEnd(null);
      return;
    }
    // swap turn
    turn = (turn === 'X') ? 'O' : 'X';
    updateTurnText();
  }
}

function updateTurnText(){
  turnText.textContent = turn;
  // colorize
  if(turn === playerPiece.value){
    turnText.style.color = playerColor.value;
  } else {
    turnText.style.color = invertColor(playerColor.value);
  }
}

function checkWinFrom(r,c,who){
  const dirs = [[0,1],[1,0],[1,1],[1,-1]];
  for(const [dr,dc] of dirs){
    let chain = [[r,c]];
    // forward
    for(let k=1;k<WIN_LEN;k++){
      const nr = r + dr*k, nc = c + dc*k;
      if(nr<0||nc<0||nr>=SIZE||nc>=SIZE) break;
      if(board[nr][nc]===who) chain.push([nr,nc]); else break;
    }
    // backward
    for(let k=1;k<WIN_LEN;k++){
      const nr = r - dr*k, nc = c - dc*k;
      if(nr<0||nc<0||nr>=SIZE||nc>=SIZE) break;
      if(board[nr][nc]===who) chain.unshift([nr,nc]); else break;
    }
    if(chain.length >= WIN_LEN) {
      // return exactly winning 5 contiguous cells (centered)
      // find any contiguous sequence of length WIN_LEN within chain
      for(let i=0;i+WIN_LEN<=chain.length;i++){
        return chain.slice(i,i+WIN_LEN);
      }
    }
  }
  return null;
}

function highlightWin(cells){
  for(const [r,c] of cells){
    const idx = r*SIZE + c;
    boardEl.children[idx].classList.add('win');
  }
  playWin();
}

function onGameEnd(winner){
  let title, msg;
  if(winner === null){
    title = 'Hoà';
    msg = 'Trận hoà rồi!';
    playLose();
    saveHistory({when:Date.now(), mode:modeSelect.value, result:'Draw'});
  } else {
    title = `Người thắng: ${winner}`;
    msg = (winner === playerPiece.value) ? 'Bạn thắng 🎉' : 'Máy thắng 😢';
    if(winner === playerPiece.value) playWin(); else playLose();
    saveHistory({when:Date.now(), mode:modeSelect.value, result: winner === playerPiece.value ? 'Win' : 'Lose'});
  }
  resultTitle.textContent = title;
  resultMsg.textContent = msg;
  resultModal.classList.remove('hidden');
}

function aiMove(){
  if(gameOver) return;
  // AI: 1) try to find immediate win, 2) block player's immediate win, 3) pick cell near last move, 4) random
  const ai = (playerPiece.value === 'X') ? 'O' : 'X';
  const player = playerPiece.value;

  // helper to scan for winning move for who
  const findImmediate = (who) => {
    for(let r=0;r<SIZE;r++){
      for(let c=0;c<SIZE;c++){
        if(board[r][c]) continue;
        board[r][c] = who;
        const win = checkWinFrom(r,c,who);
        board[r][c] = '';
        if(win) return [r,c];
      }
    }
    return null;
  };

  let move = findImmediate(ai) || findImmediate(player);

  if(!move){
    // try to pick empty cell adjacent to existing stones (prefer central)
    const candidates = [];
    for(let r=0;r<SIZE;r++){
      for(let c=0;c<SIZE;c++){
        if(board[r][c]) continue;
        if(hasNeighbor(r,c,2)) candidates.push([r,c]);
      }
    }
    if(candidates.length){
      move = candidates[Math.floor(Math.random()*candidates.length)];
    } else {
      // fallback random
      const empties = [];
      for(let r=0;r<SIZE;r++) for(let c=0;c<SIZE;c++) if(!board[r][c]) empties.push([r,c]);
      move = empties[Math.floor(Math.random()*empties.length)];
    }
  }

  if(move){
    makeMove(move[0], move[1], ai);
  }
}

function hasNeighbor(r,c,dist=1){
  for(let dr=-dist;dr<=dist;dr++){
    for(let dc=-dist;dc<=dist;dc++){
      if(dr===0 && dc===0) continue;
      const nr=r+dr,nc=c+dc;
      if(nr<0||nc<0||nr>=SIZE||nc>=SIZE) continue;
      if(board[nr][nc]) return true;
    }
  }
  return false;
}

/* utilities */
function invertColor(hex){
  // simple invert for second player color
  if(!hex.startsWith('#')) return '#ff4d4f';
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  const avg = (r+g+b)/3;
  return avg>128 ? '#111' : '#fff';
}

function playClick(){ if(clickSound) { clickSound.currentTime=0; clickSound.volume=volRange.value; clickSound.play().catch(()=>{});} }
function playWin(){ if(winSound){ winSound.currentTime=0; winSound.volume=volRange.value; winSound.play().catch(()=>{});} }
function playLose(){ if(loseSound){ loseSound.currentTime=0; loseSound.volume=volRange.value; loseSound.play().catch(()=>{});} }

function renderColors(){
  // set all X cells color and O cells color
  for(let r=0;r<SIZE;r++){
    for(let c=0;c<SIZE;c++){
      const val = board[r][c];
      if(val){
        const idx = r*SIZE + c;
        const el = boardEl.children[idx];
        if (val === 'O') {
            el.style.color = '#ff3b30';  
            } else if (val === 'X') {
            el.style.color = playerColor.value;   
            }

      }
    }
  }
  updateTurnText();
}

/* history storage */
function saveHistory(entry){
  history.unshift(entry);
  if(history.length>50) history.pop();
  localStorage.setItem('caro_history_v1', JSON.stringify(history));
  renderHistory();
}
function loadHistory(){
  try{
    return JSON.parse(localStorage.getItem('caro_history_v1')) || [];
  }catch(e){ return [];}
}
function renderHistory(){
  historyList.innerHTML = '';
  if(!history.length) historyList.innerHTML = '<li>(chưa có trận)</li>';
  history.forEach(h=>{
    const li = document.createElement('li');
    const t = new Date(h.when);
    li.textContent = `${t.toLocaleString()}: [${h.mode}] → ${h.result}`;
    historyList.appendChild(li);
  });
}

/* UI wiring */
themeToggle.addEventListener('click', ()=>{
  const body = document.body;
  if(body.classList.contains('light')){ body.classList.remove('light'); body.classList.add('dark'); themeToggle.textContent='Light'; }
  else { body.classList.remove('dark'); body.classList.add('light'); themeToggle.textContent='Dark';}
});

musicToggle.addEventListener('click', ()=>{
  if(!musicOn){
    bgm.volume = volRange.value; bgm.play().catch(()=>{});
    musicToggle.textContent='Tắt';
    musicOn = true;
  } else {
    bgm.pause();
    musicToggle.textContent='Bật';
    musicOn = false;
  }
});

volRange.addEventListener('input', ()=>{ bgm.volume = volRange.value; });

restartBtn.addEventListener('click', ()=>{ resultModal.classList.add('hidden'); init(); });

playAgain.addEventListener('click', ()=>{ resultModal.classList.add('hidden'); init(); });

closeModal.addEventListener('click', ()=>{ resultModal.classList.add('hidden'); });

playerPiece.addEventListener('change', ()=>{ renderColors(); });

playerColor.addEventListener('change', ()=>{ renderColors(); });

modeSelect.addEventListener('change', ()=>{ init(); });

clearHistory.addEventListener('click', ()=>{ history = []; localStorage.removeItem('caro_history_v1'); renderHistory(); });

showCoords.addEventListener('change', ()=>init());

/* init at start */
renderHistory();
init();
