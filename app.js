// ==========================================
// MOCHILIST APPLICATION SCRIPT
// ==========================================

// Global state template & initialization
let state = {
  tasks: [],
  lists: [],
  settings: {
    soundEnabled: true,
    theme: 'light'
  },
  activeView: 'dashboard',
  activeListId: null, // If filtering by a specific list
  searchQuery: '',
  priorityFilter: 'all',
  streak: 0,
  lastCompletionDate: null // YYYY-MM-DD
};

// Temp subtasks list for the task builder modal
let tempSubtasks = [];

// Calendar active month tracker
let calendarDate = new Date();

// Speech bubble quotes library
const mascotQuotes = {
  default: [
    "Hi, ready to plan? ✨",
    "We're doing great! 🌸",
    "Whatcha working on? 🐾",
    "Don't forget to take breaks! 🍵",
    "Let's check off some goals! 🚀",
    "You are doing awesome today! 💖"
  ],
  happy: [
    "Yay! You did it! 🎉",
    "Super productivity! 🌟",
    "So proud of you! 🧸",
    "One step closer! 🌸",
    "Woohoo! Complete! 🎈"
  ],
  sleep: [
    "Zzz... All done! ☁️",
    "Ready for a nap... 😴",
    "A clean slate! How peaceful. 🍃"
  ],
  excited: [
    "Wow! Unstoppable! 🔥",
    "You're on fire! ⚡",
    "Streak level: Master! 🏆"
  ]
};

// ==========================================
// 1. SOUND MANAGER (WEB AUDIO API SYNTH)
// ==========================================
let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

// Custom synthesized bubble pop sound
function playPop() {
  if (!state.settings.soundEnabled) return;
  initAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.type = 'triangle';
  // Pitch sweep from high to low
  osc.frequency.setValueAtTime(400, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(150, audioCtx.currentTime + 0.08);

  gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);

  osc.start();
  osc.stop(audioCtx.currentTime + 0.1);
}

// Custom synthesized success chime
function playSuccess() {
  if (!state.settings.soundEnabled) return;
  initAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const playNote = (freq, startTime, duration, vol) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.01, startTime + duration);

    osc.start(startTime);
    osc.stop(startTime + duration);
  };

  // Two ascending sweet notes
  const now = audioCtx.currentTime;
  playNote(523.25, now, 0.15, 0.15); // C5
  playNote(783.99, now + 0.08, 0.25, 0.15); // G5
}

// Custom synthesized fanfare chime
function playFanfare() {
  if (!state.settings.soundEnabled) return;
  initAudio();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const playNote = (freq, startTime, duration, vol) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.01, startTime + duration);
    osc.start(startTime);
    osc.stop(startTime + duration);
  };

  // Four-note bubbly arpeggio
  const now = audioCtx.currentTime;
  playNote(523.25, now, 0.15, 0.12); // C5
  playNote(659.25, now + 0.08, 0.15, 0.12); // E5
  playNote(783.99, now + 0.16, 0.15, 0.12); // G5
  playNote(1046.50, now + 0.24, 0.35, 0.15); // C6
}

// ==========================================
// 2. CONFETTI CANVAS PARTICLES
// ==========================================
const canvas = document.getElementById('confetti-canvas');
const ctx = canvas.getContext('2d');
let particles = [];
let animationId = null;

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

class Particle {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.size = Math.random() * 8 + 4;
    this.speedX = Math.random() * 8 - 4;
    this.speedY = Math.random() * -10 - 4;
    this.color = [
      '#ffb7b2', '#bdecb6', '#a8dadc', '#c7ceea', '#ffdac1', '#fff5b2'
    ][Math.floor(Math.random() * 6)];
    this.rotation = Math.random() * 360;
    this.rotationSpeed = Math.random() * 10 - 5;
    this.gravity = 0.3;
    this.opacity = 1;
  }
  update() {
    this.x += this.speedX;
    this.y += this.speedY;
    this.speedY += this.gravity;
    this.rotation += this.rotationSpeed;
    this.opacity -= 0.015;
  }
  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate((this.rotation * Math.PI) / 180);
    ctx.fillStyle = this.color;
    ctx.globalAlpha = this.opacity;
    // Draw cute rectangular or circle paper flakes
    if (Math.random() > 0.5) {
      ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, this.size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function triggerConfetti() {
  // Center spawn
  const startX = window.innerWidth / 2;
  const startY = window.innerHeight / 2;
  for (let i = 0; i < 85; i++) {
    particles.push(new Particle(startX, startY));
  }
  if (!animationId) {
    animateConfetti();
  }
}

function animateConfetti() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles = particles.filter(p => p.opacity > 0);
  particles.forEach(p => {
    p.update();
    p.draw();
  });

  if (particles.length > 0) {
    animationId = requestAnimationFrame(animateConfetti);
  } else {
    animationId = null;
  }
}

// ==========================================
// 3. MASCOT STATE CONTROLLER
// ==========================================
let mascotTimer = null;

