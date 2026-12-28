# VutronMusic Subtitles

基于 VutronMusic v4.2.0 的本地字幕版。应用和原版分开安装，各自保存设置与资料库。两者都使用本地端口 41830，同时只能运行一个版本。切换版本时请用 ⌘Q 退出当前版本。

## 使用

1. 在「本地音乐」里选择包含音频和字幕的共同上级目录。管理已添加的目录时，点「本地音乐」中「歌曲」旁的下拉箭头，选择「本地音乐文件夹路径」，再点「选择目录」和「设置」。
2. 双击音轨。播放栏右侧会显示当前外置字幕的文件类型，悬停可查看相对路径。有多个版本时点击带下拉箭头的格式名切换，不会重新开始播放。
3. 点击下一首右侧的「显示桌面歌词」按钮。可移动、调整大小和锁定悬浮窗。新加入字幕后使用「重新扫描歌曲」刷新。

## 下载管理

- 右键点击歌曲，选择「下载歌曲」，也可以点底部播放栏的下载按钮。歌单和专辑详情页提供整单下载。在本地音乐或流媒体的歌曲列表中打开「批量操作」，勾选后点下载按钮。
- 第一次下载会弹出目录选择框。侧栏「下载管理」可更改或打开目录、查看进度、取消、重试以及在 Finder 中定位文件。已加入队列的任务沿用原目录，重试使用当前目录。
- 每次最多同时处理两首。文件按「歌手 - 歌名」命名，遇到重名会整组增加序号。歌词和封面单独保存到同一目录，普通时间轴保存为 LRC，带起止时间的字幕保存为 VTT。缺少其中一项时仍保存音频，页面显示每一项的结果。
- 本地音乐按原始音频复制，不改写源文件。暂不支持将整轨 CUE 拆成单曲。网络音源需要服务端提供完整下载，网易云使用下载接口，酷狗要求服务端明确返回下载地址。Emby、Jellyfin 和 Navidrome 需要已登录且具备下载权限。播放权限可能与下载权限不同。
- 下载目录与播放缓存独立。「清除记录」保留磁盘文件。重启后保留目录和最多 5000 条历史记录。退出会取消未完成的传输，重开后请重新添加歌曲。历史中不写入认证信息或临时下载地址。

## 匹配和显示

- 支持同目录同名、带音频扩展名及常见语言后缀。例如 01.mp3 可配 01.lrc、01.mp3.vtt、01.zh-CN.srt。
- 优先选择同目录、无语言后缀的文件。同级别按 LRC、VTT、SRT、ASS、SSA、TXT 的顺序尝试。遇到损坏或无时间轴的文本会尝试下一份。
- 跨目录搜索限于已选择的作品范围。识别 RJ、BJ、VJ 编号及常见的音频、字幕、脚本目录。跨目录有同等匹配的不同音轨时不猜测，只有编号相同、名称不同的文件也不会强行配对。
- TXT 按内容识别时间轴。VTT、SRT、ASS、SSA 使用原始起止时间，空档清屏，重叠文本分行显示。ASS/SSA 显示文本，不重现定位、绘图和特效。LRC 继续使用原版歌词模式。
- 选择会随近期播放缓存保留，重新扫描时尽量按文件名恢复。没有对媒体文件做改写。原版的在线资料匹配和嵌入封面仍由其自身设置控制。

## 构建和验证

在 Apple Silicon 上复用项目的 Node、Yarn Classic、Xcode 命令行工具。下列命令采用项目 CI 的依赖安装和原生模块编译流程。macOS 本机构建采用临时签名，无 Apple 公证。

```sh
yarn install --frozen-lockfile --ignore-scripts
node fix-taglib-wasm.js
node build-native.js
yarn vue-tsc --noEmit
yarn tsc --noEmit --project tsconfig.node.json --composite false --skipLibCheck
yarn vite build
CSC_IDENTITY_AUTO_DISCOVERY=false yarn electron-builder --config=buildAssets/builder/config.js \
  --mac --arm64 --dir --publish never --config.productName="VutronMusic Subtitles" \
  --config.appId=local.vutronmusic.subtitles --config.extraMetadata.productName="VutronMusic Subtitles" \
  --config.extraMetadata.name=vutronmusic-subtitles
APP="release/4.2.0/mac-arm64/VutronMusic Subtitles.app"
codesign --force --deep --sign - "$APP"
codesign --verify --strict --deep "$APP"
node --experimental-strip-types --test tests/subtitle*.test.mjs tests/download*.test.mjs
EXE="$PWD/$APP/Contents/MacOS/VutronMusic Subtitles"
node tests/subtitleDesktop.mjs "$EXE"
node tests/downloadDesktop.mjs "$EXE"
# 测试本地导出时，传入可使用的 MP3 和对应的 VTT 文件
node tests/downloadLocal.mjs "$EXE" "$SAMPLE_MP3" "$SAMPLE_VTT"
```

播放测试要求关闭正在运行的版本。测试会创建独立资料库、生成静音 WAV 与多种字幕，自动选择测试目录，并检查实际桌面窗口显示。可追加本次本地试听目录作为第二个参数，测试其 7 条音轨和 8 份外置字幕。设置环境变量 OSD_DEFAULT_OUTPUT=1 可改用系统默认输出，测试播放器音量仍为零。

两项下载界面测试均使用临时用户目录。downloadDesktop.mjs 在本机启动 Navidrome 测试服务，验证整单下载、取消、重试、文件及重启后的历史。downloadLocal.mjs 在临时目录里使用传入文件的副本，验证右键、播放栏、勾选下载和更改目录。两者可在最后追加截图保存目录。
