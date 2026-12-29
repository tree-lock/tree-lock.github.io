import { lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const content = join(import.meta.dirname, '..', 'content')

async function nextEpisode(entries) {
  let highest = 0
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const file = join(content, entry.name, 'episode.json')
    const { episode } = JSON.parse(await readFile(file, 'utf8'))
    if (!Number.isSafeInteger(episode) || episode < 1) {
      throw new Error(`请先核对 content/${entry.name}/episode.json 的期号`)
    }
    highest = Math.max(highest, episode)
  }
  return highest + 1
}

async function main(args) {
  const [slug] = args
  if (args.length !== 1 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error('用法为 pnpm run new <slug>，请使用小写英文字母、数字和单个连字符，如 turn-taking')
  }
  if (!(await lstat(content)).isDirectory()) {
    throw new Error('content 必须是站点内的普通目录')
  }
  const entries = await readdir(content, { withFileTypes: true })
  if (entries.some(entry => entry.name === slug)) {
    throw new Error(`content/${slug} 已存在，未覆盖`)
  }

  const episode = await nextEpisode(entries)
  const number = String(episode).padStart(2, '0')
  const draft = {
    draft: true,
    episode,
    date: '',
    title: '待填写标题',
    summary: '',
    tag: '',
    duration: '',
    release: `ep-${number}`,
    video: `EP${number}-${slug}.mp4`,
    poster: 'poster.png',
    credit: '',
    chapters: [['00:00', '']],
  }
  const dir = join(content, slug)
  await mkdir(dir)
  await writeFile(join(dir, 'episode.json'), JSON.stringify(draft, null, 2) + '\n', { flag: 'wx' })
  const article = `# ${draft.title}

<!-- 用一个具体场景引出本期问题。 -->

<!-- player -->

<!-- 00:00 -->

## 问题是怎么出现的？

<!-- 在正文中解释现象、展示代码。需要内联实验时，按 README 插入实验标记。 -->
`
  await writeFile(join(dir, 'article.md'), article, { flag: 'wx' })
  console.log(`已创建草稿 content/${slug}/。请按 video/README.md 的统一字库制作视频和封面，填写资料和正文，补齐 poster.png 与 zh-CN.srt，核对视频后将 draft 改为 false。`)
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
