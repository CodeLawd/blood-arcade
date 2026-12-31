// Smirk's face and voice. What it says is chosen from facts the Blood search worked out; the
// lines about certain wins and losses are only used when the search proved them.

const moves = n => (n === 1 ? '1 move' : `${n} moves`)

const LINES = {
  youStart: ['Your move. Tap a column.'],
  robotStarts: ['Me first. Watch and learn.', 'I will start. You will regret it.'],
  thinking: ['Hmm.', 'Let me see.', 'Interesting choice.', 'One moment.', 'Oh, that old trick.'],
  sawThreat: ['Whoa! Three of them?', 'Hey! Where did those come from?', 'Nope. Nope. Nope.'],
  blocked: ['Ugh. You saw that.', 'Fine. Block it. See if I care.', 'You were not meant to notice.'],
  missedWin: ['You had four right there. RIGHT THERE.', 'You could have won just now. I will treasure this.'],
  gift: ['Oh, you should not have.', 'Is it my birthday?'],
  myThreat: ['Look closely. Closer.', 'Three down. One to go.', 'I would block that.'],
  goodMove: ['That was a good move. I hate it.', 'Who taught you that?', 'OK. That one hurt.'],
  badMove: ['Thank you for that.', 'Bold. Wrong, but bold.', 'I was hoping you would do that.'],
  calm: ['Your turn.', 'Go on, then.', 'I have all day.', 'Take your time. It will not help.', 'I like my side of the board.'],
  undo: ['Undo? I saw everything.', 'Pretending that never happened.', 'Time travel. Classy.'],
  full: ['That column is full.', 'No room in there.'],
  provenDraw: ['If we both play perfectly, this is a draw. You go first.', 'I checked every ending. Best you get is a draw.'],
  win: n => [`I win in ${moves(n)}. Nothing you can do.`],
  winNext: ['I win next move. Nothing you can do.'],
  loss: n => [`You can win this in ${moves(n)}. I said nothing.`, `You have a forced win. ${moves(n)}. Please do not see it.`],
  hint: col => [`Fine. Column ${col}. You did not hear it from me.`, `Column ${col}. This is embarrassing for both of us.`],
  hintWin: col => [`Column ${col} wins. I hate this job.`],
  hintLost: col => [`Nothing saves you. Column ${col} hurts least.`],
  youWon: n => [`You beat me in ${moves(n)}!`],
  robotWon: n => [`I win in ${moves(n)}. Ha ha ha!`, `Four in a row. ${moves(n)}. Too easy.`],
  draw: ['A draw. We both lose.'],
  replay: ['Watch how this one went.'],
  replayYouWon: n => [`They beat me in ${moves(n)}. Can you?`],
  replayRobotWon: n => [`I crushed them in ${moves(n)}. You next?`],
  replayDraw: ['Nobody won that. Your turn?'],
  broken: ['My brain fell out. Tap New game.'],
}

const robot = {
  head: document.getElementById('head'),
  stage: document.getElementById('stage'),
  bubble: document.getElementById('bubble'),
  line: document.getElementById('line'),
  lastSaid: '',

  /** Says one of the lines for `topic`, not the one it said last. */
  say(topic, mood, { value, loud = false } = {}) {
    const entry = LINES[topic]
    const options = typeof entry === 'function' ? entry(value) : entry
    const fresh = options.filter(text => text !== this.lastSaid)
    const pool = fresh.length ? fresh : options
    this.lastSaid = pool[Math.floor(Math.random() * pool.length)]
    this.line.textContent = this.lastSaid
    this.bubble.classList.toggle('loud', loud)
    this.bubble.classList.remove('pop')
    void this.bubble.offsetWidth // Restarts the animation.
    this.bubble.classList.add('pop')
    this.feel(mood)
    sound.speak(mood)
  },

  feel(mood) {
    this.head.dataset.mood = mood
  },

  /** Slides the head above a column. */
  moveTo(col) {
    this.stage.style.setProperty('--at', col)
  },

  /** Steps aside when your disc is right in front of its face. */
  makeRoom(col) {
    const at = Number(this.stage.style.getPropertyValue('--at') || 3)
    if (Math.abs(col - at) >= 1.7) return
    const right = col < 2 || (col < 5 && at > col)
    this.moveTo(right ? col + 1.8 : col - 1.8)
  },

  /** Points the eyes at a column, from wherever the head is now. */
  lookAt(col) {
    const at = Number(this.stage.style.getPropertyValue('--at') || 3)
    const side = Math.max(-9, Math.min(9, (col - at) * 4))
    this.head.style.setProperty('--look-x', `${side}px`)
    this.head.style.setProperty('--look-y', '8px')
  },

  lookAhead() {
    this.head.style.setProperty('--look-x', '0px')
    this.head.style.setProperty('--look-y', '2px')
  },
}

setInterval(() => {
  const eyes = robot.head.querySelector('.eyes')
  eyes.classList.add('blink')
  setTimeout(() => eyes.classList.remove('blink'), 200)
}, 3700)
