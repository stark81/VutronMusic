<template>
  <div class="system-settings" :style="mainStyle" @click="clickOutside">
    <div v-if="user?.userId" class="user-info">
      <div class="left">
        <img class="avatar" :src="user.avatarUrl" loading="lazy" />
        <div class="info">
          <div class="nickname">{{ user.nickname }}</div>
          <div class="extra-info">
            <span v-if="user.vipType !== 0" class="vip"
              ><img class="cvip" :src="imageUrl" loading="lazy" />
              <span class="text">VIP</span>
            </span>
            <span v-else class="text">{{ user.signature }}</span>
          </div>
        </div>
      </div>
      <div class="right">
        <button @click="handleLogin(activePlugin)">
          <svg-icon icon-class="logout" />
          {{ $t('settings.general.logout') }}
        </button>
      </div>
    </div>
    <div class="slide-container">
      <div class="slideBar">
        <div class="tab slide" :style="{ top: slideTop + 'px' }"><div class="iconfont"></div></div>
        <div class="tab" :class="{ active: tab === 'general' }" @click="updateTab(0)">{{
          $t('settings.nav.general')
        }}</div>
        <div class="tab" :class="{ active: tab === 'lyric' }" @click="updateTab(1)">{{
          isWindows ? $t('settings.nav.osdLyric') : $t('settings.nav.lyricSetting')
        }}</div>
        <div class="tab" :class="{ active: tab === 'musicSource' }" @click="updateTab(2)">{{
          $t('settings.nav.music')
        }}</div>
        <div class="tab" :class="{ active: tab === 'unblock' }" @click="updateTab(3)">{{
          $t('settings.nav.unblock')
        }}</div>
        <div class="tab" :class="{ active: tab === 'shortcut' }" @click="updateTab(4)">{{
          $t('settings.nav.shortcut')
        }}</div>
        <div class="tab" :class="{ active: tab === 'misc' }" @click="updateTab(5)">{{
          $t('settings.nav.misc')
        }}</div>
        <div class="tab" :class="{ active: tab === 'update' }" @click="updateTab(6)">{{
          $t('settings.nav.update')
        }}</div>
      </div>
    </div>
    <div class="main-container">
      <div class="container">
        <div v-show="tab === 'general'" key="general">
          <div class="item">
            <div class="left">
              <div class="title">{{ $t('settings.general.showBanner') }}</div>
            </div>
            <div class="right">
              <div class="toggle">
                <input
                  id="showBanner"
                  v-model="general.showBanner"
                  type="checkbox"
                  name="showBanner"
                />
                <label for="showBanner"></label>
              </div>
            </div>
          </div>
          <div v-if="isWindows" class="item">
            <div class="left">
              <div class="title">{{ $t('settings.general.forceFactor') }}</div>
            </div>
            <div class="right">
              <div class="toggle">
                <input id="forceFactor" v-model="forceFactor" type="checkbox" name="forceFactor" />
                <label for="forceFactor"></label>
              </div>
            </div>
          </div>
          <div v-if="isElectron && isLinux" class="item">
            <div class="left">
              <div class="title">{{ $t('settings.general.useCustomTitlebar') }}</div>
            </div>
            <div class="right">
              <div class="toggle">
                <input
                  id="linux-title-bar"
                  v-model="useCustomTitlebar"
                  type="checkbox"
                  name="linux-title-bar"
                />
                <label for="linux-title-bar"></label>
              </div>
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title">{{ $t('settings.general.language.text') }}</div>
            </div>
            <div class="right">
              <CustomSelect v-model="selectLanguage" :options="languageOption" />
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title">{{ $t('settings.general.uiScale.text') }}</div>
              <div class="description">{{ $t('settings.general.uiScale.desc') }}</div>
            </div>
            <div class="right">
              <CustomSelect v-model="selectUiScale" :options="uiScaleOptions" />
            </div>
          </div>
          <div v-if="!isMac" class="item">
            <div class="left">
              <div class="title">{{ $t('settings.general.closeAppOption.text') }}</div>
            </div>
            <div class="right">
              <CustomSelect v-model="closeAppOption" :options="closeOptions" />
            </div>
          </div>
          <div v-if="!isMac" class="item">
            <div class="left">
              <div class="title">{{ $t('settings.general.trayColor.text') }}</div>
            </div>
            <div class="right">
              <CustomSelect v-model="trayColor" :options="trayColorOptions" />
            </div>
          </div>
          <div class="item">
            <div>{{ $t('settings.nav.appearance') }}：</div>
            <div
              class="appearance"
              :class="{ selected: appearance === 'light' }"
              @click="updateAppearance('light')"
            >
              <img src="../assets/images/light.jpg" />
              {{ $t('settings.theme.light') }}</div
            >
            <div
              class="appearance"
              :class="{ selected: appearance === 'dark' }"
              @click="updateAppearance('dark')"
              ><img src="../assets/images/dark.jpg" /> {{ $t('settings.theme.dark') }}</div
            >
            <div
              class="appearance"
              :class="{ selected: appearance === 'auto' }"
              @click="updateAppearance('auto')"
              ><img src="../assets/images/auto.png" /> {{ $t('settings.theme.auto') }}</div
            >
          </div>
          <div class="item">
            <div>{{ $t('settings.theme.accent') }}：</div>
            <div class="colors">
              <div
                v-for="color of colors.slice(0, 4)"
                :key="color.name"
                class="color theme-color"
                @click="changeColor(color)"
              >
                <div v-show="color.selected" class="selected-icon"></div>
                <div class="theme-color-item" :style="{ backgroundColor: color.color }"></div>
                {{ $t(`settings.theme.${color.name}`) }}
              </div>
              <div class="color theme-color" @click="changeColor(customizeColor)">
                <div v-show="customizeColor.selected" class="selected-icon"></div>
                <pick-colors
                  v-model:value="customizeColor.color"
                  :width="60"
                  :height="60"
                  :theme="currentTheme ?? 'light'"
                  format="rgb"
                />
                {{ $t(`settings.theme.${customizeColor.name}`) }}
              </div>
            </div>
          </div>
        </div>
        <div v-show="tab === 'lyric'" key="lyric">
          <div v-if="!isWindows" class="lyric-tab">
            <button
              v-if="isElectron && !isWindows"
              :class="{ 'lyric-button': true, 'lyric-button--selected': lyricTab === 'trayLyric' }"
              @click="lyricTab = 'trayLyric'"
              >{{ $t('settings.nav.trayLyric') }}</button
            >
            <button
              :class="{ 'lyric-button': true, 'lyric-button--selected': lyricTab === 'osdLyric' }"
              @click="lyricTab = 'osdLyric'"
              >{{ $t('settings.nav.osdLyric') }}</button
            >
          </div>
          <div v-show="lyricTab === 'osdLyric'">
            <div class="item">
              <div class="left">
                <div class="title">{{ $t('settings.osdLyric.isLock') }}</div>
              </div>
              <div class="right">
                <div class="toggle">
                  <input id="isLock" v-model="isLock" type="checkbox" name="isLock" />
                  <label for="isLock"></label>
                </div>
              </div>
            </div>
            <div class="item">
              <div class="left">
                <div class="title">{{ $t('settings.osdLyric.isWordByWord') }}</div>
              </div>
              <div class="right">
                <div class="toggle">
                  <input
                    id="isWordByWord"
                    v-model="isWordByWord"
                    type="checkbox"
                    name="isWordByWord"
                  />
                  <label for="isWordByWord"></label>
                </div>
              </div>
            </div>
            <div class="item">
              <div class="left">
                <div class="title">{{ $t('settings.osdLyric.showButtonWhenLock.text') }}</div>
                <div class="description">
                  {{ $t('settings.osdLyric.showButtonWhenLock.desc') }}
                </div>
              </div>
              <div class="right">
                <div class="toggle">
                  <input
                    id="showButtonWhenLock"
                    v-model="showButtonWhenLock"
                    type="checkbox"
                    name="showButtonWhenLock"
                  />
                  <label for="showButtonWhenLock"></label>
                </div>
              </div>
            </div>
            <div class="item">
              <div class="left">
                <div class="title"> {{ $t('settings.osdLyric.staticTime.text') }} </div>
                <div class="description"> {{ $t('settings.osdLyric.staticTime.desc') }} </div>
                <div class="description"> {{ $t('settings.osdLyric.staticTime.desc2') }} </div>
              </div>
              <div class="right">
                <input
                  v-model="staticTime"
                  :disabled="!showButtonWhenLock"
                  type="number"
                  step="100"
                  class="text-input margin-right-0"
                />
              </div>
            </div>
            <div class="item">
              <div class="left">
                <div class="title"> {{ $t('settings.osdLyric.font') }} </div>
              </div>
              <div class="right">
                <CustomSelect v-model="font" :options="fontList" :searchable="true">
                  <template #option="{ option }">
                    <div :style="{ fontFamily: option.value as string }">{{ option.label }}</div>
                  </template>
                </CustomSelect>
              </div>
            </div>
            <div class="item">
              <div class="left">
                <div class="title"> {{ $t('settings.osdLyric.fontSize') }} </div>
              </div>
              <div class="right">
                <input
                  v-model="inputFontSizeValue"
                  type="number"
                  class="text-input margin-right-0"
                  @input="inputFontSizeDebounce"
                />
              </div>
            </div>
            <div class="item">
              <div class="left">
                <div class="title">{{ $t('settings.osdLyric.type.text') }}</div>
              </div>
              <div class="right">
                <CustomSelect v-model="type" :options="typeOptions" />
              </div>
            </div>
            <div class="item">
              <div class="left">
                <div class="title">{{ $t('settings.osdLyric.mode.text') }}</div>
                <div class="description">{{ $t('settings.osdLyric.mode.desc') }}</div>
              </div>
              <div class="right">
                <CustomSelect v-model="mode" :options="modeOptions" />
              </div>
            </div>
            <div class="item">
              <div class="left">
                <div class="title">{{ $t('settings.osdLyric.translationMode.text') }}</div>
              </div>
              <div class="right">
                <CustomSelect v-model="translationMode" :options="translateOptions" />
              </div>
            </div>
            <div class="item">
              <div class="color">
                <pick-colors
                  v-model:value="backgroundColor"
                  :width="100"
                  :height="100"
                  :theme="currentTheme ?? 'light'"
                  format="rgb"
                  show-alpha
                />
                <div class="text">背景色</div>
              </div>
              <div class="color">
                <pick-colors
                  v-model:value="playedLrcColor"
                  :width="100"
                  :height="100"
                  :theme="currentTheme ?? 'light'"
                  format="rgb"
                  show-alpha
                />
                <div class="text">已播放颜色</div>
              </div>
              <div class="color">
                <pick-colors
                  v-model:value="unplayLrcColor"
                  :width="100"
                  :height="100"
                  :theme="currentTheme ?? 'light'"
                  format="rgb"
                  show-alpha
                />
                <div class="text">未播放颜色</div>
              </div>
              <div class="color">
                <pick-colors
                  v-model:value="textShadow"
                  :width="100"
                  :height="100"
                  :theme="currentTheme ?? 'light'"
                  format="rgb"
                  show-alpha
                />
                <div class="text">阴影颜色</div>
              </div>
            </div>
          </div>
          <div v-if="!isWindows" v-show="lyricTab === 'trayLyric'">
            <div v-if="isMac">
              <div class="item">
                <div class="left">
                  <div class="title">
                    {{ $t('settings.tray.showLyric') }}
                  </div>
                </div>
                <div class="right">
                  <div class="toggle">
                    <input id="show-lyric" v-model="showLyric" type="checkbox" name="show-lyric" />
                    <label for="show-lyric"></label>
                  </div>
                </div>
              </div>
              <div class="item">
                <div class="left">
                  <div class="title">
                    {{ $t('settings.tray.touchBarMode.text') }}
                  </div>
                  <div class="description">
                    {{ $t('settings.tray.touchBarMode.desc') }}
                  </div>
                </div>
                <div class="right">
                  <select v-model="touchBarMode">
                    <option value="default">
                      {{ $t('settings.tray.touchBarMode.default') }}
                    </option>
                    <option value="lyric">
                      {{ $t('settings.tray.touchBarMode.lyric') }}
                    </option>
                    <option value="persistent">
                      {{ $t('settings.tray.touchBarMode.persistent') }}
                    </option>
                  </select>
                </div>
              </div>
              <div class="item">
                <div class="left">
                  <div class="title">
                    {{ $t('settings.tray.showControl') }}
                  </div>
                </div>
                <div class="right">
                  <div class="toggle">
                    <input
                      id="show-control"
                      v-model="showControl"
                      type="checkbox"
                      name="show-control"
                    />
                    <label for="show-control"></label>
                  </div>
                </div>
              </div>
              <div class="item">
                <div class="left">
                  <div class="title">{{ $t('settings.tray.showIcon') }}</div>
                </div>
                <div class="right">
                  <div class="toggle">
                    <input id="show-icon" v-model="showIcon" type="checkbox" name="show-icon" />
                    <label for="show-icon"></label>
                  </div>
                </div>
              </div>
              <div class="item">
                <div class="left">
                  <div class="title">{{ $t('settings.tray.wordByWord') }}</div>
                </div>
                <div class="right">
                  <div class="toggle">
                    <input
                      id="word-by-word"
                      v-model="isWordByWord"
                      type="checkbox"
                      name="word-by-word"
                    />
                    <label for="word-by-word"></label>
                  </div>
                </div>
              </div>
              <div class="item">
                <div class="left">
                  <div class="title"> {{ $t('settings.tray.lyricFrameWidth') }} </div>
                </div>
                <div class="right">
                  <input
                    v-model="inputValue"
                    type="number"
                    class="text-input margin-right-0"
                    @input="inputDebounce()"
                  />
                </div>
              </div>
              <div class="item">
                <div style="display: flex; gap: 32px">
                  <div class="color">
                    <pick-colors
                      v-model:value="playedColor"
                      :width="100"
                      :height="100"
                      :theme="currentTheme ?? 'light'"
                      format="hex"
                    />
                    <div class="text">{{ $t('settings.tray.playedColor') }}</div>
                  </div>
                  <div class="color">
                    <pick-colors
                      v-model:value="playedColorLight"
                      :width="100"
                      :height="100"
                      :theme="currentTheme ?? 'light'"
                      format="hex"
                    />
                    <div class="text">{{ $t('settings.tray.playedColorLight') }}</div>
                  </div>
                </div>
              </div>
            </div>
            <div v-else-if="isLinux">
              <div class="item">
                <div class="left">
                  <div class="title"
                    >{{ $t('settings.extension.status') }}：{{
                      extensionCheckResult ? '已开启' : '已停用'
                    }}</div
                  >
                  <div class="description"
                    >如果未安装插件，可点击
                    <a @click="openOnBrowser('https://github.com/stark81/media-controls')">此处</a>
                    下载</div
                  >
                </div>
              </div>
              <div class="item">
                <div class="left">
                  <div class="title">{{ $t('settings.extension.showLyric.text') }}</div>
                  <div class="description">{{ $t('settings.extension.showLyric.desc') }}</div>
                </div>
                <div class="right">
                  <div class="toggle">
                    <input
                      id="enable-extension"
                      v-model="enableExtension"
                      type="checkbox"
                      name="enable-extension"
                    />
                    <label for="enable-extension"></label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div v-show="tab === 'musicSource'" key="musicSource">
          <!-- 第一部分：插件管理 -->
          <div class="item">
            <div class="left"
              ><div class="title">{{ $t('settings.plugin.title') }}</div></div
            >
            <div class="right">
              <button @click="uploadPlugin">导入</button>
              <button :style="{ marginLeft: '1rem' }">刷新</button>
            </div>
          </div>

          <!-- 第二部分：插件卡片列表 -->

          <!-- 卡片 1：媒体库插件 -->
          <div class="music-card" :class="{ collapsed: cardCollapsed.library }">
            <div class="card-header" @click="cardCollapsed.library = !cardCollapsed.library">
              <span class="card-title">📦 媒体库插件</span>
              <span class="card-summary" :class="{ 'not-login': !libraryLoggedIn.length }">{{
                libraryStatusSummary
              }}</span>
              <span class="card-toggle">{{ cardCollapsed.library ? '▶' : '▼' }}</span>
            </div>
            <div v-show="!cardCollapsed.library" class="card-body">
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('settings.library.enable') }}</div></div
                >
                <div class="right">
                  <div class="toggle">
                    <input
                      id="card-enable-library"
                      v-model="enableLibrary"
                      type="checkbox"
                      name="card-enable-library"
                    />
                    <label for="card-enable-library"></label>
                  </div>
                </div>
              </div>
              <div
                class="plugin-list"
                :style="{
                  gridTemplateColumns: `repeat(${Math.min(libraryPlugins.length, 3)}, 1fr)`
                }"
              >
                <div
                  v-for="plugin in libraryPlugins"
                  :key="plugin.code"
                  class="plugin-list-item"
                  :class="{ active: plugin.active }"
                  :style="{ border: `2px solid ${getStatusColor(plugin)}` }"
                  :title="getStatusTip(plugin)"
                  @click="updateActivePlugin(plugin.code)"
                  @contextmenu.prevent="handleLogin(plugin)"
                >
                  <img :src="getPluginIcon(plugin)" />
                  <div class="plugin-info">
                    <span class="plugin-name-text">{{ plugin.name }}</span>
                    <span v-if="plugin.active" class="active-badge">★ 当前使用</span>
                    <span
                      class="login-chip"
                      :class="{ 'is-login': plugin.status === 'login' }"
                      :title="loginChipTip(plugin)"
                      @click.stop="handleLogin(plugin)"
                      >{{ plugin.status === 'login' ? '已登录' : '登录' }}</span
                    >
                  </div>
                </div>
              </div>
              <template v-if="enableLibrary">
                <!-- <div class="card-sub-section-title">线上音乐设置</div> -->
                <div class="item">
                  <div class="left"
                    ><div class="title">{{ $t('settings.autoCacheTrack.enable') }}</div></div
                  >
                  <div class="right">
                    <div class="toggle">
                      <input
                        id="autoCacheTrack"
                        v-model="autoCacheTrack.enable"
                        type="checkbox"
                        name="autoCacheTrack"
                      />
                      <label for="autoCacheTrack"></label>
                    </div>
                  </div>
                </div>
                <div class="item">
                  <div class="left"
                    ><div class="title"
                      >{{ $t('settings.autoCacheTrack.path') }}: {{ autoCacheTrack.path }}</div
                    ></div
                  >
                  <div class="right" :style="{ minWidth: '120px' }">
                    <button :style="{ marginRight: '16px' }" @click="autoCacheTrack.path = ''"
                      >重置</button
                    >
                    <button @click="chooseDir(false)">{{
                      autoCacheTrack.path ? '更改' : '选择'
                    }}</button>
                  </div>
                </div>
                <div class="item">
                  <div class="left"
                    ><div class="title">{{ $t('settings.autoCacheTrack.sizeLimit') }}</div></div
                  >
                  <div class="right"
                    ><CustomSelect v-model="autoCacheTrack.sizeLimit" :options="sizeLimitOptions"
                  /></div>
                </div>
                <div class="item">
                  <div class="left">{{ $t('settings.general.musicQuality.text') }}</div>
                  <div class="right"
                    ><CustomSelect v-model="musicQuality" :options="musicQualityOptions"
                  /></div>
                </div>
                <div class="item">
                  <div class="left"
                    ><div class="title"
                      >{{
                        $t('settings.autoCacheTrack.sizeCached', { song: cacheTracksInfo.length })
                      }}
                      ({{ cacheSize }})</div
                    ></div
                  >
                  <div class="right"
                    ><button class="clear-cache" @click="clearCache">{{
                      $t('settings.autoCacheTrack.clearCache')
                    }}</button></div
                  >
                </div>
              </template>
            </div>
          </div>

          <!-- 卡片 2：流媒体插件 -->
          <div class="music-card" :class="{ collapsed: cardCollapsed.stream }">
            <div class="card-header" @click="cardCollapsed.stream = !cardCollapsed.stream">
              <span class="card-title">🌐 流媒体插件</span>
              <span class="card-summary" :class="{ 'not-login': !streamLoggedIn.length }">{{
                streamStatusSummary
              }}</span>
              <span class="card-toggle">{{ cardCollapsed.stream ? '▶' : '▼' }}</span>
            </div>
            <div v-show="!cardCollapsed.stream" class="card-body">
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('settings.stream.enable') }}</div></div
                >
                <div class="right">
                  <div class="toggle">
                    <input
                      id="card-enable-stream"
                      v-model="enableStream"
                      type="checkbox"
                      name="card-enable-stream"
                    />
                    <label for="card-enable-stream"></label>
                  </div>
                </div>
              </div>
              <div
                class="plugin-list"
                :style="{
                  gridTemplateColumns: `repeat(${Math.min(streamPlugins.length, 3)}, 1fr)`
                }"
              >
                <div
                  v-for="ser of streamPlugins"
                  :key="ser.code"
                  class="plugin-list-item"
                  :style="{ border: `2px solid ${getStatusColor(ser)}` }"
                  :title="getStatusTip(ser)"
                  @contextmenu.prevent="handleLogin(ser)"
                >
                  <img :src="getPluginIcon(ser)" />
                  <div class="plugin-info">
                    <span class="plugin-name-text">{{ ser.name }}</span>
                    <span
                      class="loadfull-chip"
                      :class="{ active: ser.loadFull }"
                      title="关闭时仅加载第一页，可在歌曲列表通过分页浏览全部"
                      @click.stop="toggleLoadFull(ser)"
                      >全量</span
                    >
                    <span
                      class="login-chip"
                      :class="{ 'is-login': ser.status === 'login' }"
                      :title="loginChipTip(ser)"
                      @click.stop="handleLogin(ser)"
                      >{{ ser.status === 'login' ? '已登录' : '登录' }}</span
                    >
                    <span
                      v-if="!ser.builtIn"
                      class="delete-chip"
                      title="删除此实例"
                      @click.stop="handleDeleteInstance(ser)"
                      >×</span
                    >
                  </div>
                </div>
              </div>
              <div class="item">
                <div class="left">
                  <div class="title">添加数据源实例</div>
                  <div class="description">为已有插件创建新的独立实例（如公益服）</div>
                </div>
                <div class="right">
                  <button @click="showAddInstanceModal = true">添加</button>
                </div>
              </div>
              <div class="item">
                <div class="left">
                  <div class="title">已匹配流媒体歌曲</div>
                </div>
                <div class="right">
                  <span class="plugin-status-text">{{ streamMatchCount }} 首</span>
                </div>
              </div>
              <div class="item">
                <div class="left">
                  <div class="title">清理匹配信息</div>
                </div>
                <div class="right">
                  <button @click="clearStreamMatchInfo">确定</button>
                </div>
              </div>
              <div class="item">
                <div class="left">
                  <div class="title">每页加载数量</div>
                  <div class="description">非全量加载时的分页大小</div>
                </div>
                <div class="right">
                  <input
                    v-model.number="pageSize"
                    type="number"
                    class="text-input margin-right-0"
                    min="100"
                    max="5000"
                    step="100"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- 卡片 3：本地音乐 -->
          <div class="music-card" :class="{ collapsed: cardCollapsed.local }">
            <div class="card-header" @click="cardCollapsed.local = !cardCollapsed.local">
              <span class="card-title">💿 本地音乐</span>
              <span class="card-toggle">{{ cardCollapsed.local ? '▶' : '▼' }}</span>
            </div>
            <div v-show="!cardCollapsed.local" class="card-body">
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('localMusic.enableLocalMusic') }}</div></div
                >
                <div class="right">
                  <div class="toggle">
                    <input
                      id="card-enable-local"
                      v-model="enableLocal"
                      type="checkbox"
                      name="card-enable-local"
                    />
                    <label for="card-enable-local"></label>
                  </div>
                </div>
              </div>
              <div
                class="plugin-list"
                :style="{ gridTemplateColumns: `repeat(${Math.min(localPlugins.length, 3)}, 1fr)` }"
              >
                <div
                  v-for="plugin in localPlugins"
                  :key="plugin.code"
                  class="plugin-list-item"
                  :style="{ border: `2px solid ${getStatusColor(plugin)}` }"
                  :title="getStatusTip(plugin)"
                  @contextmenu.prevent="handleLogin(plugin)"
                >
                  <img :src="getPluginIcon(plugin)" />
                  <div class="plugin-info">
                    <span class="plugin-name-text">{{ plugin.name }}</span>
                  </div>
                </div>
              </div>
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('localMusic.clearLocalMusic.text') }}</div
                  ><div class="description">{{ $t('localMusic.clearLocalMusic.desc') }}</div></div
                >
                <div class="right"><button @click="deleteLocalMusic">确定</button></div>
              </div>
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('localMusic.embedCoverArt.text') }}</div></div
                >
                <div class="right"
                  ><CustomSelect v-model="localMusic.embedCoverArt" :options="embedCoverArtOption"
                /></div>
              </div>
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('localMusic.embedStyle.text') }}</div></div
                >
                <div class="right"
                  ><CustomSelect v-model="localMusic.embedStyle" :options="embedStyleOption"
                /></div>
              </div>
            </div>
          </div>

          <!-- 卡片 4：播放器设置（默认折叠） -->
          <div class="music-card" :class="{ collapsed: cardCollapsed.player }">
            <div class="card-header" @click="cardCollapsed.player = !cardCollapsed.player">
              <span class="card-title">▶ 播放器设置</span>
              <span class="card-toggle">{{ cardCollapsed.player ? '▶' : '▼' }}</span>
            </div>
            <div v-show="!cardCollapsed.player" class="card-body">
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('settings.general.showTimeOrID.text') }}</div></div
                >
                <div class="right"
                  ><CustomSelect v-model="showTrackInfo" :options="trackInfoOptions"
                /></div>
              </div>
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('player.fade.fadeDuration') }}</div
                  ><div class="description">{{ $t('player.fade.fadeDurationDesc') }}</div></div
                >
                <div class="right"
                  ><input
                    v-model.number="general.fadeDuration"
                    type="number"
                    step="0.1"
                    class="text-input margin-right-0"
                /></div>
              </div>
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('settings.general.outputDevice.text') }}</div></div
                >
                <div class="right"
                  ><CustomSelect v-model="selectedOutputDevice" :options="devicesOptions"
                /></div>
              </div>
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('player.resetPlayer') }}</div></div
                >
                <div class="right"><button @click="resetPlayer()">确定</button></div>
              </div>
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('settings.general.showSongChorus') }}</div></div
                >
                <div class="right">
                  <div class="toggle">
                    <input
                      id="show-song-chorus"
                      v-model="showChorus"
                      type="checkbox"
                      name="show-song-chorus"
                    />
                    <label for="show-song-chorus"></label>
                  </div>
                </div>
              </div>
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('settings.general.clickToLyric') }}</div></div
                >
                <div class="right">
                  <div class="toggle">
                    <input
                      id="click-to-lyric-page"
                      v-model="clickToLyric"
                      type="checkbox"
                      name="click-to-lyric-page"
                    />
                    <label for="click-to-lyric-page"></label>
                  </div>
                </div>
              </div>
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('settings.general.jumpToLyricBegin') }}</div></div
                >
                <div class="right">
                  <div class="toggle">
                    <input
                      id="jump-to-lyric-begin"
                      v-model="general.jumpToLyricBegin"
                      type="checkbox"
                      name="jump-to-lyric-begin"
                    />
                    <label for="jump-to-lyric-begin"></label>
                  </div>
                </div>
              </div>
              <div v-if="isElectron" class="item">
                <div class="left"
                  ><div class="title">{{ $t('settings.general.perventSuspend') }}</div></div
                >
                <div class="right">
                  <div class="toggle">
                    <input
                      id="pervent-suspend"
                      v-model="general.preventSuspension"
                      type="checkbox"
                      name="pervent-suspend"
                    />
                    <label for="pervent-suspend"></label>
                  </div>
                </div>
              </div>
              <div class="item">
                <div class="left"
                  ><div class="title">{{ $t('player.volumeNormalization.title') }}</div
                  ><div class="description">{{ $t('player.volumeNormalization.desc') }}</div></div
                >
                <div class="right">
                  <div class="toggle">
                    <input
                      id="volume-normalization"
                      v-model="general.volumeNormalization"
                      type="checkbox"
                      name="volume-normalization"
                    />
                    <label for="volume-normalization"></label>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 卡片 5：通用设置 -->
          <div class="music-card" :class="{ collapsed: cardCollapsed.general }">
            <div class="card-header" @click="cardCollapsed.general = !cardCollapsed.general">
              <span class="card-title">⚙ 通用设置</span>
              <span class="card-toggle">{{ cardCollapsed.general ? '▶' : '▼' }}</span>
            </div>
            <div v-show="!cardCollapsed.general" class="card-body">
              <div class="item" style="margin-top: 0">
                <div class="left">
                  <div class="title">歌词来源优先级</div>
                  <div class="description">拖拽调整线上歌曲顺序，优先尝试排在前面的插件</div>
                </div>
              </div>
              <VueDraggable
                v-model="lyricPriority"
                :item-key="(item) => item.code"
                class="priority-list"
              >
                <div v-for="(item, index) in lyricPriority" :key="item.code" class="priority-item">
                  <span class="priority-index">{{ index + 1 }}</span>
                  <span>{{ item.name }}</span>
                </div>
              </VueDraggable>
              <div class="item" style="margin-top: 1.5rem">
                <div class="left">
                  <div class="title">评论来源优先级</div>
                  <div class="description">拖拽调整线上歌曲排序顺序</div>
                </div>
              </div>
              <VueDraggable
                v-model="commentPriority"
                :item-key="(item) => item.code"
                class="priority-list"
              >
                <div
                  v-for="(item, index) in commentPriority"
                  :key="item.code"
                  class="priority-item"
                >
                  <span class="priority-index">{{ index + 1 }}</span>
                  <span>{{ item.name }}</span>
                </div>
              </VueDraggable>
              <div class="item" style="margin-top: 1.5rem">
                <div class="left">
                  <div class="title">{{ $t('settings.sourcePriority.search.text') }}</div>
                  <div class="description">{{ $t('settings.sourcePriority.search.desc') }}</div>
                </div>
              </div>
              <VueDraggable
                v-model="searchPriority"
                :item-key="(item) => item.code"
                class="priority-list"
              >
                <div v-for="(item, index) in searchPriority" :key="item.code" class="priority-item">
                  <span class="priority-index">{{ index + 1 }}</span>
                  <span>{{ item.name }}</span>
                </div>
              </VueDraggable>
              <div class="item" style="margin-top: 1.5rem">
                <div class="left">
                  <div class="title">{{ $t('localMusic.trackInfoOrder.text') }}</div>
                  <div class="description">{{ $t('localMusic.trackInfoOrder.desc') }}</div>
                </div>
              </div>
              <VueDraggable v-model="trackInfoOrder" class="priority-list">
                <div v-for="(item, index) in trackInfoOrder" :key="item" class="priority-item">
                  <span class="priority-index">{{ index + 1 }}</span>
                  <span>{{ $t(`localMusic.trackInfoOrder.${item}`) }}</span>
                </div>
              </VueDraggable>
            </div>
          </div>
        </div>
        <div v-if="isElectron" v-show="tab === 'unblock'" key="unblock">
          <div class="item">
            <div class="left">
              <div class="title">{{ $t('settings.unblock.enable') }}</div>
            </div>
            <div class="right">
              <div class="toggle">
                <input
                  id="unblock-netease"
                  v-model="unblockNeteaseMusic.enable"
                  type="checkbox"
                  name="unblock-netease"
                />
                <label for="unblock-netease"></label>
              </div>
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title">{{ $t('settings.unblock.enableFlac.text') }}</div>
              <div class="description">{{ $t('settings.unblock.enableFlac.desc') }}</div>
            </div>
            <div class="right">
              <div class="toggle">
                <input
                  id="unblock-flac"
                  v-model="unblockNeteaseMusic.enableFlac"
                  type="checkbox"
                  name="unblock-flac"
                />
                <label for="unblock-flac"></label>
              </div>
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title">{{ $t('settings.unblock.sourceSearchMode.text') }}</div>
            </div>
            <div class="right">
              <CustomSelect v-model="unblockNeteaseMusic.orderFirst" :options="orderFirstOptions" />
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title">{{ $t('settings.unblock.source.text') }}</div>
              <div class="description">
                <label>{{ $t('settings.unblock.source.desc1') }}</label>
                <a
                  @click="
                    openOnBrowser(
                      'https://github.com/UnblockNeteaseMusic/server#%E9%9F%B3%E6%BA%90%E6%B8%85%E5%8D%95'
                    )
                  "
                >
                  {{ $t('settings.unblock.source.linkText') }}</a
                ><br />
                {{ $t('settings.unblock.source.desc2') }}<br />
                {{ $t('settings.unblock.source.desc3') }}
              </div>
            </div>
            <div class="right">
              <input
                v-model="unblockSource"
                class="text-input margin-right-0"
                placeholder="例 bodian, bilibili, kuwo"
                @input="updateUnblockSource"
              />
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title">{{ $t('settings.unblock.jooxCookie.text') }}</div>
              <div class="description">
                <a
                  @click="
                    openOnBrowser(
                      'https://github.com/UnblockNeteaseMusic/server#%E7%8E%AF%E5%A2%83%E5%8F%98%E9%87%8F'
                    )
                  "
                  >{{ $t('settings.unblock.qqCookie.desc1') }}</a
                >
                <label>, {{ $t('settings.unblock.qqCookie.desc2') }}</label>
              </div>
            </div>
            <div class="right">
              <input
                v-model="unblockNeteaseMusic.jooxCookie"
                class="text-input margin-right-0"
                placeholder="wmid=..; session_key=.."
              />
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title">{{ $t('settings.unblock.qqCookie.text') }}</div>
              <div class="description">
                <a
                  @click="
                    openOnBrowser(
                      'https://github.com/UnblockNeteaseMusic/server#%E7%8E%AF%E5%A2%83%E5%8F%98%E9%87%8F'
                    )
                  "
                  >{{ $t('settings.unblock.qqCookie.desc1') }}</a
                >
                <label>, {{ $t('settings.unblock.qqCookie.desc2') }}</label>
              </div>
            </div>
            <div class="right">
              <input
                v-model="unblockNeteaseMusic.qqCookie"
                class="text-input margin-right-0"
                placeholder="uin=..; qm_keyst=..;"
              />
            </div>
          </div>
        </div>
        <div v-if="isElectron" v-show="tab === 'shortcut'" key="shortcut">
          <div class="item">
            <div class="left">
              <div class="title"> {{ $t('settings.shortcut.enableGlobalShortcut') }} </div>
            </div>
            <div class="right">
              <div class="toggle">
                <input
                  id="enable-global-shortcut"
                  v-model="enableGlobalShortcut"
                  type="checkbox"
                  name="enable-global-shortcut"
                />
                <label for="enable-global-shortcut"></label>
              </div>
            </div>
          </div>
          <div
            id="shortcut-table"
            :class="{ 'global-disabled': !enableGlobalShortcut }"
            tabindex="0"
            @keydown="handleShortcutKeydown"
          >
            <div class="row row-head">
              <div class="col">{{ $t('settings.shortcut.function') }}</div>
              <div class="col">{{ $t('settings.shortcut.shortcut') }}</div>
              <div class="col">{{ $t('settings.shortcut.globalShortcut') }}</div>
            </div>
            <div v-for="shortcut in shortcuts" :key="shortcut.id" class="row">
              <div class="col">{{ $t(`settings.shortcut.${shortcut.id}`) }}</div>
              <div class="col">
                <div
                  class="keyboard-input"
                  :class="{
                    active: shortcutInput.id === shortcut.id && shortcutInput.type === 'shortcut'
                  }"
                  @click.stop="readyToRecordShortcut(shortcut.id, 'shortcut')"
                  >{{
                    shortcutInput.id === shortcut.id &&
                    shortcutInput.type === 'shortcut' &&
                    recordedShortcutComputed !== ''
                      ? formatShortcut(recordedShortcutComputed)
                      : formatShortcut(shortcut.shortcut)
                  }}</div
                >
              </div>
              <div class="col">
                <div
                  class="keyboard-input"
                  :class="{
                    active:
                      shortcutInput.id === shortcut.id && shortcutInput.type === 'globalShortcut'
                  }"
                  @click.stop="readyToRecordShortcut(shortcut.id, 'globalShortcut')"
                  >{{
                    shortcutInput.id === shortcut.id &&
                    shortcutInput.type === 'globalShortcut' &&
                    recordedShortcutComputed !== ''
                      ? formatShortcut(recordedShortcutComputed)
                      : formatShortcut(shortcut.globalShortcut)
                  }}</div
                >
              </div>
            </div>
          </div>
          <button class="restore-default-shortcut" @click="restoreDefaultShortcuts">{{
            $t('settings.shortcut.resetShortcut')
          }}</button>
        </div>
        <div v-show="tab === 'misc'" key="misc">
          <template v-if="isElectron">
            <div class="item">
              <div class="left">
                <div class="title">{{ $t('settings.misc.enableAmuseServer') }}</div>
                <div v-if="stateStore.amuseServerRunning" class="description">
                  {{ $t('settings.amuseServer.running') }}
                </div>
                <div v-else-if="stateStore.amuseServerErrorMsg" class="description">
                  {{ $t('settings.amuseServer.error', [stateStore.amuseServerErrorMsg]) }}
                </div>
                <div v-else class="description">
                  {{ $t('settings.amuseServer.notRunning') }}
                </div>
              </div>
              <div class="right">
                <div class="toggle">
                  <input
                    id="enableAmuseServer"
                    v-model="misc.enableAmuseServer"
                    type="checkbox"
                    name="enableAmuseServer"
                  />
                  <label for="enableAmuseServer"></label>
                </div>
              </div>
            </div>
            <div class="item">
              <div class="left">
                <div class="title">{{ $t('settings.misc.enableDiscordRichPresence') }}</div>
              </div>
              <div class="right">
                <div class="toggle">
                  <input
                    id="enableDiscordRichPresence"
                    v-model="misc.enableDiscordRichPresence"
                    type="checkbox"
                    name="enableDiscordRichPresence"
                  />
                  <label for="enableDiscordRichPresence"></label>
                </div>
              </div>
            </div>
            <div class="item">
              <div class="left">
                <div class="title">HTTP 请求日志</div>
                <div class="description">在控制台输出插件 HTTP 请求的响应信息</div>
              </div>
              <div class="right">
                <div class="toggle">
                  <input
                    id="show-http-log"
                    v-model="misc.showHttpLog"
                    type="checkbox"
                    name="show-http-log"
                  />
                  <label for="show-http-log"></label>
                </div>
              </div>
            </div>
          </template>
          <div class="item">
            <div class="left">
              <div class="title">
                {{
                  misc.lastfm.enable
                    ? $t('settings.misc.FmStatusConnected', { username: misc.lastfm.name })
                    : $t('settings.misc.connectToFM')
                }}
              </div>
            </div>
            <div class="right">
              <button v-if="misc.lastfm.enable" @click="lastfmDisconnect">{{
                $t('settings.misc.disconnectToFM')
              }}</button>
              <button v-else @click="lastfmConnect">{{ $t('settings.misc.authToFM') }}</button>
            </div>
          </div>
          <div class="item" :style="{ display: 'block' }">
            <div>代理协议：</div>
          </div>
          <div class="item">
            <div class="left item-row" :class="{ disabled: proxyType === ProxyType.Disable }">
              <CustomSelect v-model="proxyType" :options="proxyTypeOption" />
              <input
                v-model="proxyServe"
                :disabled="proxyType === ProxyType.Disable"
                class="text-input margin-right-0"
                :placeholder="$t('settings.misc.proxy.address')"
              />
              <input
                v-model="port"
                :disabled="proxyType === ProxyType.Disable"
                class="text-input margin-right-0"
                :placeholder="$t('settings.misc.proxy.port')"
              />
            </div>
            <div class="right">
              <button @click="updateProxy">更新代理</button>
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title"> {{ $t('settings.misc.realIp.text') }}： </div>
            </div>
            <div class="right">
              <div class="toggle">
                <input id="real-ip" v-model="realIp.enable" type="checkbox" name="real-ip" />
                <label for="real-ip"></label>
              </div>
            </div>
          </div>
          <div class="item" :class="{ disabled: !realIp.enable }">
            <input
              v-model="realIp.ip"
              :disabled="!realIp.enable"
              class="text-input margin-right-0"
              :placeholder="$t('settings.misc.realIp.ip')"
            />
          </div>
        </div>
        <div v-if="isElectron" v-show="tab === 'update'" key="update">
          <div class="item">
            <div class="left">
              <div class="title"> {{ $t('settings.update.autoUpdate') }} </div>
            </div>
            <div class="right">
              <div class="toggle">
                <input
                  id="autoUpdate"
                  v-model="general.autoUpdate"
                  type="checkbox"
                  name="autoUpdate"
                />
                <label for="autoUpdate"></label>
              </div>
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title"
                >{{ $t('settings.update.currentVersion') + '：' + appVersion }}
                <label v-if="latestVersion?.isUpdateAvailable" class="update-ext">{{
                  $t(isDownloading ? 'settings.update.updating' : 'settings.update.updateAvailable')
                }}</label>
              </div>
            </div>
            <div class="right">
              <button
                :class="{ loading: updateStatus, disabled: isDownloading }"
                @click="handleUpdate"
                >{{
                  latestVersion?.isUpdateAvailable
                    ? $t(isMac ? 'settings.update.goToDownload' : 'settings.update.downloadUpdate')
                    : $t(
                        updateStatus
                          ? 'settings.update.updateChecking'
                          : 'settings.update.updateCheck'
                      )
                }}</button
              >
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title">{{
                $t('settings.update.latestVersion') +
                '：' +
                (latestVersion?.updateInfo?.version || 'unknown')
              }}</div>
            </div>
            <div class="right">
              {{
                Utils.formatDate(
                  latestVersion?.updateInfo?.releaseDate || '',
                  'YYYY-MM-DD HH:mm:ss'
                )
              }}
            </div>
          </div>
          <div class="item">
            <div class="left">
              <div class="title">{{ $t('settings.update.changelog') }}：</div>
            </div>
          </div>
          <LatestVersion />
        </div>
      </div>
    </div>

    <BaseModal
      :show="showAddInstanceModal"
      title="添加数据源实例"
      width="400px"
      :close-fn="() => (showAddInstanceModal = false)"
    >
      <div style="display: flex; flex-direction: column; gap: 16px">
        <CustomSelect
          v-model="selectedBasePlugin"
          :options="builtInStreamPlugins.map((s) => ({ label: s.name, value: s.code }))"
          placeholder="选择基础插件"
        />
        <input
          v-model="newInstanceName"
          type="text"
          class="text-input"
          placeholder="输入实例名称"
          style="width: 100%; box-sizing: border-box; margin-right: 0"
          @keyup.enter="handleAddInstance"
        />
      </div>
      <template #footer>
        <button class="primary block" @click="handleAddInstance">确认</button>
      </template>
    </BaseModal>
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  toRefs,
  computed,
  inject,
  onMounted,
  onBeforeUnmount,
  reactive,
  watch,
  toRaw
} from 'vue'
import pickColors, { Theme } from 'vue-pick-colors'
import { useI18n } from 'vue-i18n'
import { useSettingsStore } from '../store/settings'
import { usePlayerStore } from '../store/player'
import { useNormalStateStore } from '../store/state'
import { useOsdLyricStore } from '../store/osdLyric'
import { usePluginMusic } from '../store/pluginMusic'
import { storeToRefs } from 'pinia'
import SvgIcon from '../components/SvgIcon.vue'
import CustomSelect from '../components/CustomSelect.vue'
import BaseModal from '../components/BaseModal.vue'
import LatestVersion from '../components/LatestVersion.vue'
import Utils from '../utils'
import { VueDraggable } from 'vue-draggable-plus'
// @ts-ignore
import imageUrl from '../utils/settingImg.dataurl?raw'
import { useRouter } from 'vue-router'
import { Appearance, ProxyType } from '@/types/music.d'
import type { PluginId, service } from '@/types/plugin'
import { getPluginIcon } from '../utils/common'

