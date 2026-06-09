// ── STATE ──────────────────────────────────────────────
let activeLang = 'id';
let quizQueue = [];
let currentQuizIndex = 0;

// ── INISIALISASI ───────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadLang();
  showPage('input');
  bindNavEvents();
  bindInputEvents();
  bindQuizEvents();
});

// ── BAHASA ─────────────────────────────────────────────
function loadLang() {
  chrome.storage.local.get('activeLang', (result) => {
    activeLang = result.activeLang || 'id';
    document.getElementById('btn-lang').textContent = activeLang.toUpperCase();
  });
}

function toggleLang() {
  activeLang = activeLang === 'id' ? 'en' : 'id';
  chrome.storage.local.set({ activeLang });
  document.getElementById('btn-lang').textContent = activeLang.toUpperCase();

  // Refresh halaman yang sedang aktif
  const activePage = document.querySelector('.page.active').id;
  if (activePage === 'page-list') loadWordList();
  if (activePage === 'page-quiz') startQuiz();
}

// ── NAVIGASI ───────────────────────────────────────────
function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(`page-${page}`).classList.add('active');
}

function bindNavEvents() {
  document.getElementById('btn-lang').addEventListener('click', toggleLang);

  document.getElementById('btn-add').addEventListener('click', () => {
    showPage('input');
    resetInputForm();
  });

  document.getElementById('btn-list').addEventListener('click', () => {
    showPage('list');
    loadWordList();
  });

  document.getElementById('btn-quiz').addEventListener('click', () => {
    showPage('quiz');
    startQuiz();
  });
}

// ── INPUT KATA ─────────────────────────────────────────
function bindInputEvents() {
  const inputWord = document.getElementById('input-word');
  const inputDef = document.getElementById('input-def');
  const btnSave = document.getElementById('btn-save');

  // Tekan Enter di kolom kata → fetch definisi dari kamus
  inputWord.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter' && inputWord.value.trim() !== '') {
      e.preventDefault();
      const word = inputWord.value.trim();
      showDefinitionArea();
      await fetchDefinitions(word);
    }
  });

  // Tekan Enter di kolom definisi → simpan
  inputDef.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      saveWord();
    }
  });

  btnSave.addEventListener('click', saveWord);
}

function showDefinitionArea() {
  document.getElementById('suggestions-container').style.display = 'block';
  document.getElementById('input-def').style.display = 'block';
  document.getElementById('btn-save').style.display = 'block';
}

// ── FETCH DEFINISI DARI KAMUS ──────────────────────────
async function fetchDefinitions(word) {
  const list = document.getElementById('suggestions-list');
  list.innerHTML = '<p class="suggestions-loading">Mencari definisi...</p>';

  try {
    let definitions = [];

    if (activeLang === 'en') {
      definitions = await fetchEnDefinitions(word);
    } else {
      definitions = await fetchIdDefinitions(word);
    }

    if (definitions.length === 0) {
      list.innerHTML = '<p class="suggestions-error">Definisi tidak ditemukan. Silakan ketik sendiri.</p>';
      return;
    }

    list.innerHTML = '';
    definitions.forEach(({ type, definition }) => {
      const item = document.createElement('div');
      item.className = 'suggestion-item';
      item.innerHTML = `
        ${type ? `<div class="suggestion-type">${type}</div>` : ''}
        <div>${definition}</div>
      `;
      // Klik → otomatis isi kolom definisi
      item.addEventListener('click', () => {
        document.getElementById('input-def').value = definition;
        document.getElementById('input-def').focus();
        // Highlight item yang dipilih
        document.querySelectorAll('.suggestion-item').forEach(el => {
          el.style.background = '';
          el.style.borderColor = '';
        });
        item.style.background = '#ede9fe';
        item.style.borderColor = '#4f46e5';
      });
      list.appendChild(item);
    });

  } catch (err) {
    list.innerHTML = '<p class="suggestions-error">Gagal menghubungi kamus. Silakan ketik sendiri.</p>';
  }
}

// ── FETCH BAHASA INGGRIS (Free Dictionary API) ─────────
async function fetchEnDefinitions(word) {
  const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
  if (!res.ok) return [];

  const data = await res.json();
  const definitions = [];

  data.forEach(entry => {
    entry.meanings.forEach(meaning => {
      meaning.definitions.slice(0, 3).forEach(def => {
        definitions.push({
          type: meaning.partOfSpeech,
          definition: def.definition
        });
      });
    });
  });

  // Batasi maksimal 6 saran
  return definitions.slice(0, 6);
}

// ── FETCH BAHASA INDONESIA (KBBI API) ──────────────────
async function fetchIdDefinitions(word) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      { action: 'fetchKBBI', word },
      (response) => {
        if (!response || !response.success) {
          resolve([]);
          return;
        }

        const data = response.data;
        const definitions = [];

        if (!data.entries || data.entries.length === 0) {
          resolve([]);
          return;
        }

        data.entries.forEach(entry => {
          if (!entry.definitions) return;

          entry.definitions.forEach(def => {
            if (!def.definition) return;

            // Ambil kelas kata dari labels
            const label = def.labels && def.labels.length > 0
              ? def.labels.map(l => l.code).join(', ')
              : '';

            definitions.push({
              type: label,
              definition: def.definition
            });
          });
        });

        resolve(definitions.slice(0, 6));
      }
    );
  });
}

