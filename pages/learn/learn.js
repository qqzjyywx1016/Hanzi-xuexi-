Page({
  data: {
    currentCharacter: null,
    isAnimating: false
  },

  onLoad(options = {}) {
    this.audioContext = null;
    this.animationStartTimer = null;
    this.animationEndTimer = null;
    this.syncCharacterData(options);
    this.initAudioContext();
  },

  onShow() {
    this.syncCharacterData();
    this.ensureAudioSource();
    this.playAudio();
  },

  onHide() {
    this.stopAudio();
    this.clearAnimationTimers();
  },

  onUnload() {
    this.clearAnimationTimers();
    this.destroyAudioContext();
  },

  syncCharacterData(options = {}) {
    const app = getApp();
    const characterList = app.globalData.characterList || [];
    const requestedId = typeof options.id === 'string' ? options.id : '';
    const defaultIndex = Number.isInteger(app.globalData.currentCharacterIndex)
      ? app.globalData.currentCharacterIndex
      : 0;

    let currentIndex = defaultIndex;

    if (requestedId) {
      const requestedIndex = characterList.findIndex((item) => item.id === requestedId);
      currentIndex = requestedIndex >= 0 ? requestedIndex : defaultIndex;
    }

    const currentCharacter = characterList[currentIndex] || characterList[0] || null;

    if (!currentCharacter) {
      this.setData({
        currentCharacter: null
      });
      return;
    }

    if (typeof app.setCurrentCharacterById === 'function') {
      app.setCurrentCharacterById(currentCharacter.id);
    } else {
      app.globalData.currentCharacterIndex = currentIndex;
    }

    this.setData({
      currentCharacter
    });
  },

  initAudioContext() {
    const { currentCharacter } = this.data;

    if (this.audioContext || !currentCharacter || !currentCharacter.paths || !currentCharacter.paths.audio) {
      return;
    }

    const audioContext = wx.createInnerAudioContext();
    audioContext.autoplay = false;
    audioContext.obeyMuteSwitch = false;
    audioContext.src = currentCharacter.paths.audio;
    audioContext.onError(() => {
      wx.showToast({
        title: '发音暂时不可用',
        icon: 'none'
      });
    });

    this.audioContext = audioContext;
  },

  ensureAudioSource() {
    const { currentCharacter } = this.data;

    if (!currentCharacter || !currentCharacter.paths || !currentCharacter.paths.audio) {
      return;
    }

    if (!this.audioContext) {
      this.initAudioContext();
      return;
    }

    if (this.audioContext.src !== currentCharacter.paths.audio) {
      this.audioContext.src = currentCharacter.paths.audio;
    }
  },

  playAudio() {
    const { currentCharacter } = this.data;

    if (!currentCharacter || !currentCharacter.paths || !currentCharacter.paths.audio) {
      return;
    }

    this.ensureAudioSource();

    if (!this.audioContext) {
      return;
    }

    this.audioContext.stop();
    this.audioContext.play();
  },

  stopAudio() {
    if (!this.audioContext) {
      return;
    }

    this.audioContext.stop();
  },

  destroyAudioContext() {
    if (!this.audioContext) {
      return;
    }

    this.audioContext.stop();
    // 页面卸载时调用 destroy()，彻底释放音频实例，避免内存泄漏和离开页面后继续发声。
    this.audioContext.destroy();
    this.audioContext = null;
  },

  handleCharacterTap() {
    this.triggerBounceAnimation();
    this.playAudio();
  },

  triggerBounceAnimation() {
    this.clearAnimationTimers();
    this.setData({
      isAnimating: false
    });

    this.animationStartTimer = setTimeout(() => {
      this.setData({
        isAnimating: true
      });

      this.animationEndTimer = setTimeout(() => {
        this.setData({
          isAnimating: false
        });
        this.animationEndTimer = null;
      }, 460);

      this.animationStartTimer = null;
    }, 30);
  },

  clearAnimationTimers() {
    if (this.animationStartTimer) {
      clearTimeout(this.animationStartTimer);
      this.animationStartTimer = null;
    }

    if (this.animationEndTimer) {
      clearTimeout(this.animationEndTimer);
      this.animationEndTimer = null;
    }
  },

  goToWritePage() {
    const { currentCharacter } = this.data;
    const targetUrl = currentCharacter && currentCharacter.id
      ? `/pages/write/write?id=${currentCharacter.id}`
      : '/pages/write/write';

    wx.navigateTo({
      url: targetUrl
    });
  }
});