function setMascotMood(mood) {
  const eyes = document.querySelectorAll('#mascot-eyes .eye');
  const mouth = document.getElementById('mascot-mouth');
  const bubble = document.getElementById('speech-bubble');
  const bubbleText = document.getElementById('bubble-text');

  // Hide all eyes
  eyes.forEach(eye => eye.classList.add('hidden'));

  if (mood === 'happy') {
    // Show happy/curled eyes
    document.querySelectorAll('#mascot-eyes .eye.happy').forEach(e => e.classList.remove('hidden'));
    mouth.setAttribute('d', 'M 44,60 Q 50,66 56,60'); // big open smile
    mouth.setAttribute('fill', 'var(--color-foreground)');
  } else if (mood === 'sleep') {
    // Show sleeping/closed eyes
    document.querySelectorAll('#mascot-eyes .eye.closed').forEach(e => e.classList.remove('hidden'));
    mouth.setAttribute('d', 'M 48,63 Q 50,61 52,63'); // tiny sleepy mouth
    mouth.setAttribute('fill', 'none');
  } else if (mood === 'excited') {
    // Open eyes + round excited mouth
    document.querySelectorAll('#mascot-eyes .eye.open').forEach(e => e.classList.remove('hidden'));
    mouth.setAttribute('d', 'M 47,63 A 3,3 0 1,0 53,63 Z'); // Open circle mouth
    mouth.setAttribute('fill', 'var(--color-foreground)');
  } else {
    // Default open eyes
    document.querySelectorAll('#mascot-eyes .eye.open').forEach(e => e.classList.remove('hidden'));
    mouth.setAttribute('d', 'M 46,62 Q 50,65 54,62'); // normal curve mouth
    mouth.setAttribute('fill', 'none');
  }

  // Set cute quote
  const quotesList = mascotQuotes[mood] || mascotQuotes.default;
  const quote = quotesList[Math.floor(Math.random() * quotesList.length)];
  bubbleText.innerText = quote;
  bubble.classList.add('active');

  // Reset to default after 3 seconds
  if (mascotTimer) clearTimeout(mascotTimer);
  if (mood !== 'default') {
    mascotTimer = setTimeout(() => {
      setMascotMood('default');
    }, 3000);
  }
}

// Mascot click event
document.getElementById('mascot-wrapper').addEventListener('click', () => {
  playPop();
  // Check if zero active tasks
  const pending = state.tasks.filter(t => t.status !== 'completed').length;
  if (pending === 0) {
    setMascotMood('sleep');
  } else if (state.streak > 2) {
    setMascotMood('excited');
  } else {
    setMascotMood('happy');
  }
});

// ==========================================
// 4. STORAGE & MOCK STATE
// ==========================================
const MOCK_LISTS = [
  { id: 'lst-1', name: 'Personal 🌸', emoji: '🌸', color: 'var(--pastel-pink)' },
  { id: 'lst-2', name: 'Work & Studies 📚', emoji: '📚', color: 'var(--pastel-blue)' },
  { id: 'lst-3', name: 'Gaming & Fun 🎮', emoji: '🎮', color: 'var(--pastel-purple)' }
];

const MOCK_TASKS = [
  {
    id: 'tsk-1',
    title: 'Design app color scheme 🎨',
    desc: 'Create cute high-contrast black and white canvas with beautiful pastel badges.',
    date: getOffsetDateString(0),
    priority: 'high',
    listId: 'lst-2',
    tags: ['Design', 'Creative'],
    subtasks: [
      { text: 'Pick pastel tones', completed: true },
      { text: 'Create dark mode overrides', completed: false }
    ],
    status: 'in-progress'
  },
  {
    id: 'tsk-2',
    title: 'Water the cute succulents 🐾',
    desc: 'Don\'t overwater! They only need a little sip of water.',
    date: getOffsetDateString(0),
    priority: 'low',
    listId: 'lst-1',
    tags: ['Chore'],
    subtasks: [],
    status: 'todo'
  },
  {
    id: 'tsk-3',
    title: 'Level up in cute RPG game 💖',
    desc: 'Complete the daily guild quest and clean inventory.',
    date: getOffsetDateString(1),
    priority: 'medium',
    listId: 'lst-3',
    tags: ['Gaming', 'Leisure'],
    subtasks: [
      { text: 'Defeat cute slime boss', completed: true },
      { text: 'Craft bunny ears accessory', completed: true }
    ],
    status: 'completed'
  },
  {
    id: 'tsk-4',
    title: 'Prepare project milestones presentation 💼',
    desc: 'Compile lists of features completed and present mockup renders.',
    date: getOffsetDateString(-1),
    priority: 'high',
    listId: 'lst-2',
    tags: ['Office'],
    subtasks: [
      { text: 'Outline slides structure', completed: true },
      { text: 'Export weekly analytics', completed: true }
    ],
    status: 'completed'
  }
];

function getOffsetDateString(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function loadState() {
  const stored = localStorage.getItem('mochilist_state');
  if (stored) {
    try {
      state = JSON.parse(stored);
      // Ensure all keys exist
      if (!state.tasks) state.tasks = [];
      if (!state.lists) state.lists = [];
      if (!state.settings) state.settings = { soundEnabled: true, theme: 'light' };
      if (!state.activeView) state.activeView = 'dashboard';
    } catch (e) {
      console.error("Error reading stored state:", e);
      loadMockState();
    }
  } else {
    loadMockState();
  }
  
  // Set theme & sound UI states
  document.body.className = state.settings.theme === 'dark' ? 'dark-mode' : 'light-mode';
  updateSettingsButtonsUI();
  checkAndUpdateStreak();
}

function loadMockState() {
  state.lists = [...MOCK_LISTS];
  state.tasks = [...MOCK_TASKS];
  state.settings = { soundEnabled: true, theme: 'light' };
  state.activeView = 'dashboard';
  state.activeListId = null;
  state.streak = 2; // Nice start streak
  state.lastCompletionDate = getOffsetDateString(-1); // yesterday
  saveState();
}

function saveState() {
  localStorage.setItem('mochilist_state', JSON.stringify(state));
}

// Streak Calculation
function checkAndUpdateStreak() {
  if (!state.lastCompletionDate) {
    state.streak = 0;
    return;
  }

  const todayStr = getOffsetDateString(0);
  const yesterdayStr = getOffsetDateString(-1);

  if (state.lastCompletionDate === todayStr) {
    // Already did tasks today, streak is safe!
  } else if (state.lastCompletionDate === yesterdayStr) {
    // Keep current streak
  } else {
    // Broke streak
    state.streak = 0;
    saveState();
  }
}

function recordTaskCompletion() {
  const todayStr = getOffsetDateString(0);
  if (state.lastCompletionDate !== todayStr) {
    state.streak += 1;
    state.lastCompletionDate = todayStr;
    saveState();
  }
}

// ==========================================
// 5. VIEW NAVIGATION / ROUTER
// ==========================================
const navButtons = document.querySelectorAll('.nav-btn');
const viewPanes = document.querySelectorAll('.view-pane');

navButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    const viewName = btn.getAttribute('data-view');
    switchView(viewName);
  });
});

