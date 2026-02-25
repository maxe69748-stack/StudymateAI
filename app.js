/* ═══════════════════════════════════════════
   StudAI — app.js  (Glif API Version)
   ═══════════════════════════════════════════ */

// ╔══════════════════════════════════════════════════════╗
// ║  🔑 ตั้งค่า Glif API ที่นี่                          ║
// ║                                                      ║
// ║  TOKEN : ใส่ Glif Token ของคุณ                       ║
// ║  GLIF_CHAT_ID : ID ของ Glif ที่ใช้สำหรับแชท         ║
// ║  GLIF_FLASH_ID: ID ของ Glif ที่ใช้สร้าง Flashcard   ║
// ║                                                      ║
// ║  หา Glif ID ได้จาก URL ของ Glif เช่น               ║
// ║  glif.app/glifs/cm1234abc → ID = cm1234abc           ║
// ╚══════════════════════════════════════════════════════╝

const GLIF_TOKEN     = 'glif_809d012a5b4532a7f745718da285cda712a4e9103a665bec9535d3cf33713f0c';   // ← ใส่ Token ของคุณตรงนี้
const GLIF_CHAT_ID   = 'YqeKOMObpG20P7I6mvo0eT4r8MElLr';  // Glif Chat (ตัวอย่าง)
const GLIF_FLASH_ID  = 'YqeKOMObpG20P7I6mvo0eT4r8MElLr';  // Glif Flashcard (ตัวอย่าง)

const GLIF_API_URL   = 'https://simple-api.glif.app';

// ── STATE ──────────────────────────────────
let currentUser = null;
let chatHistory = [];
let flashcards  = [];
let notes       = [];
let chatCount   = 0;

// ── INIT ────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  const raw = sessionStorage.getItem('studai_user');
  if (!raw) { window.location.href = 'index.html'; return; }
  currentUser = JSON.parse(raw);

  const initial = currentUser.name ? currentUser.name[0].toUpperCase() : '?';
  document.getElementById('sideAvatar').textContent     = initial;
  document.getElementById('sideUserName').textContent   = currentUser.name;
  document.getElementById('profileAvatar').textContent  = initial;
  document.getElementById('profileName').textContent    = currentUser.name;
  document.getElementById('profileEmail').textContent   = currentUser.email;
  document.getElementById('profileJoined').textContent  = currentUser.joined || 'ไม่ทราบ';

  loadUserData();
});

// ── LOAD / SAVE ─────────────────────────────
function loadUserData() {
  const key  = `studai_data_${currentUser.email}`;
  const data = JSON.parse(localStorage.getItem(key) || '{}');
  notes       = data.notes       || [];
  flashcards  = data.flashcards  || [];
  chatCount   = data.chatCount   || 0;
  chatHistory = data.chatHistory || [];
  updateStats();
  renderNotes();
  renderCards();
  chatHistory.forEach(m => appendMsg(m.role, m.text, false));
}

function saveUserData() {
  if (!currentUser) return;
  localStorage.setItem(`studai_data_${currentUser.email}`,
    JSON.stringify({ notes, flashcards, chatCount, chatHistory }));
  updateStats();
}

function updateStats() {
  document.getElementById('stChat').textContent     = chatCount;
  document.getElementById('stCard').textContent     = flashcards.length;
  document.getElementById('stNote').textContent     = notes.length;
  document.getElementById('cardCount').textContent  = flashcards.length;
}

// ── NAVIGATION ──────────────────────────────
const pageTitles = {
  home:      { title: 'Dashboard',   sub: '' },
  tutor:     { title: 'AI ติวเตอร์',  sub: 'ถามได้ทุกวิชา ทุกเวลา' },
  flashcard: { title: 'Flashcard',   sub: 'สร้างการ์ดทบทวนด้วย AI' },
  notes:     { title: 'คลังโน้ต',    sub: 'จัดเก็บสรุปเนื้อหาของคุณ' },
  profile:   { title: 'โปรไฟล์',     sub: 'ข้อมูลบัญชีของคุณ' },
};

function showPage(id, el) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + id)?.classList.add('active');
  el?.classList.add('active');
  const info = pageTitles[id];
  document.getElementById('pageTitle').textContent    = info?.title || 'Dashboard';
  document.getElementById('pageSubtitle').textContent =
    id === 'home' ? `ยินดีต้อนรับ, ${currentUser?.name || ''}!` : (info?.sub || '');
}

// ── LOGOUT ──────────────────────────────────
function doLogout() {
  sessionStorage.removeItem('studai_user');
  window.location.href = 'index.html';
}

// ── TOAST ───────────────────────────────────
function toast(msg, type = 'info') {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`; t.textContent = msg;
  c.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 3200);
}

// ════════════════════════════════════════════
//  🤖 GLIF API HELPER
//  Glif Simple API: POST https://simple-api.glif.app
//  Body: { "id": "GLIF_ID", "inputs": ["input1", "input2", ...] }
//  Response: { "output": "text result", "error": "..." }
// ════════════════════════════════════════════
async function callGlif(glifId, inputs) {
  const res = await fetch(GLIF_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${GLIF_TOKEN}`
    },
    body: JSON.stringify({ id: glifId, inputs })
  });

  // Glif always returns 200 — check error field
  const data = await res.json();

  if (data.error) {
    throw new Error(data.error);
  }

  return data.output || '';
}

