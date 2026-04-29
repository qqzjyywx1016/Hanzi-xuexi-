const sharedCharacters = require('./characters.shared.json');

const STORAGE_KEYS = Object.freeze({
  LEARNING_PROGRESS: 'hanzi_learning_progress'
});

function toCloudPath(relativePath = '') {
  const normalized = String(relativePath || '').replace(/^\/+/, '');
  return normalized ? `cloud://YOUR_ENV_ID/${normalized}` : '';
}

const characters = Object.freeze(
  sharedCharacters.map((item) => Object.freeze({
    ...item,
    paths: Object.freeze({
      audio: toCloudPath(item.paths && item.paths.audio),
      image: toCloudPath(item.paths && item.paths.image)
    }),
    writer: Object.freeze({
      ...(item.writer || {}),
      character: item.word
    })
  }))
);

const characterIdSet = new Set(characters.map((item) => item.id));

function getCharacterById(id) {
  return characters.find((item) => item.id === id) || null;
}

function getCharacterByWord(word) {
  return characters.find((item) => item.word === word) || null;
}

function createInitialProgress() {
  const firstUnlocked = characters.filter((item) => !item.isLocked).map((item) => item.id);

  return {
    unlockedCharacterIds: firstUnlocked,
    points: 0,
    lastLearnedCharacterId: firstUnlocked[0] || '',
    updatedAt: Date.now()
  };
}

function sanitizeProgress(progress) {
  const fallback = createInitialProgress();

  if (!progress || typeof progress !== 'object' || Array.isArray(progress)) {
    return fallback;
  }

  const unlockedCharacterIds = Array.isArray(progress.unlockedCharacterIds)
    ? progress.unlockedCharacterIds.filter((id, index, list) => {
        return typeof id === 'string' && characterIdSet.has(id) && list.indexOf(id) === index;
      })
    : fallback.unlockedCharacterIds;

  const normalizedUnlockedIds = unlockedCharacterIds.length > 0 ? unlockedCharacterIds : fallback.unlockedCharacterIds;
  const points = Number.isFinite(progress.points) && progress.points >= 0 ? progress.points : fallback.points;
  const lastLearnedCharacterId = typeof progress.lastLearnedCharacterId === 'string' && characterIdSet.has(progress.lastLearnedCharacterId)
    ? progress.lastLearnedCharacterId
    : normalizedUnlockedIds[normalizedUnlockedIds.length - 1] || fallback.lastLearnedCharacterId;
  const updatedAt = Number.isFinite(progress.updatedAt) ? progress.updatedAt : Date.now();

  return {
    unlockedCharacterIds: normalizedUnlockedIds,
    points,
    lastLearnedCharacterId,
    updatedAt
  };
}

function mapCharactersWithProgress(progress) {
  const safeProgress = sanitizeProgress(progress);
  const unlockedSet = new Set(safeProgress.unlockedCharacterIds);

  return characters.map((item) => ({
    ...item,
    isLocked: !unlockedSet.has(item.id)
  }));
}

module.exports = {
  STORAGE_KEYS,
  characters,
  getCharacterById,
  getCharacterByWord,
  createInitialProgress,
  sanitizeProgress,
  mapCharactersWithProgress
};