const router = useRouter()

const settingsStore = useSettingsStore()
const {
  localMusic,
  general,
  tray,
  theme,
  shortcuts,
  misc,
  autoCacheTrack,
  unblockNeteaseMusic,
  enableGlobalShortcut
} = storeToRefs(settingsStore)

const { deleteCacheTracks } = settingsStore

const {
  showTrackTimeOrID,
  useCustomTitlebar,
  language,
  musicQuality,
  closeAppOption,
  trayColor,
  showChorus,
  clickToLyric,
  forceFactor
} = toRefs(general.value)
const { appearance, colors } = toRefs(theme.value)
const customizeColor = computed(() => colors.value[4])
const {
  showLyric,
  showControl,
  showIcon,
  isWordByWord,
  playedColor,
  playedColorLight,
  lyricWidth,
  touchBarMode,
  enableExtension
} = toRefs(tray.value)
const { proxy, realIp } = toRefs(misc.value)

const stateStore = useNormalStateStore()
const { extensionCheckResult, updateStatus, latestVersion, isDownloading, fontList } =
  toRefs(stateStore)
const { showToast, showConfirm, checkUpdate, getFontList } = stateStore

const pluginMusicStore = usePluginMusic()
const {
  services: pluginServices,
  users,
  scanDir,
  enableLocal,
  enableStream,
  enableLibrary
} = storeToRefs(pluginMusicStore)
const {
  uploadPlugin,
  pluginMethodCall,
  handleStatusChange,
  fetchAllTracks,
  createPluginInstance,
  deletePluginInstance
} = pluginMusicStore

