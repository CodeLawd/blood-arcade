// Everything the game says.

const NAMES = ['Me', 'Myself', 'I', 'Also me']

// `line` shows during the first loop, `later` once a past self is in the room.
const ROOMS = [
  {
    title: 'Hold the door',
    line: 'Walk onto the red button.',
    later: 'That’s past you, holding the door. Go and grab the duck!',
  },
  {
    title: 'Two doors',
    line: 'Two doors, two buttons. You’ll need more of you.',
    later: 'One of you for each door. Who fetches the duck?',
  },
  {
    title: 'Take the laser',
    line: 'The laser only zaps the first of you. Go on, walk into it.',
    later: 'Walk past behind yourself. It’s safe back there.',
  },
  {
    title: 'Down the chute',
    line: 'Too far to carry. Drop the duck down the chute, then rewind.',
    later: 'Past you is sending the duck down. Go and catch it.',
  },
  {
    title: 'Trust me',
    line: 'It’s shut? Keep walking right anyway. Next time, you’ll open it.',
    later: 'Quick, stand on red and let past you in!',
  },
  {
    title: 'Everybody works',
    line: 'The big one. Every you gets a job.',
    later: 'Laser, button, chute. Who’s missing?',
  },
]

const SAY = {
  heldFirst: 'It’s open! But only while you stand here. Press Rewind.',
  letGo: 'It shut behind you. Stand on the button, then press Rewind.',
  pastMissed: 'Past you wandered off the button. Press Undo and stay on it.',
  carrying: 'You’ve got the duck. Get to the exit!',
  pastCarries: 'Past you has the duck. Bump into them to take it.',
  zapped: 'Toast! Good. Press Rewind and walk behind yourself.',
  zappedLast: 'Toast! And that was the last of you. Press Undo.',
  hintWait: 'Hint: wait here a second.',
  hintRewind: 'Hint: your job is done. Press Rewind.',
  hintStuck: 'These past yous can’t win this one. Press Undo.',
  hintUnknown: 'Even the computer isn’t sure about this one.',
  hintMove: { 1: 'Hint: go up.', 2: 'Hint: go right.', 3: 'Hint: go down.', 4: 'Hint: go left.' },
}

const CHATTER = {
  again: ['Déjà vu.', 'Here I go again.', 'I remember this bit.', 'Same shoes. Same day.'],
  meet: ['After me.', 'Nice hat.', 'Excuse me, me.', 'Do I know you?'],
  bump: ['Ow.', 'It was open last time!', 'Who moved the door?'],
  zapped: ['Worth it.', 'I volunteered?!', 'Medium rare.'],
  robbed: ['Hey! That’s our duck!', 'I had it first!'],
  holding: ['I’ll just… stand here.', 'Take your time.', 'My best work.'],
}

const shareText = (crew) => `I escaped with ${crew} of me. Can you?`
