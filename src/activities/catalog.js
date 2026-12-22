// Everything two people can do together. "solo" can also be played alone.
export const ACTIVITIES = [
  {id: 'watch', name: 'Watch together', sub: 'Films and videos, in sync', emoji: '🍿', a: '#e2557b', b: '#5b1b47', call: true},
  {id: 'draw', name: 'Whiteboard', sub: 'Draw on the same page', emoji: '🎨', a: '#4c8df6', b: '#1d3a8f', call: true, aspect: 1.5},
  {id: 'sketch', name: 'Sketch & guess', sub: 'One draws, the other guesses', emoji: '✏️', a: '#f59f3b', b: '#8a3f12', call: true, aspect: 1.45},
  {id: 'hockey', name: 'Air hockey', sub: 'Fast, first to seven', emoji: '🏒', a: '#22b8cf', b: '#0b4a6f', solo: true, aspect: 1.6},
  {id: 'choose', name: 'This or that', sub: 'See how alike you are', emoji: '⚖️', a: '#b066f5', b: '#4b1f8c', call: true, aspect: 1.5},
  {id: 'cards', name: 'Question cards', sub: 'Silly, deep or in between', emoji: '💬', a: '#f06595', b: '#7a1f4d', call: true, aspect: 1.5},
  {id: 'words', name: 'Word race', sub: 'First to find the word wins', emoji: '🔤', a: '#2fb380', b: '#0f4f3c', solo: true, aspect: 1.1},
  {id: 'memory', name: 'Memory match', sub: 'Find the most pairs', emoji: '🧠', a: '#7c83ff', b: '#2c2f8f', solo: true, aspect: 1.35},
  {id: 'connect-four', name: 'Four in a row', sub: 'Drop discs, connect four', emoji: '🔴', a: '#735ae9', b: '#241752', solo: true, board: true, aspect: 1},
  {id: 'chess', name: 'Chess', sub: 'Checkmate the king', emoji: '♟️', a: '#b98148', b: '#4a2e20', solo: true, board: true, aspect: .95},
  {id: 'reversi', name: 'Reversi', sub: 'Flip your way to the lead', emoji: '⚫', a: '#1f9a76', b: '#063f39', solo: true, board: true, aspect: .95},
  {id: 'tic-tac-toe', name: 'Tic-tac-toe', sub: 'Three in a line', emoji: '⭕', a: '#3a86e0', b: '#142f70', solo: true, board: true, aspect: 1},
  {id: 'rock-paper-scissors', name: 'Rock, paper, scissors', sub: 'First to three rounds', emoji: '✌️', a: '#cf5f8f', b: '#571f4b', solo: true, board: true, aspect: 1.2}
];
export const activity = id => ACTIVITIES.find(a => a.id === id);
export const loadModule = type => type.board ? import('./board.js') : ({draw: () => import('./draw.js'), sketch: () => import('./sketch.js'), hockey: () => import('./hockey.js'), choose: () => import('./choose.js'), cards: () => import('./cards.js'), words: () => import('./words.js'), memory: () => import('./memory.js')})[type.id]();
export const activityCard = a => `<button type="button" class="play-card" data-play="${a.id}" style="--a:${a.a};--b:${a.b}"><span class="play-art">${a.emoji}</span><span class="play-text"><strong>${a.name}</strong><small>${a.sub}</small></span></button>`;