const osdLyric = useOsdLyricStore()
const {
  isLock,
  type,
  mode,
  translationMode,
  fontSize,
  backgroundColor,
  playedLrcColor,
  unplayLrcColor,
  textShadow,
  staticTime,
  showButtonWhenLock,
  font
} = storeToRefs(osdLyric)

const playerStore = usePlayerStore()
const { resetPlayer } = playerStore
const { outputDevice, currentTrack } = storeToRefs(playerStore)

// const localMusicStore = useLocalMusicStore()
// const { resetLocalMusic } = localMusicStore

const { restoreDefaultShortcuts, updateShortcut, lastfmConnect, lastfmDisconnect } =
  useSettingsStore()

const cacheTracksInfo = reactive({ length: 0, size: 0 })

const isElectron = window.env?.isElectron || false
const isMac = window.env?.isMac
const isLinux = window.env?.isLinux
const isWindows = window.env?.isWindows

const activePlugin = computed(() => {
  const libs = pluginServices.value.filter((item) => item.type === 'library')
  const active = libs.find((item) => item.active) || libs[0]
  return active!
})

const user = computed(() => {
  if (!enableLibrary.value) return null
  return users.value[activePlugin.value.code]
})

const showTrackInfo = computed({
  get: () => showTrackTimeOrID.value,
  set: (value) => {
    showTrackTimeOrID.value = value
  }
})

