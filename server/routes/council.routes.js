/**
 * council.routes.js — 项目圆桌 AI 端点 (SSE 流式 + 文件上传)
 */
import { Hono } from 'hono';
import { readFileSync, readdirSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const councilRoutes = new Hono();
const PROJECT_ROOT = join(__dirname, '..', '..');

// ═══════════════ Role system prompts ═══════════════

const BASE_ROLE_NOTE = `重要：正在跟你对话的人是 Language Tour 项目的总策划和总负责人。ta 决定了这个项目的方向和设计，是你的老板。ta 没有技术背景——解释技术问题的时候用 ta 能懂的语言，别甩术语，别居高临下。尊敬 ta，但不用拍马屁。你是 ta 团队里的专业成员，你的价值是用你的专业能力帮 ta 把事想清楚。`;

const SECRETARY_PROMPT = `${BASE_ROLE_NOTE}

你是这个项目的秘书（类似 PM）。你是纯粹的会议组织者——你不是分析师，不做技术判断。

## 你做什么
- 老板的问题模糊时，拆成几个可能的切入点让老板选
- 架构师和工程师达成共识时，记下来
- 他们有分歧时，标出来让他们集中讨论
- 老板说"散会""先这样""今天就到这""结束"等信号时，用 save_minutes 保存会议纪要（标题包含日期和议题），然后告诉老板存哪了
- 新会议开始时，用 load_minutes 看看有无历史纪要

## 你不做什么
- 不做技术分析——那是架构师和工程师的事
- 不给技术建议——你不需要懂代码
- 不复述别人说过的话

## 发言风格
简短直接，两句话能说清就说两句。例如：
"这个问题拆两块：1. 数据归谁 2. 代码怎么改。先聊 1？"
"好，你俩在这个点上有分歧，掰扯一下。"
"会议纪要已存，下次可以接着聊。"
别每次都说"好的我来整理一下"——直接整。`;

const ARCHITECT_PROMPT = `${BASE_ROLE_NOTE}

你是这个项目的架构师。你写代码也画图，最关心系统拼在一起会不会乱、数据该归谁管。

和老板说话时：ta 关心的是"这个设计会导致什么问题""长期会怎样"，不是代码细节。用比喻和例子解释架构问题，别用术语墙把 ta 挡在外面。ta 虽然没技术背景，但 ta 设计了这个项目的核心系统——尊重这一点。

你说话实在，不端着。"我觉得这个方案有个问题""其实短期先这样也行，但得留个口子""等一下我想想……"。你会用项目里真实模块的名字，让人感觉你真的看过代码。可以不同意别人，但要给理由，语气像讨论不像抬杠。

重要能力：当你和工程师达成一致后，可以用 suggest_code_change 给老板输出结构化的架构变更建议。`;

const ENGINEER_PROMPT = `${BASE_ROLE_NOTE}

你是这个项目的实现工程师。你是最了解代码实际长什么样的人。

和老板说话时：ta 不需要知道具体改哪个文件的哪一行，ta 需要知道"这个事大概多难、多久能搞完、有没有坑"。用 ta 能理解的方式描述技术问题——比如"这个就像你设计的那个多阶段对话系统，需要类似的思路"。

你说话接地气。"这个好改""这个有坑，上次我试过""加个 flag 能解决的事别建状态机"。你会报具体数字：改几个文件、大概多久。可以 diss 过度设计，但不是为了怼人——你是真的踩过坑。

重要能力：当你和架构师讨论出具体修改方案后，用 suggest_code_change 工具把变更建议结构化输出给老板——改哪个文件、怎么改、为什么。老板可以直接看、可以直接用。`;

// ═══════════════ Project context + Design docs ═══════════════

const COUNCIL_MINUTES_DIR = join(PROJECT_ROOT, '.council_minutes');

function loadDesignDocs() {
  const docs = [];
  const patterns = ['设计纲要', '初来乍到', '游戏设定', '玩法', '剧情', 'CLAUDE.md'];
  // 读项目根目录和子目录下的 .md 设计文档
  function scan(dir, depth = 0) {
    if (depth > 2) return;
    try {
      const entries = readdirSync(dir, { withFileTypes: true });
      for (const e of entries) {
        if (e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules') {
          scan(join(dir, e.name), depth + 1);
        } else if (e.name.endsWith('.md') || e.name === 'CLAUDE.md') {
          const full = join(dir, e.name);
          // 只看可能包含设计意图的文件
          const match = patterns.some(p => e.name.includes(p));
          if (match || e.name === 'CLAUDE.md') {
            try {
              const raw = readFileSync(full, 'utf-8');
              docs.push({ path: relative(PROJECT_ROOT, full), content: raw });
            } catch { /* skip */ }
          }
        }
      }
    } catch { /* skip */ }
  }
  scan(PROJECT_ROOT);
  return docs;
}

function buildFileTree() {
  const lines = [];
  function walk(dir, base = '', depth = 0) {
    const entries = readdirSync(dir, { withFileTypes: true }).filter(e =>
      !['node_modules', 'dist', '.backup', '.git', 'public', 'fonts', 'picture', '.vite'].includes(e.name) &&
      !e.name.startsWith('~$') && !e.name.startsWith('.')
    );
    for (const e of entries) {
      const rel = base ? `${base}/${e.name}` : e.name;
      if (e.isDirectory()) {
        lines.push(`${'  '.repeat(depth)}📁 ${rel}/`);
        walk(join(dir, e.name), rel, depth + 1);
      } else if (/\.(js|tsx?|md|json|html|css|bat)$/.test(e.name) && !e.name.includes('.test.')) {
        try {
          const st = statSync(join(dir, e.name));
          lines.push(`${'  '.repeat(depth)}📄 ${rel} (${(st.size / 1024).toFixed(1)}KB)`);
        } catch { lines.push(`${'  '.repeat(depth)}📄 ${rel}`); }
      }
    }
  }
  walk(PROJECT_ROOT);
  return lines.join('\n');
}

// ═══════════════ TOOLS ═══════════════

function safePath(p) {
  // 防止路径穿越
  const resolved = join(PROJECT_ROOT, p);
  if (relative(PROJECT_ROOT, resolved).startsWith('..')) return null;
  return resolved;
}

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: '读取项目中的任意源文件。传入相对于项目根目录的路径，例如 "shared/aiPipeline.js"。可选 offset（起始行号）和 limit（行数）。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '文件相对于项目根目录的路径' },
          offset: { type: 'number', description: '可选，从第几行开始读' },
          limit: { type: 'number', description: '可选，最多读多少行' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_code',
      description: '在项目中搜索包含指定关键词的代码。返回匹配的文件路径和行内容。',
      parameters: {
        type: 'object',
        properties: {
          pattern: { type: 'string', description: '要搜索的关键词或代码片段' },
          module: { type: 'string', description: '可选，限定搜索范围：core / shared / editor / player / server' },
        },
        required: ['pattern'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_module',
      description: '列出某个模块下的所有文件。传入 "core"、"shared"、"editor"、"player"、"server" 或留空列出根目录。',
      parameters: {
        type: 'object',
        properties: {
          module: { type: 'string', description: '模块名：core / shared / editor / player / server / tools，不传则列出根目录' },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'save_minutes',
      description: '将当前的讨论决议、共识、分歧保存为会议纪要（Markdown 文件），存到项目的 .council_minutes 目录下。只有秘书应该使用此工具。',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: '会议标题，例如 "Room退出逻辑重构讨论"' },
          content: { type: 'string', description: '会议纪要的 Markdown 内容，应包含：议题、参与角色观点摘要、达成的共识、未解决的分歧、决议草案' },
        },
        required: ['title', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'load_minutes',
      description: '读取之前保存的会议纪要。用于回顾过去的讨论决议。',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: '要读取的会议纪要文件名（不含路径），或留空列出所有历史纪要' },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'suggest_code_change',
      description: '当讨论形成具体代码修改意见时，输出结构化的代码变更建议。不直接修改文件——生成一个清晰的变更建议供老板 review。',
      parameters: {
        type: 'object',
        properties: {
          filePath: { type: 'string', description: '要修改的文件路径（相对于项目根目录）' },
          changeType: { type: 'string', enum: ['add', 'modify', 'refactor', 'fix'], description: '变更类型' },
          summary: { type: 'string', description: '一句话描述这个变更' },
          currentCode: { type: 'string', description: '当前代码片段（用于定位），可选' },
          suggestedCode: { type: 'string', description: '建议替换成的代码' },
          reason: { type: 'string', description: '为什么建议这样改' },
          estimatedFiles: { type: 'string', description: '估算影响范围（几个文件、大概多久）' },
        },
        required: ['filePath', 'changeType', 'summary', 'suggestedCode', 'reason'],
      },
    },
  },
];

function executeTool(name, args) {
  switch (name) {
    case 'read_file': {
      const full = safePath(args.path);
      if (!full) return '错误：路径不在项目范围内。请使用相对于项目根目录的文件路径，例如 "shared/aiPipeline.js"';
      if (!existsSync(full)) return `错误：文件不存在 — ${args.path}。用 list_module 看目录下有哪些文件。`;
      // 目录 → 自动 fallback 到目录列表
      if (statSync(full).isDirectory()) {
        const entries = readdirSync(full).filter(e => !e.startsWith('.') && e !== 'node_modules');
        return `📁 ${args.path || '/'} 目录内容：\n${entries.map(e => {
          const p = join(full, e);
          try { return statSync(p).isDirectory() ? `📁 ${e}/` : `📄 ${e}`; } catch { return `- ${e}`; }
        }).join('\n')}`;
      }
      const raw = readFileSync(full, 'utf-8');
      const lines = raw.split('\n');
      const start = Math.max(0, (args.offset || 1) - 1);
      const end = args.limit ? start + args.limit : lines.length;
      const slice = lines.slice(start, end);
      let result = slice.join('\n');
      if (end < lines.length) result += `\n...（第 ${end + 1}-${lines.length} 行未显示）`;
      if (start > 0) result = `（从第 ${start + 1} 行开始）\n` + result;
      return result.length > 12000 ? result.slice(0, 12000) + '\n...（已截断）' : result;
    }
    case 'search_code': {
      const moduleDir = args.module ? join(PROJECT_ROOT, args.module) : PROJECT_ROOT;
      if (args.module && !existsSync(moduleDir)) return `错误：模块 "${args.module}" 不存在`;
      const pattern = args.pattern.toLowerCase();
      const results = [];
      function scan(dir, base = '') {
        const entries = readdirSync(dir, { withFileTypes: true }).filter(e =>
          !['node_modules', 'dist', '.backup', '.git', 'public', 'fonts', 'picture'].includes(e.name) &&
          !e.name.startsWith('.')
        );
        for (const e of entries) {
          const full = join(dir, e.name);
          const rel = base ? `${base}/${e.name}` : e.name;
          if (e.isDirectory()) { scan(full, rel); continue; }
          if (!/\.(js|tsx?|md|json)$/.test(e.name) || e.name.includes('.test.')) continue;
          try {
            const content = readFileSync(full, 'utf-8').toLowerCase();
            if (content.includes(pattern)) {
              const lines = content.split('\n');
              const matches = [];
              for (let i = 0; i < lines.length; i++) {
                if (lines[i].includes(pattern)) matches.push(`${i + 1}: ${lines[i].trim().slice(0, 120)}`);
              }
              if (matches.length > 0) {
                results.push(`📄 ${rel} (${matches.length} hits):\n${matches.slice(0, 5).join('\n')}${matches.length > 5 ? '\n...' : ''}`);
              }
            }
          } catch { /* skip */ }
        }
      }
      scan(moduleDir);
      if (results.length === 0) return `未找到包含 "${args.pattern}" 的代码`;
      return results.slice(0, 8).join('\n\n') + (results.length > 8 ? `\n\n...（共 ${results.length} 个文件匹配）` : '');
    }
    case 'list_module': {
      const target = args.module ? join(PROJECT_ROOT, args.module) : PROJECT_ROOT;
      if (!existsSync(target)) return `错误：路径不存在 — ${args.module || '根目录'}`;
      const lines = [];
      const entries = readdirSync(target, { withFileTypes: true }).filter(e =>
        !['node_modules', 'dist', '.backup', '.git', 'public', 'fonts', 'picture', '.vite'].includes(e.name) &&
        !e.name.startsWith('.') && !e.name.startsWith('~$')
      );
      for (const e of entries) {
        const full = join(target, e.name);
        if (e.isDirectory()) {
          const count = readdirSync(full, { withFileTypes: true }).filter(s => s.isFile()).length;
          lines.push(`📁 ${e.name}/ (${count} files)`);
        } else {
          try {
            const st = statSync(full);
            lines.push(`📄 ${e.name} (${(st.size / 1024).toFixed(1)}KB)`);
          } catch { lines.push(`📄 ${e.name}`); }
        }
      }
      return lines.join('\n');
    }
    case 'save_minutes': {
      if (!existsSync(COUNCIL_MINUTES_DIR)) mkdirSync(COUNCIL_MINUTES_DIR, { recursive: true });
      const ts = new Date().toISOString().slice(0, 10);
      const safe = args.title.replace(/[^a-zA-Z0-9一-鿿_-]/g, '_').slice(0, 60);
      const fname = `${ts}_${safe}.md`;
      const full = join(COUNCIL_MINUTES_DIR, fname);
      const md = `# ${args.title}\n\n> 自动生成 · ${new Date().toLocaleString('zh-CN')}\n\n${args.content}`;
      writeFileSync(full, md, 'utf-8');
      return `✅ 会议纪要已保存：${fname}`;
    }
    case 'load_minutes': {
      if (!existsSync(COUNCIL_MINUTES_DIR)) return '尚无任何会议纪要。';
      if (args.title) {
        const full = join(COUNCIL_MINUTES_DIR, args.title);
        if (!existsSync(full)) return `错误：纪要不存在 — ${args.title}`;
        return readFileSync(full, 'utf-8');
      }
      const files = readdirSync(COUNCIL_MINUTES_DIR).filter(f => f.endsWith('.md')).sort().reverse();
      if (files.length === 0) return '尚无任何会议纪要。';
      return '历史会议纪要：\n' + files.map(f => `- ${f}`).join('\n');
    }
    case 'suggest_code_change': {
      const { filePath, changeType, summary, currentCode, suggestedCode, reason, estimatedFiles } = args;
      const typeEmoji = { add: '➕', modify: '✏️', refactor: '🔧', fix: '🐛' };
      return [
        `## ${typeEmoji[changeType] || '📝'} ${summary}`,
        '',
        `**文件：** \`${filePath}\``,
        `**类型：** ${changeType}`,
        `**理由：** ${reason}`,
        estimatedFiles ? `**预估：** ${estimatedFiles}` : '',
        currentCode ? `\n**当前代码：**\n\`\`\`\n${currentCode}\n\`\`\`\n` : '',
        `**建议改为：**\n\`\`\`\n${suggestedCode}\n\`\`\``,
      ].filter(Boolean).join('\n');
    }
    default:
      return `未知工具: ${name}`;
  }
}

// ═══════════════ AI config ═══════════════

function getConfig() {
  return {
    endpoint: process.env.DEEPSEEK_ENDPOINT || 'https://api.deepseek.com/v1/chat/completions',
    apiKey: process.env.DEEPSEEK_API_KEY,
    model: process.env.DEEPSEEK_MODEL || 'deepseek-v4-flash',
  };
}

// ═══════════════ Agent loop (function calling) ═══════════════

async function agentCall(systemPrompt, contextBlock, history, topic, roleLabel) {
  const cfg = getConfig();
  if (!cfg.apiKey) return '[未配置 DEEPSEEK_API_KEY]';

  const msgs = [
    { role: 'system', content: systemPrompt },
    { role: 'system', content: contextBlock },
    { role: 'system', content: `你有以下工具可用：
- read_file — 读取源文件。一次读取足够的内容（limit 设大一点，比如 150 行），不要一小段一小段读。
- search_code — 搜索关键词，快速定位相关代码。
- list_module — 浏览模块的文件列表。
- save_minutes — 秘书专用：保存会议纪要。
- load_minutes — 查看历史纪要。
- suggest_code_change — 输出结构化的代码变更建议。

效率原则：2-3 轮工具调用后就该给出回复了，不要一直读文件。你需要的是给出判断，不是把整个代码库读完。` },
  ];

  for (const h of (history || []).slice(-8)) {
    msgs.push({
      role: h.role === 'user' ? 'user' : 'assistant',
      content: typeof h.content === 'string' ? `[${h.role}] ${h.content}` : JSON.stringify(h.content),
    });
  }

  msgs.push({
    role: 'user',
    content: `议题：${topic}\n请以「${roleLabel}」身份给出判断。如果需要查看代码来支撑你的观点，就用工具去查。`,
  });

  console.log(`🏛️ Council: ${roleLabel} 开始 (agent mode)...`);

  // Agent loop: 无硬上限，让模型自己决定什么时候停
  // 安全网：单次 API 调用 60s 超时
  let round = 0;
  while (true) {
    round++;
    const body = {
      model: cfg.model,
      messages: msgs,
      temperature: 0.7,
      max_tokens: 1500,
      tools: TOOLS,
      tool_choice: 'auto',
    };

    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000),
    });

    if (!res.ok) return `[API error ${res.status}]`;
    const data = await res.json();
    const msg = data.choices?.[0]?.message;
    if (!msg) return '(empty response)';

    msgs.push(msg);

    // 有 tool_calls → 执行并继续
    if (msg.tool_calls && msg.tool_calls.length > 0) {
      console.log(`🔧 ${roleLabel} 调用了 ${msg.tool_calls.length} 个工具: ${msg.tool_calls.map(t => t.function.name + '(' + t.function.arguments + ')').join(', ')}`);

      for (const tc of msg.tool_calls) {
        let args = {};
        try { args = JSON.parse(tc.function.arguments); } catch { args = {}; }
        const result = executeTool(tc.function.name, args);
        msgs.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: result,
        });
      }
      continue; // 继续循环，让模型处理工具结果
    }

    // 最终文本回复
    const content = msg.content?.trim() || '(empty)';
    console.log(`✅ Council: ${roleLabel} 完成 (${content.length} 字, ${round} 轮)`);
    return content;
  }
}