// ── CHAT ────────────────────────────────────
async function sendMsg() {
  const el  = document.getElementById('chatInput');
  const txt = el.value.trim();
  if (!txt) return;
  el.value = ''; el.style.height = 'auto';

  document.getElementById('chatHints').style.display = 'none';
  appendMsg('user', txt, true);
  chatCount++;

  const tid = addTyping();

  try {
    // สร้าง context จากประวัติการสนทนา (เพื่อให้ AI จำบริบทได้)
    const historyText = chatHistory
      .slice(-10)
      .map(m => `${m.role === 'user' ? 'นักเรียน' : 'AI ติวเตอร์'}: ${m.text}`)
      .join('\n');

    const systemPrompt = `คุณคือ "StudAI Tutor" AI ติวเตอร์สำหรับนักเรียนไทย
กฎการตอบ:
- ใช้ภาษาไทยเป็นหลัก เป็นกันเอง อธิบายชัดเจน เข้าใจง่าย
- ถ้าอธิบายสูตร/ขั้นตอน ให้แบ่งเป็นข้อๆ พร้อมยกตัวอย่าง
- ถ้าถามการบ้าน แนะแนวทางได้ แต่ไม่เฉลยตรงๆ
- ใช้ emoji ประกอบบ้างเพื่อทำให้สนุก`;

    // ส่งไปยัง Glif: [systemPrompt, historyContext, userMessage]
    const fullInput = historyText
      ? `${systemPrompt}\n\nประวัติการสนทนา:\n${historyText}\n\nคำถามล่าสุด: ${txt}`
      : `${systemPrompt}\n\nคำถาม: ${txt}`;

    const reply = await callGlif(GLIF_CHAT_ID, [fullInput]);

    removeTyping(tid);
    appendMsg('assistant', reply, true);
  } catch (e) {
    removeTyping(tid);
    appendMsg('assistant', `❌ เกิดข้อผิดพลาด: ${e.message || 'ลองใหม่อีกครั้ง'}`, true);
    console.error('Glif Error:', e);
  }
  saveUserData();
}

function appendMsg(role, text, save = true) {
  const wrap = document.getElementById('chatMsgs');
  const div  = document.createElement('div');
  div.className = `msg ${role === 'user' ? 'user' : 'ai'}`;
  const now = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  const av  = role === 'user' ? (currentUser?.name?.[0]?.toUpperCase() || '?') : '🤖';
  div.innerHTML = `
    <div class="msg-av">${av}</div>
    <div>
      <div class="msg-body">${text.replace(/\n/g, '<br>')}</div>
      <div class="msg-time">${now}</div>
    </div>`;
  wrap.appendChild(div);
  wrap.scrollTop = wrap.scrollHeight;
  if (save) {
    chatHistory.push({ role, text });
    if (chatHistory.length > 60) chatHistory = chatHistory.slice(-60);
  }
}

function addTyping() {
  const wrap = document.getElementById('chatMsgs');
  const div  = document.createElement('div');
  const id   = 'typing_' + Date.now();
  div.className = 'msg ai'; div.id = id;
  div.innerHTML = `<div class="msg-av">🤖</div><div><div class="msg-body"><div class="typing-dots"><span></span><span></span><span></span></div></div></div>`;
  wrap.appendChild(div);
  wrap.scrollTop = wrap.scrollHeight;
  return id;
}
function removeTyping(id) { document.getElementById(id)?.remove(); }

function clearChat() {
  document.getElementById('chatMsgs').innerHTML = `
    <div class="msg ai">
      <div class="msg-av">🤖</div>
      <div>
        <div class="msg-body">แชทถูกล้างแล้วครับ 🧹 ถามอะไรมาได้เลย!</div>
        <div class="msg-time">ตอนนี้</div>
      </div>
    </div>`;
  chatHistory = [];
  document.getElementById('chatHints').style.display = 'flex';
  saveUserData();
}

function useHint(el) {
  const text = el.textContent.replace(/^[^\s]+\s/, '');
  document.getElementById('chatInput').value = text;
  document.getElementById('chatInput').focus();
}