function switchView(viewName) {
  playPop();
  state.activeView = viewName;
  saveState();

  navButtons.forEach(b => {
    if (b.getAttribute('data-view') === viewName) {
      b.classList.add('active');
    } else {
      b.classList.remove('active');
    }
  });

  viewPanes.forEach(pane => {
    if (pane.id === `view-${viewName}`) {
      pane.classList.add('active');
    } else {
      pane.classList.remove('active');
    }
  });

  // Re-render target view
  renderCurrentView();
}

function renderCurrentView() {
  updateListsSidebar();
  
  if (state.activeView === 'dashboard') {
    renderDashboard();
  } else if (state.activeView === 'board') {
    renderBoard();
  } else if (state.activeView === 'list') {
    renderList();
  } else if (state.activeView === 'calendar') {
    renderCalendar();
  }
}

// ==========================================
// 6. GLOBAL HEADER ACTIONS
// ==========================================
// Render Date
const dateToday = document.getElementById('current-date');
const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const today = new Date();
dateToday.textContent = `${daysOfWeek[today.getDay()]}, ${months[today.getMonth()]} ${today.getDate()}`;

// Search input functionality
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
searchInput.value = state.searchQuery;

searchInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value.toLowerCase();
  if (state.searchQuery) {
    clearSearchBtn.classList.remove('hidden');
  } else {
    clearSearchBtn.classList.add('hidden');
  }
  renderCurrentView();
});

clearSearchBtn.addEventListener('click', () => {
  searchInput.value = '';
  state.searchQuery = '';
  clearSearchBtn.classList.add('hidden');
  renderCurrentView();
});

// Priority filter functionality
const priorityFilter = document.getElementById('priority-filter');
priorityFilter.value = state.priorityFilter;
priorityFilter.addEventListener('change', (e) => {
  state.priorityFilter = e.target.value;
  renderCurrentView();
});

// Sound / Theme Footer controls
const soundBtn = document.getElementById('toggle-sound');
const soundIcon = document.getElementById('sound-icon');
const soundText = soundBtn.querySelector('.btn-text');

soundBtn.addEventListener('click', () => {
  state.settings.soundEnabled = !state.settings.soundEnabled;
  saveState();
  updateSettingsButtonsUI();
  playPop();
});

const themeBtn = document.getElementById('toggle-theme');
const themeIcon = document.getElementById('theme-icon');
const themeText = themeBtn.querySelector('.btn-text');

themeBtn.addEventListener('click', () => {
  state.settings.theme = state.settings.theme === 'light' ? 'dark' : 'light';
  saveState();
  document.body.className = state.settings.theme === 'dark' ? 'dark-mode' : 'light-mode';
  updateSettingsButtonsUI();
  playPop();
  // Draw chart again to respect light/dark mode color updates
  if (state.activeView === 'dashboard') {
    renderDashboard();
  }
});

function updateSettingsButtonsUI() {
  if (state.settings.soundEnabled) {
    soundIcon.textContent = '🔊';
    soundText.textContent = 'Sound On';
  } else {
    soundIcon.textContent = '🔇';
    soundText.textContent = 'Sound Muted';
  }

  if (state.settings.theme === 'dark') {
    themeIcon.textContent = '☀️';
    themeText.textContent = 'Light Mode';
  } else {
    themeIcon.textContent = '🌙';
    themeText.textContent = 'Dark Mode';
  }
}

// ==========================================
// 7. SIDEBAR CATEGORIES / LISTS
// ==========================================
const listsContainer = document.getElementById('custom-lists-container');

function updateListsSidebar() {
  listsContainer.innerHTML = '';
  
  // Render "All Lists" toggle
  const allLi = document.createElement('li');
  allLi.className = `custom-list-item ${state.activeListId === null ? 'active' : ''}`;
  allLi.innerHTML = `
    <div class="list-item-meta">
      <span class="list-emoji">🌈</span>
      <span>All Workspaces</span>
    </div>
    <span class="list-count-badge">${state.tasks.length}</span>
  `;
  allLi.addEventListener('click', () => {
    playPop();
    state.activeListId = null;
    saveState();
    renderCurrentView();
  });
  listsContainer.appendChild(allLi);

  // Render individual lists
  state.lists.forEach(lst => {
    const listTasksCount = state.tasks.filter(t => t.listId === lst.id).length;
    const li = document.createElement('li');
    li.className = `custom-list-item ${state.activeListId === lst.id ? 'active' : ''}`;
    // Set custom HSL property for list selection style
    li.style.setProperty('--list-color-light', lst.color);
    
    li.innerHTML = `
      <div class="list-item-meta">
        <span class="list-emoji">${lst.emoji}</span>
        <span>${lst.name.replace(/[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD10-\uDDFF]/g, '')}</span>
      </div>
      <span class="list-count-badge">${listTasksCount}</span>
    `;
    li.addEventListener('click', () => {
      playPop();
      state.activeListId = lst.id;
      saveState();
      renderCurrentView();
    });
    listsContainer.appendChild(li);
  });
}