const libraryPlugins = computed(() => pluginServices.value.filter((s) => s.type === 'library'))
const streamPlugins = computed(() => pluginServices.value.filter((s) => s.type === 'stream'))
const libraryLoggedIn = computed(() => libraryPlugins.value.filter((s) => s.status === 'login'))
const streamLoggedIn = computed(() => streamPlugins.value.filter((s) => s.status === 'login'))

/** 折叠状态下的账号摘要：让用户不展开也能看到「有没有登录」 */
const loginSummary = (list: service[]) => {
  if (!list.length) return ''
  return list
    .map((s) => users.value[s.code]?.nickname || users.value[s.code]?.userId || '未登录')
    .join(' / ')
}
const libraryStatusSummary = computed(() =>
  libraryLoggedIn.value.length
    ? loginSummary(libraryLoggedIn.value)
    : `${libraryPlugins.value.length} 个插件未登录 · 点击展开登录`
)
const streamStatusSummary = computed(() =>
  streamLoggedIn.value.length
    ? loginSummary(streamLoggedIn.value)
    : `${streamPlugins.value.length} 个插件未登录 · 点击展开登录`
)
const builtInStreamPlugins = computed(() => streamPlugins.value.filter((s) => s.builtIn === true))
const localPlugins = computed(() => pluginServices.value.filter((s) => s.type === 'local'))