// ── FLASHCARD ───────────────────────────────
async function genCards() {
  const text = document.getElementById('fcInput').value.trim();
  if (!text) { toast('⚠️ กรุณาใส่เนื้อหาก่อน', 'error'); return; }

  const btn = document.getElementById('genBtn');
  btn.innerHTML = '<span class="loader"></span> กำลังสร้าง...';
  btn.disabled  = true;

  try {
    const prompt = `สร้าง flashcard จากเนื้อหานี้และตอบกลับเป็น JSON เท่านั้น รูปแบบ: {"cards":[{"q":"คำถาม","a":"คำตอบสั้นๆ","subject":"วิชา"}]} สร้าง 4-6 การ์ด

เนื้อหา:
${text}`;

    const raw = await callGlif(GLIF_FLASH_ID, [prompt]);

    // ล้าง markdown code block ออกก่อน parse
    const cleaned = raw.replace(/```json|```/g, '').trim();
    const parsed  = JSON.parse(cleaned);
    const cards   = parsed.cards || (Array.isArray(parsed) ? parsed : []);

    cards.forEach(c =>
      flashcards.push({ id: Date.now() + Math.random(), q: c.q, a: c.a, subject: c.subject || 'ทั่วไป' })
    );

    document.getElementById('fcInput').value = '';
    saveUserData(); renderCards();
    toast(`✅ สร้าง ${cards.length} Flashcard สำเร็จ!`, 'success');
  } catch (e) {
    toast(`❌ เกิดข้อผิดพลาด: ${e.message}`, 'error');
    console.error(e);
  }
  btn.innerHTML = '✨ สร้างการ์ด'; btn.disabled = false;
}

function renderCards() {
  const grid = document.getElementById('fcGrid');
  document.getElementById('cardCount').textContent = flashcards.length;
  if (!flashcards.length) {
    grid.innerHTML = `<div class="empty-state"><div class="empty-icon">🃏</div><h3>ยังไม่มี Flashcard</h3><p>วางเนื้อหาแล้วกด ✨ สร้างการ์ด</p></div>`;
    return;
  }
  grid.innerHTML = flashcards.map((c, i) => `
    <div class="flip-card" onclick="this.classList.toggle('flipped')">
      <div class="flip-inner">
        <div class="flip-front">
          <div class="fc-label">❓ คำถาม</div>
          <div class="fc-text">${c.q}</div>
          <div class="fc-hint">👆 คลิกเพื่อดูคำตอบ • <span class="badge badge-teal">${c.subject || 'ทั่วไป'}</span></div>
        </div>
        <div class="flip-back">
          <div class="fc-label">✅ คำตอบ</div>
          <div class="fc-text">${c.a}</div>
          <div class="fc-actions">
            <button class="fc-del" onclick="event.stopPropagation();delCard(${i})">🗑 ลบ</button>
          </div>
        </div>
      </div>
    </div>`).join('');
}

function delCard(i)   { flashcards.splice(i, 1); saveUserData(); renderCards(); toast('🗑 ลบการ์ดแล้ว'); }
function clearCards() { if (!flashcards.length) return; flashcards = []; saveUserData(); renderCards(); toast('🗑 ล้าง Flashcard ทั้งหมดแล้ว'); }

// ── NOTES ───────────────────────────────────
function openNoteModal() {
  ['noteTitle','noteSubject','noteBody'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('noteModal').classList.add('open');
  setTimeout(() => document.getElementById('noteTitle').focus(), 200);
}
function closeNoteModal() { document.getElementById('noteModal').classList.remove('open'); }

function saveNote() {
  const title   = document.getElementById('noteTitle').value.trim();
  const subject = document.getElementById('noteSubject').value.trim();
  const body    = document.getElementById('noteBody').value.trim();
  if (!title || !body) { toast('⚠️ กรุณากรอกชื่อและเนื้อหาโน้ต', 'error'); return; }
  notes.unshift({
    id: Date.now(), title, subject, body,
    date: new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })
  });
  saveUserData(); renderNotes(); closeNoteModal();
  toast('✅ บันทึกโน้ตแล้ว!', 'success');
}

function renderNotes() {
  const q = (document.getElementById('noteSearch')?.value || '').toLowerCase();
  const filtered = notes.filter(n =>
    n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || (n.subject || '').toLowerCase().includes(q)
  );
  const grid = document.getElementById('notesGrid');
  if (!filtered.length) {
    grid.innerHTML = notes.length
      ? `<div class="empty-state"><div class="empty-icon">🔍</div><h3>ไม่พบโน้ตที่ค้นหา</h3></div>`
      : `<div class="empty-state"><div class="empty-icon">📝</div><h3>ยังไม่มีโน้ต</h3><p>กด + เพิ่มโน้ต เพื่อเริ่มต้น</p></div>`;
    return;
  }
  grid.innerHTML = filtered.map(n => `
    <div class="note-card">
      <div class="note-top">
        <div class="note-title">${n.title}</div>
        <button class="note-del" onclick="delNote(${n.id})">✕</button>
      </div>
      <div class="note-body">${n.body.length > 130 ? n.body.slice(0, 130) + '...' : n.body}</div>
      <div class="note-footer">
        <span class="note-date">📅 ${n.date}</span>
        ${n.subject ? `<span class="badge badge-gold">${n.subject}</span>` : ''}
      </div>
    </div>`).join('');
}

function delNote(id) { notes = notes.filter(n => n.id !== id); saveUserData(); renderNotes(); toast('🗑 ลบโน้ตแล้ว'); }