function saveWord() {
  const word = document.getElementById('input-word').value.trim();
  const def = document.getElementById('input-def').value.trim();
  const msg = document.getElementById('msg');

  if (!word || !def) {
    showMsg(msg, 'Kata dan definisi tidak boleh kosong.', 'error');
    return;
  }

  const key = `words_${activeLang}`;
  chrome.storage.local.get(key, (result) => {
    const words = result[key] || [];

    // Cek duplikat
    const isDuplicate = words.some(w => w.word.toLowerCase() === word.toLowerCase());
    if (isDuplicate) {
      showMsg(msg, `"${word}" sudah ada di koleksi.`, 'error');
      return;
    }

    const newWord = {
      id: Date.now().toString(),
      word,
      definition: def,
      language: activeLang,
      mastered: false,
      correctCount: 0,
      createdAt: new Date().toISOString()
    };

    words.push(newWord);
    chrome.storage.local.set({ [key]: words }, () => {
      showMsg(msg, `"${word}" berhasil disimpan!`, 'success');
      resetInputForm();
    });
  });
}

function resetInputForm() {
  document.getElementById('input-word').value = '';
  document.getElementById('input-def').value = '';
  document.getElementById('input-def').style.display = 'none';
  document.getElementById('btn-save').style.display = 'none';
  document.getElementById('suggestions-container').style.display = 'none';
  document.getElementById('suggestions-list').innerHTML = '';
  document.getElementById('input-word').focus();
}

// ── LIST KOLEKSI ───────────────────────────────────────
function loadWordList() {
  const key = `words_${activeLang}`;
  const container = document.getElementById('word-list');
  const msg = document.getElementById('msg-list');

  chrome.storage.local.get(key, (result) => {
    const words = result[key] || [];

    if (words.length === 0) {
      container.innerHTML = '';
      showMsg(msg, 'Belum ada kata tersimpan.', 'info');
      return;
    }

    msg.textContent = '';

    // Urutkan A-Z
    const sorted = [...words].sort((a, b) => a.word.localeCompare(b.word));

    container.innerHTML = '';
    sorted.forEach(w => {
      const card = document.createElement('div');
      card.className = 'word-card';
      card.innerHTML = `
        <div class="word-title">
          <span>${w.word}</span>
          ${w.mastered ? '<span class="badge-mastered">Dikuasai</span>' : ''}
        </div>
        <div class="word-def">${w.definition}</div>
        <div class="card-actions">
          <button data-id="${w.id}" class="btn-edit">Edit</button>
          <button data-id="${w.id}" class="btn-delete">Hapus</button>
        </div>
      `;
      container.appendChild(card);
    });

    // Event tombol edit & hapus
    container.querySelectorAll('.btn-edit').forEach(btn => {
      btn.addEventListener('click', () => editWord(btn.dataset.id));
    });
    container.querySelectorAll('.btn-delete').forEach(btn => {
      btn.addEventListener('click', () => deleteWord(btn.dataset.id));
    });
  });
}

function deleteWord(id) {
  const key = `words_${activeLang}`;
  chrome.storage.local.get(key, (result) => {
    const words = (result[key] || []).filter(w => w.id !== id);
    chrome.storage.local.set({ [key]: words }, loadWordList);
  });
}

function editWord(id) {
  const key = `words_${activeLang}`;
  chrome.storage.local.get(key, (result) => {
    const words = result[key] || [];
    const word = words.find(w => w.id === id);
    if (!word) return;

    const newDef = prompt(`Edit definisi untuk "${word.word}":`, word.definition);
    if (newDef === null || newDef.trim() === '') return;

    word.definition = newDef.trim();
    chrome.storage.local.set({ [key]: words }, loadWordList);
  });
}

// ── KUIS ───────────────────────────────────────────────
function bindQuizEvents() {
  const answerEl = document.getElementById('quiz-answer');
  const btnSubmit = document.getElementById('btn-submit');

  btnSubmit.addEventListener('click', () => {
    if (answerEl.dataset.requireCorrect === 'true') {
      checkForcedAnswer();
    } else {
      checkAnswer();
    }
  });

  answerEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if (answerEl.dataset.requireCorrect === 'true') {
        checkForcedAnswer();
      } else {
        checkAnswer();
      }
    }
  });
}

