const STORAGE_KEY = 'hanzi_learning_preview_progress';
const REWARD_POINTS = 10;
const praiseAudioPath = '/assets/audio/sfx/praise-great-job.mp3';

const state = {
  characters: [],
  currentIndex: 0,
  progress: null,
  writer: null,
  audio: null,
  praiseAudio: null,
  hasCelebrated: false
};

const characterListEl = document.getElementById('characterList');
const unlockSummaryEl = document.getElementById('unlockSummary');
const pointsValueEl = document.getElementById('pointsValue');
const currentPinyinEl = document.getElementById('currentPinyin');
const playAudioButtonEl = document.getElementById('playAudioButton');
const currentDescEl = document.getElementById('currentDesc');
const characterImageEl = document.getElementById('characterImage');
const imagePlaceholderEl = document.getElementById('imagePlaceholder');
const characterAudioEl = document.getElementById('characterAudio');
const writerStatusEl = document.getElementById('writerStatus');
const celebrationBannerEl = document.getElementById('celebrationBanner');
const goToWriteButtonEl = document.getElementById('goToWriteButton');
const demoButtonEl = document.getElementById('demoButton');
const quizButtonEl = document.getElementById('quizButton');
const resetProgressButtonEl = document.getElementById('resetProgressButton');

function createInitialProgress(characters) {
  const firstUnlocked = characters.filter((item) => !item.isLocked).map((item) => item.id);
  return {
    unlockedCharacterIds: firstUnlocked,
    points: 0,
    lastLearnedCharacterId: firstUnlocked[0] || '',
    updatedAt: Date.now()
  };
}

function sanitizeProgress(progress, characters) {
  const fallback = createInitialProgress(characters);
  const idSet = new Set(characters.map((item) => item.id));

  if (!progress || typeof progress !== 'object' || Array.isArray(progress)) {
    return fallback;
  }

  const unlockedCharacterIds = Array.isArray(progress.unlockedCharacterIds)
    ? progress.unlockedCharacterIds.filter((id, index, list) => typeof id === 'string' && idSet.has(id) && list.indexOf(id) === index)
    : fallback.unlockedCharacterIds;

  const normalizedUnlockedIds = unlockedCharacterIds.length > 0 ? unlockedCharacterIds : fallback.unlockedCharacterIds;
  const points = Number.isFinite(progress.points) && progress.points >= 0 ? progress.points : fallback.points;
  const lastLearnedCharacterId = typeof progress.lastLearnedCharacterId === 'string' && idSet.has(progress.lastLearnedCharacterId)
    ? progress.lastLearnedCharacterId
    : normalizedUnlockedIds[normalizedUnlockedIds.length - 1] || fallback.lastLearnedCharacterId;

  return {
    unlockedCharacterIds: normalizedUnlockedIds,
    points,
    lastLearnedCharacterId,
    updatedAt: Number.isFinite(progress.updatedAt) ? progress.updatedAt : Date.now()
  };
}

function mapCharactersWithProgress(characters, progress) {
  const unlockedSet = new Set(progress.unlockedCharacterIds);
  return characters.map((item) => ({
    ...item,
    isLocked: !unlockedSet.has(item.id)
  }));
}

function persistProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
}

function loadProgress() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return createInitialProgress(state.characters);
  }

  try {
    return sanitizeProgress(JSON.parse(raw), state.characters);
  } catch (error) {
    return createInitialProgress(state.characters);
  }
}

function resolveCurrentIndex() {
  const targetIndex = state.characters.findIndex((item) => item.id === state.progress.lastLearnedCharacterId);
  return targetIndex >= 0 ? targetIndex : 0;
}

function getCurrentCharacter() {
  return state.characters[state.currentIndex] || state.characters[0] || null;
}

function updateProgressView() {
  const unlockedCount = state.characters.filter((item) => !item.isLocked).length;
  unlockSummaryEl.textContent = `已解锁 ${unlockedCount} / ${state.characters.length}`;
  pointsValueEl.textContent = String(state.progress.points || 0);
}

function renderCharacterList() {
  const currentCharacter = getCurrentCharacter();
  characterListEl.innerHTML = '';

  state.characters.forEach((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `character-item${item.id === currentCharacter?.id ? ' active' : ''}${item.isLocked ? ' locked' : ''}`;
    button.disabled = item.isLocked;
    button.innerHTML = `
      <div class="character-main">
        <div class="character-word">${item.word}</div>
        <div class="character-meta">
          <strong>${item.pinyin}</strong>
          <span>${item.desc}</span>
        </div>
      </div>
      <span class="lock-badge">${item.isLocked ? '未解锁' : '可学习'}</span>
    `;
    button.addEventListener('click', () => {
      if (item.isLocked) {
        return;
      }
      state.currentIndex = index;
      state.progress.lastLearnedCharacterId = item.id;
      persistProgress();
      renderAll();
      playCharacterAudio();
      initWriter();
    });
    characterListEl.appendChild(button);
  });
}

