const CHAT = '.chat';  // every message text box (newest AI reply sits in a swiper, without the message- id)
// narration is a separate gray box (.bg-gray-main with a ≡ icon); hide its padded row so no gap is left
const NARRATION = '.px-2.py-3:has(> .bg-gray-main .chat)';
// the chat lives in a frame.pingpong.ai iframe; only act when Zeta is the host page
const inRoom = () => location.hash.includes('host=https%3A%2F%2Fzeta-ai.io');

let s = { size: 16, hideNarration: false };
const style = document.createElement('style');
document.documentElement.append(style);

function apply() {
  style.textContent = !inRoom() ? '' :
    `${CHAT}, ${CHAT} * { font-size: ${s.size}px !important; line-height: 1.5 !important; }` +
    (s.hideNarration ? `${NARRATION} { display: none !important; }` : '');
}

const panel = document.createElement('div');
panel.style.cssText =
  'position:fixed;z-index:2147483647;top:0;right:0;height:100%;width:240px;box-sizing:border-box;' +
  'background:#222;color:#fff;padding:20px 16px;font:14px sans-serif;box-shadow:-4px 0 16px #0008;' +
  'transform:translateX(100%);visibility:hidden;transition:transform .2s,visibility .2s;overflow-y:auto';
// visibility keeps the hidden sidebar out of keyboard focus
const show = open => {
  // start below Zeta's header (measured by page.js) so the room title stays visible
  if (open) chrome.storage.local.get({ headerBottom: 0 }, ({ headerBottom: top }) => {
    panel.style.top = top + 'px';
    panel.style.height = `calc(100% - ${top}px)`;
  });
  panel.style.transform = open ? 'none' : 'translateX(100%)';
  panel.style.visibility = open ? 'visible' : 'hidden';
};
panel.innerHTML = `
  <label style="font-size:14px">글씨 크기: <span id="zx-v" style="font-size:14px"></span>px<br>
    <input id="zx-size" type="range" min="10" max="32" style="width:100%"></label>
  <label style="display:block;margin-top:12px;font-size:14px">
    <input id="zx-hide" type="checkbox"> 설명(지문) 숨기기</label>
  <details style="margin-top:16px">
    <summary style="cursor:pointer;font-size:14px">캐릭터 (<span id="zx-count">0</span>)</summary>
    <div id="zx-hint" style="margin-top:8px;font-size:12px;line-height:1.5;opacity:.7"></div>
    <div id="zx-chars"></div>
  </details>`;
document.documentElement.append(panel);
const $ = id => panel.querySelector('#' + id);

function sync() {
  $('zx-size').value = s.size;
  $('zx-v').textContent = s.size;
  $('zx-hide').checked = s.hideNarration;
}

panel.addEventListener('input', e => {
  if (e.target.closest('#zx-chars')) return; // rename boxes save themselves
  s = { size: +$('zx-size').value, hideNarration: $('zx-hide').checked };
  chrome.storage.local.set(s);
  apply();
  sync();
});

// capture phase: the site's own handlers on messages would otherwise swallow the right-click
document.addEventListener('contextmenu', e => {
  if (!inRoom() || e.shiftKey || panel.contains(e.target) || e.target.closest('input, textarea, [contenteditable]')) return;
  e.preventDefault();
  e.stopPropagation();
  sync();
  show(true);
}, true);
// pointerdown, not mousedown: the swipeable latest reply cancels pointerdown, which suppresses mousedown
document.addEventListener('pointerdown', e => { if (e.button === 0 && !panel.contains(e.target)) show(false); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });
// clicks on Zeta's own page (room list) or another room's iframe never reach this frame; losing focus covers them
addEventListener('blur', () => show(false));

chrome.storage.local.get(s, v => { s = v; apply(); });

// Characters of the current room, from chat replies (<img alt="name"> beside a span.caption1 label)
// and from the plot profile, which page.js reads on Zeta's page and saves as casts[plot];
// roomPlot[room] says which plot the open room belongs to.
// Intro edits are saved as edits[plot][name] when 적용 is pressed; page.js shows them in the profile.
// This changes what is shown on screen only, not the setting Zeta's AI uses.
let room = '', plot = '';
let rows = {};
const BTN = 'background:#444;color:#fff;border:1px solid #666;border-radius:4px;padding:3px 10px;font-size:12px;cursor:pointer';

function reset() {
  rows = {};
  $('zx-chars').textContent = '';
  $('zx-count').textContent = 0;
}

function scan() {
  if (!inRoom()) return;
  for (const img of document.querySelectorAll('img[alt]')) {
    if (img.alt && !rows[img.alt] && img.nextElementSibling?.querySelector('span.caption1')) addRow(img.alt, img.src);
  }
}

function addRow(name, src) {
  const row = document.createElement('div');
  row.style.cssText = 'margin-top:12px';
  row.innerHTML = `<div style="display:flex;align-items:center;gap:8px">
    <img alt="" style="width:36px;height:36px;border-radius:50%;object-fit:cover;flex-shrink:0">
    <span style="font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span></div>`;
  const pic = row.querySelector('img');
  pic.src = src;
  row.querySelector('span').textContent = name;
  $('zx-chars').append(row);
  rows[name] = { row, pic };
  $('zx-count').textContent = Object.keys(rows).length;
}

