const {
  characters,
  STORAGE_KEYS,
  createInitialProgress,
  sanitizeProgress,
  mapCharactersWithProgress
} = require('./data/characters');

App({
  globalData: {
    characterList: mapCharactersWithProgress(createInitialProgress()),
    currentCharacterIndex: 0,
    learningProgress: createInitialProgress()
  },

  onLaunch() {
    this.initLearningProgress();
  },

  initLearningProgress() {
    const defaultProgress = createInitialProgress();

    wx.getStorage({
      key: STORAGE_KEYS.LEARNING_PROGRESS,
      success: ({ data }) => {
        const safeProgress = sanitizeProgress(data);

        this.applyProgress(safeProgress);

        if (!this.isProgressUsable(data)) {
          this.persistLearningProgress(safeProgress);
        }
      },
      fail: () => {
        this.applyProgress(defaultProgress);
        this.persistLearningProgress(defaultProgress);
      }
    });
  },

  isProgressUsable(progress) {
    return Boolean(
      progress &&
      typeof progress === 'object' &&
      !Array.isArray(progress) &&
      Array.isArray(progress.unlockedCharacterIds) &&
      Number.isFinite(progress.points) &&
      typeof progress.lastLearnedCharacterId === 'string'
    );
  },

  applyProgress(progress) {
    const safeProgress = sanitizeProgress(progress);
    const mergedCharacterList = mapCharactersWithProgress(safeProgress);

    this.globalData.learningProgress = safeProgress;
    this.globalData.characterList = mergedCharacterList;
    this.globalData.currentCharacterIndex = this.resolveCharacterIndex(
      safeProgress.lastLearnedCharacterId,
      mergedCharacterList
    );
  },

  resolveCharacterIndex(characterId, characterList = []) {
    if (!characterId) {
      return 0;
    }

    const targetIndex = characterList.findIndex((item) => item.id === characterId);
    return targetIndex >= 0 ? targetIndex : 0;
  },

  persistLearningProgress(progress) {
    const safeProgress = sanitizeProgress(progress);

    wx.setStorage({
      key: STORAGE_KEYS.LEARNING_PROGRESS,
      data: safeProgress
    });
  },

  updateLearningProgress(patch = {}) {
    const previousProgress = this.globalData.learningProgress || createInitialProgress();
    const nextProgress = sanitizeProgress({
      ...previousProgress,
      ...patch,
      updatedAt: Date.now()
    });

    this.applyProgress(nextProgress);
    this.persistLearningProgress(nextProgress);

    return nextProgress;
  },

  unlockCharacter(characterId) {
    const previousProgress = this.globalData.learningProgress || createInitialProgress();
    const unlockedSet = new Set(previousProgress.unlockedCharacterIds);

    if (characterId) {
      unlockedSet.add(characterId);
    }

    return this.updateLearningProgress({
      unlockedCharacterIds: Array.from(unlockedSet),
      lastLearnedCharacterId: characterId || previousProgress.lastLearnedCharacterId
    });
  },

  addPoints(points = 0) {
    const previousProgress = this.globalData.learningProgress || createInitialProgress();
    const safePoints = Number.isFinite(points) ? points : 0;

    return this.updateLearningProgress({
      points: Math.max(0, previousProgress.points + safePoints)
    });
  },

  setCurrentCharacterById(characterId) {
    const characterList = this.globalData.characterList || characters;
    this.globalData.currentCharacterIndex = this.resolveCharacterIndex(characterId, characterList);
  }
});