function resolveAssetPath(relativePath) {
  if (!relativePath) {
    return '';
  }
  return `/${relativePath.replace(/^\/+/, '')}`;
}

function renderLearnPanel() {
  const currentCharacter = getCurrentCharacter();

  if (!currentCharacter) {
    currentPinyinEl.textContent = '-';
    playAudioButtonEl.textContent = '字';
    currentDescEl.textContent = '暂无汉字数据';
    characterImageEl.classList.add('hidden');
    imagePlaceholderEl.classList.remove('hidden');
    imagePlaceholderEl.textContent = '暂无汉字数据';
    characterAudioEl.removeAttribute('src');
    return;
  }

  currentPinyinEl.textContent = currentCharacter.pinyin;
  playAudioButtonEl.textContent = currentCharacter.word;
  currentDescEl.textContent = currentCharacter.desc;
  characterImageEl.classList.add('hidden');
  imagePlaceholderEl.classList.remove('hidden');
  imagePlaceholderEl.textContent = '等待载入图片';

  const imagePath = resolveAssetPath(currentCharacter.paths?.image || '');
  if (imagePath) {
    characterImageEl.src = imagePath;
    characterImageEl.onload = () => {
      characterImageEl.classList.remove('hidden');
      imagePlaceholderEl.classList.add('hidden');
    };
    characterImageEl.onerror = () => {
      characterImageEl.classList.add('hidden');
      imagePlaceholderEl.classList.remove('hidden');
      imagePlaceholderEl.textContent = '暂无图片资源。\n先运行 assets_builder.py 生成卡片图。';
    };
  } else {
    characterImageEl.classList.add('hidden');
    imagePlaceholderEl.classList.remove('hidden');
    imagePlaceholderEl.textContent = '暂无图片资源。';
  }

  const audioPath = resolveAssetPath(currentCharacter.paths?.audio || '');
  if (audioPath) {
    characterAudioEl.src = audioPath;
  } else {
    characterAudioEl.removeAttribute('src');
  }
}

function triggerBounce() {
  playAudioButtonEl.classList.remove('bounce');
  requestAnimationFrame(() => {
    playAudioButtonEl.classList.add('bounce');
    setTimeout(() => playAudioButtonEl.classList.remove('bounce'), 420);
  });
}