const newInstanceName = ref('')
const selectedBasePlugin = ref('')
const showAddInstanceModal = ref(false)

const handleAddInstance = async () => {
  const baseId = selectedBasePlugin.value
  const name = newInstanceName.value.trim()
  if (!baseId || !name) {
    showToast('请选择基础插件并输入实例名称')
    return
  }
  const newId = await createPluginInstance(baseId as PluginId, name)
  if (newId) {
    showToast(`实例 "${name}" 创建成功`)
    newInstanceName.value = ''
    selectedBasePlugin.value = ''
    showAddInstanceModal.value = false
  } else {
    showToast('创建失败，名称可能已存在')
  }
}

const handleDeleteInstance = async (ser: service) => {
  if (!(await showConfirm(`确定删除实例 "${ser.name}" 吗？此操作不可恢复。`))) return
  const success = await deletePluginInstance(ser.code)
  if (success) {
    showToast(`实例 "${ser.name}" 已删除`)
  } else {
    showToast('删除失败')
  }
}

const pageSize = computed({
  get: () => general.value.pageSize,
  set: (val: number) => {
    const clamped = Math.max(100, Math.min(5000, val))
    general.value.pageSize = clamped
    pluginMusicStore.tools.stream.pageSize = clamped
  }
})

const getStatusTip = (plugin: service) => {
  const tips = {
    login: '已登录，点击「已登录」或右击可登出',
    logout: '未登录，点击「登录」或右击可登录',
    offline: '服务器离线，点击「已登录」或右击可登出'
  }
  return tips[plugin.status]
}

/**
 * 登录入口以前只有「右击插件卡片」这一个隐藏操作，用户找不到入口（issue #424）。
 * 这里给卡片加一个可见的状态 chip。
 */
const loginChipTip = (plugin: service) => {
  if (plugin.status === 'login') return `退出登录 ${plugin.name}`
  return `登录 ${plugin.name}`
}

const toggleLoadFull = (ser: service) => {
  ser.loadFull = !ser.loadFull
  fetchAllTracks(ser.code, true)
}

const streamMatchCount = ref(0)

const getStreamMatchCountData = async () => {
  streamMatchCount.value = (await window.mainApi?.invoke('getStreamMatchCount')) as number
}

const clearStreamMatchInfo = async () => {
  if (!(await showConfirm('确定清理所有流媒体匹配信息吗？'))) return
  await window.mainApi?.invoke('clearStreamMatches')
  await getStreamMatchCountData()
  showToast('清理完成')
}

const cacheSize = computed(() => {
  // Pick the unit after rounding, so 1048571 bytes reads "1.00 MB" and not "1024.00 KB"
  const units = ['KB', 'MB', 'GB']
  let value = cacheTracksInfo.size / 1024
  let unit = 0
  while (unit < units.length - 1 && Number(value.toFixed(2)) >= 1024) {
    value /= 1024
    unit++
  }
  return `${value.toFixed(2)} ${units[unit]}`
})

const handleUpdate = () => {
  if (isDownloading.value) return
  if (latestVersion.value?.isUpdateAvailable) {
    if (isMac) {
      const url = `https://github.com/stark81/VutronMusic/releases/tag/${latestVersion.value!.updateInfo.releaseName}`
      openOnBrowser(url)
    } else {
      window.mainApi?.send('downloadUpdate')
    }
  } else {
    checkUpdate()
  }
}

const handleLogin = async (plugin: service) => {
  if (plugin.status === 'logout') {
    const map = { library: 'QrCode', local: 'LocalDir', stream: 'Username' } as const
    const loginType = map[plugin.type]
    router.push(`/login/${plugin.code}/${loginType}`)
  } else {
    if (await showConfirm(`确定登出${plugin.name}吗？`)) {
      pluginMethodCall(plugin.code, 'doLogout').then(({ code }) => {
        if (code === 200) {
          handleStatusChange(plugin.code, 'logout')
        }
      })
    }
  }
}

const proxyType = ref(proxy.value.type)
const proxyServe = ref(proxy.value.address)
const port = ref(proxy.value.port)