// Helper to filter tasks by search, priority filters, and active sidebar list selection
function getFilteredTasks() {
  return state.tasks.filter(t => {
    // List check
    if (state.activeListId && t.listId !== state.activeListId) return false;
    // Priority check
    if (state.priorityFilter !== 'all' && t.priority !== state.priorityFilter) return false;
    // Search check
    if (state.searchQuery) {
      const matchTitle = t.title.toLowerCase().includes(state.searchQuery);
      const matchDesc = t.desc.toLowerCase().includes(state.searchQuery);
      const matchTags = t.tags.some(tag => tag.toLowerCase().includes(state.searchQuery));
      if (!matchTitle && !matchDesc && !matchTags) return false;
    }
    return true;
  });
}

// ==========================================
// 8. DASHBOARD RENDERER
// ==========================================
function renderDashboard() {
  const filtered = getFilteredTasks();
  const total = filtered.length;
  const completed = filtered.filter(t => t.status === 'completed').length;
  const pending = total - completed;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  // Streak Count
  document.getElementById('streak-count').textContent = `${state.streak} day${state.streak === 1 ? '' : 's'}`;

  // Tiles
  document.getElementById('stats-total').textContent = total;
  document.getElementById('stats-completed').textContent = completed;
  document.getElementById('stats-pending').textContent = pending;
  document.getElementById('stats-percentage').textContent = `${percent}%`;

  // Mini Urgent priority list (High priority within next 48 hours or overdue)
  const urgentContainer = document.getElementById('urgent-tasks-container');
  urgentContainer.innerHTML = '';
  
  const todayVal = new Date();
  todayVal.setHours(0,0,0,0);
  const fortyEightHours = new Date(todayVal);
  fortyEightHours.setDate(fortyEightHours.getDate() + 2);

  const urgentTasks = state.tasks.filter(t => {
    if (t.status === 'completed') return false;
    if (t.priority !== 'high') return false;
    if (!t.date) return false;
    const taskDate = new Date(t.date);
    return taskDate <= fortyEightHours; // Overdue or next 2 days
  }).sort((a,b) => new Date(a.date) - new Date(b.date));

  if (urgentTasks.length === 0) {
    urgentContainer.innerHTML = `<li class="stat-desc" style="padding: 10px; text-align: center;">No urgent high-priority tasks. Good job! 🏖️</li>`;
  } else {
    urgentTasks.forEach(t => {
      const item = document.createElement('li');
      item.className = 'urgent-item';
      
      const listObj = state.lists.find(l => l.id === t.listId);
      const listLabel = listObj ? `${listObj.emoji} ${listObj.name}` : '🌟 Inbox';
      const isOverdue = new Date(t.date) < todayVal;

      item.innerHTML = `
        <div class="urgent-item-info">
          <span class="urgent-badge" style="background-color: var(--pastel-pink)">HIGH</span>
          <div>
            <p class="urgent-title">${t.title}</p>
            <p class="stat-desc" style="margin-top: 2px;">In Workspace: ${listLabel}</p>
          </div>
        </div>
        <div style="text-align: right;">
          <p class="urgent-due" style="${isOverdue ? 'color: red; font-weight: 700;' : ''}">${isOverdue ? '⚠️ Overdue' : '📅 Due'}: ${t.date}</p>
        </div>
      `;
      // Direct click on urgent task opens edit modal
      item.addEventListener('click', () => openTaskModal(t.id));
      urgentContainer.appendChild(item);
    });
  }

  // Draw Completion rate bar chart (last 7 days completion rate)
  drawWeeklyChart();
}

function drawWeeklyChart() {
  const container = document.getElementById('weekly-chart-container');
  container.innerHTML = '';

  // Get last 7 days names (Mon, Tue...) and date strings
  const last7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
    last7Days.push({ dateStr, dayLabel });
  }

  // Find completions per day
  // For standard mock tracking, we will parse out tasks completed on those dates.
  // Since tasks only have 'due date' in this model, we'll map how many tasks due on those dates are completed.
  // To make it look interactive, let's tally completion of tasks due on each day of the last week.
  const chartData = last7Days.map(day => {
    const tasksOnDay = state.tasks.filter(t => t.date === day.dateStr);
    const completedOnDay = tasksOnDay.filter(t => t.status === 'completed').length;
    return {
      day: day.dayLabel,
      total: tasksOnDay.length,
      completed: completedOnDay
    };
  });

  const width = 360;
  const height = 200;
  const paddingX = 40;
  const paddingY = 30;
  const graphWidth = width - paddingX * 2;
  const graphHeight = height - paddingY * 2;

  // Maximum value for scaling (min 4 to avoid flat chart)
  const maxVal = Math.max(...chartData.map(d => d.completed), 4);

  let svgContent = `<svg class="weekly-svg-chart" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`;
  
  // Base line
  svgContent += `<line x1="${paddingX}" y1="${height - paddingY}" x2="${width - paddingX}" y2="${height - paddingY}" stroke="var(--color-border)" stroke-width="2.5" />`;

  const barWidth = 24;
  const colSpacing = graphWidth / (chartData.length - 1);

  chartData.forEach((d, i) => {
    const x = paddingX + i * colSpacing;
    const barHeight = (d.completed / maxVal) * graphHeight;
    const y = height - paddingY - barHeight;

    // Draw active columns
    if (barHeight > 2) {
      svgContent += `
        <rect class="chart-bar" x="${x - barWidth/2}" y="${y}" width="${barWidth}" height="${barHeight}" />
      `;
    } else {
      // Draw empty slot indicator dot
      svgContent += `
        <circle cx="${x}" cy="${height - paddingY - 10}" r="3" fill="var(--color-foreground-muted)" />
      `;
    }

    // Value on top of bar
    svgContent += `
      <text class="chart-value" x="${x}" y="${y - 8}">${d.completed}</text>
    `;

    // Weekday Label
    svgContent += `
      <text class="chart-label" x="${x}" y="${height - 10}">${d.day}</text>
    `;
  });

  svgContent += `</svg>`;
  container.innerHTML = svgContent;
}

