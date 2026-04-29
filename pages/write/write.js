const HanziWriterModule = require('hanzi-writer-miniprogram');
const createHanziWriterContext = HanziWriterModule.default || HanziWriterModule;

const WRITER_VIEW_ID = 'hz-writer';
const PRAISE_AUDIO_SRC = '/assets/audio/sfx/praise-great-job.mp3';
const REWARD_POINTS = 10;
const LOCAL_CHAR_DATA_MAP = Object.create(null);

Page({
  data: {
    currentCharacter: null,
    statusText: '正在准备笔顺练习...',
    loadError: '',
    showCelebration: false,
    celebrationTitle: '全对啦！',
    celebrationSubtitle: '太棒了，继续保持这个节奏！',
    isWriterReady: false
  },

  onLoad(options = {}) {
    this.writerCtx = null;
    this.praiseAudioContext = null;
    this.quizFlowId = 0;
    this.hasHandledSuccess = false;
    this.successRedirectTimer = null;
    this.animationFallbackTimer = null;
    this.syncCharacterData(options);
  },

  onReady() {
    if (!this.data.currentCharacter) {
      this.setData({
        loadError: '没有找到要练习的汉字。'
      });
      return;
    }

    this.initWriter();
  },

  onHide() {
    this.clearTimers();
    this.stopPraiseAudio();
    this.cancelQuizSession();
  },

  onUnload() {
    this.clearTimers();
    this.stopPraiseAudio();
    this.destroyPraiseAudioContext();
    this.cancelQuizSession();
    this.writerCtx = null;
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
        currentCharacter: null,
        loadError: '没有找到要练习的汉字。'
      });
      return;
    }

    if (typeof app.setCurrentCharacterById === 'function') {
      app.setCurrentCharacterById(currentCharacter.id);
    } else {
      app.globalData.currentCharacterIndex = currentIndex;
    }

    this.setData({
      currentCharacter,
      statusText: '先看老师写一遍，再轮到你哦。',
      loadError: ''
    });
  },

  initWriter() {
    const { currentCharacter } = this.data;

    if (!currentCharacter || typeof createHanziWriterContext !== 'function') {
      this.setData({
        loadError: '未检测到 hanzi-writer-miniprogram，请先安装依赖并在微信开发者工具中构建 npm。'
      });
      return;
    }

    this.setData({
      isWriterReady: false,
      loadError: '',
      statusText: '正在加载笔顺数据...'
    });

    try {
      this.writerCtx = createHanziWriterContext({
        id: WRITER_VIEW_ID,
        page: this,
        character: currentCharacter.word,
        showOutline: true,
        showCharacter: false,
        strokeAnimationSpeed: 1,
        delayBetweenStrokes: 200,
        padding: 24,
        outlineColor: '#D8D0C4',
        strokeColor: '#FF8B37',
        radicalColor: '#FF8B37',
        drawingColor: '#4CAF50',
        highlightColor: '#5DB7FF',
        charDataLoader: this.createCharDataLoader(currentCharacter),
        onLoadCharDataSuccess: () => {
          this.setData({
            isWriterReady: true,
            loadError: '',
            statusText: '先看老师写一遍，再轮到你哦。'
          });
          this.startDemonstrationFlow();
        },
        onLoadCharDataError: () => {
          this.setData({
            isWriterReady: false,
            loadError: '笔顺数据加载失败，请检查网络或改用本地笔顺数据。',
            statusText: '笔顺数据加载失败。'
          });
        }
      });
    } catch (error) {
      this.setData({
        isWriterReady: false,
        loadError: '跟写组件初始化失败，请检查 npm 构建或基础库版本。',
        statusText: '跟写组件初始化失败。'
      });
    }
  },

  createCharDataLoader(currentCharacter) {
    return (char, onComplete, onError) => {
      const localData = LOCAL_CHAR_DATA_MAP[char];

      if (localData) {
        if (typeof onComplete === 'function') {
          onComplete(localData);
        }
        return localData;
      }

      const candidateUrls = this.getStrokeDataUrls(currentCharacter, char);
      this.loadStrokeDataFromUrls(candidateUrls, 0, onComplete, onError);
      return null;
    };
  },

  getStrokeDataUrls(currentCharacter, char) {
    const writerConfig = currentCharacter.writer || {};
    const encodedChar = encodeURIComponent(char);
    const urls = [];

    if (writerConfig.strokeDataUrl) {
      urls.push(writerConfig.strokeDataUrl);
    }

    urls.push(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@latest/${encodedChar}.json`);
    urls.push(`https://unpkg.com/hanzi-writer-data@latest/${encodedChar}.json`);

    return urls.filter((url, index, list) => Boolean(url) && list.indexOf(url) === index);
  },

  loadStrokeDataFromUrls(urls, index, onComplete, onError) {
    const targetUrl = urls[index];

    if (!targetUrl) {
      if (typeof onError === 'function') {
        onError(new Error('未找到可用的笔顺数据地址。'));
      }
      return;
    }

    wx.request({
      url: targetUrl,
      dataType: 'json',
      success: ({ statusCode, data }) => {
        const isSuccess = statusCode >= 200 && statusCode < 300 && data;

        if (isSuccess) {
          if (typeof onComplete === 'function') {
            onComplete(data);
          }
          return;
        }

        this.loadStrokeDataFromUrls(urls, index + 1, onComplete, onError);
      },
      fail: () => {
        this.loadStrokeDataFromUrls(urls, index + 1, onComplete, onError);
      }
    });
  },

  startDemonstrationFlow() {
    if (!this.writerCtx || !this.data.isWriterReady) {
      return;
    }

    this.clearTimers();
    this.cancelQuizSession();
    this.hasHandledSuccess = false;
    this.quizFlowId += 1;

    const flowId = this.quizFlowId;

    this.setData({
      showCelebration: false,
      statusText: '先看老师写一遍，再轮到你哦。'
    });

    if (typeof this.writerCtx.hideCharacter === 'function') {
      this.writerCtx.hideCharacter();
    }

    const animationTask = this.writerCtx.animateCharacter();

    if (animationTask && typeof animationTask.then === 'function') {
      animationTask
        .then(() => {
          if (this.quizFlowId !== flowId) {
            return;
          }
          this.startQuizMode(flowId);
        })
        .catch(() => {
          if (this.quizFlowId !== flowId) {
            return;
          }
          this.startQuizMode(flowId);
        });
      return;
    }

    this.animationFallbackTimer = setTimeout(() => {
      if (this.quizFlowId !== flowId) {
        return;
      }
      this.startQuizMode(flowId);
      this.animationFallbackTimer = null;
    }, 2600);
  },

  startQuizMode(flowId = this.quizFlowId) {
    if (!this.writerCtx || flowId !== this.quizFlowId) {
      return;
    }

    this.hasHandledSuccess = false;
    if (typeof this.writerCtx.hideCharacter === 'function') {
      this.writerCtx.hideCharacter();
    }

    this.setData({
      statusText: '轮到你啦，按正确笔顺慢慢写。'
    });

    this.writerCtx.quiz({
      leniency: 0.8,
      showHintAfterMisses: 1,
      acceptBackwardsStrokes: false,
      onComplete: () => {
        if (flowId !== this.quizFlowId) {
          return;
        }
        this.handleQuizComplete();
      }
    });
  },

  handleQuizComplete() {
    if (this.hasHandledSuccess) {
      return;
    }

    this.hasHandledSuccess = true;
    this.persistCompletionProgress();
    this.playPraiseAudio();

    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({
        type: 'medium'
      });
    }

    this.setData({
      showCelebration: true,
      statusText: '太棒了，你把这个字写对啦！'
    });

    this.successRedirectTimer = setTimeout(() => {
      this.successRedirectTimer = null;
      this.returnAfterSuccess();
    }, 2000);
  },

  persistCompletionProgress() {
    const app = getApp();
    const { currentCharacter } = this.data;
    const characterList = app.globalData.characterList || [];

    if (!currentCharacter) {
      return;
    }

    const currentIndex = characterList.findIndex((item) => item.id === currentCharacter.id);
    const nextCharacter = currentIndex >= 0 ? characterList[currentIndex + 1] || null : null;
    const previousProgress = app.globalData.learningProgress || {};
    const unlockedSet = new Set(previousProgress.unlockedCharacterIds || []);

    unlockedSet.add(currentCharacter.id);

    if (nextCharacter) {
      unlockedSet.add(nextCharacter.id);
    }

    if (typeof app.updateLearningProgress === 'function') {
      app.updateLearningProgress({
        unlockedCharacterIds: Array.from(unlockedSet),
        lastLearnedCharacterId: nextCharacter ? nextCharacter.id : currentCharacter.id
      });
    }

    if (typeof app.addPoints === 'function') {
      app.addPoints(REWARD_POINTS);
    }
  },

  playPraiseAudio() {
    this.destroyPraiseAudioContext();

    const audioContext = wx.createInnerAudioContext();
    audioContext.autoplay = false;
    audioContext.obeyMuteSwitch = false;
    audioContext.src = PRAISE_AUDIO_SRC;
    audioContext.onError(() => {
      this.destroyPraiseAudioContext();
    });

    audioContext.play();
    this.praiseAudioContext = audioContext;
  },

  stopPraiseAudio() {
    if (!this.praiseAudioContext) {
      return;
    }

    this.praiseAudioContext.stop();
  },

  destroyPraiseAudioContext() {
    if (!this.praiseAudioContext) {
      return;
    }

    this.praiseAudioContext.stop();
    this.praiseAudioContext.destroy();
    this.praiseAudioContext = null;
  },

  cancelQuizSession() {
    if (!this.writerCtx || typeof this.writerCtx.cancelQuiz !== 'function') {
      return;
    }

    this.writerCtx.cancelQuiz();
  },

  clearTimers() {
    if (this.animationFallbackTimer) {
      clearTimeout(this.animationFallbackTimer);
      this.animationFallbackTimer = null;
    }

    if (this.successRedirectTimer) {
      clearTimeout(this.successRedirectTimer);
      this.successRedirectTimer = null;
    }
  },

  handleReplayTap() {
    if (!this.writerCtx) {
      this.initWriter();
      return;
    }

    this.startDemonstrationFlow();
  },

  handleResetTap() {
    if (!this.writerCtx || !this.data.isWriterReady) {
      this.initWriter();
      return;
    }

    this.clearTimers();
    this.cancelQuizSession();
    this.hasHandledSuccess = false;
    this.quizFlowId += 1;

    if (typeof this.writerCtx.hideCharacter === 'function') {
      this.writerCtx.hideCharacter();
    }

    this.setData({
      showCelebration: false,
      statusText: '再来一次，按正确笔顺慢慢写。'
    });

    this.startQuizMode(this.quizFlowId);
  },

  returnAfterSuccess() {
    const pages = getCurrentPages();

    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      });
      return;
    }

    wx.reLaunch({
      url: '/pages/index/index'
    });
  },

  goBack() {
    this.clearTimers();
    this.stopPraiseAudio();

    const pages = getCurrentPages();

    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      });
      return;
    }

    wx.reLaunch({
      url: '/pages/index/index'
    });
  },

  handleCanvasTouchMove() {
    // 外层使用 catchtouchmove + write.json 中的 disableScroll 双重防御，避免孩子写字时把页面一起带着滚动。
  }
});
