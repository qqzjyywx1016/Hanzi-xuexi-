# 汉字学习小程序：项目部署与排错指南

本文对应当前仓库的原生微信小程序实现，重点覆盖以下能力：

- `hanzi-writer-miniprogram` 的 npm 构建
- 笔顺 JSON 的 CDN / 本地加载
- `Canvas` / 手势滚动冲突排查
- `InnerAudioContext` 真机音频排查
- 微信开发者工具预览、真机调试与提审注意事项

当前项目中与本指南直接相关的文件如下：

- `package.json`
- `app.json`
- `data/characters.js`
- `pages/learn/learn.js`
- `pages/write/write.js`
- `pages/write/write.json`

---

# 0. 发布前总 Checklist

- [ ] 确认项目根目录与 `app.json`、`package.json` 在同一级
- [ ] 已执行 `npm install`
- [ ] 已在微信开发者工具中勾选 **使用 npm 模块**
- [ ] 已执行 **工具 -> 构建 npm**
- [ ] 已确认生成 `miniprogram_npm/hanzi-writer-miniprogram`
- [ ] 已在微信公众平台后台配置 `request` 合法域名
- [ ] 如果资源走外部 OSS / CDN，已配置对应 `downloadFile` 合法域名
- [ ] `data/characters.js` 中的 `cloud://YOUR_ENV_ID/...` 已替换成真实环境
- [ ] 真机测试通过：笔顺演示、跟写、音频播放、进度存储、页面返回
- [ ] 提审文案突出“识字学习 / 笔顺练习 / 学前启蒙”，避免“游戏化”表述

---

# 1. NPM 构建指南

## 1.1 根目录初始化与安装

当前项目已经存在 `package.json`，并声明了：

```json
{
  "dependencies": {
    "hanzi-writer-miniprogram": "^1.1.0"
  }
}
```

如果你是从零拉起项目，按下面顺序执行：

```bash
npm init -y
npm install hanzi-writer-miniprogram --save
```

执行位置必须是**项目根目录**，也就是和 `app.json` 同一级的目录。

本项目根目录的正确结构应类似：

```text
hanzi/
  app.json
  app.js
  package.json
  pages/
  data/
  miniprogram_npm/
```

如果你把 `package.json` 放错目录，微信开发者工具即使能打开项目，也可能在“构建 npm”后找不到模块。

## 1.2 微信开发者工具必须勾选的设置

导入项目后，打开微信开发者工具，检查以下设置：

- [ ] **项目 / 项目设置 / 本地设置** 中已勾选 **使用 npm 模块**
- [ ] 小程序基础库版本不要过旧，建议使用较新的稳定版
- [ ] 如项目启用了增强编译或 ES6 转译，保持默认即可，不需要为 `hanzi-writer-miniprogram` 单独关闭

本项目的关键依赖点：

- `pages/write/write.js` 中通过 `require('hanzi-writer-miniprogram')` 引入库
- `pages/write/write.json` 中通过 `usingComponents` 注册 `hanzi-writer-view`

如果没有开启 **使用 npm 模块**，最常见结果是：

- `require('hanzi-writer-miniprogram')` 报模块不存在
- `hanzi-writer-view` 组件解析失败

## 1.3 核心动作：工具 -> 构建 npm

这是本项目最关键的一步。

在微信开发者工具顶部菜单执行：

```text
工具 -> 构建 npm
```

执行后请确认以下结果：

- [ ] 根目录出现 `miniprogram_npm/`
- [ ] 其中存在 `miniprogram_npm/hanzi-writer-miniprogram/`
- [ ] 控制台没有出现 `npm package not found`、`module not found`、`component not found`
- [ ] `pages/write/write` 页面能正常打开，不再提示 `未检测到 hanzi-writer-miniprogram`

## 1.4 什么时候要重新构建 npm

以下场景必须重新执行一次 **工具 -> 构建 npm**：

- [ ] `package.json` 有变化
- [ ] 新安装或升级了 npm 依赖
- [ ] 删除过 `miniprogram_npm/`
- [ ] 切换电脑后重新拉取项目
- [ ] 微信开发者工具缓存异常，组件突然找不到