// ==========================================
// 9. KANBAN BOARD RENDERER
// ==========================================
function renderBoard() {
  const filtered = getFilteredTasks();
  
  const colTodo = document.getElementById('cards-todo');
  const colInProgress = document.getElementById('cards-inprogress');
  const colCompleted = document.getElementById('cards-completed');

  colTodo.innerHTML = '';
  colInProgress.innerHTML = '';
  colCompleted.innerHTML = '';

  let todoCount = 0;
  let inProgressCount = 0;
  let completedCount = 0;

  filtered.forEach(task => {
    const card = createTaskCard(task);
    
    if (task.status === 'todo') {
      colTodo.appendChild(card);
      todoCount++;
    } else if (task.status === 'in-progress') {
      colInProgress.appendChild(card);
      inProgressCount++;
    } else if (task.status === 'completed') {
      colCompleted.appendChild(card);
      completedCount++;
    }
  });

  document.getElementById('count-todo').textContent = todoCount;
  document.getElementById('count-inprogress').textContent = inProgressCount;
  document.getElementById('count-completed').textContent = completedCount;
}

function createTaskCard(task) {
  const card = document.createElement('div');
  card.className = `task-card ${task.status === 'completed' ? 'completed-card' : ''}`;
  card.setAttribute('draggable', 'true');
  card.setAttribute('data-id', task.id);

  // Drag listeners
  card.addEventListener('dragstart', (e) => {
    card.classList.add('dragging');
    e.dataTransfer.setData('text/plain', task.id);
  });

  card.addEventListener('dragend', () => {
    card.classList.remove('dragging');
  });

  // Header lists metadata tag
  const listObj = state.lists.find(l => l.id === task.listId);
  const listName = listObj ? listObj.name : '🌟 Inbox';
  const listColor = listObj ? listObj.color : 'var(--color-hover-bg)';
  
  const priorityColor = task.priority === 'high' ? 'var(--pastel-pink)' : (task.priority === 'medium' ? 'var(--pastel-orange)' : 'var(--pastel-blue)');
  
  // Progress calculations
  const totalSub = task.subtasks.length;
  const completedSub = task.subtasks.filter(s => s.completed).length;
  const progressPercent = totalSub > 0 ? (completedSub / totalSub) * 100 : 0;
  
  let progressHTML = '';
  if (totalSub > 0) {
    progressHTML = `
      <div class="card-progress-section">
        <div class="progress-text-row">
          <span>Subtasks</span>
          <span>${completedSub}/${totalSub}</span>
        </div>
        <div class="progress-bar-container">
          <div class="progress-bar-fill" style="width: ${progressPercent}%; background-color: ${listColor}"></div>
        </div>
      </div>
    `;
  }

  // Tags list
  let tagsHTML = '';
  if (task.tags && task.tags.length > 0) {
    tagsHTML = `<div class="card-tags">`;
    task.tags.forEach(tag => {
      if (tag.trim()) {
        tagsHTML += `<span class="tag-badge">🏷️ ${tag.trim()}</span>`;
      }
    });
    tagsHTML += `</div>`;
  }

  card.innerHTML = `
    <div class="card-header-row">
      <span class="card-list-tag" style="background-color: ${listColor}">${listName}</span>
      <span class="card-priority-dot" style="background-color: ${priorityColor}" title="${task.priority} Priority"></span>
    </div>
    
    <h4 class="card-title">${task.title}</h4>
    ${task.desc ? `<p class="card-description">${task.desc}</p>` : ''}
    
    ${progressHTML}
    ${tagsHTML}

    <div class="card-footer-row">
      <span class="card-due-date">📅 ${task.date}</span>
      <div class="card-actions">
        <button class="card-action-btn edit-btn" title="Edit Task">✏️</button>
        <button class="card-action-btn delete-btn" title="Delete Task">🗑️</button>
      </div>
    </div>
  `;

  // Action listeners
  card.querySelector('.edit-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    openTaskModal(task.id);
  });

  card.querySelector('.delete-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    deleteTask(task.id);
  });

  card.addEventListener('click', () => {
    openTaskModal(task.id);
  });

  return card;
}