function checkForcedAnswer() {
  const answerEl = document.getElementById('quiz-answer');
  const feedbackEl = document.getElementById('quiz-feedback');
  const btnSubmit = document.getElementById('btn-submit');
  const userAnswer = answerEl.value.trim().toLowerCase();
  const correctAnswer = answerEl.dataset.correctAnswer;

  if (userAnswer !== correctAnswer) {
    // Goyangkan input sebagai sinyal salah
    answerEl.style.borderColor = '#dc2626';
    answerEl.value = '';
    feedbackEl.textContent = `Salah! Ketik "${answerEl.dataset.correctAnswer}" untuk lanjut.`;
    return;
  }

  // Jawaban benar — reset dan lanjut
  answerEl.dataset.requireCorrect = 'false';
  answerEl.dataset.correctAnswer = '';
  answerEl.style.borderColor = '';
  feedbackEl.textContent = '';

  btnSubmit.disabled = true;
  answerEl.disabled = true;
  setTimeout(() => {
    btnSubmit.disabled = false;
    answerEl.disabled = false;
    currentQuizIndex++;
    showNextQuestion();
  }, 500);
}

function startQuiz() {
  const key = `words_${activeLang}`;
  const msgQuiz = document.getElementById('msg-quiz');
  const quizContent = document.getElementById('quiz-content');

  chrome.storage.local.get(key, (result) => {
    const words = result[key] || [];

    if (words.length < 3) {
      quizContent.style.display = 'none';
      showMsg(msgQuiz, 'Tambahkan minimal 3 kata untuk memulai kuis.', 'info');
      return;
    }

    // Reset wrongCount semua kata saat sesi baru dimulai
    quizContent.style.display = 'flex';
    quizContent.style.flexDirection = 'column';
    quizContent.style.gap = '10px';
    msgQuiz.textContent = '';

    quizQueue = shuffle([...words]);
    currentQuizIndex = 0;
    showNextQuestion();
  });
}

function showNextQuestion() {
  const defEl = document.getElementById('quiz-definition');
  const answerEl = document.getElementById('quiz-answer');
  const feedbackEl = document.getElementById('quiz-feedback');
  const msgQuiz = document.getElementById('msg-quiz');
  const quizContent = document.getElementById('quiz-content');

  feedbackEl.textContent = '';
  feedbackEl.className = 'feedback';

  if (currentQuizIndex >= quizQueue.length) {
    quizContent.style.display = 'none';
    showMsg(msgQuiz, 'Tidak ada kata lagi. Kuis selesai!', 'success');
    return;
  }

  defEl.textContent = quizQueue[currentQuizIndex].definition;
  answerEl.value = '';
  answerEl.focus();
}

function checkAnswer() {
  const userAnswer = document.getElementById('quiz-answer').value.trim().toLowerCase();
  const feedbackEl = document.getElementById('quiz-feedback');
  const correctAnswer = quizQueue[currentQuizIndex].word.toLowerCase();
  const answerEl = document.getElementById('quiz-answer');
  const btnSubmit = document.getElementById('btn-submit');

  if (!userAnswer) return;

  if (userAnswer === correctAnswer) {
    feedbackEl.textContent = 'Benar! ✓';
    feedbackEl.className = 'feedback benar';
    updateCorrectCount(quizQueue[currentQuizIndex].id);

    btnSubmit.disabled = true;
    answerEl.disabled = true;
    setTimeout(() => {
      btnSubmit.disabled = false;
      answerEl.disabled = false;
      currentQuizIndex++;
      showNextQuestion();
    }, 1500);

  } else {
    feedbackEl.textContent = `Salah! Ketik "${quizQueue[currentQuizIndex].word}" untuk lanjut.`;
    feedbackEl.className = 'feedback salah';

    // Kurangi correctCount dan cabut label Dikuasai jika salah
    updateWrongCount(quizQueue[currentQuizIndex].id);

    answerEl.value = '';
    answerEl.focus();
    answerEl.dataset.requireCorrect = 'true';
    answerEl.dataset.correctAnswer = correctAnswer;
  }
}

function updateCorrectCount(id) {
  const key = `words_${activeLang}`;
  chrome.storage.local.get(key, (result) => {
    const words = result[key] || [];
    const word = words.find(w => w.id === id);
    if (!word) return;

    word.correctCount = (word.correctCount || 0) + 1;
    word.wrongCount = 0; // Reset wrongCount saat benar
    if (word.correctCount >= 3) word.mastered = true;

    chrome.storage.local.set({ [key]: words });
  });
}

function updateWrongCount(id) {
  const key = `words_${activeLang}`;
  chrome.storage.local.get(key, (result) => {
    const words = result[key] || [];
    const word = words.find(w => w.id === id);
    if (!word) return;

    word.wrongCount = (word.wrongCount || 0) + 1;

    if (word.wrongCount >= 2 && word.mastered) {
      word.mastered = false;
      word.correctCount = 0;
      word.wrongCount = 0;
      feedbackWithMastered();
    }

    chrome.storage.local.set({ [key]: words });
  });
}

function feedbackWithMastered() {
  const feedbackEl = document.getElementById('quiz-feedback');
  setTimeout(() => {
    feedbackEl.className = 'feedback salah';
  }, 100);
}

// ── UTILITAS ───────────────────────────────────────────
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function showMsg(el, text, type) {
  el.textContent = text;
  el.style.color = type === 'error' ? '#dc2626'
    : type === 'success' ? '#059669'
    : '#6b7280';
}