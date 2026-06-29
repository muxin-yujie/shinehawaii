// 告别关键词库 — 任一方说出这些词且句中没有问号时，对话自动停止
// 按类别分组便于维护；导出的列表已按长度降序排列（长词优先，避免子串误匹配）

const FAREWELL_GROUPS: { category: string; words: string[] }[] = [
  // ===== 标准告别 =====
  {
    category: '标准',
    words: [
      'goodbye', 'bye-bye', 'bye bye', 'byebye',
      'bye for now', 'bye now',
      'farewell',
    ],
  },

  // ===== 日常口语 =====
  {
    category: '日常口语',
    words: [
      'see you later', 'see you soon', 'see you around',
      'see you tomorrow', 'see you next time',
      'see you then', 'see you there',
      'catch you later', 'catch you around',
      'talk to you later', 'talk soon',
      'see ya later', 'see ya soon', 'see ya around',
      'see ya', 'see you', 'see u',
      'catch ya later', 'catch ya',
      'take care', 'take it easy',
      'have a good one', 'have a nice day',
      'have a good day', 'have a great day',
      'have a good night', 'have a great night',
      'good night', 'goodnight',
      'have a good evening', 'have a great evening',
      'enjoy your day', 'enjoy the rest of your day',
      'so long',
      'keep in touch', 'stay in touch',
      'don\'t be a stranger',
      'it was nice meeting you', 'nice meeting you',
      'it was nice talking to you', 'nice talking to you',
      'good seeing you', 'it was good seeing you',
      'glad we ran into each other',
    ],
  },

  // ===== 离开/退场宣告 =====
  {
    category: '离开宣告',
    words: [
      'i should get going', 'i should go now',
      'i better go', 'i better get going',
      'i\'ve got to go', 'i have to go',
      'i\'ve got to get going', 'i have to get going',
      'i need to go', 'i need to get going',
      'i must be going', 'i must be off',
      'i\'m heading out', 'i\'m heading off',
      'i\'m gonna go', 'i\'m going to go',
      'i\'ll be going', 'i\'ll be on my way',
      'i\'ll get going', 'i\'ll take off',
      'i\'m off', 'i am off',
      'i\'m out', 'i am out',
      'i\'m leaving', 'i am leaving',
      'i should leave', 'i have to leave',
      'gotta go', 'gotta run', 'gotta bounce', 'gotta head out',
      'got to go', 'got to run',
      'time for me to go', 'time to go', 'time to head out',
      'time i was going', 'time i headed out',
      'that\'s my cue', 'that\'s my cue to leave',
      'duty calls',
      'i won\'t keep you', 'i\'ll let you go',
      'i should let you go', 'i\'ll let you get going',
      'i should let you get back to it',
      'i don\'t want to keep you',
      'it\'s getting late',
      'i\'m gonna head out', 'i\'m gonna take off',
      'i\'m gonna get going',
      'i\'m going to head out', 'i\'m going to get going',
    ],
  },

  // ===== 结束语/终结 =====
  {
    category: '结束语',
    words: [
      'that\'s a wrap', 'let\'s call it a day',
      'let\'s wrap this up', 'let\'s end here',
      'it\'s been real', 'it\'s been fun',
      'it\'s been a pleasure',
      'thanks for your time', 'thank you for your time',
      'thanks for having me', 'thank you for having me',
      'thanks for everything',
      'until next time', 'until we meet again',
      'all the best', 'i wish you all the best',
      'i\'ll miss you', 'i\'m going to miss you',
      'happy to help', 'glad to help',
      'hope you find', 'hope you enjoy', 'hope you have',
      'no problem', 'no worries', 'you\'re welcome',
      'safe travels', 'have a safe trip', 'have a safe flight',
      'good luck', 'best of luck',
    ],
  },

  // ===== 俚语/俏皮 =====
  {
    category: '俚语/俏皮',
    words: [
      'peace out', 'peace',
      'later gator', 'later, gator',
      'see ya later alligator',
      'smell ya later',
      'hasta la vista',
      'bye felicia',
      'toodles', 'toodle-oo',
      'ta-ta', 'ta ta',
      'cheerio',
      'laterz', 'l8r',
      'catch you on the flip side',
    ],
  },

  // ===== 外语借词（英语对话中常见） =====
  {
    category: '外语借词',
    words: [
      'ciao',
      'adios',
      'au revoir',
      'sayonara',
      'arrivederci',
      'adieu',
      'auf wiedersehen',
      'hasta luego',
    ],
  },

  // ===== 短告别词（高误判风险，放最后做最低优先级） =====
  {
    category: '短词（低优先级）',
    words: [
      'bye',     // 注意：会匹配 "goodbye" 子串，但排序靠后不影响
      'later',   // 注意：可能误触发，如 "later that day"
    ],
  },
];

// 扁平化并按长度降序排列（长词优先匹配，避免短词误触发长词子串）
export const FAREWELL_LIST_SORTED: string[] = FAREWELL_GROUPS
  .flatMap(g => g.words)
  .sort((a, b) => b.length - a.length);