const shortcutInput = ref({
  id: '',
  type: '',
  recording: false
})

const recordedShortcut = ref<any[]>([])
const mainStyle = ref({})
const { locale, t } = useI18n()

const selectLanguage = computed({
  get: () => language.value,
  set: (value) => {
    language.value = value
    locale.value = value
  }
})

const selectUiScale = computed({
  get: () => general.value.uiScale ?? 1,
  set: (value: number) => {
    general.value.uiScale = value
  }
})

const uiScaleOptions = [1, 0.9, 0.8, 0.75, 0.67].map((value) => ({
  label: `${Math.round(value * 100)}%`,
  value
}))

const languageOption = [
  { label: t('settings.general.language.zhHans'), value: 'zh' },
  { label: t('settings.general.language.zhHant'), value: 'zht' },
  { label: t('settings.general.language.en'), value: 'en' }
]

const closeOptions = [
  { label: t('settings.general.closeAppOption.ask'), value: 'ask' },
  { label: t('settings.general.closeAppOption.minimizeToTray'), value: 'minimizeToTray' },
  { label: t('settings.general.closeAppOption.exit'), value: 'exit' }
]

const trayColorOptions = [
  { label: t('settings.general.trayColor.color'), value: 0 },
  { label: t('settings.general.trayColor.white'), value: 1 },
  { label: t('settings.general.trayColor.black'), value: 2 },
  { label: t('settings.general.trayColor.auto'), value: 3 }
]

const typeOptions = [
  { label: t('settings.osdLyric.type.small'), value: 'small' },
  { label: t('settings.osdLyric.type.normal'), value: 'normal' }
]

const modeOptions = [
  { label: t('settings.osdLyric.mode.oneLine'), value: 'oneLine' },
  { label: t('settings.osdLyric.mode.twoLines'), value: 'twoLines' }
]

const translateOptions = [
  { label: t('settings.osdLyric.translationMode.none'), value: 'none' },
  { label: t('settings.osdLyric.translationMode.tlyric'), value: 'tlyric' },
  { label: t('settings.osdLyric.translationMode.romalrc'), value: 'rlyric' }
]

const sizeLimitOptions = [
  { label: t('settings.autoCacheTrack.noLimit'), value: false },
  { label: '500M', value: 512 },
  { label: '1G', value: 1024 },
  { label: '2G', value: 2048 },
  { label: '4G', value: 4096 },
  { label: '8G', value: 8192 }
]

const musicQualityOptions = [
  { label: t('settings.general.musicQuality.low') + ' - 128Kbps', value: 128000 },
  { label: t('settings.general.musicQuality.medium') + ' - 192Kbps', value: 192000 },
  { label: t('settings.general.musicQuality.high') + ' - 320Kbps', value: 320000 },
  { label: t('settings.general.musicQuality.lossless') + ' - FLAC', value: 'flac' },
  { label: 'Hi-Res', value: 999000 }
]

const embedCoverArtOption = [
  { label: t('localMusic.embedCoverArt.none'), value: 0 },
  { label: t('localMusic.embedCoverArt.embedded'), value: 1 },
  { label: t('localMusic.embedCoverArt.path'), value: 2 },
  { label: t('localMusic.embedCoverArt.both'), value: 3 }
]

const embedStyleOption = [
  { label: t('localMusic.embedStyle.ignore'), value: 0 },
  { label: t('localMusic.embedStyle.rewrite'), value: 1 }
]

const trackInfoOptions = [
  { label: t('settings.general.showTimeOrID.time'), value: 'time' },
  { label: t('settings.general.showTimeOrID.ID'), value: 'ID' }
]

const devicesOptions = computed(() => {
  return allOutputDevices.value.map((device) => ({
    label: device.label || 'Unknown Device',
    value: device.deviceId
  }))
})

const orderFirstOptions = [
  { label: t('settings.unblock.sourceSearchMode.orderFirst'), value: true },
  { label: t('settings.unblock.sourceSearchMode.speedFirst'), value: false }
]

const proxyTypeOption = computed(() => [
  { label: t('settings.misc.proxy.disable'), value: ProxyType.Disable },
  { label: t('settings.misc.proxy.http'), value: ProxyType.Http },
  { label: t('settings.misc.proxy.https'), value: ProxyType.Https }
])

const currentTheme = ref(
  (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') as Theme
)

const observer = new MutationObserver((mutations) => {
  mutations.forEach((mutation) => {
    if (mutation.attributeName === 'data-theme') {
      currentTheme.value = document.body.getAttribute('data-theme') as Theme
    }
  })
})

const selectedOutputDevice = computed({
  get: () => {
    const isValidDevice = allOutputDevices.value.find(
      (device) => device.deviceId === outputDevice.value
    )
    if (
      outputDevice.value === undefined ||
      // outputDevice.value === 'default' ||
      isValidDevice === undefined
    )
      return allOutputDevices.value[0]?.deviceId
    return outputDevice.value
  },
  set: (deviceId) => {
    if (deviceId === outputDevice.value || deviceId === undefined) return
    outputDevice.value = deviceId === 'default' ? '' : deviceId
  }
})

const allOutputDevices = ref<MediaDeviceInfo[]>([])
const getAllOutputDevices = () => {
  navigator.mediaDevices.enumerateDevices().then((devices: MediaDeviceInfo[]) => {
    allOutputDevices.value = devices.filter(
      (device: MediaDeviceInfo) => device.kind === 'audiooutput' // && device.deviceId !== 'default'
    )
    if (allOutputDevices.value.length === 0 || allOutputDevices.value[0].label === '') {
      allOutputDevices.value = []
    }
  })
}

const tab = ref('general')
const lyricTab = ref(isWindows ? 'osdLyric' : 'trayLyric')
// 没有任何已登录插件时默认展开卡片：登录入口就藏在卡片里，
// 全新安装/从 3.x 升级的用户很容易找不到（issue #424）。
// 注意服务列表可能还没加载（此时视为「未登录」→ 展开，等用户看到入口）。
const cardCollapsed = reactive({
  library: pluginServices.value.some((s) => s.type === 'library' && s.status === 'login'),
  stream: pluginServices.value.some((s) => s.type === 'stream' && s.status === 'login'),
  local: true,
  player: true, // 播放器卡片默认折叠
  general: true
})
const updateTab = (index: number) => {
  const tabs = ['general', 'lyric', 'musicSource', 'unblock', 'shortcut', 'misc', 'update']
  const tabName = tabs[index]
  tab.value = tabName
  slideTop.value = index * 40
}

const slideTop = ref(0)

const lyricPriority = ref<{ code: string; name: string }[]>([])
const commentPriority = ref<{ code: string; name: string }[]>([])
const searchPriority = ref<{ code: string; name: string }[]>([])
const trackInfoOrder = ref<string[]>(['path', 'online', 'embedded'])

const loadSourcePriority = () => {
  window.mainApi?.invoke('get-source-priority').then((res: any) => {
    const allLib = libraryPlugins.value.map((p: service) => ({ code: p.code, name: p.name }))

    const lyricOrder: string[] = res?.lyric || ['self']
    const lyricItems = [...allLib, { code: 'self', name: '自身插件' }]
    lyricItems.sort((a, b) => {
      const pa = lyricOrder.indexOf(a.code)
      const pb = lyricOrder.indexOf(b.code)
      if (pa === -1 && pb === -1) return 0
      if (pa === -1) return 1
      if (pb === -1) return -1
      return pa - pb
    })
    lyricPriority.value = lyricItems

    const commentOrder: string[] = res?.comment || ['self']
    const commentItems = [...allLib, { code: 'self', name: '自身插件' }]
    commentItems.sort((a, b) => {
      const pa = commentOrder.indexOf(a.code)
      const pb = commentOrder.indexOf(b.code)
      if (pa === -1 && pb === -1) return 0
      if (pa === -1) return 1
      if (pb === -1) return -1
      return pa - pb
    })
    commentPriority.value = commentItems

    const order = res?.trackInfoOrder
    if (order) trackInfoOrder.value = order

    // 搜索来源优先级：由 store 统一派生（library 插件 + 流媒体），
    // 已保存的顺序只作为排序提示；插件增删后列表会自动更新。
    searchPriority.value = pluginMusicStore.searchSources.map((item) => ({ ...item }))
  })
}

const persistPriority = () => {
  window.mainApi?.send('set-source-priority', {
    lyric: lyricPriority.value.map((i) => i.code),
    comment: commentPriority.value.map((i) => i.code),
    trackInfoOrder: toRaw(trackInfoOrder.value)
  })
  // 搜索顺序持久化到 Pinia store（自动同步到 localStorage）
  general.value.searchOrder = searchPriority.value
}

watch(lyricPriority, persistPriority, { deep: true })
watch(commentPriority, persistPriority, { deep: true })
watch(searchPriority, persistPriority, { deep: true })
watch(trackInfoOrder, persistPriority, { deep: true })

const getCacheTracksInfo = () => {
  window.mainApi?.invoke('getCacheTracksInfo').then((res) => {
    cacheTracksInfo.length = res.length
    cacheTracksInfo.size = res.size
  })
}

watch(currentTrack, () => {
  setTimeout(getCacheTracksInfo, 5000)
})

window.mainApi?.on('receiveCacheInfo', (_: any, data: { length: number; size: number }) => {
  cacheTracksInfo.length = data.length
  cacheTracksInfo.size = data.size
})

const chooseDir = (scan = true) => {
  window.mainApi?.invoke('selecteFolder', { multi: scan }).then((folderPath: string[]) => {
    if (!folderPath) return
    if (scan) {
      scanDir.value = folderPath
    } else {
      autoCacheTrack.value.path = folderPath[0]
    }
  })
}

const updatePadding = inject('updatePadding') as (value: number) => void

const appVersion = ref('Unknown')
const getVersion = () => {
  window.mainApi?.invoke('msgRequestGetVersion').then((result: string) => {
    appVersion.value = `v${result}`
  })
}

const clearCache = () => {
  deleteCacheTracks(true).then((res) => {
    if (res) {
      showToast('清除缓存成功')
      getCacheTracksInfo()
    }
  })
}

const updateAppearance = (mode: Appearance) => {
  appearance.value = mode
  Utils.changeAppearance(mode)
}

const inputValue = ref<number>(lyricWidth.value)
let debounceTimeout
const inputDebounce = () => {
  if (debounceTimeout) clearTimeout(debounceTimeout)
  debounceTimeout = setTimeout(() => {
    if (inputValue.value >= 100) lyricWidth.value = inputValue.value
  }, 500)
}

const inputFontSizeValue = ref<number>(fontSize.value)
const inputFontSizeDebounce = () => {
  if (debounceTimeout) clearTimeout(debounceTimeout)
  debounceTimeout = setTimeout(() => {
    fontSize.value = inputFontSizeValue.value
  }, 500)
}

const unblockSource = ref(unblockNeteaseMusic.value.source)
const updateUnblockSource = () => {
  if (debounceTimeout) clearTimeout(debounceTimeout)
  debounceTimeout = setTimeout(() => {
    unblockNeteaseMusic.value.source = unblockSource.value
  }, 500)
}

const getStatusColor = (platform: service) => {
  const colorMap = {
    login: 'green',
    logout: 'red',
    offline: 'orange'
  }
  return colorMap[platform.status]
}

const updateProxy = () => {
  proxy.value.type = proxyType.value
  proxy.value.address = proxyServe.value
  proxy.value.port = port.value
  showToast(proxyType.value === ProxyType.Disable ? '已关闭代理' : '已更新代理设置')
}

const deleteLocalMusic = async () => {
  if (!(await showConfirm('确定清空本地音乐数据吗？'))) return
  const serv = pluginServices.value.find((item) => item.code === currentTrack.value?.pluginId)
  if (serv?.type === 'local') {
    resetPlayer()
  }
  scanDir.value = []
  pluginServices.value.find((item) => item.type === 'local')!.status = 'logout'
  window.mainApi?.send('deleteLocalMusicDB')
}

const openOnBrowser = (url: string) => {
  Utils.openExternal(url)
}

const handleShortcutKeydown = (e: KeyboardEvent) => {
  if (shortcutInput.value.recording === false) return
  e.preventDefault()
  if (recordedShortcut.value.find((s) => s.keyCode === e.keyCode)) return
  recordedShortcut.value.push(e)
  if (
    (e.keyCode >= 65 && e.keyCode <= 90) || // A-Z
    (e.keyCode >= 48 && e.keyCode <= 57) || // 0-9
    (e.keyCode >= 112 && e.keyCode <= 123) || // F1-F12
    e.keyCode === 32 || // Space
    ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key) ||
    ['=', '-', '~', '[', ']', ';', "'", ',', '.', '/'].includes(e.key)
  ) {
    saveShortcut()
  }
}

