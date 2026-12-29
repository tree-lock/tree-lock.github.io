# TreeZLock

[首页](https://tree-lock.github.io/) · [第一期文章](https://tree-lock.github.io/posts/barge-in/) · [观看视频](https://tree-lock.github.io/watch/barge-in/) · [语音打断实验](https://tree-lock.github.io/lab/)

站点由本地脚本生成。GitHub Pages 从 `main` 分支的 `/docs` 目录发布，视频单独托管在 GitHub Releases。

## 本地预览

使用 Node.js 22.14+ 和 pnpm 12。在仓库根目录运行以下命令，打开 [localhost:4173](http://localhost:4173/)。

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm run check
pnpm run preview
```

## 新增一期

运行 `pnpm run new turn-taking`，将 `turn-taking` 换成新一期的短链接名。命令按已有最大期号递增，只在 `content/turn-taking/` 创建两份草稿，不覆盖已有目录。构建会跳过 `draft: true` 的内容。

1. 填写 `episode.json` 中的标题、摘要、标签、发布日期（YYYY-MM-DD）、时长（MM:SS）和章节。章节从 `00:00` 开始，按时间递增。核对期号、`release` 标签与 `video` 文件名。
2. 在 `article.md` 写正文，第一行的一级标题须与 `title` 完全一致。可用 `articleTitle` 和 `articleSummary` 自定义首页文章卡片。观看页的 `credit` 默认说明旁白使用作者本人授权的 AI 合成音色，请按实际情况调整，并在使用 AI 旁白时明确标注。
3. 添加 `poster.png` 和 `zh-CN.srt`。视频内嵌中文硬字幕，仍需提供同版 SRT 供下载。末条字幕结束时间与视频时长相差不能超过两秒。
4. 发布前先在本地确认仅使用本人拥有或已获授权的素材，检查声音、字幕与章节。把 `draft` 明确改为 `false`，重新构建、检查并预览文章与观看页。

新一期默认不附实验。如需新增实验，在 `static/` 下准备页面，用 `lab` 指向它的站内路径。可用 `labTitle` 和 `labSummary` 自定义实验卡片，另将公开源码压缩为本期目录下的 `lab.zip` 供下载。

## 发布视频与站点

MP4 放在仓库外。**不要将视频、录音样本或模型权重提交到 Git，也不要把样本上传到 Release。** 第一期使用 [ep-01](https://github.com/tree-lock/tree-lock.github.io/releases/tag/ep-01)，附件名为 `EP01-Barge-In-v2.mp4`。文件名及大小写必须与 `episode.json` 的 `video` 一致。

以下以第二期为例。用已登录的 GitHub CLI 创建 Release 并附上成片。若标签对应的 Release 已存在，只用第二条命令补传缺少的附件。

```sh
gh release create ep-02 "$HOME/Movies/EP02-turn-taking.mp4" --title "EP02" --notes "本期使用 AI 旁白。"
# 仅在已有 Release 且附件缺失时使用
gh release upload ep-02 "$HOME/Movies/EP02-turn-taking.mp4"
```

确认观看页能播放成片、字幕链接能下载后，在 `main` 分支显式暂存本期文件和构建产物，检查清单再推送。

```sh
pnpm run build
pnpm run check
git add -- content/turn-taking/episode.json content/turn-taking/article.md \
  content/turn-taking/poster.png content/turn-taking/zh-CN.srt docs
git diff --cached --stat
git commit -m "发布第二期文章与视频页"
git push origin main
```