// Kanban drag drop area listeners
const columns = document.querySelectorAll('.kanban-column');
columns.forEach(col => {
  const container = col.querySelector('.kanban-cards-container');
  
  col.addEventListener('dragover', (e) => {
    e.preventDefault();
    container.classList.add('drag-over');
  });

  col.addEventListener('dragleave', () => {
    container.classList.remove('drag-over');
  });

  col.addEventListener('drop', (e) => {
    e.preventDefault();
    container.classList.remove('drag-over');
    const taskId = e.dataTransfer.getData('text/plain');
    const targetStatus = col.getAttribute('data-status');
    
    const task = state.tasks.find(t => t.id === taskId);
    if (task && task.status !== targetStatus) {
      task.status = targetStatus;
      
      if (targetStatus === 'completed') {
        playSuccess();
        triggerConfetti();
        setMascotMood('happy');
        recordTaskCompletion();
      } else {
        playPop();
      }
      
      saveState();
      renderCurrentView();
    }
  });
});

// ==========================================
// 10. LIST ACCORDION RENDERER
// ==========================================
function renderList() {
  const accordion = document.getElementById('list-view-accordion');
  accordion.innerHTML = '';

  const filtered = getFilteredTasks();

  // Custom function to create and render a group of lists
  const renderListGroup = (listId, listName, listEmoji, listColor) => {
    const listTasks = filtered.filter(t => t.listId === listId);
    
    const groupCard = document.createElement('div');
    groupCard.className = 'list-group-card';
    groupCard.style.setProperty('--list-group-color', listColor);

    const completedCount = listTasks.filter(t => t.status === 'completed').length;
    const totalCount = listTasks.length;

    groupCard.innerHTML = `
      <div class="list-group-header">
        <div class="list-group-title-side">
          <span class="list-group-emoji">${listEmoji}</span>
          <span class="list-group-name">${listName}</span>
        </div>
        <div class="list-group-stats">
          <span class="list-count-badge">${completedCount}/${totalCount} done</span>
          <span class="list-arrow">▼</span>
        </div>
      </div>
      <div class="list-group-tasks-container">
        <div class="list-tasks-table">
          <!-- Tasks inject here -->
        </div>
      </div>
    `;

    // Collapsible accordion action
    const header = groupCard.querySelector('.list-group-header');
    header.addEventListener('click', () => {
      playPop();
      groupCard.classList.toggle('collapsed');
    });

    const tasksContainer = groupCard.querySelector('.list-tasks-table');
    if (listTasks.length === 0) {
      tasksContainer.innerHTML = `<p class="stat-desc" style="padding: 10px; text-align: center;">No tasks in this list. Click + Add Task! ☀️</p>`;
    } else {
      listTasks.forEach(task => {
        const row = document.createElement('div');
        row.className = `list-task-row ${task.status === 'completed' ? 'completed' : ''}`;
        
        row.innerHTML = `
          <div class="list-task-left">
            <input type="checkbox" class="task-checkbox-custom" ${task.status === 'completed' ? 'checked' : ''}>
            <span class="list-task-title">${task.title}</span>
          </div>
          <div class="list-task-meta">
            <span class="urgent-badge" style="background-color: ${task.priority === 'high' ? 'var(--pastel-pink)' : (task.priority === 'medium' ? 'var(--pastel-orange)' : 'var(--pastel-blue)')}">${task.priority.toUpperCase()}</span>
            <span class="stat-desc">📅 ${task.date}</span>
            <div class="card-actions">
              <button class="card-action-btn edit-row-btn">✏️</button>
              <button class="card-action-btn delete-row-btn">🗑️</button>
            </div>
          </div>
        `;

        // Checkbox complete/incomplete action
        const cb = row.querySelector('.task-checkbox-custom');
        cb.addEventListener('change', (e) => {
          task.status = e.target.checked ? 'completed' : 'todo';
          
          if (task.status === 'completed') {
            playSuccess();
            triggerConfetti();
            setMascotMood('happy');
            recordTaskCompletion();
          } else {
            playPop();
          }

          saveState();
          // Short timeout to let completion visual set
          setTimeout(() => {
            renderCurrentView();
          }, 200);
        });

        // Edit/Delete click handlers
        row.querySelector('.edit-row-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          openTaskModal(task.id);
        });
        row.querySelector('.delete-row-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          deleteTask(task.id);
        });
        row.querySelector('.list-task-title').addEventListener('click', () => {
          openTaskModal(task.id);
        });

        tasksContainer.appendChild(row);
      });
    }

    accordion.appendChild(groupCard);
  };

  // 1. Group active lists
  if (state.activeListId) {
    const listObj = state.lists.find(l => l.id === state.activeListId);
    if (listObj) {
      renderListGroup(listObj.id, listObj.name, listObj.emoji, listObj.color);
    }
  } else {
    // Render "Inbox / Unassigned" first if there are unassigned tasks
    const unassignedTasks = filtered.filter(t => !t.listId);
    if (unassignedTasks.length > 0 || state.lists.length === 0) {
      renderListGroup(null, 'Inbox 📥', '📥', 'var(--color-hover-bg)');
    }

    // Render individual lists
    state.lists.forEach(lst => {
      renderListGroup(lst.id, lst.name, lst.emoji, lst.color);
    });
  }
}

// ==========================================
// 11. CALENDAR RENDERER
// ==========================================
const calPrevMonth = document.getElementById('cal-prev-month');
const calNextMonth = document.getElementById('cal-next-month');
const calMonthYearLabel = document.getElementById('calendar-month-year');
const calDaysContainer = document.getElementById('calendar-days-container');

calPrevMonth.addEventListener('click', () => {
  playPop();
  calendarDate.setMonth(calendarDate.getMonth() - 1);
  renderCalendar();
});

