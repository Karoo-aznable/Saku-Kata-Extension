// background.js - Saku Kata

// ── SETUP ALARM SAAT EKSTENSI PERTAMA KALI DIINSTALL ──
chrome.runtime.onInstalled.addListener(() => {
  setupDailyAlarm();
});

// ── SETUP ALARM SAAT BROWSER DIBUKA ───────────────────
chrome.runtime.onStartup.addListener(() => {
  setupDailyAlarm();
});

// ── FUNGSI BUKA WINDOW SAKU KATA ───────────────────────
function openSakuKata() {
  const sakuKataUrl = chrome.runtime.getURL('popup/popup.html');

  // Cek apakah window ID tersimpan di storage
  chrome.storage.local.get('sakuKataWindowId', (result) => {
    const savedId = result.sakuKataWindowId;

    if (savedId) {
      // Coba fokus ke window yang tersimpan
      chrome.windows.get(savedId, (win) => {
        if (chrome.runtime.lastError || !win) {
          // Window sudah ditutup, buat baru
          createSakuKataWindow(sakuKataUrl);
        } else {
          // Window masih ada, fokus ke sana
          chrome.windows.update(savedId, { focused: true });
        }
      });
    } else {
      // Belum ada window, buat baru
      createSakuKataWindow(sakuKataUrl);
    }
  });
}

function createSakuKataWindow(url) {
  chrome.windows.getCurrent((currentWindow) => {
    const winWidth = currentWindow.width;
    const winHeight = currentWindow.height;
    const popupWidth = Math.round(winWidth * 0.3);
    const popupHeight = Math.round(winHeight * 0.85);
    const left = currentWindow.left + currentWindow.width - popupWidth - 20;
    const top = currentWindow.top + Math.round((currentWindow.height - popupHeight) / 2);

    chrome.windows.create({
      url: url,
      type: 'popup',
      width: popupWidth,
      height: popupHeight,
      left: left,
      top: top
    }, (win) => {
      // Simpan ID window yang baru dibuat
      chrome.storage.local.set({ sakuKataWindowId: win.id });
    });
  });
}

// Saat window ditutup, hapus ID dari storage
chrome.windows.onRemoved.addListener((windowId) => {
  chrome.storage.local.get('sakuKataWindowId', (result) => {
    if (result.sakuKataWindowId === windowId) {
      chrome.storage.local.remove('sakuKataWindowId');
    }
  });
});

// ── LISTENER KLIK IKON TOOLBAR ─────────────────────────
chrome.action.onClicked.addListener(() => {
  openSakuKata();
});

// ── FUNGSI SETUP ALARM ─────────────────────────────────
function setupDailyAlarm() {
  chrome.storage.local.get('alarmTime', (result) => {
    const alarmTime = result.alarmTime || '08:00';
    const [hours, minutes] = alarmTime.split(':').map(Number);

    const now = new Date();
    const target = new Date();
    target.setHours(hours, minutes, 0, 0);

    // Kalau waktu target sudah lewat hari ini, set untuk besok
    if (target <= now) {
      target.setDate(target.getDate() + 1);
    }

    const delayInMinutes = (target - now) / 1000 / 60;

    // Hapus alarm lama dulu
    chrome.alarms.clear('dailyQuizReminder', () => {
      chrome.alarms.create('dailyQuizReminder', {
        delayInMinutes: delayInMinutes,
        periodInMinutes: 1440 // Ulangi setiap 24 jam
      });
    });
  });
}

// ── LISTENER SAAT ALARM BERBUNYI ───────────────────────
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== 'dailyQuizReminder') return;

  // Hitung total kata dari kedua bahasa
  chrome.storage.local.get(['words_id', 'words_en'], (result) => {
    const totalId = (result.words_id || []).length;
    const totalEn = (result.words_en || []).length;
    const total = totalId + totalEn;

    if (total === 0) return; // Tidak kirim notifikasi kalau belum ada kata

    chrome.notifications.create('quizReminder', {
      type: 'basic',
      iconUrl: '../icons/icon48.png',
      title: 'Saku Kata — Waktunya Belajar!',
      message: `Kamu punya ${total} kata untuk dilatih hari ini. Yuk mulai kuis!`,
      priority: 2
    });
  });
});

// ── LISTENER PESAN DARI CONTENT SCRIPT ─────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'openPopup') {
    openSakuKata();
  }

  if (message.action === 'updateAlarm') {
    setupDailyAlarm();
  }
});

// ── FETCH KBBI VIA BACKGROUND SCRIPT ──────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'fetchKBBI') {
    fetch(`https://kbbi.raf555.dev/api/v1/entry/${encodeURIComponent(message.word)}`)
      .then(r => r.json())
      .then(data => sendResponse({ success: true, data }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (message.action === 'openPopup') {
    openSakuKata();
  }

  if (message.action === 'updateAlarm') {
    setupDailyAlarm();
  }
});