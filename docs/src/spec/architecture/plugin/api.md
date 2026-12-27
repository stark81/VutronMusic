---
last-updated: 2026-12-27
title: 插件 API 参考
order: 6
---

# 插件 API 参考

## 设计原则

| 原则 | 说明 | 反例 |
| --- | --- | --- |
| **按资源域分组** | search / track / album / playlist / artist / mv / comment | 把 search 和 login 放一起 |
| **动词 + 资源** | `getPlaylistDetail`, `likeATrack` | `doStuff` |
| **统一返回结构** | 所有方法返回 `{ code, ...data }` | 有的返回 `{ data }` 有的返回 `{ result }` |
| **默认 404 回退** | 未实现的方法返回 `{ code: 404 }` | 抛异常让 UI 崩溃 |
| **Zod Schema 守卫** | 所有入参和返回值有 Schema 校验 | 纯 TypeScript 接口，运行时无校验 |

## 方法分类索引

### 首页与发现 (5)

| 方法                   | 参数     | 返回                                     |
| ---------------------- | -------- | ---------------------------------------- |
| `getBanner`            | —        | `{ code, data: Banner[] }`               |
| `getRecommendPlaylist` | —        | `{ code, data: Playlist[] }`             |
| `getRecommendTracks`   | —        | `{ code, data: Track[], sourceContext }` |
| `personalFM`           | —        | `{ code, data: Track[], sourceContext }` |
| `fmTrash`              | `{ id }` | `{ code }`                               |

### 搜索 (1)

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `search` | `{ tab, keywords, page? }` | `{ code, data: Track[]\|Album[]\|..., count, sourceContext }` |

最核心方法之一。`tab` 指定搜索类型：`tracks` / `albums` / `artists` / `playlists` / `mvs`。`sourceContext` 由插件返回分页上下文。

参数约定（框架侧，见 `SearchPage.loadData`）：

| 场景 | 传给插件的参数 |
| --- | --- |
| 重新搜索（`reset: true`，含换关键词、切 tab） | 只有 `{ tab, keywords, reset }`，**不带**上一轮的 `sourceContext` |
| 加载更多（`reset: false`） | `{ ...sourceContext, tab, keywords, reset }`，框架参数优先 |

因此不要把 `keywords`、`tab` 这类请求参数放进 `sourceContext`——它只用于翻页游标（`page` / `count` / `StartIndex` / `_start`）。历史上 netease 把 `keywords` 放进上下文，导致「在搜索结果页再次搜索，标题变了但结果没变」（issue #431）。

### 登录 (5)

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `loginQrKey` | — | `{ code, data: { url, qrcode } }` |
| `loginQrCodeCheck` | `{ key }` | `{ code, message, user?: { userId, avatarUrl, nickname, isVip, signature } }` |
| `doLogin` | `{ account, pwd, type? }` | `{ code, data?: { userId, avatarUrl, nickname, isVip, signature, scanDir? }, message? }` |
| `doLogout` | — | `{ code }` |
| `getAccount` | — | `{ code, baseUrl, userName, pwd }` |

### 歌曲 (6)

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `songUrl` | `{ id }` | `{ code, data: { url: string[], replayGain, peak, cueOffset?, cueDuration? } }` |
| `getTrackDetail` | `{ id }` | `{ code, data: Track[] }` |
| `getLyric` | `{ id }` | `{ code, data: LyricLine[] }` |
| `topSong` | `{ type? }` | `{ code, data: Track[], sourceContext }` |
| `getAllTracks` | `{ offset, limit }` | `{ code, data: Track[], count, sourceContext }` |
| `matchTrack` | `{ name, album?, artists, duration }` | `{ code, data?: { confidence, sourceContext, picUrl? } }` |

`songUrl` — 所有插件中**必须实现**的方法。`matchTrack` 用于跨平台音源匹配，返回 confidence 表示匹配置信度。

内置本地插件的 `getLyric` 使用 `filePath` 查找已授权目录内的外置字幕。首选版本仍放在 `data` 中，`subtitleName` 为相对于音频所在目录的文件名，`alternatives` 为其他版本的 `{ name, lines }` 数组。这两个字段可省略。带有 `timedSubtitle: true` 的行按秒计时，桌面窗口在 `[start, end)` 内显示文本，空档清屏。

支持 LRC、WebVTT、SRT、ASS、SSA 和包含对应时间轴的 TXT。比如 `01.mp3` 可以匹配 `01.lrc`、`01.mp3.vtt` 或 `01.zh-CN.srt`。同目录优先，跨目录只搜索当前专辑或作品范围，遇到多个同等匹配的音轨时跳过该字幕。ASS/SSA 仅显示文本。

### 专辑 (5)

| 方法             | 参数                | 返回                                                |
| ---------------- | ------------------- | --------------------------------------------------- |
| `albumDetail`    | `{ id }`            | `{ code, data: AlbumDetail }`                       |
| `topAlbums`      | `{ area?, type? }`  | `{ code, hasMore, albums: Album[], sourceContext }` |
| `newAlbums`      | `{ area?, limit? }` | `{ code, data: Album[], sourceContext }`            |
| `artistAlbums`   | `{ id }`            | `{ code, data: Album[], sourceContext }`            |
| `subscribeAlbum` | `{ id, subscribe }` | `{ code }`                                          |