calNextMonth.addEventListener('click', () => {
  playPop();
  calendarDate.setMonth(calendarDate.getMonth() + 1);
  renderCalendar();
});

function renderCalendar() {
  calDaysContainer.innerHTML = '';
  
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();
  
  // Header Month Year text
  calMonthYearLabel.textContent = calendarDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  // First day of target month (0: Sunday, 1: Monday...)
  const firstDayIndex = new Date(year, month, 1).getDay();
  // Total days in target month
  const totalDays = new Date(year, month + 1, 0).getDate();
  // Total days in previous month
  const prevMonthTotalDays = new Date(year, month, 0).getDate();

  // 1. Render tail of previous month
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    const dayNum = prevMonthTotalDays - i;
    const cellDate = new Date(year, month - 1, dayNum);
    const dateStr = cellDate.toISOString().split('T')[0];
    createDayCell(dayNum, dateStr, true);
  }

  // 2. Render target month days
  const todayStr = getOffsetDateString(0);
  for (let d = 1; d <= totalDays; d++) {
    const cellDate = new Date(year, month, d);
    // Safe ISO calculation respecting timezone shifts
    const dateStr = cellDate.getFullYear() + '-' + String(cellDate.getMonth() + 1).padStart(2, '0') + '-' + String(cellDate.getDate()).padStart(2, '0');
    const isToday = dateStr === todayStr;
    createDayCell(d, dateStr, false, isToday);
  }

  // 3. Render beginning of next month (fill up to 42 grids)
  const remainingCells = 42 - calDaysContainer.children.length;
  for (let d = 1; d <= remainingCells; d++) {
    const cellDate = new Date(year, month + 1, d);
    const dateStr = cellDate.toISOString().split('T')[0];
    createDayCell(d, dateStr, true);
  }
}

function createDayCell(dayNumber, dateString, isOtherMonth, isToday = false) {
  const cell = document.createElement('div');
  cell.className = `calendar-day-cell ${isOtherMonth ? 'other-month' : ''} ${isToday ? 'today' : ''}`;
  cell.setAttribute('data-date', dateString);

  cell.innerHTML = `
    <span class="calendar-day-number">${dayNumber}</span>
    <div class="calendar-tasks-list"></div>
  `;

  // Draw day tasks tags
  const dayTasks = state.tasks.filter(t => t.date === dateString);
  const tasksList = cell.querySelector('.calendar-tasks-list');

  dayTasks.forEach(task => {
    const listObj = state.lists.find(l => l.id === task.listId);
    const badgeColor = listObj ? listObj.color : 'var(--color-hover-bg)';
    
    const tag = document.createElement('div');
    tag.className = `calendar-task-tag ${task.status === 'completed' ? 'completed' : ''}`;
    tag.style.backgroundColor = badgeColor;
    tag.style.color = '#000000'; // high contrast black
    tag.textContent = task.title;
    
    tag.addEventListener('click', (e) => {
      e.stopPropagation();
      openTaskModal(task.id);
    });

    tasksList.appendChild(tag);
  });

  // Click on date cell to Add Task prefilled for that day!
  cell.addEventListener('click', () => {
    openTaskModal('', dateString);
  });

  calDaysContainer.appendChild(cell);
}

// ==========================================
// 12. TASK MODAL (ADD & EDIT)
// ==========================================
const taskModal = document.getElementById('task-modal');
const taskForm = document.getElementById('task-form');
const btnNewTask = document.getElementById('btn-new-task');
const closeTaskModal = document.getElementById('close-task-modal');
const btnCancelTask = document.getElementById('btn-cancel-task');
const subtaskListContainer = document.getElementById('subtask-list-container');
const btnAddSubtask = document.getElementById('btn-add-subtask');
const newSubtaskInput = document.getElementById('new-subtask-input');
const taskListSelect = document.getElementById('task-list-select');

btnNewTask.addEventListener('click', () => openTaskModal());
closeTaskModal.addEventListener('click', hideTaskModal);
btnCancelTask.addEventListener('click', hideTaskModal);

function openTaskModal(taskId = '', prefillDate = '') {
  playPop();
  taskForm.reset();
  tempSubtasks = [];
  renderTempSubtasks();

  // Populate Lists selector dropdown
  taskListSelect.innerHTML = `<option value="">📥 Inbox / Unassigned</option>`;
  state.lists.forEach(l => {
    taskListSelect.innerHTML += `<option value="${l.id}">${l.emoji} ${l.name}</option>`;
  });

  const modalTitle = document.getElementById('task-modal-title');
  const editIdInput = document.getElementById('task-edit-id');
  const dateInput = document.getElementById('task-date');

  // Default date
  dateInput.value = prefillDate || getOffsetDateString(0);

  if (taskId) {
    // EDIT MODE
    const task = state.tasks.find(t => t.id === taskId);
    if (!task) return;

    modalTitle.textContent = "Edit Task";
    editIdInput.value = task.id;
    document.getElementById('task-title').value = task.title;
    document.getElementById('task-desc').value = task.desc || '';
    dateInput.value = task.date;
    document.getElementById('task-priority').value = task.priority;
    taskListSelect.value = task.listId || '';
    document.getElementById('task-tags').value = task.tags ? task.tags.join(', ') : '';

    tempSubtasks = task.subtasks ? [...task.subtasks.map(s => ({ ...s }))] : [];
    renderTempSubtasks();
  } else {
    // CREATE MODE
    modalTitle.textContent = "Create Task";
    editIdInput.value = '';
  }

  taskModal.classList.add('active');
  document.getElementById('task-title').focus();
}

