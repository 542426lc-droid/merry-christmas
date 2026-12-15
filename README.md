# 🎄 Merry Christmas · 冰晶极光圣诞树

一张可以直接二次创作的 3D 互动圣诞贺卡：冰晶极光圣诞树、水豚照片星云与画廊、背景音乐、摄像头隔空手势控制，一键导出专属单文件贺卡。

👉 在线预览：<https://542426lc-droid.github.io/merry-christmas/>

## 快速开始

下载或 `git clone` 本仓库后，有三种玩法，按需选择：

### 玩法 1：零代码，直接在页面里定制

1. 双击打开根目录的 `index.html`（或访问在线预览）。
2. 点击右上角 ✨ 按钮，填写收件人、标题、祝福语；可上传自己的照片、替换背景音乐。
3. 点「导出单文件贺卡」，得到一个 `merry-christmas-card.html`，发给朋友双击即可观看；也可以点「复制分享链接」。

也可以直接用网址参数：`index.html?to=小美&title=Merry%20Christmas&msg=冬日安好`

### 玩法 2：换素材后重新构建（推荐）

需要 [Node.js](https://nodejs.org) 18+，没有任何第三方依赖，不用 `npm install`。

1. 把你的照片放进 `assets/photos/`（支持 `.webp` `.png` `.jpg`），把音乐放进 `assets/audio/`（`.mp3` `.m4a` `.wav` `.ogg` 等，自动识别，只会使用 `christmas-list.mp3` 或按文件名排序的第一个）。
2. 运行：

   ```bash
   node scripts/build.mjs --scan-photos
   ```

   `--scan-photos` 会自动扫描 `assets/photos/` 下所有图片并读取尺寸；不加该参数时按 `assets/photos/manifest.json` 构建。
3. 在 `src/config.json` 里修改默认的标题 / 收件人 / 祝福语。
4. 构建结果是根目录的 `index.html`（单文件，图片、音乐、字体全部内联），可直接双击打开或部署到 GitHub Pages。

> 建议照片约 320×480、WebP 格式，数量越多页面越大。

### 玩法 3：改源码

- 样式：`src/styles/main.css`
- 页面骨架：`src/template.html`（`{{...}}` 是构建时被替换的占位符，不要删）
- 主场景（树、星云、手势、定制面板）：`src/js/scene.js`
- 音乐引擎：`src/js/music.js`　背景代码打字效果：`src/js/typewriter.js`
- 3D 引擎（Three.js r180 打包版，一般不用改）：`src/vendor/ice-tree-engine.js`

改完运行 `node scripts/build.mjs` 重新生成 `index.html`。本地预览：

```bash
node scripts/preview.mjs        # 打开 http://localhost:3000
```

摄像头手势只能在 `localhost` 或 HTTPS 下使用，所以测试手势请用预览服务器（或部署后的 GitHub Pages），不要用 `file://`。

也可以用 npm 脚本：`npm run build` / `npm run build:scan` / `npm run dev`。

## 操作方式

| 方式 | 操作 |
| --- | --- |
| 鼠标 / 触摸 | 拖动旋转视角，滚轮 / 双指缩放，点击树顶星打开水豚照片星云与画廊，点击冰晶球或礼盒探索惊喜 |
| 键盘 | 方向键旋转，`+` / `-` 缩放，`Esc` 收起，`D` 开启一镜自动运镜（适合录屏） |
| 摄像头手势 | 点右上角手掌图标开启：✊ 归树 · 🖐️ 三层画廊 · ✌️ 炸星河 · 👌 捏合看图（左右晃动切图）· 👋 旋转 / 缩放 |
| 其他按钮 | 🔊 音乐开关，📷 保存高清截图，↻ 重播开场，✨ 定制贺卡 |

## 目录结构

```
index.html                 构建产物（单文件，可直接使用）
src/
  template.html            页面模板
  config.json              默认标题 / 收件人 / 祝福语
  styles/                  样式与字体声明
  js/                      场景、音乐、打字机效果
  vendor/ice-tree-engine.js  Three.js 打包
assets/
  photos/                  照片 + manifest.json + credits.json
  audio/                   背景音乐
  fonts/                   Great Vibes 字体
scripts/
  build.mjs                构建脚本
  preview.mjs              本地预览服务器
```

## 发布到 GitHub Pages

仓库 Settings → Pages → 选择 `main` 分支 / `(root)`，保存后即可通过 `https://<你的用户名>.github.io/<仓库名>/` 访问。

## 版权与致谢

- 本项目代码使用 [MIT License](LICENSE)。
- 第三方组件：[Three.js](https://github.com/mrdoob/three.js)（MIT）、[Great Vibes](https://github.com/googlefonts/great-vibes) 字体（SIL OFL 1.1），许可全文见 [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt)。
- 摄像头手势使用 [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe)，首次开启时会在线加载模型（需要联网）。
- `assets/photos/` 中的水豚噜噜图片来自网络与个人收集的素材，版权归原作者 / 版权方所有，来源见 [credits.json](assets/photos/credits.json)。**仅供学习交流，若要公开传播或商用，请替换为你自己拥有版权的图片。**
- 背景音乐 *Christmas List* 同样请自行确认使用授权，建议替换为你有权使用的音乐。
