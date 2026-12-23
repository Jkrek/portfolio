/*
 * ask.js — "Ask my resume" client-side assistant.
 *
 * Runs ENTIRELY in the browser: no backend, no API key, no per-message cost.
 * It retrieves over a hand-authored knowledge base of real resume facts using
 * keyword + token overlap scoring, and answers conversationally in first person.
 *
 * $0 forever on static hosting (GitHub Pages). If you ever want free-form
 * *generative* answers, swap `answer()` to call a serverless endpoint (Cloudflare
 * Workers / Vercel free tier) that runs RAG over this same KB — the UI is unchanged.
 *
 * Usage:
 *   <div id="ask"></div>
 *   <script src="ask.js"></script>
 *   <script>initAskMe(document.getElementById('ask'));</script>
 */
(function (global) {
  'use strict';

  // --------------------------------------------------------------------- //
  // Knowledge base — real facts only.                                     //
  // --------------------------------------------------------------------- //
  const KB = [
    {
      id: 'about',
      keywords: ['who', 'about', 'yourself', 'summary', 'bio', 'background', 'intro', 'jared', 'krekeler', 'tell', 'story'],
      answer:
        "I'm Jared Krekeler, a senior studying Computer Science at the University of Cincinnati with a minor in Statistics (graduating April 2027). I work full-time as an Applied AI Engineer at GE Aerospace, where I build production ML and LLM systems. I like ML that actually ships — RAG assistants, agentic workflows, and full-stack apps like DraftVision.",
    },
    {
      id: 'ge',
      keywords: ['ge', 'aerospace', 'current', 'job', 'work', 'metrology', 'applied', 'ai', 'engineer', 'intern', 'fulltime', 'full', 'title', 'position', 'now'],
      answer:
        "I\u2019m a full-time Applied AI Engineer at GE Aerospace, where I\u2019ve worked since December 2025. I build agents, MCP tools and RAG assistants for engineers: one agent cut a 6-month workflow to 5 days, and a process-control feature I built has 1,500+ users.",
    },
    {
      id: 'awards',
      keywords: ['award', 'awards', 'impact', 'recognition', 'achievement', 'achievements', 'honors', 'accomplishment'],
      answer:
        "I\u2019ve received three Corporate Impact Awards at GE Aerospace. I\u2019m also certified as an AWS AI Practitioner and Cloud Practitioner.",
    },
    {
      id: 'toolkit',
      keywords: ['toolkit', 'rag', 'retrieval', 'llm', 'knowledge', 'assistant', 'drawings', 'inspection', 'metrology', 'rework'],
      answer:
        "At GE Aerospace I designed and own a production RAG assistant over engineering documents. It scored 95% correct across thousands of test-user questions and cut rework lead time 50%. I check retrieval and answers separately on fixed test sets, and my public RAG Evaluation Lab shows both checks.",
    },
    {
      id: 'agents',
      keywords: ['agent', 'agents', 'agentic', 'mcp', 'automation', 'cmm', 'orchestration', 'multi', 'autonomous'],
      answer:
        "I helped architect an MCP server over engineering data and built 7 of its 30+ tools. With a teammate I built a long-horizon agent that runs multi-hour simulation jobs on HPC and recovers when a step fails. It cut a 6-month workflow to 5 days.",
    },
    {
      id: 'eval',
      keywords: ['evaluate', 'evaluation', 'evaluating', 'eval', 'evals', 'test', 'tests', 'testing', 'regression', 'accuracy', 'classify', 'classifier', 'classification', 'regulatory', 'faithfulness', 'measure', 'validate'],
      answer:
        "I evaluate agents and RAG like production software: fixed, version-controlled test sets with automated grading for retrieval accuracy, faithfulness and classification, rerun on every prompt, model or retrieval change. A document-classification agent I built scored above 90% on a 500-document sample (Clopper-Pearson lower bound), versus 73% for human reviewers, and those test results let us move to a smaller, faster and cheaper model.",
    },
    {
      id: 'tools',
      keywords: ['production', 'users', 'tool', 'spc', 'process', 'sentry', 'monitoring', 'adoption', 'claude', 'onboard', 'mentor'],
      answer:
        "I built and own a process-control feature in the company\u2019s AI assistant, with 1,500+ users and 300+ tests in CI/CD. I rebuilt its control chart around the data engineers said they needed to act on. I\u2019ve also onboarded 30+ engineers to Claude Code.",
    },
    {
      id: 'teaching',
      keywords: ['teach', 'teaching', 'taught', 'coach', 'coaching', 'coached', 'bootcamp', 'bootcamps', 'train', 'training', 'present', 'presented', 'presentation', 'executive', 'executives', 'directors', 'shop', 'floor', 'hackathon', 'hackathons', 'workshop'],
      answer:
        "I coached teams at 5 AI bootcamps that reached 2,000+ engineers, presented in person to 200+ people on AI, Claude Code and MCP, and coach executive directors on AI one to one. I scope agents on the shop floor with the engineers who will use them, mapping their workflow before I build, and I wrote the standard-work documents teams follow for agent use.",
    },
    {
      id: 'pg',
      keywords: ['p&g', 'pg', 'procter', 'gamble', 'accelerator', 'vision', 'computer', 'surrogate', 'neural', 'kpi', 'downtime', 'simulation'],
      answer:
        "At the P&G Digital Accelerator I was a Data Science Intern. I engineered a computer-vision pipeline that fed a surrogate neural network — speeding KPI prediction ~30% and reducing downtime ~15% — and built AI-agent workflows that automated modeling-and-simulation setup.",
    },
    {
      id: 'tql',
      keywords: ['tql', 'total', 'quality', 'logistics', 'pricing', 'xgboost', 'databricks', 'azure', 'powerbi', 'dashboard', 'rate', 'analytics'],
      answer:
        "At TQL I fine-tuned a production XGBoost pricing model that serves real-time rate recommendations from a live Kafka feed, cutting error 8% (relative). I also migrated analytics workflows to Databricks and built a Power BI dashboard Sales VPs use for coaching.",
    },
    {
      id: 'draftvision',
      keywords: ['draftvision', 'draft', 'nfl', 'prospect', 'prospects', 'ensemble', 'catboost', 'flask', 'react', 'docker'],
      answer:
        "DraftVision is my full-stack ML app that predicts NFL draft success for 15,000+ college prospects. It uses a calibrated XGBoost/CatBoost ensemble (0.81 ROC AUC for NFL success and 65% four-class draft-grade accuracy on 733 held-out players), a React front end + Flask API, live sports data, and Claude Vision mock-draft import — deployed with Docker on Fly.io. Live at draft.jkrek.com.",
    },
    {
      id: 'projects',
      keywords: ['project', 'projects', 'built', 'build', 'portfolio', 'side', 'made', 'create', 'created', 'work'],
      answer:
        "DraftVision scores 15,000+ college prospects. My other projects cover object detection in fog, industrial defect inspection, RAG evaluation, reinforcement learning and quantum optimization.",
    },
    {
      id: 'rl',
      keywords: ['reinforcement', 'rl', 'dqn', 'gymnasium', 'pytorch', 'world', 'playcaller', 'playcalling', 'bot'],
      answer:
        "I tested a football DQN against four baselines on simulated drives using 2024 NFL play distributions. A situational rule scored on 64.1% of drives versus 51.5% for the DQN. I then rebuilt the simulator around expected points and added a defense that adjusts, which erased most of the agent's lead. The final agent also knows the score and the clock and is rewarded only for winning. It beats real coaches' calls in 55.6% of simulated games on a 2024 test, with equal teams. On the training seasons it wins 54.8%, and the best possible policy, solved exactly, wins 55.3%.",
    },
    {
      id: 'skills',
      keywords: ['skill', 'skills', 'language', 'languages', 'stack', 'tech', 'technology', 'tools', 'python', 'java', 'sql', 'pytorch', 'tensorflow', 'ml', 'machine', 'learning', 'know', 'good'],
      answer:
        "Languages: Python, SQL, TypeScript, JavaScript, C++, R. AI agents: MCP servers and tools, AWS Bedrock AgentCore, Claude Code (Skills, sub-agents, plugins), RAG, and LLM evaluation. ML: PyTorch, XGBoost, CatBoost. Cloud and tools: AWS (Bedrock, Lambda, S3, OpenSearch), Docker, CI/CD, Git, Kafka, Databricks, Azure.",
    },
    {
      id: 'education',
      keywords: ['education', 'school', 'college', 'university', 'cincinnati', 'uc', 'degree', 'study', 'major', 'minor', 'statistics', 'graduate', 'graduating', 'coursework', 'classes', 'gpa'],
      answer:
        "I'm a B.S. Computer Science student at the University of Cincinnati with a minor in Statistics, graduating April 2027. Relevant coursework: Machine Learning, Deep Learning, Artificial Intelligence, Data Science, Data Structures, Web Development, Regression Analysis, Linear Algebra, and Computer Graphics.",
    },
    {
      id: 'certs',
      keywords: ['cert', 'certs', 'certification', 'certifications', 'aws', 'cloud', 'google', 'coursera', 'credential', 'credentials'],
      answer:
        "I hold the AWS Certified AI Practitioner and AWS Certified Cloud Practitioner certifications, plus the Google Advanced Data Analytics certificate and the Machine Learning Specialization (Stanford/DeepLearning.AI).",
    },
    {
      id: 'contact',
      keywords: ['contact', 'email', 'reach', 'linkedin', 'github', 'connect', 'hire', 'resume', 'cv', 'phone', 'link', 'links'],
      answer:
        "You can reach me at jkrek830@gmail.com, connect on LinkedIn (/in/jaredkrekeler), or see my code on GitHub (/Jkrek). My r\u00e9sum\u00e9 is linked at the top of the page.",
    },
    {
      id: 'looking',
      keywords: ['looking', 'want', 'seeking', 'roles', 'role', 'hiring', 'opportunity', 'opportunities', 'fulltime', 'full', 'time', 'available', 'availability', 'interested', 'career'],
      answer:
        "I work full-time as an Applied AI Engineer at GE Aerospace while I finish my degree in April 2027. I'm most excited about teams shipping production ML and LLM systems, and I'm always glad to talk about that kind of work. Email or LinkedIn is the best way to reach me.",
    },
    {
      id: 'why',
      keywords: ['why', 'strength', 'strengths', 'best', 'stand', 'special', 'unique', 'value', 'great', 'impressive'],
      answer:
        "My work combines applied AI with evaluation. For example, DraftVision publishes a backtest on 733 college players, and my fog study compares four detectors in both simulated and real conditions.",
    },
  ];

  const STOP = new Set(['a', 'an', 'the', 'is', 'are', 'was', 'do', 'does', 'did', 'you', 'your',
    'me', 'my', 'i', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'with', 'what', 'whats', 'tell',
    'about', 'can', 'could', 'would', 'have', 'has', 'how', 'that', 'this', 'it', 'at', 'as', 'be',
    'so', 'any', 'some', 'more', 'please', 'give', 'show', 'know', 'us', 'we']);

  function tokenize(s) {
    return (s || '').toLowerCase().replace(/[^a-z0-9&+ ]/g, ' ').split(/\s+/)
      .filter((t) => t && !STOP.has(t));
  }

  function retrieve(query) {
    const toks = tokenize(query);
    if (!toks.length) return null;
    let best = null;
    const scored = KB.map((entry) => {
      let score = 0, matchLen = 0;
      for (const t of toks) {
        for (const k of entry.keywords) {
          if (k === t) { score += 2; matchLen += k.length; }
          else if ((t.length >= 4 && k.indexOf(t) === 0) || (k.length >= 4 && t.indexOf(k) === 0)) {
            score += 1; matchLen += Math.min(k.length, t.length);
          }
        }
      }
      return { entry, score, matchLen };
    }).sort((a, b) => (b.score - a.score) || (b.matchLen - a.matchLen));
    best = scored[0];
    if (!best || best.score < 1) return null;
    return { entry: best.entry, score: best.score,
      related: scored.slice(1, 3).filter((s) => s.score > 0).map((s) => s.entry) };
  }

  const SLASH = {
    '/help': "Try asking about my experience, projects, skills, education, or how to reach me. Slash commands: /experience /projects /skills /awards /education /contact",
    '/experience': 'ge',
    '/projects': 'projects',
    '/skills': 'skills',
    '/awards': 'awards',
    '/education': 'education',
    '/contact': 'contact',
  };

  const STARTERS = [
    'What do you do at GE Aerospace?',
    'Tell me about DraftVision',
    'What are your strongest skills?',
    'What roles are you looking for?',
    'How can I reach you?',
  ];

  function byId(id) { return KB.find((e) => e.id === id); }

  function answer(query) {
    const q = (query || '').trim();
    const low = q.toLowerCase();

    if (/^\/(\w+)/.test(low)) {
      const cmd = low.split(/\s+/)[0];
      if (cmd === '/help') return { text: SLASH['/help'], related: [] };
      const target = SLASH[cmd];
      if (target) { const e = byId(target); return { text: e.answer, related: [] }; }
      return { text: "Unknown command. Type /help for options.", related: [] };
    }

    if (/^(hi|hey|hello|yo|sup|howdy|greetings)\b/.test(low)) {
      return { text: "Hi! I'm Jared's resume assistant. Ask me about his experience, projects, skills, or how to get in touch — or tap a suggestion below.", related: [] };
    }
    if (/(thank|thanks|thx|cheers)\b/.test(low)) {
      return { text: "Anytime! Want to know about my projects or how to reach me?", related: [byId('draftvision'), byId('contact')] };
    }

    const hit = retrieve(q);
    if (!hit) {
      return {
        text: "I don't have that in my resume, but I can tell you about my GE Aerospace work, projects like DraftVision, my skills, education, or how to reach me. Try one of these:",
        related: [byId('ge'), byId('draftvision'), byId('skills')],
        unmatched: true,
      };
    }
    return { text: hit.entry.answer, related: hit.related || [] };
  }

  // Export the engine for Node tests; keep DOM code browser-only.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { answer, retrieve, KB, tokenize };
  }

  // --------------------------------------------------------------------- //
  // UI                                                                    //
  // --------------------------------------------------------------------- //
  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  const CSS = `
  .askme{--ink:#eef1ff;--muted:#9aa3c7;--cyan:#22d3ee;--purple:#8b5cf6;--lime:#a3e635;
    --panel:rgba(15,18,35,.72);--border:rgba(37,44,73,.9);
    display:flex;flex-direction:column;height:100%;min-height:0;
    font-family:'Inter',system-ui,sans-serif;color:var(--ink);
    border:1px solid var(--border);border-radius:18px;overflow:hidden;background:var(--panel);
    backdrop-filter:blur(10px)}
  .askme__hd{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--border)}
  .askme__dot{width:9px;height:9px;border-radius:50%;background:var(--lime);box-shadow:0 0 12px var(--lime)}
  .askme__title{font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:15px}
  .askme__sub{color:var(--muted);font-size:12px;font-family:'JetBrains Mono',monospace}
  .askme__log{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:12px}
  .askme__row{display:flex;gap:9px;max-width:100%}
  .askme__row.me{flex-direction:row-reverse}
  .askme__av{flex:0 0 auto;width:26px;height:26px;border-radius:8px;display:grid;place-items:center;
    font-size:13px;background:rgba(34,211,238,.12);border:1px solid var(--border)}
  .askme__bub{padding:10px 13px;border-radius:14px;font-size:14px;line-height:1.5;
    background:rgba(11,13,23,.6);border:1px solid var(--border);max-width:78%}
  .askme__row.me .askme__bub{background:linear-gradient(120deg,rgba(139,92,246,.22),rgba(34,211,238,.18));
    color:var(--ink)}
  .askme__chips{display:flex;flex-wrap:wrap;gap:7px;padding:0 16px 12px}
  .askme__chip{cursor:pointer;font-size:12px;color:#cfe9ff;background:rgba(34,211,238,.08);
    border:1px solid var(--border);border-radius:999px;padding:6px 11px;transition:.2s}
  .askme__chip:hover{border-color:var(--cyan);color:#fff;background:rgba(34,211,238,.16)}
  .askme__in{display:flex;gap:8px;padding:12px 14px;border-top:1px solid var(--border)}
  .askme__in input{flex:1;background:rgba(5,6,13,.6);border:1px solid var(--border);border-radius:11px;
    color:var(--ink);padding:11px 13px;font-size:14px;font-family:inherit;outline:none}
  .askme__in input:focus{border-color:var(--cyan)}
  .askme__send{cursor:pointer;border:none;border-radius:11px;padding:0 16px;font-weight:600;color:#05060d;
    background:linear-gradient(120deg,#8b5cf6,#22d3ee 55%,#a3e635)}
  .askme__typing span{display:inline-block;width:6px;height:6px;margin:0 1px;border-radius:50%;
    background:var(--muted);animation:askmeblink 1.2s infinite}
  .askme__typing span:nth-child(2){animation-delay:.2s}.askme__typing span:nth-child(3){animation-delay:.4s}
  @keyframes askmeblink{0%,60%,100%{opacity:.25}30%{opacity:1}}
  @media (prefers-reduced-motion: reduce){.askme__typing span{animation:none;opacity:.6}}
  `;

  function initAskMe(mount, opts) {
    opts = opts || {};
    if (!document.getElementById('askme-css')) {
      const style = el('style'); style.id = 'askme-css'; style.textContent = CSS;
      document.head.appendChild(style);
    }
    const root = el('div', 'askme');
    root.innerHTML =
      '<div class="askme__hd"><span class="askme__dot"></span>' +
      '<div><div class="askme__title">Ask my résumé</div>' +
      '<div class="askme__sub">runs in your browser · no data leaves this page</div></div></div>' +
      '<div class="askme__log"></div>' +
      '<div class="askme__chips"></div>' +
      '<form class="askme__in"><input type="text" placeholder="Ask about my experience, projects, skills…" ' +
      'aria-label="Ask my resume" autocomplete="off" /><button class="askme__send" type="submit">Ask</button></form>';
    mount.appendChild(root);

    const log = root.querySelector('.askme__log');
    const chips = root.querySelector('.askme__chips');
    const form = root.querySelector('.askme__in');
    const input = form.querySelector('input');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    function bubble(text, who) {
      const row = el('div', 'askme__row' + (who === 'me' ? ' me' : ''));
      row.appendChild(el('div', 'askme__av', who === 'me' ? '👤' : '🚀'));
      row.appendChild(el('div', 'askme__bub', text));
      log.appendChild(row);
      log.scrollTop = log.scrollHeight;
      return row;
    }
    function setChips(list) {
      chips.innerHTML = '';
      list.forEach((c) => {
        const chip = el('button', 'askme__chip', typeof c === 'string' ? c : c.label);
        chip.type = 'button';
        chip.onclick = () => ask(typeof c === 'string' ? c : c.q);
        chips.appendChild(chip);
      });
    }
    function relatedChips(related) {
      const map = { ge: 'GE Aerospace work', draftvision: 'DraftVision', skills: 'Skills',
        contact: 'Contact', awards: 'Awards', tql: 'TQL', pg: 'P&G', looking: 'Roles I want',
        toolkit: 'RAG toolkit', agents: 'Agentic automation', eval: 'How I evaluate', tools: 'Production tools', rl: 'RL play caller', projects: 'Projects',
        education: 'Education', certs: 'Certifications', about: 'About me', why: 'Why hire me' };
      return (related || []).filter(Boolean).map((e) => ({ label: map[e.id] || e.id, q: 'tell me about ' + e.id }));
    }

    function ask(q) {
      if (!q || !q.trim()) return;
      bubble(q, 'me');
      input.value = '';
      const typing = el('div', 'askme__row');
      typing.appendChild(el('div', 'askme__av', '🚀'));
      typing.appendChild(el('div', 'askme__bub askme__typing', '<span></span><span></span><span></span>'));
      log.appendChild(typing);
      log.scrollTop = log.scrollHeight;

      const res = answer(q);
      const delay = reduced ? 0 : 380;
      setTimeout(() => {
        typing.remove();
        bubble(res.text, 'bot');
        const rel = relatedChips(res.related);
        setChips(rel.length ? rel : STARTERS);
      }, delay);
    }

    // greeting
    bubble("Hi 👋 I'm Jared's résumé, in chat form. Ask me anything — or tap a suggestion.", 'bot');
    setChips(STARTERS);
    form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });

    return { ask };
  }

  global.initAskMe = initAskMe;
})(typeof window !== 'undefined' ? window : globalThis);