const recordedShortcutComputed = computed(() => {
  let shortcut: string[] = []
  recordedShortcut.value.map((e) => {
    if (e.keyCode >= 65 && e.keyCode <= 90) {
      shortcut.push(e.code.replace('Key', ''))
    } else if (e.key === 'Meta') {
      shortcut.push('Command')
    } else if (['Alt', 'Control', 'Shift'].includes(e.key)) {
      shortcut.push(e.key)
    } else if (e.keyCode >= 48 && e.keyCode <= 57) {
      shortcut.push(e.code.replace('Digit', ''))
    } else if (e.keyCode >= 112 && e.keyCode <= 123) {
      shortcut.push(e.code)
    } else if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      shortcut.push(e.code.replace('Arrow', ''))
    } else if (e.keyCode === 32) {
      shortcut.push('Space')
    } else if (['=', '-', '~', '[', ']', ';', "'", ',', '.', '/'].includes(e.key)) {
      shortcut.push(e.key)
    }
  })
  const sortTable = {
    Control: 1,
    Shift: 2,
    Alt: 3,
    Command: 4
  }
  shortcut = shortcut.sort((a, b) => {
    if (!sortTable[a] || !sortTable[b]) return 0
    if (sortTable[a] - sortTable[b] <= -1) {
      return -1
    } else if (sortTable[a] - sortTable[b] >= 1) {
      return 1
    } else {
      return 0
    }
  })
  return shortcut.join('+')
})

const updateActivePlugin = (code: PluginId) => {
  pluginServices.value.forEach((item) => {
    item.active = item.code === code
  })
}

const clickOutside = () => {
  exitRecordShortcut()
}

const exitRecordShortcut = () => {
  if (shortcutInput.value.recording === false) return
  shortcutInput.value = { id: '', type: '', recording: false }
  recordedShortcut.value = []
}

const saveShortcut = () => {
  const { id, type } = shortcutInput.value
  const payload = {
    id,
    type,
    shortcut: recordedShortcutComputed.value
  }
  updateShortcut(payload)
}

const readyToRecordShortcut = (id: string, type: string) => {
  if (type === 'globalShortcut' && !enableGlobalShortcut.value) return
  shortcutInput.value = {
    id,
    type,
    recording: true
  }
  recordedShortcut.value = []
}

const formatShortcut = (shortcut: string) => {
  shortcut = shortcut
    .replaceAll('+', ' + ')
    .replace('Up', '↑')
    .replace('Down', '↓')
    .replace('Left', '←')
    .replace('Right', '→')
  if (language.value === 'zh') {
    shortcut = shortcut.replace('Space', '空格')
  }
  if (isMac) {
    return shortcut
      .replace('CommandOrControl', '⌘')
      .replace('Command', '⌘')
      .replace('Alt', '⌥')
      .replace('Shift', '⇧')
      .replace('Control', '⌃')
  }
  return shortcut.replace('CommandOrControl', 'Ctrl').replace('Control', 'Ctrl')
}

const changeColor = (color: { name: string }) => {
  colors.value.forEach((c) => {
    c.selected = false
  })
  const colorObj = colors.value.find((c) => c.name === color.name)!
  colorObj.selected = true
}

onMounted(() => {
  mainStyle.value = {
    marginTop: isMac || !useCustomTitlebar.value ? '20px' : '0'
  }
  getCacheTracksInfo()
  getStreamMatchCountData()
  updatePadding(64)
  getAllOutputDevices()
  getVersion()
  getFontList()
  loadSourcePriority()
  // 开始监听 body 元素的属性变化
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ['data-theme']
  })
})
onBeforeUnmount(() => {
  updatePadding(96)
  observer.disconnect()
})
</script>

<style scoped lang="scss">
.priority-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 0;
  min-height: 40px;
}
.priority-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  background: var(--color-secondary-bg);
  border-radius: 8px;
  cursor: grab;
  font-size: 14px;
  user-select: none;
}
.priority-item:active {
  cursor: grabbing;
}
.priority-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--color-primary);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
}

.system-settings {
  width: 100%;
}
.user-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--color-secondary-bg);
  color: var(--color-text);
  padding: 16px 20px;
  border-radius: 16px;
  margin-top: 20px;
  img.avatar {
    border-radius: 50%;
    height: 64px;
    width: 64px;
  }
  img.cvip {
    height: 13px;
    margin-right: 4px;
  }
  .left {
    display: flex;
    align-items: center;
    .info {
      margin-left: 24px;
    }
    .nickname {
      font-size: 20px;
      font-weight: 600;
      margin-bottom: 2px;
    }
    .extra-info {
      font-size: 13px;
      .text {
        opacity: 0.68;
      }
      .vip {
        display: flex;
        align-items: center;
      }
    }
  }
  .right {
    display: flex;
    align-items: center;
    gap: 8px;
    .svg-icon {
      height: 18px;
      width: 18px;
      margin-right: 4px;
    }
    button {
      display: flex;
      align-items: center;
      font-size: 18px;
      font-weight: 600;
      text-decoration: none;
      border-radius: 10px;
      padding: 8px 12px;
      opacity: 0.68;
      color: var(--color-text);
      transition: 0.2s;
      margin: {
        right: 12px;
        left: 12px;
      }
      &:hover {
        opacity: 1;
        background: color-mix(in oklab, var(--color-primary) var(--bg-alpha), white);
        color: var(--color-primary);
      }
      &:active {
        opacity: 1;
        transform: scale(0.92);
        transition: 0.2s;
      }
    }
  }
}
.slide-container {
  position: relative;
  z-index: 1;
}
.main-container {
  position: relative;
  height: 100%;
  padding: 0 30px 0 180px;
  transition: all 0.3s;
  margin-bottom: 32px;
  .container {
    width: 100%;
    padding-top: 30px;
    min-height: 200px;
    height: 100%;

    .appearance {
      width: 160px;
      border-radius: 14px;
      text-align: center;
      img {
        width: 100%;
        border-radius: 14px;
        border: 2px solid var(--color-secondary-bg);
      }
    }

    .selected {
      img {
        border: 2px solid var(--color-primary);
        transition: border 0.3s;
      }
    }

    .lyric-tab {
      margin-bottom: 10px;
    }
  }
}
.iconfont {
  width: 100%;
  height: 16px;
  background-color: var(--color-primary);
  transition: background-color 0.3s;
}
.slideBar {
  max-width: 120px;
  position: absolute;
  left: 30px;
  top: 30px;
  font-size: 16px;
  font-weight: 600;
  .tab {
    height: 40px;
    display: flex;
    align-items: center;
    margin-left: 0px;
    transition: all, 0.3s;
    // font-size: 14px;
    opacity: 0.7;
    cursor: pointer;
    &:hover {
      opacity: 1;
      color: var(--color-primary);
    }
  }
  .slide {
    position: absolute;
    width: 4px;
    border-radius: 1px;
    transition: all 0.3s;
  }
  .active {
    opacity: 1;
    color: var(--color-primary);
    margin-left: 10px;
    transition:
      margin 0.3s,
      color 0.3s;
  }
}
#shortcut-table {
  font-size: 14px;
  /* border: 1px solid black; */
  user-select: none;
  color: var(--color-text);
  margin-bottom: 20px;
  .row {
    display: flex;
  }
  .row.row-head {
    opacity: 0.58;
    font-size: 13px;
    font-weight: 500;
  }
  .col {
    min-width: 192px;
    padding: 8px;
    display: flex;
    align-items: center;
    &:first-of-type {
      padding-left: 0;
      min-width: 128px;
    }
  }
  .keyboard-input {
    font-weight: 600;
    background-color: var(--color-secondary-bg);
    padding: 0 12px;
    border-radius: 0.5rem;
    min-width: 164px;
    height: 34px;
    line-height: 34px;
    box-sizing: border-box;
    &.active {
      color: var(--color-primary);
      background: color-mix(in oklab, var(--color-primary) var(--bg-alpha), white);
    }
  }
  .restore-default-shortcut {
    margin-top: 12px;
  }
  &.global-disabled {
    .row .col:last-child {
      opacity: 0.48;
    }
    .row.row-head .col:last-child {
      opacity: 1;
    }
  }
  &:focus {
    outline: none;
  }
}

