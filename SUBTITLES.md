# VutronMusic Subtitles

基于 VutronMusic v4.2.0 的本地字幕版。应用和原版分开安装，各自保存设置与资料库。两者都使用本地端口 41830，同时只能运行一个版本。切换版本时请用 ⌘Q 退出当前版本。

## 使用

1. 在「本地音乐」里选择包含音频和字幕的共同上级目录。管理已添加的目录时，点「本地音乐」中「歌曲」旁的下拉箭头，选择「本地音乐文件夹路径」，再点「选择目录」和「设置」。
2. 双击音轨。播放栏右侧会显示当前外置字幕的文件类型，悬停可查看相对路径。有多个版本时点击带下拉箭头的格式名切换，不会重新开始播放。
3. 点击下一首右侧的「显示桌面歌词」按钮。可移动、调整大小和锁定悬浮窗。新加入字幕后使用「重新扫描歌曲」刷新。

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
node --experimental-strip-types --test tests/subtitle*.test.mjs
node tests/subtitleDesktop.mjs "$PWD/$APP/Contents/MacOS/VutronMusic Subtitles"
```

播放测试要求关闭正在运行的版本。测试会创建独立资料库、生成静音 WAV 与多种字幕，自动选择测试目录，并检查实际桌面窗口显示。可追加本次本地试听目录作为第二个参数，测试其 7 条音轨和 8 份外置字幕。设置环境变量 OSD_DEFAULT_OUTPUT=1 可改用系统默认输出，测试播放器音量仍为零。