function speakCardContent(text) {
  if (!window.speechSynthesis) {
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = 0.85;
  window.speechSynthesis.speak(utterance);
}

function playCharacterAudio() {
  const currentCharacter = getCurrentCharacter();
  if (!currentCharacter) {
    return;
  }
  triggerBounce();
  const cardAudioPath = resolveAssetPath(currentCharacter.paths?.cardAudio || '');
  const charAudioPath = resolveAssetPath(currentCharacter.paths?.audio || '');
  const preferredAudioPath = cardAudioPath || charAudioPath;
  if (preferredAudioPath) {
    characterAudioEl.src = preferredAudioPath;
    characterAudioEl.pause();
    characterAudioEl.currentTime = 0;
    characterAudioEl.play().catch(() => {
      const fullText = `${currentCharacter.word}，${currentCharacter.pinyin}，${currentCharacter.desc}`;
      speakCardContent(fullText);
    });
  } else {
    const fullText = `${currentCharacter.word}，${currentCharacter.pinyin}，${currentCharacter.desc}`;
    speakCardContent(fullText);
  }
}

function stopPraiseAudio() {
  if (!state.praiseAudio) {
    return;
  }
  state.praiseAudio.pause();
  state.praiseAudio.currentTime = 0;
}

function playPraiseAudio() {
  stopPraiseAudio();
  state.praiseAudio = new Audio(resolveAssetPath(praiseAudioPath));
  state.praiseAudio.play().catch(() => {
    showCelebration('太棒了，你把这个字写对啦！');
  });
}

function updateProgressAfterSuccess() {
  const currentCharacter = getCurrentCharacter();
  const nextCharacter = state.characters[state.currentIndex + 1] || null;
  const unlockedSet = new Set(state.progress.unlockedCharacterIds || []);

  if (currentCharacter) {
    unlockedSet.add(currentCharacter.id);
  }
  if (nextCharacter) {
    unlockedSet.add(nextCharacter.id);
  }

  state.progress = sanitizeProgress({
    ...state.progress,
    unlockedCharacterIds: Array.from(unlockedSet),
    lastLearnedCharacterId: nextCharacter ? nextCharacter.id : currentCharacter?.id || state.progress.lastLearnedCharacterId,
    points: (state.progress.points || 0) + REWARD_POINTS,
    updatedAt: Date.now()
  }, state.characters);

  state.characters = mapCharactersWithProgress(state.characters, state.progress);
  persistProgress();
}

function showCelebration(message) {
  celebrationBannerEl.textContent = message;
  celebrationBannerEl.classList.remove('hidden');
  setTimeout(() => {
    celebrationBannerEl.classList.add('hidden');
  }, 2200);
}

async function initWriter() {
  const currentCharacter = getCurrentCharacter();
  if (!currentCharacter || typeof HanziWriter === 'undefined') {
    writerStatusEl.textContent = 'HanziWriter 未加载。请先 npm install。';
    return;
  }

  state.hasCelebrated = false;
  celebrationBannerEl.classList.add('hidden');
  writerStatusEl.textContent = '正在加载笔顺数据...';
  document.getElementById('writerRoot').innerHTML = '';

  state.writer = HanziWriter.create('writerRoot', currentCharacter.word, {
    width: 520,
    height: 520,
    padding: 24,
    showOutline: true,
    showCharacter: false,
    strokeAnimationSpeed: 1,
    delayBetweenStrokes: 220,
    outlineColor: '#D8D0C4',
    strokeColor: '#FF8B37',
    radicalColor: '#FF8B37',
    drawingColor: '#4CAF50',
    highlightColor: '#5DB7FF',
    charDataLoader: async () => {
      const localPath = currentCharacter.writer.strokeLocalPath;
      const candidateUrls = localPath
        ? [resolveAssetPath(localPath), currentCharacter.writer.strokeDataUrl]
        : [currentCharacter.writer.strokeDataUrl];
      for (const url of candidateUrls) {
        try {
          const response = await fetch(url);
          if (response.ok) {
            return response.json();
          }
        } catch (_) {}
      }
      throw new Error('笔顺数据加载失败');
    }
  });

  try {
    await state.writer.hideCharacter();
    writerStatusEl.textContent = '先看老师写一遍，再轮到你哦。';
    await state.writer.animateCharacter();
    await startQuiz();
  } catch (error) {
    writerStatusEl.textContent = '笔顺数据加载失败，请检查网络。';
  }
}

async function startQuiz() {
  if (!state.writer) {
    return;
  }

  if (typeof state.writer.cancelQuiz === 'function') {
    state.writer.cancelQuiz();
  }

  writerStatusEl.textContent = '轮到你啦，按正确笔顺慢慢写。';

  state.writer.quiz({
    leniency: 0.8,
    showHintAfterMisses: 1,
    acceptBackwardsStrokes: false,
    onComplete: () => {
      if (state.hasCelebrated) {
        return;
      }
      state.hasCelebrated = true;
      writerStatusEl.textContent = '太棒了，你把这个字写对啦！';
      updateProgressAfterSuccess();
      renderAll();
      playPraiseAudio();
      showCelebration('太棒了，你把这个字写对啦！');
    }
  });
}

function renderAll() {
  updateProgressView();
  renderCharacterList();
  renderLearnPanel();
}

async function bootstrap() {
  const response = await fetch('/data/characters.shared.json');
  const characterSeed = await response.json();
  state.characters = characterSeed;
  state.progress = loadProgress();
  state.characters = mapCharactersWithProgress(state.characters, state.progress);
  state.currentIndex = resolveCurrentIndex();
  renderAll();
  initWriter();
}

playAudioButtonEl.addEventListener('click', playCharacterAudio);
goToWriteButtonEl.addEventListener('click', () => {
  document.querySelector('.write-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
demoButtonEl.addEventListener('click', async () => {
  if (!state.writer) {
    await initWriter();
    return;
  }
  celebrationBannerEl.classList.add('hidden');
  writerStatusEl.textContent = '先看老师写一遍，再轮到你哦。';
  try {
    await state.writer.hideCharacter();
    await state.writer.animateCharacter();
    await startQuiz();
  } catch (error) {
    writerStatusEl.textContent = '演示失败，请检查网络。';
  }
});
quizButtonEl.addEventListener('click', async () => {
  if (!state.writer) {
    await initWriter();
    return;
  }
  try {
    await state.writer.hideCharacter();
    await startQuiz();
  } catch (error) {
    writerStatusEl.textContent = '启动跟写失败，请检查网络。';
  }
});
resetProgressButtonEl.addEventListener('click', () => {
  state.progress = createInitialProgress(state.characters);
  state.characters = mapCharactersWithProgress(state.characters, state.progress);
  state.currentIndex = 0;
  persistProgress();
  renderAll();
  initWriter();
});

bootstrap().catch(() => {
  writerStatusEl.textContent = '本地预览初始化失败，请检查依赖和数据文件。';
});