## 1.5 npm 构建失败时的快速处理顺序

按下面顺序排查，通常 5 分钟内能解决：

- [ ] 确认 `package.json` 在项目根目录
- [ ] 确认已执行 `npm install`
- [ ] 确认微信开发者工具已勾选 **使用 npm 模块**
- [ ] 删除旧的 `miniprogram_npm/`
- [ ] 重新执行 **工具 -> 构建 npm**
- [ ] 仍失败时，关闭并重新打开微信开发者工具后再构建一次

---

# 2. 合法域名配置（白名单）

## 2.1 本项目当前必须配置的 `request` 合法域名

`pages/write/write.js` 当前的笔顺数据加载逻辑会依次请求：

- `https://cdn.jsdelivr.net`
- `https://unpkg.com`

因此，微信公众平台后台至少要配置以下 **request 合法域名**：

```text
https://cdn.jsdelivr.net
https://unpkg.com
```

如果后续你把笔顺 JSON 放到自己的静态资源域名上，例如：

```text
https://static.example.com
```

那么也要把它加入 **request 合法域名**。

## 2.2 本项目与音频、图片相关的域名提醒

当前 `data/characters.js` 里，音频和图片路径是占位示例：

```text
cloud://YOUR_ENV_ID/assets/audio/characters/...
cloud://YOUR_ENV_ID/assets/images/cards/...
```

发布前必须完成下面其中一种：

- [ ] 替换成真实的云开发环境 ID
- [ ] 改成你自己的 OSS / COS / CDN HTTPS 地址
- [ ] 或者改为本地包内静态资源路径

## 2.3 `downloadFile` 合法域名怎么配

只有在以下场景下，才需要额外配置 **downloadFile 合法域名**：

- 你主动调用 `wx.downloadFile()` 下载外部音频、图片、JSON
- 你把外部 OSS / COS / CDN 资源先下载到本地缓存再使用

典型例子：

- [ ] `https://your-cos.example.com`
- [ ] `https://your-oss.example.com`
- [ ] `https://static.example.com`

如果你继续使用 `cloud://` 文件 ID，并通过 `wx.cloud` 体系读取云开发资源，通常不是按普通外网域名白名单来配；此时应重点检查：

- [ ] 云开发环境是否已开通
- [ ] 环境 ID 是否正确
- [ ] 文件权限是否允许小程序访问
- [ ] 是否通过 `wx.cloud.getTempFileURL()` 或对应云开发方式正确取到资源

## 2.4 白名单配置入口

进入微信公众平台后台：

```text
mp.weixin.qq.com -> 开发 -> 开发管理 -> 开发设置 -> 服务器域名
```

按实际资源来源配置：

- [ ] `request 合法域名`
- [ ] `downloadFile 合法域名`

## 2.5 白名单排查口诀

如果你看到下面这些现象，第一反应就先查域名白名单：

- [ ] 模拟器能跑，真机不行
- [ ] `wx.request` 直接失败
- [ ] 笔顺 JSON 一直加载中
- [ ] 图片 / 音频 HTTPS 地址在浏览器可打开，但小程序里不可用

---

# 3. 常见报错与排查（Troubleshooting）

## 问题 1：Canvas 层级穿透、拿不到节点、手势导致页面滚动

### 典型现象

- `canvas node is undefined`
- `Cannot read property 'getContext' of undefined`
- 手指在写字区域滑动时，整个页面跟着滚动
- Canvas 看起来被遮挡，或者触摸轨迹不稳定

### 本项目当前实现如何确认

当前主实现不是你手写原生 `<canvas>`，而是使用：

- `pages/write/write.json` 注册 `hanzi-writer-view`
- `pages/write/write.wxml` 使用 `<hanzi-writer-view />`
- `pages/write/write.json` 配置 `"disableScroll": true`
- `pages/write/write.wxml` 在外层写字容器上使用 `catchtouchmove="handleCanvasTouchMove"`

也就是说，**当前仓库的正式实现依赖组件内部 Canvas**，而不是你自己直接操作节点。

请先确认以下两点没有被改掉：

- [ ] `pages/write/write.json` 中仍然有 `"disableScroll": true`
- [ ] `pages/write/write.wxml` 的写字区域外层仍然有 `catchtouchmove`