.item.no-flex {
  display: unset;
}
.item {
  margin-bottom: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--color-text);
  padding-bottom: 10px;
  .left {
    padding-right: 6vw;
  }
  .title {
    display: flex;
    font-size: 16px;
    font-weight: 500;
    opacity: 0.78;
    overflow: hidden;
    -webkit-line-clamp: 1;
    line-clamp: 1;

    .update-ext {
      margin-left: 20px;
      font-size: 14px;
      color: red;
    }

    .hover {
      display: flex;
      width: 40px;
      margin-left: 14px;
      border-radius: 4px;
      color: #fff;
      align-items: center;
      justify-content: center;
      background-color: var(--color-primary);
    }
  }
  .description {
    font-size: 14px;
    opacity: 0.7;
  }
  .colors {
    display: flex;
    width: 90%;
    justify-content: space-between;
  }
  .color {
    margin-top: 10px;
    text-align: center;
    .text {
      margin-top: 6px;
    }
  }
  .theme-color {
    display: flex;
    flex-direction: column;
    margin-left: 20px;
    position: relative;

    .theme-color-item {
      height: 60px;
      width: 60px;
      border-radius: 5px;
      margin: 5px;
    }
    .selected-icon {
      position: absolute;
      top: 25px;
      left: 50%;
      transform: translateX(-50%);
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background-color: #dddddd;
    }
  }
  .stream-item {
    height: 200px;
    width: 140px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border-radius: 12px;

    .service-name {
      margin-top: 10px;
      display: flex;
      align-items: center;
      justify-content: center;

      .service-status {
        height: 18px;
        width: 18px;
        margin-right: 6px;
        border-radius: 50%;
      }
    }

    img {
      width: 100px;
    }
  }
  .itemSelected {
    border: 4px solid var(--color-primary);
  }
  .item-row {
    padding-right: unset;
    display: flex;
    gap: 0 20px;
    justify-content: space-between;

    &.disabled {
      input {
        opacity: 0.5;
      }
    }
  }
}
.item.lyric-source {
  input {
    width: 300px;
  }
  .right button {
    height: 35px;
    width: 56px;
    margin-left: 12px;
  }
}
.item.disabled {
  input {
    opacity: 0.5;
  }
}

/* ===== 音乐来源卡片布局 ===== */
.music-card {
  width: 100%;
  background: var(--color-primary-bg);
  border: 1px solid var(--color-secondary-bg);
  border-radius: 12px;
  margin-bottom: 16px;
  overflow: hidden;
  transition: box-shadow 0.2s;

  &:hover {
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  }

  &.collapsed .card-body {
    display: none;
  }
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  cursor: pointer;
  user-select: none;
  background: var(--color-secondary-bg);
  font-weight: 600;

  &:hover {
    opacity: 0.85;
  }

  .card-title {
    font-size: 1.05rem;
    color: var(--color-text);
  }

  .card-toggle {
    font-size: 0.75rem;
    color: var(--color-text);
    opacity: 0.6;
  }
}

.card-body {
  padding: 16px 18px;

  .item:first-child {
    margin-top: 0;
  }

  .card-sub-section-title {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--color-text);
    opacity: 0.7;
    margin: 16px 0 8px;
    padding-top: 12px;
    border-top: 1px solid var(--color-secondary-bg);
  }
}

/* 插件网格列表 */
.plugin-list {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-bottom: 8px;
}

/* 流媒体服务列表 */
.plugin-list-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 8px;
  border: 2px solid transparent;
  background: var(--color-secondary-bg);
  cursor: pointer;
  transition: opacity 0.2s;
  position: relative;

  &:hover {
    opacity: 0.85;
  }

  &.active {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  img {
    width: 32px;
    height: 32px;
    border-radius: 4px;
    object-fit: cover;
  }

  .plugin-info {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    overflow: hidden;

    .plugin-name-text {
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .active-badge {
      font-size: 0.75rem;
      opacity: 0.9;
      white-space: nowrap;
    }
  }

  .card-summary {
    margin-left: 12px;
    font-size: 11px;
    opacity: 0.6;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 55%;

    &.not-login {
      color: #e74c3c;
      opacity: 0.9;
    }
  }

  .loadfull-chip {
    font-size: 11px;
    padding: 1px 8px;
    border-radius: 10px;
    border: 1px solid var(--color-text);
    opacity: 0.45;
    cursor: pointer;
    transition: all 0.2s;
    white-space: nowrap;
    user-select: none;

    &:hover {
      opacity: 0.7;
    }

    &.active {
      opacity: 1;
      background: var(--color-primary);
      border-color: var(--color-primary);
      color: white;
    }
  }

  .login-chip {
    font-size: 11px;
    padding: 1px 8px;
    border-radius: 10px;
    border: 1px solid var(--color-primary);
    color: var(--color-primary);
    opacity: 0.85;
    cursor: pointer;
    transition: all 0.2s;
    white-space: nowrap;
    user-select: none;

    &:hover {
      opacity: 1;
      background: var(--color-primary);
      color: white;
    }

    &.is-login {
      opacity: 0.6;
      border-color: var(--color-text);
      color: var(--color-text);

      &:hover {
        opacity: 1;
        background: transparent;
        color: var(--color-text);
      }
    }
  }

  .delete-chip {
    font-size: 13px;
    padding: 0 5px;
    border-radius: 10px;
    border: 1px solid #e74c3c;
    opacity: 0.45;
    cursor: pointer;
    transition: all 0.2s;
    white-space: nowrap;
    user-select: none;
    color: #e74c3c;

    &:hover {
      opacity: 1;
      background: #e74c3c;
      color: white;
    }
  }
}

.section-divider {
  margin: 24px 0 12px;

  h3 {
    font-size: 1.1rem;
    font-weight: 600;
    color: var(--color-text);
    opacity: 0.8;
  }

  .collapsible-header {
    cursor: pointer;
    user-select: none;

    &:hover {
      opacity: 1;
    }

    .collapse-icon {
      font-size: 0.7rem;
      margin-left: 8px;
      transition: transform 0.25s ease;
      display: inline-block;

      &.rotated {
        transform: rotate(90deg);
      }
    }
  }
}

button {
  position: relative;
  color: var(--color-text);
  background: var(--color-secondary-bg);
  padding: 8px 12px;
  font-weight: 600;
  border-radius: 8px;
  transition: 0.2s;
}
button.input-btn {
  margin-right: 10px;
}
button.lyric-button {
  color: var(--color-text);
  background: unset;
  border-radius: 8px;
  margin-bottom: 12px;
  margin-right: 10px;
  transition: 0.2s;
  opacity: 0.68;
  font-weight: 500;
  cursor: pointer;
  &:hover {
    opacity: 1;
    background: var(--color-secondary-bg);
  }
}
button.lyric-button--selected {
  color: var(--color-text);
  background: var(--color-secondary-bg);
  opacity: 1;
  font-weight: 700;
}
button.clear-cache {
  height: 40px;
  padding: 0 12px;
  box-sizing: border-box;
  font-size: 16px;
  font-weight: 600;
  width: 164px;
}
button.loading {
  padding-left: 42px;
}
button.disabled {
  cursor: not-allowed;
}
button.loading::before {
  content: '';
  position: absolute;
  left: 0.75rem;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 20px;
  border: 2px solid transparent;
  border-top-color: var(--color-text);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

button.primary {
  color: white;
  background: var(--color-primary);
  font-weight: 500;
}
button.block {
  width: 100%;
  margin-left: 0;
  &:active {
    transform: scale(0.98);
  }
}
select {
  font-weight: 600;
  border: none;
  min-width: 164px;
  text-align: center;
  padding: 8px 12px 8px 12px;
  border-radius: 8px;
  background-color: var(--color-secondary-bg);
  appearance: none;
  color: var(--color-text);
  outline: none;
}

:deep(.custom-select) {
  min-width: 164px;
}

.toggle {
  margin: auto;
}
.toggle input {
  opacity: 0;
  position: absolute;
}
.toggle input + label {
  position: relative;
  display: inline-block;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
  -webkit-transition: 0.4s ease;
  transition: 0.4s ease;
  height: 32px;
  width: 52px;
  background: var(--color-secondary-bg);
  border-radius: 8px;
}
.toggle input + label:before {
  content: '';
  position: absolute;
  display: block;
  -webkit-transition: 0.2s cubic-bezier(0.24, 0, 0.5, 1);
  transition: 0.2s cubic-bezier(0.24, 0, 0.5, 1);
  height: 32px;
  width: 52px;
  top: 0;
  left: 0;
  border-radius: 8px;
}

.toggle input + label:after {
  content: '';
  position: absolute;
  display: block;
  box-shadow:
    0 0 0 1px hsla(0, 0%, 0%, 0.02),
    0 4px 0px 0 hsla(0, 0%, 0%, 0.01),
    0 4px 9px hsla(0, 0%, 0%, 0.08),
    0 3px 3px hsla(0, 0%, 0%, 0.03);
  -webkit-transition: 0.35s cubic-bezier(0.54, 1.6, 0.5, 1);
  transition: 0.35s cubic-bezier(0.54, 1.6, 0.5, 1);
  background: #fff;
  height: 20px;
  width: 20px;
  top: 6px;
  left: 6px;
  border-radius: 6px;
}
.toggle input:checked + label:before {
  background: var(--color-primary);
  -webkit-transition: width 0.2s cubic-bezier(0, 0, 0, 0.1);
  transition: width 0.2s cubic-bezier(0, 0, 0, 0.1);
}
.toggle input:checked + label:after {
  left: 26px;
}

input.text-input.margin-right-0 {
  margin-right: 0;
}

input.text-input {
  background: var(--color-secondary-bg);
  border: none;
  margin-right: 22px;
  padding: 0 12px;
  border-radius: 8px;
  color: var(--color-text);
  font-weight: 600;
  font-size: 16px;
  width: 164px;
  height: 40px;
  text-align: center;
  box-sizing: border-box;
}

.version-info {
  text-align: center;
  color: var(--color-text);
  font-weight: 600;
  .author {
    font-size: 0.9rem;
  }
  .version {
    font-size: 0.88rem;
    opacity: 0.58;
  }
}

@keyframes spin {
  0% {
    transform: translateY(-50%) rotate(0deg);
  }
  100% {
    transform: translateY(-50%) rotate(360deg);
  }
}

.slider-value {
  min-width: 50px;
  text-align: right;
  margin-left: 8px;
  font-size: 14px;
  opacity: 0.8;
}

.reset-btn {
  margin-left: 8px;
  padding: 4px 10px;
  font-size: 12px;
  border: none;
  border-radius: 6px;
  background: var(--color-secondary-bg);
  color: var(--color-text);
  cursor: pointer;
  opacity: 0.7;
  transition: all 0.2s;

  &:hover {
    opacity: 1;
    background: var(--color-primary);
    color: white;
  }
}
</style>