function hideTaskModal() {
  playPop();
  taskModal.classList.remove('active');
}

// Add subtask to temp builder list
btnAddSubtask.addEventListener('click', addSubtaskItem);
newSubtaskInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addSubtaskItem();
  }
});

function addSubtaskItem() {
  const text = newSubtaskInput.value.trim();
  if (text) {
    playPop();
    tempSubtasks.push({ text: text, completed: false });
    newSubtaskInput.value = '';
    renderTempSubtasks();
  }
}

function renderTempSubtasks() {
  subtaskListContainer.innerHTML = '';
  tempSubtasks.forEach((sub, index) => {
    const li = document.createElement('li');
    li.className = 'subtask-build-item';
    li.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        <input type="checkbox" ${sub.completed ? 'checked' : ''} style="cursor:pointer;">
        <span class="subtask-build-text ${sub.completed ? 'completed' : ''}" style="${sub.completed ? 'text-decoration:line-through;opacity:0.6;' : ''}">${sub.text}</span>
      </div>
      <button type="button" class="card-action-btn" style="color:var(--pastel-pink);font-weight:700;">✕</button>
    `;

    // Toggle subtask completion inside modal
    li.querySelector('input').addEventListener('change', (e) => {
      playPop();
      sub.completed = e.target.checked;
      renderTempSubtasks();
    });

    // Remove subtask
    li.querySelector('button').addEventListener('click', () => {
      playPop();
      tempSubtasks.splice(index, 1);
      renderTempSubtasks();
    });

    subtaskListContainer.appendChild(li);
  });
}

// Submit Task Form
taskForm.addEventListener('submit', (e) => {
  e.preventDefault();

  const editId = document.getElementById('task-edit-id').value;
  const title = document.getElementById('task-title').value.trim();
  const desc = document.getElementById('task-desc').value.trim();
  const date = document.getElementById('task-date').value;
  const priority = document.getElementById('task-priority').value;
  const listId = taskListSelect.value || null;
  const tagsStr = document.getElementById('task-tags').value;
  const tags = tagsStr.split(',').map(t => t.trim()).filter(t => t.length > 0);

  if (editId) {
    // Update existing task
    const task = state.tasks.find(t => t.id === editId);
    if (task) {
      task.title = title;
      task.desc = desc;
      task.date = date;
      task.priority = priority;
      task.listId = listId;
      task.tags = tags;
      task.subtasks = [...tempSubtasks];
    }
  } else {
    // Add new task
    const newTask = {
      id: 'tsk-' + Date.now(),
      title,
      desc,
      date,
      priority,
      listId,
      tags,
      subtasks: [...tempSubtasks],
      status: 'todo'
    };
    state.tasks.push(newTask);
  }

  playSuccess();
  saveState();
  hideTaskModal();
  renderCurrentView();
});

// Delete Task Action
function deleteTask(taskId) {
  playPop();
  if (confirm("Are you sure you want to delete this cute task? 🥺")) {
    state.tasks = state.tasks.filter(t => t.id !== taskId);
    playPop();
    saveState();
    renderCurrentView();
  }
}

// ==========================================
// 13. LIST MODAL (CREATE CATEGORY)
// ==========================================
const listModal = document.getElementById('list-modal');
const listForm = document.getElementById('list-form');
const btnAddList = document.getElementById('btn-add-list');
const closeListModal = document.getElementById('close-list-modal');
const btnCancelList = document.getElementById('btn-cancel-list');

btnAddList.addEventListener('click', () => {
  playPop();
  listForm.reset();
  
  // Set first options as default active state
  document.querySelectorAll('.emoji-opt').forEach(opt => opt.classList.remove('active'));
  document.querySelector('.emoji-opt[data-emoji="🌸"]').classList.add('active');
  
  document.querySelectorAll('.color-opt').forEach(opt => opt.classList.remove('active'));
  document.querySelector('.color-opt[data-color="var(--pastel-pink)"]').classList.add('active');

  listModal.classList.add('active');
  document.getElementById('list-name').focus();
});

closeListModal.addEventListener('click', hideListModal);
btnCancelList.addEventListener('click', hideListModal);

function hideListModal() {
  playPop();
  listModal.classList.remove('active');
}

// Emoji picker options listeners
const emojiOpts = document.querySelectorAll('.emoji-opt');
emojiOpts.forEach(opt => {
  opt.addEventListener('click', () => {
    playPop();
    emojiOpts.forEach(o => o.classList.remove('active'));
    opt.classList.add('active');
  });
});

// Accent color options listeners
const colorOpts = document.querySelectorAll('.color-opt');
colorOpts.forEach(opt => {
  opt.addEventListener('click', () => {
    playPop();
    colorOpts.forEach(o => o.classList.remove('active'));
    opt.classList.add('active');
  });
});

function hideListModal() {
  listModal.classList.remove('active');
}

// Submit List Form
listForm.addEventListener('submit', (e) => {
  e.preventDefault();

  const name = document.getElementById('list-name').value.trim();
  const emoji = document.querySelector('.emoji-opt.active').getAttribute('data-emoji');
  const color = document.querySelector('.color-opt.active').getAttribute('data-color');

  const newList = {
    id: 'lst-' + Date.now(),
    name: name + ' ' + emoji,
    emoji,
    color
  };

  state.lists.push(newList);
  playSuccess();
  saveState();
  hideListModal();
  renderCurrentView();
});

// ==========================================
// 14. INITIALIZATION
// ==========================================
loadState();
renderCurrentView();
setMascotMood('default');
