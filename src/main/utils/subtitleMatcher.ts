import { readdir } from 'node:fs/promises'
import path from 'node:path'

const formats = ['.lrc', '.vtt', '.srt', '.ass', '.ssa', '.txt']
const audioExt = /^\.(?:mp3|aiff?|aifc|flac|alac|m4a|aac|wav|opus)$/i
const workName = /(?:^|[^a-z0-9])(?:rj|vj|bj)\d{5,}(?!\d)/i
const scriptDir =
  /(?:^|[^a-z])(?:scripts?|subtitles?|lyrics?|subs?|lrc)(?:$|[^a-z])|字幕|汉化|漢化|台本|脚本|劇本|剧本|歌词|歌詞/i
const mediaDir = /^(?:mp3|wav|flac|m4a|audio|tracks?|音声(?:文件|ファイル)?|音频|音頻)$/i
const discDir = /^(?:disc|cd)\s*0*(\d+)$/i
const isAudioDir = (s: string) => mediaDir.test(s) || discDir.test(s)
const languageSuffix =
  /\.(?:(?:zh|ja|ko|en|fr|de|es|it|pt|ru|th|vi|id|ar)(?:[-_][a-z]{2,4}){0,2}|chs|cht|chi|zho|cn|jp|jpn|kor|eng|简中|繁中|简体|繁体|中文|日文|英文)$/i

const key = (s: string) => s.normalize('NFKC').trim().toLowerCase()

type Allowed = (target: string) => boolean

// 有作品编号时止于最近一层作品目录。普通专辑只从音频子目录回到专辑层，
// 不以授权的大型音乐库为搜索根。
function scope(dir: string, isAllowed: Allowed) {
  for (let p = dir; path.dirname(p) !== p; p = path.dirname(p)) {
    if (workName.test(key(path.basename(p)))) {
      if (isAllowed(p)) return { root: p, work: true }
      break
    }
  }
  let root = dir
  while (isAudioDir(key(path.basename(root)))) {
    const parent = path.dirname(root)
    if (parent === path.dirname(parent) || !isAllowed(parent)) break
    root = parent
  }
  return { root, work: false }
}

type Folder = {
  dir: string
  branch: string
  version: string
  disc?: string
}

// 例：script/Disc 2 对应 audio/Disc 2，但不对应 audio/Disc 1。
function folder(root: string, dir: string): Folder {
  const parts = path.relative(root, dir).split(path.sep).map(key)
  const branch = parts
    .filter((part) => !scriptDir.test(part))
    .map((part) => part.replace(discDir, 'disc$1'))
  return {
    dir: dir.normalize('NFC'),
    branch: branch.join('/'),
    version: branch.filter((part) => !mediaDir.test(part)).join('/'),
    disc: branch.find((part) => discDir.test(part))
  }
}

function distance(audio: Folder, sub: Folder): number {
  if (audio.dir === sub.dir) return 0
  if (audio.branch === sub.branch) return 1
  if (audio.version === sub.version) return 2
  return 3
}

/** 仅枚举文件名。优先同目录、无语言后缀的字幕，其次按格式和音频后缀排序。 */
export async function findSubtitleCandidates(
  audioPath: string,
  isAllowed: Allowed
): Promise<string[]> {
  if (!path.isAbsolute(audioPath) || !audioExt.test(path.extname(audioPath))) return []
  const audio = path.resolve(audioPath)
  const dir = path.dirname(audio)
  if (!isAllowed(audio) || !isAllowed(dir)) return []

  const { root, work } = scope(dir, isAllowed)
  const target = folder(root, dir)
  const base = key(path.parse(audio).name)
  const full = key(path.basename(audio))
  const tracks: { folder: Folder; name: string }[] = []
  const otherStems = new Set<string>()
  const subs: {
    file: string
    folder: Folder
    format: number
    explicit: boolean
    languageStem?: string
  }[] = []

  async function visit(current: string, inScriptDir: boolean) {
    if (!isAllowed(current)) return
    const entries = await readdir(current, { withFileTypes: true }).catch(() => [])
    const location = folder(root, current)
    for (const item of entries) {
      if (item.name.startsWith('.') || item.isSymbolicLink()) continue
      const file = path.join(current, item.name)
      if (item.isDirectory()) {
        const name = key(item.name)
        if (workName.test(name)) continue
        const script = inScriptDir || scriptDir.test(name)
        if (work || script || isAudioDir(name)) await visit(file, script)
        continue
      }
      if (!item.isFile()) continue
      const { name, ext } = path.parse(item.name)
      const stem = key(name)
      const plain = stem === base || stem === full ? stem : stem.replace(languageSuffix, '')
      if (plain !== base && plain !== full) continue
      if (audioExt.test(ext)) {
        if (stem === base) tracks.push({ folder: location, name: key(item.name) })
        else otherStems.add(stem)
        continue
      }
      const format = formats.indexOf(ext.toLowerCase())
      if (format !== -1 && isAllowed(file)) {
        subs.push({
          file,
          folder: location,
          format,
          explicit: plain === full,
          languageStem: plain === stem ? undefined : stem
        })
      }
    }
  }
  await visit(root, false)

  if (!tracks.some((t) => t.folder.dir === target.dir && t.name === full)) return []
  return subs
    .filter((sub) => {
      // 存在 01.ja.mp3 时，01.ja.vtt 是它的同名字幕，不再分配给 01.mp3。
      if (sub.languageStem && otherStems.has(sub.languageStem)) return false
      if (target.disc && sub.folder.disc && target.disc !== sub.folder.disc) return false
      const rank = distance(target, sub.folder)
      if (rank === 0) return true
      // 同名的其它版本有同等或更强归属时，不猜测。音频后缀可以排除其它编码。
      return !tracks.some(
        (t) =>
          t.folder.dir !== target.dir &&
          (!sub.explicit || t.name === full) &&
          distance(t.folder, sub.folder) <= rank
      )
    })
    .sort(
      (a, b) =>
        distance(target, a.folder) - distance(target, b.folder) ||
        Number(!!a.languageStem) - Number(!!b.languageStem) ||
        a.format - b.format ||
        Number(b.explicit) - Number(a.explicit) ||
        a.file.localeCompare(b.file)
    )
    .map((s) => s.file)
}