### 为什么 `catchtouchmove` 很重要

孩子在写字时，手势是连续拖动。

如果不拦截 `touchmove`：

- 页面容易跟着滚动
- 触摸轨迹会被打断
- 汉字笔顺判定会变得不稳定
- 低端机或长页面上，体验会明显变差

### 如果你切换到原生 Canvas 2D 方案，要怎么确认 `type="2d"`

当你不用 `hanzi-writer-view`，而是自己写 `<canvas>` 方案时，必须明确使用 `Canvas 2D`：

```xml
<view class="writer-frame" catchtouchmove="handleCanvasTouchMove">
  <canvas id="writer-canvas" type="2d" class="writer-canvas"></canvas>
</view>
```

对应查询方式应是：

```javascript
const query = wx.createSelectorQuery();
query
  .select('#writer-canvas')
  .fields({ node: true, size: true })
  .exec((res) => {
    const canvas = res && res[0] && res[0].node;
    if (!canvas) {
      console.error('未拿到 Canvas 2D 节点');
      return;
    }

    const ctx = canvas.getContext('2d');
    console.log('Canvas 2D 初始化成功', ctx);
  });
```

如果你使用了 `fields({ node: true })`，却没有在 WXML 中声明 `type="2d"`，就非常容易出现：

- `node` 为空
- `getContext` 不可用
- 模拟器和真机表现不一致

### 推荐排查顺序

- [ ] 先确认当前页面是否仍走 `hanzi-writer-view` 组件方案
- [ ] 确认 `write.json` 中 `disableScroll` 没被删
- [ ] 确认 `writer-frame` 外层仍有 `catchtouchmove`
- [ ] 如果改成原生 Canvas，确认 `<canvas type="2d">` 存在
- [ ] Canvas 节点查询必须放在 `onReady` 或可确认节点已渲染之后执行

---

## 问题 2：汉字笔顺数据加载失败或极慢

### 典型现象

- 页面一直显示“正在加载笔顺数据...”
- 出现“笔顺数据加载失败，请检查网络或改用本地笔顺数据”
- 某些汉字第一次打开特别慢
- 模拟器正常，真机偶发超时

### 本项目当前原因

当前 `pages/write/write.js` 的 `charDataLoader` 会按顺序请求：

- `currentCharacter.writer.strokeDataUrl`
- `https://cdn.jsdelivr.net/...`
- `https://unpkg.com/...`

所以最常见原因有：

- [ ] `request` 合法域名未配置
- [ ] 当前网络访问 CDN 较慢
- [ ] 某些地区对公共 CDN 连接不稳定
- [ ] 真机弱网下首次请求超时

### 第一层解决方案：先把白名单配正确

优先检查：

- [ ] `https://cdn.jsdelivr.net` 已加到 `request` 合法域名
- [ ] `https://unpkg.com` 已加到 `request` 合法域名

### 第二层解决方案：把常用汉字 JSON 放到本地

对于启蒙识字场景，字量通常不大，最稳的做法是把高频字的笔顺 JSON 直接打进小程序包。

例如新增一个本地映射文件：

```javascript
const localCharDataMap = {
  '一': require('../../data/hanzi-writer/u4e00.json'),
  '二': require('../../data/hanzi-writer/u4e8c.json'),
  '三': require('../../data/hanzi-writer/u4e09.json'),
  '上': require('../../data/hanzi-writer/u4e0a.json'),
  '下': require('../../data/hanzi-writer/u4e0b.json')
};
```

然后重写 `charDataLoader`：

```javascript
createCharDataLoader(currentCharacter) {
  return (char, onComplete, onError) => {
    const localData = localCharDataMap[char];

    if (localData) {
      if (typeof onComplete === 'function') {
        onComplete(localData);
      }
      return localData;
    }

    wx.request({
      url: currentCharacter.writer.strokeDataUrl,
      dataType: 'json',
      success: ({ statusCode, data }) => {
        if (statusCode >= 200 && statusCode < 300 && data) {
          if (typeof onComplete === 'function') {
            onComplete(data);
          }
          return;
        }

        if (typeof onError === 'function') {
          onError(new Error('笔顺 JSON 拉取失败'));
        }
      },
      fail: (error) => {
        if (typeof onError === 'function') {
          onError(error);
        }
      }
    });

    return null;
  };
}
```

