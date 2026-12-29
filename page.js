// Runs on Zeta's own page, outside the chat iframe. The iframe can't read this page,
// so this shares what it sees through extension storage:
//   headerBottom: where the room header ends (the sidebar starts below it)
//   room: the open room id
//   casts[plot]: characters from the plot profile page /plots/<plot>/profile (name, picture, original intro)
//   roomPlot[room]: which plot a room belongs to, learned when its profile opens with ?fromRoom=true
// It also shows the intros the user edited (edits[plot][name]) on the profile page.
let edits = {};
chrome.storage.local.get({ edits: {} }, v => { edits = v.edits; });
chrome.storage.onChanged.addListener(c => { if (c.edits) edits = c.edits.newValue || {}; });

// Show an edited intro in our own element next to Zeta's, which is hidden, not rewritten:
// changing nodes React owns can crash the page when React updates them.
function showEdit(el, edit) {
  let mine = el.nextElementSibling?.classList.contains('zx-edit') ? el.nextElementSibling : null;
  if (edit == null) {
    mine?.remove();
    el.style.display = '';
    return;
  }
  if (!mine) {
    mine = document.createElement('div');
    mine.className = `zx-edit ${el.className} whitespace-pre-wrap`;
    el.after(mine);
  }
  if (mine.textContent !== edit) mine.textContent = edit;
  el.style.display = 'none';
}

let lastBottom, lastRoom, lastCast = '';
setInterval(() => {
  const h = document.querySelector('[data-testid="chat-header-profile"]');
  const bottom = h ? h.getBoundingClientRect().bottom : 0;
  if (bottom !== lastBottom) chrome.storage.local.set({ headerBottom: (lastBottom = bottom) });

  const roomId = location.pathname.match(/\/rooms\/([^/]+)/)?.[1];
  if (roomId && roomId !== lastRoom) chrome.storage.local.set({ room: (lastRoom = roomId) });

  const plot = location.pathname.match(/\/plots\/([^/]+)\/profile/)?.[1];
  if (!plot) return;

  // ?fromRoom: opened from the last room visited, which is saved in storage (survives a full page load)
  if (new URLSearchParams(location.search).has('fromRoom')) {
    chrome.storage.local.get({ room: '', roomPlot: {}, edits: {} }, v => {
      const r = v.room;
      if (!r || v.roomPlot[r] === plot) return;
      // older versions keyed edits by room; move them to the plot
      const { [r]: oldEdits, ...restEdits } = v.edits;
      chrome.storage.local.set({
        roomPlot: { ...v.roomPlot, [r]: plot },
        edits: oldEdits ? { ...restEdits, [plot]: { ...oldEdits, ...v.edits[plot] } } : v.edits,
      });
    });
  }

  const cast = [];
  // PlotCharacter: one box per character, intro in a single <p>.
  // PlotCharacterAbout: intro inside div[lang] > div, as several <p> or one <pre> block.
  for (const box of document.querySelectorAll('[data-sentry-component="PlotCharacter"], [data-sentry-component="PlotCharacterAbout"]')) {
    const img = box.querySelector('img');
    const name = img?.alt.replace(/^Profile image of /, '');
    const el = box.querySelector(':scope > p, :scope > [lang] > div');
    if (!name || !el) continue;
    const intro = el.tagName === 'P' ? el.textContent : [...el.children].map(b => b.textContent).join('\n') || el.textContent;
    showEdit(el, edits[plot]?.[name]);
    cast.push({ name, src: img.src, intro });
  }
  const json = plot + JSON.stringify(cast);
  if (cast.length && json !== lastCast) {
    lastCast = json;
    chrome.storage.local.get({ casts: {} }, v => chrome.storage.local.set({ casts: { ...v.casts, [plot]: cast } }));
  }
}, 500);