function addEditor(r, name, original, edited) {
  const box = document.createElement('details');
  box.style.cssText = 'margin:6px 0 0 44px';
  box.innerHTML = `<summary style="cursor:pointer;font-size:12px;opacity:.8">소개</summary>
    <textarea rows="8" style="width:100%;box-sizing:border-box;margin-top:4px;background:#333;color:#fff;border:1px solid #555;border-radius:4px;padding:6px;font-size:12px;line-height:1.5;resize:vertical"></textarea>
    <div style="display:flex;align-items:center;gap:6px;margin-top:4px;flex-wrap:wrap">
      <button type="button" data-act="reset" style="${BTN}">초기화</button>
      <button type="button" data-act="apply" style="${BTN}">적용</button>
      <button type="button" data-act="send" style="${BTN}">바뀐 부분 AI에게 보내기</button>
      <span role="status" style="font-size:11px;opacity:.7"></span></div>`;
  const text = box.querySelector('textarea');
  const status = box.querySelector('[role=status]');
  text.setAttribute('aria-label', `${name} 소개`);
  let saved = edited ?? original; // what 적용 last stored; the send button uses this
  text.value = saved;
  status.textContent = edited == null ? '원본' : '수정본 적용 중';
  text.addEventListener('input', () => { status.textContent = '적용 안 됨'; });
  box.querySelector('[data-act=reset]').onclick = () => {
    text.value = original;
    status.textContent = '원본으로 되돌림 · 적용을 눌러주세요';
  };
  box.querySelector('[data-act=apply]').onclick = () => {
    const at = plot, value = text.value;
    chrome.storage.local.get({ edits: {} }, ({ edits }) => {
      const mine = { ...edits[at] };
      if (value === original) delete mine[name]; else mine[name] = value;
      chrome.storage.local.set({ edits: { ...edits, [at]: mine } }, () => {
        saved = value;
        status.textContent = value === original ? '적용됨 ✓ (원본)' : '적용됨 ✓';
      });
    });
  };
  box.querySelector('[data-act=send]').onclick = () => {
    if (text.value !== saved) return void (status.textContent = '먼저 적용을 눌러주세요');
    const msg = changeMessage(name, original, saved);
    if (!msg) return void (status.textContent = '원본과 바뀐 내용이 없어요');
    if (fillChatInput(msg)) {
      status.textContent = '입력창에 넣었어요 · 확인 후 전송하세요';
      show(false);
    } else {
      navigator.clipboard.writeText(msg).then(
        () => { status.textContent = '입력창을 못 찾아 복사했어요 · 입력창에 붙여넣으세요'; },
        () => { status.textContent = '입력창을 못 찾았어요'; });
    }
  };
  r.row.append(box);
  r.editor = true;
}

// The message lists only lines that differ from Zeta's original intro (blank lines ignored).
function changeMessage(name, original, edited) {
  const lines = t => t.split('\n').map(l => l.trim()).filter(Boolean);
  const before = lines(original), after = lines(edited);
  const added = after.filter(l => !before.includes(l));
  const removed = before.filter(l => !after.includes(l));
  if (!added.length && !removed.length) return '';
  return `(설정 변경) 지금부터 ${name}의 설정을 아래처럼 바꿔서 대화해줘.` +
    (added.length ? `\n\n[바뀐/추가된 설정]\n${added.join('\n')}` : '') +
    (removed.length ? `\n\n[더 이상 적용하지 않을 설정]\n${removed.join('\n')}` : '');
}

// shortcut: the chat box is found as the first textarea outside the sidebar (its HTML wasn't seen); narrow it if this picks the wrong box.
function fillChatInput(msg) {
  const box = [...document.querySelectorAll('textarea, [contenteditable="true"]')].find(el => !panel.contains(el));
  if (!box) return false;
  box.focus();
  if (box.tagName === 'TEXTAREA') {
    // set through the native setter so React notices the new value
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, msg);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    document.execCommand('insertText', false, msg);
  }
  return true;
}

function loadCast() {
  if (!inRoom()) return;
  chrome.storage.local.get({ room: '', roomPlot: {}, casts: {}, edits: {} }, v => {
    // the iframe stays when switching rooms, so drop the previous room's characters
    if (v.room !== room) { room = v.room; reset(); scan(); }
    plot = v.roomPlot[room] || '';
    $('zx-hint').textContent = !plot ? '이 대화방의 캐릭터 정보가 아직 없어요. 대화방 제목을 눌러 프로필을 한 번 열어주세요.'
      : !(v.casts[plot] || []).length ? '프로필에서 캐릭터를 찾지 못했어요. 프로필의 캐릭터 칸까지 내려서 한 번 보여주세요.' : '';
    for (const c of v.casts[plot] || []) {
      if (!rows[c.name]) addRow(c.name, c.src);
      const r = rows[c.name];
      r.pic.src = c.src; // profile picture beats the default chat avatar
      if (c.intro && !r.editor) addEditor(r, c.name, c.intro, v.edits[plot]?.[c.name]);
    }
  });
}
chrome.storage.onChanged.addListener(c => { if (c.casts || c.room || c.roomPlot) loadCast(); });

chrome.storage.local.remove('names'); // name renaming was dropped; clear what the old version saved
if (inRoom()) {
  loadCast();
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true, characterData: true });
}
