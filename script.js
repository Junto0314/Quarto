import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  onValue,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// ★ここにFirebaseコンソールでコピーした firebaseConfig を貼り付けてください
const firebaseConfig = {
  apiKey: "AIzaSyCZ31GZzTF0vdYy6LlGRRVsLjn44HsDqBo",
  authDomain: "quarto-28cef.firebaseapp.com",
  databaseURL:
    "https://quarto-28cef-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "quarto-28cef",
  storageBucket: "quarto-28cef.firebasestorage.app",
  messagingSenderId: "656952802609",
  appId: "1:656952802609:web:92b0fa6b56c1293f00c410",
  measurementId: "G-FXWCTJVWCX",
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// コマは0〜15。各ビットが特徴: 1=濃い色 2=高い 4=四角 8=穴あり
const TRAITS = [
  [1, "明るい色", "濃い色"],
  [2, "低い", "高い"],
  [4, "丸い", "四角い"],
  [8, "穴なし", "穴あり"],
];
const $ = (id) => document.getElementById(id);
const describe = (p) =>
  TRAITS.map(([b, no, yes]) => (p & b ? yes : no)).join("・");
const name = (i) => "プレイヤー" + (i + 1);

// URLから部屋IDと自分の役割を決定（リロード復帰にも対応）
const params = new URLSearchParams(location.search);
let roomId = params.get("room");
let myPlayer = 1;

if (!roomId) {
  roomId = Math.random().toString(36).slice(2, 8);
  myPlayer = 0;
  sessionStorage.setItem(`quarto-role-${roomId}`, "0");
  history.replaceState(null, "", `?room=${roomId}`);
} else {
  const saved = sessionStorage.getItem(`quarto-role-${roomId}`);
  myPlayer = saved !== null ? Number(saved) : 1;
}

const roomRef = ref(db, `rooms/${roomId}`);
$("role-info").textContent = `部屋ID: ${roomId} / あなたは ${name(myPlayer)}`;
$("copy-url").onclick = async () => {
  const b = $("copy-url");
  try {
    await navigator.clipboard.writeText(location.href);
    b.textContent = "コピーしました！";
    setTimeout(() => (b.textContent = "招待URLをコピー"), 2000);
  } catch {
    prompt("このURLをコピーして友達に送ってください", location.href);
  }
};

// QRコードの表示切り替え
$("toggle-qr").onclick = () => {
  const box = $("qr-box");
  box.hidden = !box.hidden;
  if (!box.hidden) {
    $("qr-img").src =
      `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(location.href)}`;
  }
};

function svg(p) {
  const [top, left, right] =
    p & 1
      ? ["#9a5b34", "#6e3b1f", "#512a15"]
      : ["#fff1cf", "#e8cc93", "#cfae6f"];
  const y = p & 2 ? 24 : 58;
  const line = 'stroke="#2b1a0e" stroke-width="2.5" stroke-linejoin="round"';
  const body =
    p & 4
      ? `<path d="M18 ${y}L50 ${y + 16}V106L18 90Z" fill="${left}" ${line}/><path d="M82 ${y}L50 ${y + 16}V106L82 90Z" fill="${right}" ${line}/><path d="M50 ${y - 16}L82 ${y}L50 ${y + 16}L18 ${y}Z" fill="${top}" ${line}/>`
      : `<path d="M18 ${y}V90C18 112 82 112 82 90V${y}Z" fill="${left}" ${line}/><ellipse cx="50" cy="${y}" rx="32" ry="15" fill="${top}" ${line}/>`;
  const hole =
    p & 8
      ? `<ellipse cx="50" cy="${y}" rx="14" ry="7" fill="#1b0f07" stroke="#fff" stroke-width="1.5"/>`
      : "";
  return `<svg viewBox="0 0 100 110">${body}${hole}</svg>`;
}

const LINES = [
  [0, 5, 10, 15],
  [3, 6, 9, 12],
];
for (let i = 0; i < 4; i++)
  LINES.push(
    [0, 1, 2, 3].map((j) => i * 4 + j),
    [0, 1, 2, 3].map((j) => j * 4 + i),
  );
const SQUARES = [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => [
  i,
  i + 1,
  i + 4,
  i + 5,
]);

// 空きマス・手札なし・直前の手なしは -1 で管理
const initialState = (sq = false, firstPlayer = 0) => ({
  board: Array(16).fill(-1),
  hand: -1,
  player: firstPlayer,
  result: null,
  square: sq,
  lastMove: -1,
  history: [],
});

let state = initialState();

function findWin(board, useSquare) {
  const groups = useSquare ? LINES.concat(SQUARES) : LINES;
  for (const cells of groups) {
    const ps = cells.map((i) => board[i]);
    if (ps.includes(-1)) continue;
    const shared = TRAITS.flatMap(([b, no, yes]) =>
      ps.every((p) => p & b) ? [yes] : ps.every((p) => !(p & b)) ? [no] : [],
    );
    if (shared.length) return { cells, shared };
  }
  return null;
}

function pushState(next) {
  set(roomRef, next);
}

function saveToHistory(s) {
  const copy = {
    board: [...s.board],
    hand: s.hand,
    player: s.player,
    result: s.result || null,
    square: !!s.square,
    lastMove: s.lastMove !== undefined ? s.lastMove : -1,
  };
  return [...(s.history || []), copy];
}

function reset() {
  const currentFirst = state.history?.length
    ? state.history[0].player
    : state.player;
  pushState(initialState($("square").checked, currentFirst));
}

function give(p) {
  const next = structuredClone(state);
  next.history = saveToHistory(state);
  next.hand = p;
  next.player = 1 - next.player;
  pushState(next);
}

function place(i) {
  const next = structuredClone(state);
  next.history = saveToHistory(state);
  next.board[i] = next.hand;
  next.hand = -1;
  next.lastMove = i; // 最後に置かれたマスの番号を記録
  const win = findWin(next.board, next.square);
  if (win) next.result = win;
  else if (!next.board.includes(-1)) next.result = { cells: [] };
  pushState(next);
}

function button(cls, p, label, enabled, onClick) {
  const b = document.createElement("button");
  b.className = cls;
  b.innerHTML = p === -1 ? "" : svg(p);
  b.title = b.ariaLabel = label;
  b.disabled = !enabled;
  b.onclick = onClick;
  return b;
}

function render() {
  const {
    board,
    hand,
    player,
    result,
    square,
    lastMove = -1,
    history = [],
  } = state;
  const placing = hand !== -1;
  const myTurn = player === myPlayer;
  $("square").checked = !!square;

  $("board").replaceChildren(
    ...board.map((p, i) => {
      const open = myTurn && placing && p === -1 && !result;
      const win = result && result.cells && result.cells.includes(i);
      const last = i === lastMove && !win;
      return button(
        `cell ${open ? "open" : ""} ${win ? "win" : ""} ${last ? "last" : ""}`,
        p,
        p === -1
          ? `${Math.floor(i / 4) + 1}行${(i % 4) + 1}列 空き`
          : describe(p),
        open,
        () => place(i),
      );
    }),
  );
  $("pool").replaceChildren(
    ...Array.from({ length: 16 }, (_, p) => {
      const used = board.includes(p) || hand === p;
      const can = myTurn && !used && !placing && !result;
      return button(
        used ? "used" : can ? "pick" : "",
        p,
        describe(p),
        can,
        () => give(p),
      );
    }),
  );
  $("hand").innerHTML = placing ? svg(hand) : "";
  $("hand").title = placing ? describe(hand) : "";
  $("status").className = "p" + player;
  $("status").textContent = result
    ? result.shared
      ? `クアルト! ${name(player)}の勝ち(共通点: ${result.shared.join("、")})`
      : "引き分けです"
    : placing
      ? myTurn
        ? `あなたの番です:このコマを盤に置いてください(${describe(hand)})`
        : `${name(player)}がコマを置いています...`
      : myTurn
        ? `あなたの番です:相手に渡すコマを選んでください`
        : `${name(player)}がコマを選んでいます...`;
  $("undo").disabled = !history.length;
}

$("undo").onclick = () => {
  const hist = state.history || [];
  if (!hist.length) return;
  const prev = hist[hist.length - 1];
  pushState({ ...prev, history: hist.slice(0, -1) });
};
$("reset").onclick = () => {
  if (!(state.history || []).length || state.result) return reset();
  ask();
};
// 先攻を交代して最初からやり直す
$("swap-first").onclick = () => {
  const nextFirst =
    1 - (state.history?.length ? state.history[0].player : state.player);
  pushState(initialState($("square").checked, nextFirst));
};
$("square").onchange = reset;

let armed;
function ask() {
  const b = $("reset");
  if (armed) {
    clearTimeout(armed);
    armed = null;
    b.textContent = "最初から";
    return reset();
  }
  b.textContent = "もう一度押すとリセット";
  armed = setTimeout(() => {
    armed = null;
    b.textContent = "最初から";
  }, 3000);
}

// Firebaseのデータ変更をリアルタイム監視
onValue(roomRef, (snapshot) => {
  const data = snapshot.val();
  if (data) {
    state = {
      board: data.board || Array(16).fill(-1),
      hand: data.hand !== undefined ? data.hand : -1,
      player: data.player || 0,
      result: data.result || null,
      square: !!data.square,
      lastMove: data.lastMove !== undefined ? data.lastMove : -1,
      history: data.history || [],
    };
    render();
  } else if (myPlayer === 0) {
    reset();
  }
});
