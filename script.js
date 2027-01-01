// コマは0〜15。各ビットが特徴: 1=濃い色 2=高い 4=四角 8=穴あり
const TRAITS = [[1,'明るい色','濃い色'],[2,'低い','高い'],[4,'丸い','四角い'],[8,'穴なし','穴あり']];
const $ = id => document.getElementById(id);
const describe = p => TRAITS.map(([b,no,yes]) => p & b ? yes : no).join('・');
const name = i => 'プレイヤー' + (i + 1);

function svg(p) {
  const [top, left, right] = p & 1 ? ['#9a5b34','#6e3b1f','#512a15'] : ['#fff1cf','#e8cc93','#cfae6f'];
  const y = p & 2 ? 24 : 58; // 上面の位置
  const line = 'stroke="#2b1a0e" stroke-width="2.5" stroke-linejoin="round"';
  const body = p & 4
    ? `<path d="M18 ${y}L50 ${y+16}V106L18 90Z" fill="${left}" ${line}/><path d="M82 ${y}L50 ${y+16}V106L82 90Z" fill="${right}" ${line}/><path d="M50 ${y-16}L82 ${y}L50 ${y+16}L18 ${y}Z" fill="${top}" ${line}/>`
    : `<path d="M18 ${y}V90C18 112 82 112 82 90V${y}Z" fill="${left}" ${line}/><ellipse cx="50" cy="${y}" rx="32" ry="15" fill="${top}" ${line}/>`;
  const hole = p & 8 ? `<ellipse cx="50" cy="${y}" rx="14" ry="7" fill="#1b0f07" stroke="#fff" stroke-width="1.5"/>` : '';
  return `<svg viewBox="0 0 100 110">${body}${hole}</svg>`;
}

// 勝ち判定の対象となる4マスの組
const LINES = [[0,5,10,15],[3,6,9,12]];
for (let i = 0; i < 4; i++) LINES.push([0,1,2,3].map(j => i*4+j), [0,1,2,3].map(j => j*4+i));
const SQUARES = [0,1,2,4,5,6,8,9,10].map(i => [i,i+1,i+4,i+5]);

let state, history;
function reset() {
  state = { board: Array(16).fill(null), hand: null, player: 0, result: null };
  history = [];
  render();
}
const save = () => history.push(structuredClone(state));

function findWin() {
  const groups = $('square').checked ? LINES.concat(SQUARES) : LINES;
  for (const cells of groups) {
    const ps = cells.map(i => state.board[i]);
    if (ps.includes(null)) continue;
    const shared = TRAITS.flatMap(([b,no,yes]) =>
      ps.every(p => p & b) ? [yes] : ps.every(p => !(p & b)) ? [no] : []);
    if (shared.length) return { cells, shared };
  }
  return null;
}

function give(p) {
  save();
  state.hand = p;
  state.player = 1 - state.player;
  render();
}
function place(i) {
  save();
  state.board[i] = state.hand;
  state.hand = null;
  const win = findWin();
  if (win) state.result = win;
  else if (!state.board.includes(null)) state.result = { cells: [] };
  render();
}

function button(cls, p, label, enabled, onClick) {
  const b = document.createElement('button');
  b.className = cls;
  b.innerHTML = p === null ? '' : svg(p);
  b.title = b.ariaLabel = label;
  b.disabled = !enabled;
  b.onclick = onClick;
  return b;
}

function render() {
  const { board, hand, player, result } = state;
  const placing = hand !== null;
  $('board').replaceChildren(...board.map((p, i) => {
    const open = placing && p === null;
    const win = result && result.cells.includes(i);
    return button(`cell ${open ? 'open' : ''} ${win ? 'win' : ''}`, p,
      p === null ? `${Math.floor(i/4)+1}行${i%4+1}列 空き` : describe(p), open, () => place(i));
  }));
  $('pool').replaceChildren(...Array.from({ length: 16 }, (_, p) => {
    const used = board.includes(p) || hand === p;
    const can = !used && !placing && !result;
    return button(used ? 'used' : can ? 'pick' : '', p, describe(p), can, () => give(p));
  }));
  $('hand').innerHTML = placing ? svg(hand) : '';
  $('hand').title = placing ? describe(hand) : '';
  $('status').className = 'p' + player;
  $('status').textContent = result
    ? (result.shared ? `クアルト! ${name(player)}の勝ち(共通点: ${result.shared.join('、')})` : '引き分けです')
    : placing ? `${name(player)}:このコマを盤に置いてください(${describe(hand)})`
    : `${name(player)}:相手に渡すコマを選んでください`;
  $('undo').disabled = !history.length;
}

$('undo').onclick = () => { state = history.pop(); render(); };
$('reset').onclick = () => { if (!history.length || state.result) return reset(); ask(); };
$('square').onchange = reset;

// 誤操作防止: 対局中の「最初から」は2回押しで実行
let armed;
function ask() {
  const b = $('reset');
  if (armed) { clearTimeout(armed); armed = null; b.textContent = '最初から'; return reset(); }
  b.textContent = 'もう一度押すとリセット';
  armed = setTimeout(() => { armed = null; b.textContent = '最初から'; }, 3000);
}
reset();