### 艺术家 (8)

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `artistDetail` | `{ id }` | `{ code, artist: ArtistDetail, songs: Track[], sourceContext }` |
| `artistMVs` | `{ id, offset?, limit? }` | `{ code, data: Mv[], sourceContext }` |
| `topArtists` | `{ area?, offset?, limit? }` | `{ code, data: Artist[], sourceContext }` |
| `artistsList` | `{ cat?, offset?, limit? }` | `{ code, data: Artist[], sourceContext }` |
| `simiArtists` | `{ id }` | `{ code, data: Artist[], sourceContext }` |
| `followArtist` | `{ id, follow }` | `{ code }` |
| `userLikedArtists` | — | `{ code, data: Artist[], sourceContext }` |
| `getArtistCatlist` | — | `{ code, data: ArtistCatlist[] }` |

### 歌单 (13)

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `getPlaylistDetail` | `{ id }` | `{ code, data: PlaylistDetail }` |
| `getPlaylistTracks` | `{ id, offset?, limit? }` | `{ code, data: Track[], sourceContext }` |
| `userPlaylist` | `{ uid? }` | `{ code, liked, playlists: Playlist[], albums: Album[], sourceContext }` |
| `catlist` | — | `{ code, data: PlaylistCatlist }` |
| `getCategoryPlaylist` | `{ cat, offset?, limit? }` | `{ code, data: Playlist[], sourceContext }` |
| `createPlaylist` | `{ name, description? }` | `{ code }` |
| `editPlaylist` | `{ id, name?, description? }` | `{ code }` |
| `deletePlaylist` | `{ id }` | `{ code }` |
| `subscribePlaylist` | `{ id, subscribe }` | `{ code }` |
| `addOrRemoveTracksToPlaylist` | `{ id, trackIds, op }` | `{ code }` |
| `reorderPlaylistTracks` | `{ id, trackIds }` | `{ code }` |
| `rankList` | `{ ...sourceContext }` | `{ code, data: Playlist[], sourceContext }` |
| `rankTop` | — | `{ code, data: Playlist[] }` |

### MV (4)

| 方法           | 参数                | 返回                                  |
| -------------- | ------------------- | ------------------------------------- |
| `mvDetail`     | `{ id }`            | `{ code, data: MvDetail }`            |
| `subAMV`       | `{ id, subscribe }` | `{ code }`                            |
| `likeAMV`      | `{ id, like }`      | `{ code }`                            |
| `userLikedMVs` | —                   | `{ code, data: Mv[], sourceContext }` |

### 评论 (5)

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `getCommentTab` | `{ type, id }` | `{ code, data: CommentTab[] }` |
| `getComments` | `{ id, type?, offset?, limit? }` | `{ code, data: Comment[], count, sourceContext }` |
| `likeAComment` | `{ commentInfo, currentStatus, type }` | `{ code }` |
| `submitAComment` | `{ t: 'sub'\|'del'\|'reply', type, comment?, commentId? }` | `{ code, data }` |
| `getFloorComments` | `{ id, commentId }` | `{ code, data: Comment[], count, sourceContext }` |

评论内容类型：`track` / `album` / `playlist` / `mv`。

### 收藏 (4)

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `likeATrack` | `{ op: 'add'\|'del', playlist?, tracks }` | `{ code }` |
| `likelist` | `{ uid? }` | `{ code, data: Track[], sourceContext }` |
| `userLikedArtists` | — | `{ code, data: Artist[], sourceContext }` |
| `userLikedMVs` | — | `{ code, data: Mv[], sourceContext }` |

### 用户 (3)

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `userRecord` | `{ uid?, type? }` | `{ code, weekData: Track[], allData: Track[], sourceContext }` |
| `cloudDisk` | `{ offset?, limit? }` | `{ code, data: Track[], sourceContext }` |
| `resizePicUrl` | `{ url, param }` | `{ code, data: string }` |

### 统计 (2)

| 方法             | 参数                     | 返回       |
| ---------------- | ------------------------ | ---------- |
| `scrobble`       | `{ id, time }`           | `{ code }` |
| `reportPlayback` | `{ type, id, position }` | `{ code }` |

### 系统 (2)

| 方法            | 参数          | 返回                                   |
| --------------- | ------------- | -------------------------------------- |
| `updateBaseUrl` | `{ baseUrl }` | `{ code }`                             |
| `systemPing`    | —             | `{ code, status, scanDir?: string[] }` |

`systemPing` 返回 `status` 表示服务状态：`login` / `logout` / `offline`。

### 分类 (4)

| 方法               | 参数 | 返回                              |
| ------------------ | ---- | --------------------------------- |
| `getTrackCatlist`  | —    | `{ code, data: TrackCatlist[] }`  |
| `getAlbumCatlist`  | —    | `{ code, data: AlbumCatlist[] }`  |
| `getArtistCatlist` | —    | `{ code, data: ArtistCatlist[] }` |
| `catlist`          | —    | `{ code, data: PlaylistCatlist }` |

`catlist` 也在「歌单」分类中列出，两个分类共享同一实现。

## 方法覆盖度

| 插件类型 | 必须实现（P0） | 建议实现（P1） |
| --- | --- | --- |
| library | `search`, `songUrl`, `getTrackDetail`, `getPlaylistDetail` | `login*`, `getLyric`, `getComments` |
| stream | `updateBaseUrl`, `songUrl`, `getPlaylistDetail` | `search`, `getTrackDetail` |
| local | `getAllTracks`, `getTrackDetail`, `songUrl` | — |

## 返回结构

```json
// 成功
{ "code": 200, "data": { /* 具体数据 */ } }

// 方法未实现（由 defaultMap 自动提供）
{ "code": 404, "message": "not implemented" }

// 服务错误
{ "code": 500, "message": "错误原因" }
```