### 第三层解决方案：把 JSON 放到你自己的稳定静态域名

如果项目字量增多，不想把所有 JSON 都打进主包，推荐：

- [ ] 将笔顺 JSON 托管到你自己的静态资源域名
- [ ] 该域名加入 `request` 合法域名
- [ ] 在 `data/characters.js` 中把 `writer.strokeDataUrl` 指向该域名

### 推荐发布策略

- **首批常用字**：优先本地打包，保证秒开
- **长尾字库**：放稳定 CDN 或自建静态域名
- **真机弱网环境**：尽量避免首次书写时再走公共 CDN

---

## 问题 3：音频播放异常、真机静音、内存泄漏

### 典型现象

- 模拟器里能播，真机没声音
- 进入页面多次后，音频越来越不稳定
- 离开页面后声音还在继续
- 同一个音频第一次能播，第二次无反应

### 本项目当前相关代码位置

- `pages/learn/learn.js`
- `pages/write/write.js`

两处都使用了 `wx.createInnerAudioContext()`。

### 真机为什么更容易暴露问题

`InnerAudioContext` 在真机上的表现比模拟器更接近真实用户环境：

- 系统静音开关影响更明显
- 前后台切换更频繁
- 多次进入页面更容易暴露未销毁实例
- 弱网音频链接更容易触发异常

所以**音频问题必须以真机表现为准**，不能只看模拟器。

### 推荐的音频生命周期写法

核心原则：**一个页面维护一个音频实例，不重复创建；离开页面时及时销毁。**

```javascript
initAudioContext() {
  if (this.audioContext) {
    return;
  }

  const audioContext = wx.createInnerAudioContext();
  audioContext.autoplay = false;
  audioContext.obeyMuteSwitch = false;

  audioContext.onPlay(() => {
    console.log('音频开始播放');
  });

  audioContext.onStop(() => {
    console.log('音频停止播放');
  });

  audioContext.onEnded(() => {
    console.log('音频播放结束');
  });

  audioContext.onError((error) => {
    console.error('音频播放失败', error);
    wx.showToast({
      title: '音频暂时不可用',
      icon: 'none'
    });
  });

  this.audioContext = audioContext;
}

playAudio(src) {
  this.initAudioContext();

  if (!this.audioContext) {
    return;
  }

  if (this.audioContext.src !== src) {
    this.audioContext.src = src;
  }

  this.audioContext.stop();
  this.audioContext.play();
}

onHide() {
  if (this.audioContext) {
    this.audioContext.stop();
  }
}

onUnload() {
  if (this.audioContext) {
    this.audioContext.stop();
    this.audioContext.destroy();
    this.audioContext = null;
  }
}
```

### 本项目音频排查清单

- [ ] 不要每次点击都重新 `createInnerAudioContext()`
- [ ] 页面隐藏时先 `stop()`
- [ ] 页面卸载时必须 `destroy()`
- [ ] 对 `onPlay`、`onError`、`onStop`、`onEnded` 至少保留基础监听
- [ ] 外部音频 URL 必须真实可访问
- [ ] 真机上重复进入页面 5 次以上做回归测试

### 如果音频资源在云端

请再次确认：

- [ ] `cloud://YOUR_ENV_ID` 已替换成真实环境
- [ ] 云文件权限允许访问
- [ ] 如果改成 HTTPS 外链，域名配置已完成

---

# 4. 真机调试与提审建议

## 4.1 “预览”和“真机调试”的区别

### 预览

适合做：

- [ ] 快速看页面布局
- [ ] 检查页面跳转是否通畅
- [ ] 给产品、老师或家长快速体验

特点：

- 操作快
- 接近真实设备运行
- 但调试能力有限
- 不适合作为 Canvas、音频、网络白名单问题的唯一依据

### 真机调试

适合做：

