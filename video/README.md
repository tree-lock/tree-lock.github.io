# 视频与封面排版

各期使用同一套夜间配色与视频字体。正文和封面由同一个画布渲染器生成。字体文件留在制作工作区，不复制到网页静态目录。

| 位置 | 字体 | 字重 |
| --- | --- | --- |
| 中文大标题、结论 | [思源宋体 SC](https://github.com/adobe-fonts/source-han-serif) | 700 |
| 正文、图表、中文字幕 | [思源黑体 SC](https://github.com/adobe-fonts/source-han-sans) | 400、700 |
| 英文标识、大号数字 | [Gelasio](https://github.com/SorkinType/Gelasio) | 400、700 |
| 代码、时间、分片编号 | [Source Code Pro](https://github.com/adobe-fonts/source-code-pro) | 400、700 |

四个家族均使用 [SIL Open Font License 1.1](https://openfontlicense.org/how-to-use-ofl-fonts/)。[文件清单](fonts.json)固定上游提交、文件名、授权原件和 SHA-256。初次制作时，从博客仓库根目录运行以下命令。已下载的文件只做校验，无需全局安装。

```sh
node video/fonts.cjs ../build/video-fonts
```

视频工作区使用 Node.js、Fontconfig 的 `fc-query` 和 `@napi-rs/canvas` 1.2.1。新一集在与本仓库同级的 `build/<期号>/` 下创建入口。先加载字库，再创建任何画布。下面是制作入口的起始代码。

```js
const path = require('node:path')
const videoFonts = require('../../tree-lock.github.io/video/fonts.cjs')
const {createCanvas, font, serif, sans, roman, mono} = videoFonts(
  path.resolve(__dirname, '../video-fonts'),
  () => require('@napi-rs/canvas')
)
const canvas = createCanvas(1920, 1080)
const ctx = canvas.getContext('2d')
function text(value, x, y, size, family = sans, bold = false) {
  ctx.font = font(value, size, family, bold)
  ctx.fillText(value, x, y)
}
```

每个字重单独注册。所有文字都通过 `font` 指定字形，禁止自动加载系统字体。遇到文件不符或缺字时停止渲染。换用字库已覆盖的字符，或在确认新字体授权、版本和字形后更新清单。交付前核对标题、字幕、代码行和数字的宽度，抽查封面、讲解和片尾。
