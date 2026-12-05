// Shared end-of-game flow for the score-based arcade minigames (Bubble Pop, Memory Match).
// Solo: beat the rival's score. VS: higher score wins. Co-op: combined score must reach the goal.
import { Audio } from '../engine/audio.js';

export async function endScoreGame(self, o) {
  const game = self.game, score = self.score;
  const stat = { key: o.key, value: score, label: 'score', text: `${score} pts` };
  if (self.mp) {
    const opp = await game.mpExchange({ score }, 10000);
    const os = opp ? opp.score : 0; self.oppScore = os;
    const nm = game.oppName || 'Friend';
    let win, tie = false, title, sub;
    if (self.mp.mode === 'coop') {
      const total = score + os; win = !!opp && total >= self.goal;
      title = win ? o.coopWin : 'So close!';
      sub = win ? `Team total ${total} (goal ${self.goal})!` : `Team total ${total} of ${self.goal}. ${o.tip}`;
    } else {
      win = !opp || score > os; tie = !!opp && score === os;
      title = tie ? 'A tie!' : win ? o.win : `${nm} wins!`;
      sub = `You ${score} · ${nm} ${os}`;
    }
    Audio.sfx(win || tie ? 'win' : 'lose');
    setTimeout(() => game.finish({ win: win && !tie, tie, title, sub, stat }), 700);
    return;
  }
  const win = score >= self.rivalFinal;
  Audio.sfx(win ? 'win' : 'lose');
  setTimeout(() => game.finish({
    win, title: win ? o.win : 'So close!',
    sub: win ? `${score} points vs ${o.rival}'s ${self.rivalFinal}!` : `You scored ${score}, ${o.rival} got ${self.rivalFinal}. ${o.tip}`,
    stat,
  }), 900);
}

// small shared HUD: score, timer bar, rival / team / friend bar
export function drawHud(self, g, { icon, dur, rivalName }) {
  const w = self.w, T = self.top, x0 = 14;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = '700 22px Fredoka, ui-rounded, sans-serif'; g.fillStyle = '#7a2a63';
  g.fillText(`${icon} ${self.score}`, x0, T + 24);
  const bx0 = x0 + 90, bwid = Math.min(w - bx0 - 70, 240);
  const rr = (x, y, ww, hh, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); };
  g.fillStyle = 'rgba(255,255,255,.8)'; rr(bx0, T + 8, bwid, 14, 7); g.fill();
  g.fillStyle = self.timeLeft < 8 ? '#ff5f7a' : '#7fd4ff'; rr(bx0, T + 8, Math.max(8, bwid * Math.max(0, self.timeLeft) / dur), 14, 7); g.fill();
  let label, theirs, scale;
  if (!self.mp) { theirs = self.rivalScore(); label = `${rivalName} ${theirs}`; scale = Math.max(1, self.rivalFinal); }
  else if (self.mp.mode === 'coop') { theirs = self.score + self.oppScore; label = `🤝 Team ${theirs} / ${self.goal}`; scale = self.goal; }
  else { theirs = self.oppScore; label = `${self.game.oppName || 'Friend'} ${theirs}`; scale = Math.max(30, theirs, self.score); }
  g.fillStyle = '#7a52c9'; g.font = '600 13px Fredoka, sans-serif'; g.fillText(label, bx0, T + 44);
  g.fillStyle = 'rgba(255,255,255,.8)'; rr(bx0, T + 50, bwid, 8, 4); g.fill();
  g.fillStyle = '#c39bff'; rr(bx0, T + 50, Math.max(6, bwid * Math.min(1, theirs / scale)), 8, 4); g.fill();
  g.fillStyle = '#ff5fa2'; rr(bx0, T + 50, Math.max(6, bwid * Math.min(1, self.score / scale)), 3, 2); g.fill();
}
