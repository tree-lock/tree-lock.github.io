# TreeZLock

[首页](https://tree-lock.github.io/) · [第四期《点了停止，还能从原处接着写吗？》](https://tree-lock.github.io/posts/stop-continue/) · [第三期《AI 回答到一半断网了，重连后要重发问题吗？》](https://tree-lock.github.io/posts/stream-resume/) · [第二期《为什么我咳嗽了一声，AI 就闭嘴了？》](https://tree-lock.github.io/posts/vad/) · [第一期《为什么你打断了 AI，它却还在继续说话？》](https://tree-lock.github.io/posts/barge-in/) · [订阅更新](https://tree-lock.github.io/feed.xml)

每期用一篇互动博客讲清一个前端问题。可以先看视频，点章节或字幕定位，再顺着正文读代码、动手做实验。点小节标题旁的时间，就能回看对应的视频片段。

## 本地预览

使用 Node.js 22.14+ 和 pnpm 12。在仓库根目录运行以下命令，然后打开 [localhost:4173](http://localhost:4173/)。

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm run check
pnpm run preview
```

构建脚本从 `content/` 读取内容、从 `static/` 复制静态资源，生成 `docs/`。请修改源文件后重新构建。检查脚本核对每期的首页入口、视频和字幕时间、实验组件、站内链接、站点地图及 RSS。

## 新增一期

运行 `pnpm run new turn-taking`，将 `turn-taking` 换成本期短链接名。命令按已有最大期号递增，在 `content/turn-taking/` 创建两份草稿，保留已有目录。构建跳过 `draft: true` 的内容。

1. 在 `episode.json` 填写标题、摘要、标签、发布日期（YYYY-MM-DD）、时长（MM:SS）和章节。可另填准确时长 `durationMs`，以毫秒为单位，四舍五入到秒后应与 `duration` 一致。章节从 `00:00` 开始，按时间递增。核对期号、`release` 标签与 `video` 文件名。`credit` 默认说明旁白使用作者本人授权的 AI 合成音色，按本期实际情况修改，注明音频来源。
2. 在 `article.md` 写正文，首行一级标题与 `title` 完全一致。首页使用这一期的标题、摘要和封面。要自定义首页插图，可在本期目录添加静态片段 `cover.html`，整个入口已有链接，插图中无需再放按钮或链接。
3. 添加视频封面 `poster.png` 和同版字幕 `zh-CN.srt`。若末句之后留有纯配乐，可以在 `episode.json` 里用 `outroMs` 标出实测片尾时长（0 到 5000 毫秒）。扣除片尾后，与末条字幕结束时间的差值不能超过两秒。即使成片已带字幕，仍需提供 SRT，用于逐句跳转和下载。
4. 核对内容与素材授权后，将 `draft` 改为 `false`，构建、检查并预览本期。发布后首页、RSS 和站点地图都指向同一个地址 `/posts/turn-taking/`。

### 全系列视频与封面字体

第一期及后续各期统一使用[视频字库](video/README.md)。标题用思源宋体，正文与字幕用思源黑体，英文标识及大数字用 Gelasio，代码和时间用 Source Code Pro。网页主题仍由站点样式表管理。

### 安排视频和正文

用独占一行的注释标出播放器和小节时间，注释与正文之间留空行。例如第一期采用这样的写法。

```md
# 为什么你打断了 AI，它却还在继续说话？

我问语音助手「深圳明天天气怎么样？」说到一半，我改问广州。

<!-- player -->

<!-- 00:19.497 -->

## 打断时，三段声音走到了哪里？

语音可能正在播放、已经入队，或仍在解码。

<!-- lab 03:24.149 -->
```

- `<!-- player -->` 前面是导语，后面是正文。省略时播放器放在正文之前。每期最多使用一次。
- 在正文标题前写 `<!-- MM:SS -->`，为这个标题添加回看按钮。时间要早于视频结束，可以与文章顺序不同。视频章节和正文都支持 `MM:SS.mmm`，第一章从 00:00 开始，可以保留无对白的前奏。其余章节和正文跳转采用 SRT 的句子起点。页面显示分、秒，实际跳转和目录联动保留毫秒。
- `<!-- lab 03:24.149 -->` 在当前位置插入实验，点击实验下方的「03:24」会从第 204.149 秒回看两种结果。只需实验时用 `<!-- lab -->`。没有实验时省略该标记和实验文件。

### 在文中嵌入实验

按[第一期实验](content/barge-in/lab.html)的结构，在本期目录添加 `lab.html`，以 `<section id="lab">` 作为根元素。在 `static/assets/` 放同名的 `turn-taking.css` 和 `turn-taking.js`，分别提供局部样式和原生模块。每期保留一个主实验入口。第一期另用 `<!-- decode -->` 将 `decode.html` 的解码时间对照放进对应小节。用 `<!-- 00:51.332 #serial -->` 为新小节单独指定锚点，避免后文的已有链接改变。

实验初始暂停。用户开始操作时，实验根元素派发可冒泡的 `lab:interact` 事件，让视频暂停。视频开始播放时，实验监听根元素的 `lab:pause` 事件并暂停模拟。可将公开源码打包成 `lab.zip` 放进本期目录，文末会自动显示下载链接。

在 `episode.json` 中可用 `labTitle` 修改目录标题，用 `labAction` 修改播放器旁的实验入口，用 `labReplay` 修改回看按钮说明（默认「回看演示」）。第一期的 `legacyWatch` 和 `legacyLab` 专供已分享的旧网址跳转，新一期无需这两个字段。

### 第一期的 A/B 试听与离线实验

在[语音打断实验](https://tree-lock.github.io/posts/barge-in/#lab)点「试听 A」或「试听 B」听完整对话。可以先手动选择打断时刻，再听这次操作产生的播放顺序。试听时模拟时钟暂停，切回视频或拖动进度会停止试听。

网页首次点击试听时才加载 `/media/barge-in/dialogue.wav`。文件里是成片用过的七句 AI 合成对白。构建与检查只允许每一期已核对大小和 SHA-256 摘要的合并试听文件。不要把录音样本放进 `content/` 或 `static/`。

修改第一期实验后，在仓库根目录运行 `node scripts/package-lab.mjs`，使用本机的 `zip` 命令重新生成 `content/barge-in/lab.zip`。然后按上文步骤构建并检查。解压[离线包](https://tree-lock.github.io/media/barge-in/lab.zip)后双击 `index.html` 即可试听，页面内嵌音频，不需要本地服务器。包内附实验源文件、说明和 TypeScript 测试。

### 第二期的打断判定实验

打开[语音打断判定实验](https://tree-lock.github.io/posts/vad/#lab)，选择「轻咳一声」或「轻声说『停』」。可以单独试听，也可以连续播放 A、B。调节音量门限或要求连续过线的时长，观察判断如何改变。

实验用实测数据判断是否停播，再匹配第二期成片中的对应回放。试听音轨 `/media/vad/dialogue.wav` 只包含混音后的提问和四个片段，点击后加载，不访问麦克风。每次改动实验后，运行 `node scripts/package-lab.mjs vad` 更新[离线包](https://tree-lock.github.io/media/vad/lab.zip)，再构建检查。离线包附带 [TypeScript 控制器](static/lab/vad.ts) 和测试。

### 第三期的断网重连实验

打开[断网重连实验](https://tree-lock.github.io/posts/stream-resume/#lab)，点「模拟重连」或「下一段」，观察同一个断点上两种接口分别发来哪些字。连续试听后，把 B 从「直接追加」切到「对齐再补」。点「回到断点」，再收两段，看看重放中跨过断点的「下午有阵雨」是怎样处理的。

实验在浏览器本地模拟分段。三个断点的试听都只使用第三期成片里的助手对白，不需要访问麦克风。运行 `node scripts/package-lab.mjs stream-resume` 更新[离线包](https://tree-lock.github.io/media/stream-resume/lab.zip)，再构建并检查。`node static/lab/stream-resume.test.mjs` 直接测试页面使用的[拼接逻辑](static/assets/stream-resume.js)。

### 第四期的停止与续写实验

打开[停止与续写实验](https://tree-lock.github.io/posts/stop-continue/#lab)，选择原任务的结果，再点「连点两次继续」。可点击毫秒数跳到某次请求或回执，连续试听时留意同一气泡里有几次「第四」。时间与地名是演示预设，声音来自第四期成片中的四段助手对白。

执行 `node static/lab/stop-continue.test.mjs` 核对三种结果和试听顺序。编辑源码后，运行 `node scripts/package-lab.mjs stop-continue` 更新[离线包](https://tree-lock.github.io/media/stop-continue/lab.zip)，再构建和检查。

## 发布视频与站点

成片单独托管在 GitHub Releases，GitHub Pages 从 `main` 分支的 `/docs` 目录发布。**MP4 放在仓库外，录音样本和模型权重请始终保留在本地。** 第一期使用 [ep-01](https://github.com/tree-lock/tree-lock.github.io/releases/tag/ep-01) 中的 `EP01-Barge-In-v9.mp4`（夜间版，含并行解码与串行对照），时长 4 分 45 秒。

第二期使用 [ep-02](https://github.com/tree-lock/tree-lock.github.io/releases/tag/ep-02) 中的 `EP02-VAD-v5.mp4`，时长 3 分 52 秒。第三期使用 [ep-03](https://github.com/tree-lock/tree-lock.github.io/releases/tag/ep-03) 中的 `EP03-A3-rain.mp4`，时长 3 分 58 秒。第四期使用 [ep-04](https://github.com/tree-lock/tree-lock.github.io/releases/tag/ep-04) 中的 `EP04-timeline.mp4`，时长 4 分 59 秒。后续可用已登录的 GitHub CLI 创建 Release 并附上成片。文件名及大小写须与 `episode.json` 的 `video` 一致。

```sh
gh release create ep-05 "$HOME/Movies/EP05-turn-taking.mp4" --title "EP05" --notes "本期使用 AI 旁白。"
# 仅在已有 Release 且附件缺失时改用这一条
gh release upload ep-05 "$HOME/Movies/EP05-turn-taking.mp4"
```

确认本地预览能播放视频、跳转到对应时间、下载字幕，实验与视频能互相暂停后，检查暂存文件再推送。包含自定义插图或实验时，也要暂存对应的源文件。

```sh
pnpm run build
pnpm run check
git add -- content/turn-taking/episode.json content/turn-taking/article.md \
  content/turn-taking/poster.png content/turn-taking/zh-CN.srt docs
git diff --cached --stat
git commit -m "发布新一期互动博客"
git push origin main
```
