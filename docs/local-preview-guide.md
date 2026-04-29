# 本地 Windows 预览指南

这个预览入口用于先在 Windows 浏览器里看效果，同时尽量保留与微信小程序一致的数据结构，方便后续继续回到小程序版本。

## 目标

- 先预览“认字 + 跟写”的整体体验
- 尽量复用当前字库字段：`id`、`word`、`pinyin`、`desc`、`paths`、`writer`
- 不影响现有小程序目录结构

## 新增文件

- `local-preview/index.html`
- `local-preview/styles.css`
- `local-preview/main.js`
- `local-preview/server.js`
- `data/characters.shared.json`

## 安装

先在项目根目录执行：

```bash
npm install
```

这一步会安装：

- `hanzi-writer-miniprogram`：给微信小程序用
- `hanzi-writer`：给本地浏览器预览用

## 启动本地预览

在项目根目录执行：

```bash
npm run preview:local
```

正常情况下你会看到：

```text
Local preview running at http://127.0.0.1:5173
```

然后在浏览器打开：

```text
http://127.0.0.1:5173
```

## 当前资源策略

### 已有能力

本地预览已经能直接使用：

- `data/characters.shared.json` 中的字库数据
- `writer.strokeDataUrl` 指向的在线笔顺 JSON
- 浏览器端 `hanzi-writer` 进行笔顺演示和跟写

### 当前没有本地资源时

如果仓库中还没有这些文件：

- `assets/audio/characters/*.mp3`
- `assets/images/cards/*.png`

页面仍然可以运行，只是：

- 认字图会显示占位提示
- 音频可能无法播放
- 跟写笔顺仍然可以通过在线 JSON 正常演示

## 生成本地资源

如果你想在本地预览里看到真实音频和图片，先执行：

```bash
pip install -r requirements-assets.txt
python assets_builder.py --image-mode card --overwrite
```

执行后会生成：

- `assets/audio/characters/*.mp3`
- `assets/images/cards/*.png`
- `data/characters.generated.json`

本地预览会自动尝试读取这些相对路径资源。

## 与微信小程序的关系

### 共享的部分

- 汉字字段结构
- 笔顺 JSON 地址
- 学习页 / 跟写页的核心交互语义
- 学习进度：解锁下一字、积分增加

### 不共享的部分

- 本地预览使用浏览器的 `localStorage` 和 `Audio`
- 微信小程序使用 `wx.setStorage` 和 `InnerAudioContext`
- 本地预览使用 `hanzi-writer`
- 小程序使用 `hanzi-writer-miniprogram`

## 下一步建议

等你确认这个本地版效果 OK 后，我建议继续做两件事：

- 把 `data/characters.js` 改成从共享 JSON 生成，减少双维护
- 给 `assets_builder.py` 增加“把生成结果同步回共享字库”的脚本化流程