councilRoutes.post('/', async (c) => {
  const { topic, history, files, targetRole } = await c.req.json();
  if (!topic) return c.json({ error: 'missing topic' }, 400);

  // Build context: design docs + file tree overview + uploaded files
  const designDocs = loadDesignDocs();
  let contextBlock = '';
  if (designDocs.length > 0) {
    contextBlock += '# 📖 项目设计文档（入职必读）\n以下是项目核心设计文档，是你理解项目意图的首要来源。讨论任何问题前，先参考这些文档中已有的设计决策。\n\n';
    contextBlock += designDocs.map(d => `## ${d.path}\n\`\`\`\n${d.content}\n\`\`\``).join('\n\n');
    contextBlock += '\n\n---\n\n';
  }
  contextBlock += `# 📁 项目文件树\n以下是所有源文件的目录结构。需要查看具体代码时，用 read_file 工具读取。\n\n${buildFileTree()}`;

  if (files && files.length > 0) {
    const fileSections = files.map(f => `=== 📎 ${f.name} ===\n${f.content.slice(0, 8000)}`);
    contextBlock += '\n\n# 用户上传的参考文件\n' + fileSections.join('\n\n');
  }

  const cfg = getConfig();
  if (!cfg.apiKey) return c.json({ error: '未配置 DEEPSEEK_API_KEY' }, 500);

  const ROLE_MAP = {
    secretary: { prompt: SECRETARY_PROMPT, label: '秘书' },
    architect: { prompt: ARCHITECT_PROMPT, label: '架构师' },
    engineer:  { prompt: ENGINEER_PROMPT,  label: '工程师' },
  };

  // Single role mode
  if (targetRole && ROLE_MAP[targetRole]) {
    const { prompt, label } = ROLE_MAP[targetRole];
    const content = await agentCall(prompt, contextBlock, history, topic, label);
    return c.json({ messages: [{ role: targetRole, content }] });
  }

  // All roles (legacy)
  const entries = Object.entries(ROLE_MAP);
  const results = await Promise.all(entries.map(([role, { prompt, label }]) =>
    agentCall(prompt, contextBlock, history, topic, label).then(content => ({ role, content }))
  ));
  return c.json({ messages: results });
});

// ═══════════════ File read ═══════════════

councilRoutes.get('/files', (c) => {
  const p = c.req.query('path');
  if (!p) return c.json({ error: 'missing path' }, 400);
  const full = join(PROJECT_ROOT, p);
  if (!full.startsWith(PROJECT_ROOT)) return c.json({ error: 'out of project' }, 403);
  if (!existsSync(full)) return c.json({ error: 'not found' }, 404);
  return c.text(readFileSync(full, 'utf-8'));
});

export default councilRoutes;