- [ ] 排查 `Canvas` 触摸问题
- [ ] 排查 `InnerAudioContext` 真机播放问题
- [ ] 排查域名白名单、弱网、请求失败
- [ ] 检查本地存储、页面生命周期、性能抖动

特点：

- 可以连接开发者工具查看日志、网络、报错
- 更适合排查真机专属问题
- 对本项目这种“手势 + Canvas + 音频”的页面尤其重要

## 4.2 本项目建议优先在哪些环节使用真机调试

下面这些功能，**必须以真机调试结果为准**：

- [ ] `pages/write/write` 的写字手势是否顺畅
- [ ] 笔顺演示后是否能自动切到 quiz 模式
- [ ] 跟写成功后音效、振动、庆祝层是否正常
- [ ] 反复进入 / 退出页面后音频是否有残留
- [ ] 弱网下笔顺 JSON 是否还能成功加载

## 4.3 提审类目与文案建议

本项目更适合定位为：

- **教育**
- **工具**

不要往“游戏”方向包装。

### 为什么要特别注意

本项目虽然有：

- 跟写成功反馈
- 庆祝动画
- 分数 / 积分感知

但本质上仍应强调：

- 学前识字
- 汉字认读
- 笔顺练习
- 家长陪伴式启蒙

如果提审材料里大量出现“闯关、挑战、PK、奖励、积分兑换、排行榜”等表述，个人主体或教育类产品更容易被误判成游戏化产品。

## 4.4 避免被判定为“游戏”的 Checklist

- [ ] 小程序名称突出“识字、练字、启蒙、学习”
- [ ] 首页文案使用“学习进度、练习记录、今日识字”这类表达
- [ ] 不要出现“闯关成功、等级竞技、对战、抽奖、排行榜”
- [ ] 不要加入任何可兑换、可提现、可抽取的虚拟奖励
- [ ] 如果保留积分，建议解释成“学习星星”或“学习记录”，不要做成游戏货币
- [ ] 提审截图优先展示认字、读音、笔顺练习，而不是庆祝弹层
- [ ] 审核说明中写清楚“面向儿童识字启蒙，核心功能为发音、联想、笔顺练习” 

## 4.5 提审说明建议文案

可以直接参考下面这段：

```text
本小程序用于学前儿童汉字启蒙学习，提供汉字发音、图像联想和笔顺跟写练习功能，帮助孩子完成“认字-理解-书写”的基础识字训练。产品不包含竞技、排行、抽奖、虚拟货币兑换等游戏化玩法，主要用于家庭陪伴式学习和基础教育辅助。
```

---

# 5. 最终上线前复核表

## 5.1 代码与构建

- [ ] `package.json` 已提交
- [ ] `miniprogram_npm` 构建成功
- [ ] `pages/write/write.json` 中组件路径可解析
- [ ] 开发者工具控制台无 npm 相关报错

## 5.2 资源与网络

- [ ] `cdn.jsdelivr.net` 已加入 `request` 合法域名
- [ ] `unpkg.com` 已加入 `request` 合法域名
- [ ] 所有 `YOUR_ENV_ID` 已替换
- [ ] 外部图片 / 音频域名已按实际情况配置白名单

## 5.3 功能回归

- [ ] 首页可以正常进入认字页
- [ ] 认字页发音可以重复播放
- [ ] 跟写页能正常演示笔顺
- [ ] 跟写页手势不会带动页面滚动
- [ ] 笔顺完成后有成功反馈
- [ ] 完成后能正确更新学习进度并返回

## 5.4 真机回归

建议至少测试：

- [ ] 一台 iPhone
- [ ] 一台 Android
- [ ] 一次弱网环境
- [ ] 一次多次进出页面的压力回归

如果这四类都通过，提审成功率和线上稳定性会明显更高。

---

# 6. 一句话结论

如果你只记住 4 件事，请记住这 4 件：

- [ ] **装完 npm 以后，一定要在微信开发者工具里点一次“工具 -> 构建 npm”**
- [ ] **把 `cdn.jsdelivr.net` 和 `unpkg.com` 配进 `request` 合法域名**
- [ ] **写字页一定保留 `disableScroll` 和 `catchtouchmove`**
- [ ] **音频必须真机验证，并在页面卸载时 `destroy()`**
