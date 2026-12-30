#import "touchbar_view.h"
#import <objc/message.h>
#import <dlfcn.h>

@interface TouchbarManager ()
- (NSButton*)createNativeButtonWithType:(ButtonType)type index:(NSInteger)index;
- (void)touchbarButtonClicked:(NSButton*)sender;
@end

// ================ 常量 ================
static const CGFloat kTouchBarHeight = 30;
static const CGFloat kButtonWidth = 44;
static const CGFloat kLyricDefaultWidth = 600;
static const CGFloat kLyricWithControlsWidth = 380;
static const CGFloat kSideGap = 16; // 左右并排（主歌词 | 翻译）时的中间间隔

// ================ 跨应用常驻（私有 API） ================
// macOS 没有公开接口能让 NSTouchBar 在其他应用处于前台时继续显示。
// 这里使用与 Pock 等工具相同的系统模态 Touch Bar 接口，把触控栏接管为系统级常驻栏：
//   +[NSTouchBar presentSystemModalTouchBar:placement:systemTrayItemIdentifier:]  (macOS 10.14+)
// 旧版系统为 presentSystemModalFunctionBar:...，仅作兼容回退。
// 运行时先探测 selector 是否存在，不存在时自动放弃常驻而不是崩溃。
typedef void (*PresentSystemModalTouchBarFn)(Class, SEL, NSTouchBar*, NSInteger, id);
typedef void (*DismissSystemModalTouchBarFn)(Class, SEL, NSTouchBar*);
typedef void (*DFRSystemModalShowsCloseBoxFn)(BOOL);

static void SetSystemModalShowsCloseBox(BOOL show) {
  static DFRSystemModalShowsCloseBoxFn fn = NULL;
  static dispatch_once_t onceToken;
  dispatch_once(&onceToken, ^{
    fn = (DFRSystemModalShowsCloseBoxFn)dlsym(RTLD_DEFAULT, "DFRSystemModalShowsCloseBoxWhenFrontMost");
    if (!fn) {
      void* handle = dlopen(
          "/System/Library/PrivateFrameworks/DFRFoundation.framework/DFRFoundation", RTLD_LAZY);
      if (handle) {
        fn = (DFRSystemModalShowsCloseBoxFn)dlsym(handle, "DFRSystemModalShowsCloseBoxWhenFrontMost");
      }
    }
  });
  if (fn) {
    fn(show);
  }
}

static SEL SystemModalPresentSelector(void) {
  Class touchBarClass = NSClassFromString(@"NSTouchBar");
  SEL sel = NSSelectorFromString(@"presentSystemModalTouchBar:placement:systemTrayItemIdentifier:");
  if ([touchBarClass respondsToSelector:sel]) return sel;
  sel = NSSelectorFromString(@"presentSystemModalFunctionBar:placement:systemTrayItemIdentifier:");
  if ([touchBarClass respondsToSelector:sel]) return sel;
  return NULL;
}

static SEL SystemModalDismissSelector(void) {
  Class touchBarClass = NSClassFromString(@"NSTouchBar");
  SEL sel = NSSelectorFromString(@"dismissSystemModalTouchBar:");
  if ([touchBarClass respondsToSelector:sel]) return sel;
  sel = NSSelectorFromString(@"dismissSystemModalFunctionBar:");
  if ([touchBarClass respondsToSelector:sel]) return sel;
  return NULL;
}

static void PresentSystemModalBar(NSTouchBar* touchBar) {
  SEL sel = SystemModalPresentSelector();
  if (!touchBar || !sel) return;
  Class touchBarClass = NSClassFromString(@"NSTouchBar");
  // 隐藏本应用前台时系统模态栏左侧默认注入的关闭 (✕) 按钮，
  // 同时使用 placement = 0 保留右侧系统控制条（亮度、音量、控制中心等不被抢占）
  SetSystemModalShowsCloseBox(NO);
  ((PresentSystemModalTouchBarFn)objc_msgSend)(touchBarClass, sel, touchBar, 0, nil);
}

static void DismissSystemModalBar(NSTouchBar* touchBar) {
  SEL sel = SystemModalDismissSelector();
  if (!touchBar || !sel) return;
  Class touchBarClass = NSClassFromString(@"NSTouchBar");
  ((DismissSystemModalTouchBarFn)objc_msgSend)(touchBarClass, sel, touchBar);
  SetSystemModalShowsCloseBox(YES);
}

// ================ 辅助函数 ================
static NSImage* FlipImageHorizontally(NSImage* source) {
  NSSize sz = source.size;
  NSImage* flipped = [[NSImage alloc] initWithSize:sz];
  [flipped lockFocus];
  NSAffineTransform* transform = [NSAffineTransform transform];
  [transform scaleXBy:-1.0 yBy:1.0];
  [transform concat];
  [source drawInRect:NSMakeRect(-sz.width, 0, sz.width, sz.height)
            fromRect:NSZeroRect
           operation:NSCompositingOperationCopy
            fraction:1.0];
  [flipped unlockFocus];
  [flipped setTemplate:YES];
  return flipped;
}

// ================ 按钮路径（与 tray 一致） ================
static CGPathRef MakeButtonPath(ButtonType type, CGFloat size, CGFloat height) {
  CGFloat cx = size / 2, cy = height / 2;
  CGMutablePathRef path = CGPathCreateMutable();
  switch (type) {
    case ButtonTypePrev: { // ◁◁
      CGFloat sz = 5;
      CGPathMoveToPoint(path, NULL, cx - 1, cy - sz);
      CGPathAddLineToPoint(path, NULL, cx - 1, cy + sz);
      CGPathAddLineToPoint(path, NULL, cx - 1 - sz * 0.8, cy);
      CGPathCloseSubpath(path);
      CGPathMoveToPoint(path, NULL, cx + 4, cy - sz);
      CGPathAddLineToPoint(path, NULL, cx + 4, cy + sz);
      CGPathAddLineToPoint(path, NULL, cx + 4 - sz * 0.8, cy);
      CGPathCloseSubpath(path);
      break;
    }
    case ButtonTypePlay: { // ▶
      CGFloat sz = 6;
      CGPathMoveToPoint(path, NULL, cx - 2, cy - sz);
      CGPathAddLineToPoint(path, NULL, cx - 2, cy + sz);
      CGPathAddLineToPoint(path, NULL, cx - 2 + sz * 0.8, cy);
      CGPathCloseSubpath(path);
      break;
    }
    case ButtonTypeNext: { // ▷▷
      CGFloat sz = 5;
      CGPathMoveToPoint(path, NULL, cx - 3, cy - sz);
      CGPathAddLineToPoint(path, NULL, cx - 3, cy + sz);
      CGPathAddLineToPoint(path, NULL, cx - 3 + sz * 0.8, cy);
      CGPathCloseSubpath(path);
      CGPathMoveToPoint(path, NULL, cx + 2, cy - sz);
      CGPathAddLineToPoint(path, NULL, cx + 2, cy + sz);
      CGPathAddLineToPoint(path, NULL, cx + 2 + sz * 0.8, cy);
      CGPathCloseSubpath(path);
      break;
    }
    case ButtonTypeLike: { // ♥
      CGPathMoveToPoint(path, NULL, cx, cy + 5);
      CGPathAddCurveToPoint(path, NULL, cx + 5, cy + 1, cx + 7, cy - 3, cx, cy - 1);
      CGPathAddCurveToPoint(path, NULL, cx - 7, cy - 3, cx - 5, cy + 1, cx, cy + 5);
      CGPathCloseSubpath(path);
      break;
    }
    case ButtonTypeThumbsDown: { // 👎
  CGFloat sz = 5;
  CGMutablePathRef path = CGPathCreateMutable();
  
  // 手掌主体（从左到右绘制）
  CGPathMoveToPoint(path, NULL, cx - sz, cy - 3);
  CGPathAddLineToPoint(path, NULL, cx + sz, cy - 3);
  CGPathAddLineToPoint(path, NULL, cx + sz, cy + 4);
  CGPathAddLineToPoint(path, NULL, cx - sz, cy + 4);
  CGPathCloseSubpath(path);
  // 拇指部分（从左到右绘制）
  CGPathMoveToPoint(path, NULL, cx + sz, cy + 2);
  CGPathAddLineToPoint(path, NULL, cx + sz + 3, cy - 5);
  CGPathAddLineToPoint(path, NULL, cx + sz - 1, cy - 5);
  CGPathAddLineToPoint(path, NULL, cx - 2, cy + 1);
  CGPathCloseSubpath(path);
  
  return path;
}
  }
  return path;
}

// ================ 暂停按钮路径 ================
static CGPathRef MakePausePath(CGFloat width, CGFloat height) {
  CGFloat cx = width / 2, cy = height / 2;
  CGMutablePathRef path = CGPathCreateMutable();
  CGPathAddRoundedRect(path, NULL, CGRectMake(cx - 7, cy - 5, 4, 10), 1, 1);
  CGPathAddRoundedRect(path, NULL, CGRectMake(cx + 3, cy - 5, 4, 10), 1, 1);
  return path;
}

// ================ 颜色辅助 ================
static NSColor* DefaultButtonColor(void) {
  return [NSColor whiteColor];
}

// ================ TouchbarButtonView ================
@interface TouchbarButtonView () {
  CAShapeLayer* _bgLayer;
  CAShapeLayer* _iconLayer;
  CAShapeLayer* _pauseLayer;
  BOOL _isPlaying;
  ButtonType _currentType;
}
@end

@implementation TouchbarButtonView

- (instancetype)initWithType:(ButtonType)type index:(NSInteger)index {
  self = [super initWithFrame:NSMakeRect(0, 0, kButtonWidth, kTouchBarHeight)];
  if (!self) return nil;
  _type = type;
  _buttonIndex = index;
  _currentType = type;
  self.wantsLayer = YES;
  self.layer.masksToBounds = NO;
  self.translatesAutoresizingMaskIntoConstraints = NO;

  // 背景层（圆角深色背景 + 边框）
  _bgLayer = [CAShapeLayer layer];
  _bgLayer.backgroundColor = [[NSColor colorWithWhite:1.0 alpha:0.12] CGColor];
  _bgLayer.borderColor = [[NSColor colorWithWhite:1.0 alpha:0.25] CGColor];
  _bgLayer.borderWidth = 0.5;
  _bgLayer.cornerRadius = 4.0;
  _bgLayer.frame = self.bounds;
  [self.layer addSublayer:_bgLayer];

  _iconLayer = [CAShapeLayer layer];
  _iconLayer.actions = @{@"hidden": NSNull.null, @"contents": NSNull.null};
  _iconLayer.fillColor = DefaultButtonColor().CGColor;
  _iconLayer.strokeColor = nil;
  _iconLayer.frame = self.bounds;
  _iconLayer.path = MakeButtonPath(type, kButtonWidth, kTouchBarHeight);
  [self.layer addSublayer:_iconLayer];

  if (type == ButtonTypePlay) {
    _pauseLayer = [CAShapeLayer layer];
    _pauseLayer.actions = @{@"hidden": NSNull.null, @"contents": NSNull.null};
    _pauseLayer.fillColor = DefaultButtonColor().CGColor;
    _pauseLayer.strokeColor = nil;
    _pauseLayer.frame = self.bounds;
    _pauseLayer.path = MakePausePath(kButtonWidth, kTouchBarHeight);
    _pauseLayer.hidden = YES;
    [self.layer addSublayer:_pauseLayer];
  }

  return self;
}

- (CGSize)intrinsicContentSize {
  return NSMakeSize(kButtonWidth, kTouchBarHeight);
}

- (void)setButtonType:(ButtonType)type {
  _currentType = type;
  if (type == ButtonTypePlay) {
    // play 和 pause 由 setPlaying: 控制
    return;
  }
  _iconLayer.hidden = NO;
  _iconLayer.path = MakeButtonPath(type, kButtonWidth, kTouchBarHeight);
}

- (void)setPlaying:(BOOL)playing {
  _isPlaying = playing;
  if (_type != ButtonTypePlay) return;
  _iconLayer.hidden = playing;
  _pauseLayer.hidden = !playing;
}

- (void)setSelected:(BOOL)selected {
  _selected = selected;
  if (_type == ButtonTypeLike) {
    if (selected) {
      _iconLayer.fillColor = DefaultButtonColor().CGColor;
      _iconLayer.strokeColor = nil;
    } else {
      _iconLayer.fillColor = [NSColor clearColor].CGColor;
      _iconLayer.strokeColor = DefaultButtonColor().CGColor;
      _iconLayer.lineWidth = 1.2;
    }
  }
}

- (void)updateColor {
  CGColorRef cg = DefaultButtonColor().CGColor;
  _iconLayer.fillColor = cg;
  _pauseLayer.fillColor = cg;
  if (self.isSelected) {
    _iconLayer.fillColor = cg;
    _iconLayer.strokeColor = nil;
  }
}

- (void)layout {
  [super layout];
  [CATransaction begin];
  [CATransaction setDisableActions:YES];
  _bgLayer.frame = self.bounds;
  _iconLayer.frame = self.bounds;
  _pauseLayer.frame = self.bounds;
  _iconLayer.path = MakeButtonPath(_currentType, self.bounds.size.width, self.bounds.size.height);
  if (_pauseLayer) {
    _pauseLayer.path = MakePausePath(self.bounds.size.width, self.bounds.size.height);
  }
  [CATransaction commit];
}

// TouchBar 上的点击处理
- (void)mouseDown:(NSEvent *)event {
  if (self.onClick) self.onClick(self.buttonIndex);
}

@end

// ================ TouchbarLyricView ================
@interface TouchbarLyricView () {
  NSFont* _font;         // 单行模式（无翻译）主歌词字体
  NSFont* _smallFont;    // 左右布局（有翻译）主歌词字体
  NSFont* _transFont;    // 翻译字体（与主歌词同字号）
  NSFont* _mainFont;     // 当前使用的主歌词字体
  CGFloat _lyricAreaWidth;
  CGFloat _lastLayoutWidth;

  CALayer* _mainClip;        // 主歌词裁剪区（左半区）
  CALayer* _transClip;       // 翻译裁剪区（右半区）
  CALayer* _dividerLayer;    // 左右区域之间的分隔线
  CATextLayer* _baseText;
  CATextLayer* _highlightText;
  CATextLayer* _transText;          // 翻译文字（未播放色）
  CATextLayer* _transHighlightText; // 翻译文字（已播放色，由遮罩驱动进度扫光）
  CALayer* _transMaskLayer;         // 翻译进度遮罩
  CALayer* _maskLayer;

  // 动画参数
  double _lineStartMs;
  double _lineEndMs;
  BOOL _hasWordTiming;
  BOOL _wBYw;
  BOOL _isPlaying;
  double _playbackRate;
  double _lastOffsetMs;
  CGFloat _lastTotalTextWidth;
  CGFloat _lastLyricWidth;

  // 上次歌词数据（seek 恢复时重建）
  NSString* _lastText;
  NSArray<NSDictionary*>* _lastWords;
  BOOL _lastHasTiming;
  NSString* _lastTranslation;
  NSArray<NSDictionary*>* _lastTransWords;

  NSColor* _playedColor;
  NSColor* _playedColorLight;
}
@end

@implementation TouchbarLyricView

- (instancetype)initWithWidth:(CGFloat)width {
  self = [super initWithFrame:NSMakeRect(0, 0, width, kTouchBarHeight)];
  if (!self) return nil;
  _lyricAreaWidth = width;
  _lastLayoutWidth = width;
  _font = [NSFont systemFontOfSize:18 weight:NSFontWeightMedium];
  _smallFont = [NSFont systemFontOfSize:15 weight:NSFontWeightMedium];
  _transFont = _smallFont; // 翻译与主歌词保持相同字号与字重
  _mainFont = _font;
  _lastTranslation = @"";
  _lastTransWords = @[];
  _playbackRate = 1.0;
  _isPlaying = YES;
  _wBYw = YES;
  _hasWordTiming = YES;

  self.wantsLayer = YES;
  self.layer.masksToBounds = YES;
  self.translatesAutoresizingMaskIntoConstraints = NO;

  // 左右并排布局：主歌词在左裁剪区，翻译在右裁剪区，各自居中/滚动互不干扰
  _mainClip = [CALayer layer];
  _mainClip.masksToBounds = YES;
  _mainClip.frame = CGRectMake(0, 0, width, kTouchBarHeight);
  [self.layer addSublayer:_mainClip];

  _baseText = [CATextLayer layer];
  _baseText.contentsScale = NSScreen.mainScreen.backingScaleFactor;
  _baseText.alignmentMode = kCAAlignmentLeft;
  [_mainClip addSublayer:_baseText];

  _highlightText = [CATextLayer layer];
  _highlightText.contentsScale = _baseText.contentsScale;
  _highlightText.alignmentMode = kCAAlignmentLeft;
  [_mainClip addSublayer:_highlightText];

  _transClip = [CALayer layer];
  _transClip.masksToBounds = YES;
  _transClip.hidden = YES;
  [self.layer addSublayer:_transClip];

  _transText = [CATextLayer layer];
  _transText.contentsScale = _baseText.contentsScale;
  _transText.alignmentMode = kCAAlignmentLeft;
  _transText.hidden = YES;
  [_transClip addSublayer:_transText];

  _transHighlightText = [CATextLayer layer];
  _transHighlightText.contentsScale = _baseText.contentsScale;
  _transHighlightText.alignmentMode = kCAAlignmentLeft;
  _transHighlightText.hidden = YES;
  [_transClip addSublayer:_transHighlightText];

  _transMaskLayer = [CALayer layer];
  _transMaskLayer.backgroundColor = NSColor.blackColor.CGColor;
  _transMaskLayer.anchorPoint = CGPointMake(0, 0.5);
  _transHighlightText.mask = _transMaskLayer;

  _dividerLayer = [CALayer layer];
  _dividerLayer.backgroundColor = [NSColor colorWithWhite:1.0 alpha:0.25].CGColor;
  _dividerLayer.hidden = YES;
  [self.layer addSublayer:_dividerLayer];

  _maskLayer = [CALayer layer];
  _maskLayer.backgroundColor = NSColor.blackColor.CGColor;
  _maskLayer.anchorPoint = CGPointMake(0, 0.5);
  _highlightText.mask = _maskLayer;

  return self;
}

- (CGSize)intrinsicContentSize {
  return NSMakeSize(_lyricAreaWidth, kTouchBarHeight);
}

- (void)setAreaWidth:(CGFloat)width {
  if (width <= 0 || fabs(_lyricAreaWidth - width) < 0.5) return;
  _lyricAreaWidth = width;
  _lastLayoutWidth = width;
  _lastLyricWidth = width;
  [self invalidateIntrinsicContentSize];
  [CATransaction begin];
  [CATransaction setDisableActions:YES];
  self.frame = NSMakeRect(0, 0, width, kTouchBarHeight);
  _mainClip.frame = CGRectMake(0, 0, width, kTouchBarHeight);
  [CATransaction commit];
  if (_lastText && _lastWords) {
    [self updateLyricWithText:_lastText
                        words:_lastWords
                  lineStartMs:_lineStartMs
                    lineEndMs:_lineEndMs
               hasWordTiming:_lastHasTiming
                  lyricWidth:width
                     offset:_lastOffsetMs
              translationText:_lastTranslation
             translationWords:_lastTransWords];
  }
}

- (NSColor*)playedColor {
  return _playedColor ?: [NSColor yellowColor];
}

- (void)updateLyricWithText:(NSString*)text
                      words:(NSArray<NSDictionary*>*)words
                  lineStartMs:(double)lineStart
                    lineEndMs:(double)lineEnd
               hasWordTiming:(BOOL)hasTiming
                  lyricWidth:(CGFloat)width
                     offset:(double)offsetMs
            translationText:(NSString*)translationText
           translationWords:(NSArray<NSDictionary*>*)translationWords {
  _hasWordTiming = hasTiming;
  _lineStartMs = lineStart;
  _lineEndMs = lineEnd;
  _lastOffsetMs = offsetMs;

  NSString* translation = translationText ?: @"";
  _lastTranslation = translation;
  _lastTransWords = translationWords ?: @[];
  BOOL hasTranslation = translation.length > 0;
  // 有翻译时左右并排显示：左侧主歌词用略小字号，右侧为翻译
  _mainFont = hasTranslation ? _smallFont : _font;

  if (width > 0 && width != _lyricAreaWidth) {
    _lyricAreaWidth = width;
    _lastLayoutWidth = width;
  }

  CGFloat areaWidth = _lyricAreaWidth;
  CGFloat mainRegionWidth = hasTranslation ? (areaWidth - kSideGap) / 2.0 : areaWidth;
  CGFloat transRegionWidth = hasTranslation ? areaWidth - kSideGap - mainRegionWidth : 0;

  // 测量文字宽度
  CGFloat totalTextWidth = [text sizeWithAttributes:@{NSFontAttributeName: _mainFont}].width;
  _lastTotalTextWidth = totalTextWidth;

  // 逐字宽度
  NSMutableArray<NSNumber*>* spanWidths = [NSMutableArray array];
  for (NSDictionary* w in words) {
    NSString* word = w[@"word"] ?: @"";
    CGFloat ww = [word sizeWithAttributes:@{NSFontAttributeName: _mainFont}].width;
    [spanWidths addObject:@(ww)];
  }

  double lineDurationMs = lineEnd - lineStart;

  // 清除旧动画
  [CATransaction begin];
  [CATransaction setDisableActions:YES];
  [_baseText removeAllAnimations];
  [_highlightText removeAllAnimations];
  [_transText removeAllAnimations];
  [_transHighlightText removeAllAnimations];
  [_transMaskLayer removeAllAnimations];
  [_maskLayer removeAllAnimations];
  _baseText.speed = 1; _baseText.timeOffset = 0; _baseText.beginTime = 0;
  _highlightText.speed = 1; _highlightText.timeOffset = 0; _highlightText.beginTime = 0;
  _transText.speed = 1; _transText.timeOffset = 0; _transText.beginTime = 0;
  _transHighlightText.speed = 1; _transHighlightText.timeOffset = 0; _transHighlightText.beginTime = 0;
  _transMaskLayer.speed = 1; _transMaskLayer.timeOffset = 0; _transMaskLayer.beginTime = 0;
  _maskLayer.speed = 1; _maskLayer.timeOffset = 0; _maskLayer.beginTime = 0;

  // 更新左右区域划分
  if (hasTranslation) {
    _mainClip.hidden = NO;
    _mainClip.frame = CGRectMake(0, 0, mainRegionWidth, kTouchBarHeight);
    _transClip.hidden = NO;
    _transClip.frame = CGRectMake(mainRegionWidth + kSideGap, 0, transRegionWidth, kTouchBarHeight);
    _dividerLayer.hidden = NO;
    _dividerLayer.frame = CGRectMake(mainRegionWidth + kSideGap / 2.0 - 0.5, 5, 1, kTouchBarHeight - 10);
  } else {
    _mainClip.hidden = NO;
    _mainClip.frame = CGRectMake(0, 0, areaWidth, kTouchBarHeight);
    _transClip.hidden = YES;
    _dividerLayer.hidden = YES;
  }

  CGFloat textHeight = _mainFont.ascender - _mainFont.descender;
  CGFloat yPos = (kTouchBarHeight - textHeight) / 2.0;

  // 短歌词在左侧区域内居中、长歌词左对齐（超出则滚动）
  CGFloat textX = (totalTextWidth <= mainRegionWidth) ? (mainRegionWidth - totalTextWidth) / 2.0 : 0;

  NSColor* unplayed = DefaultButtonColor();
  NSDictionary* baseAttrs = @{NSFontAttributeName: _mainFont, NSForegroundColorAttributeName: unplayed};
  NSColor* played = [self playedColor];
  if (!hasTiming || !_wBYw) played = unplayed;
  NSDictionary* playedAttrs = @{NSFontAttributeName: _mainFont, NSForegroundColorAttributeName: played};

  _baseText.string = [[NSAttributedString alloc] initWithString:text attributes:baseAttrs];
  _baseText.frame = CGRectMake(textX, yPos, totalTextWidth, textHeight);
  _highlightText.frame = _baseText.frame;

  if (_wBYw && hasTiming && words.count > 0) {
    _highlightText.string = [[NSAttributedString alloc] initWithString:text attributes:playedAttrs];
    _highlightText.frame = _baseText.frame;
    _highlightText.opacity = 1;

    // 重建 mask
    _highlightText.mask = nil;
    _maskLayer = [CALayer layer];
    _maskLayer.backgroundColor = NSColor.blackColor.CGColor;
    _maskLayer.anchorPoint = CGPointMake(0, 0.5);
    _maskLayer.frame = CGRectMake(0, 0, 0, kTouchBarHeight);
    _maskLayer.position = CGPointMake(0, kTouchBarHeight / 2);
    _highlightText.mask = _maskLayer;
  } else {
    _highlightText.string = nil;
    _highlightText.opacity = 0;
    _highlightText.mask = nil;
  }

  [CATransaction commit];

  // ====== 翻译（右侧区域，与主歌词同字号，带进度扫光） ======
  CGFloat transTotalWidth = 0;
  (void)translationWords; // 翻译进度直接复用主歌词逐字时间轴，这里无需单独计算翻译逐字宽度
  if (hasTranslation) {
    transTotalWidth = [translation sizeWithAttributes:@{NSFontAttributeName: _transFont}].width;
    CGFloat transHeight = _transFont.ascender - _transFont.descender;
    CGFloat transX = (transTotalWidth <= transRegionWidth) ? (transRegionWidth - transTotalWidth) / 2.0 : 0;
    CGFloat transY = (kTouchBarHeight - transHeight) / 2.0;

    NSColor* transUnplayed = DefaultButtonColor();
    NSDictionary* transBaseAttrs = @{NSFontAttributeName: _transFont, NSForegroundColorAttributeName: transUnplayed};
    NSColor* transPlayed = [self playedColor];
    if (!_wBYw) transPlayed = transUnplayed;
    NSDictionary* transPlayedAttrs = @{NSFontAttributeName: _transFont, NSForegroundColorAttributeName: transPlayed};

    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    _transText.hidden = NO;
    _transText.string = [[NSAttributedString alloc] initWithString:translation attributes:transBaseAttrs];
    _transText.frame = CGRectMake(transX, transY, transTotalWidth, transHeight);
    _transText.opacity = 1;

    _transHighlightText.hidden = NO;
    _transHighlightText.string = [[NSAttributedString alloc] initWithString:translation attributes:transPlayedAttrs];
    _transHighlightText.frame = _transText.frame;
    _transHighlightText.opacity = 1;
    _transMaskLayer.bounds = CGRectMake(0, 0, 0, kTouchBarHeight);
    _transHighlightText.mask = _transMaskLayer;
    [CATransaction commit];
  } else {
    transTotalWidth = 0;
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    _transText.hidden = YES;
    _transText.string = nil;
    _transHighlightText.hidden = YES;
    _transHighlightText.string = nil;
    _transHighlightText.mask = nil;
    [CATransaction commit];
  }

  // 逐字高亮：根据当前 offset 计算 mask 宽度
    // 逐字高亮：使用 Core Animation 驱动 mask 宽度
  if (hasTiming && _wBYw && words.count > 0 && lineDurationMs > 0) {
    NSMutableArray<NSNumber*>* cumWidths = [NSMutableArray array];
    NSMutableArray<NSNumber*>* wordTimes = [NSMutableArray array];
    __block CGFloat acc = 0;
    for (NSUInteger i = 0; i < words.count; i++) {
      double start = [words[i][@"start"] doubleValue];
      double t = MAX(MIN((start - lineStart) / lineDurationMs, 1), 0);
      if (wordTimes.count > 0 && t < [wordTimes.lastObject doubleValue]) {
        t = [wordTimes.lastObject doubleValue];
      }
      [wordTimes addObject:@(t)];
      [cumWidths addObject:@(acc)];
      acc += [spanWidths[i] doubleValue];
    }
    [wordTimes addObject:@1.0];
    [cumWidths addObject:@(totalTextWidth)];

    // 创建关键帧动画
    CAKeyframeAnimation *widthAnim = [CAKeyframeAnimation animationWithKeyPath:@"bounds.size.width"];
    widthAnim.values = cumWidths;
    widthAnim.keyTimes = wordTimes;
    widthAnim.duration = lineDurationMs / 1000.0; // 转换为秒
    widthAnim.calculationMode = kCAAnimationLinear;
    widthAnim.removedOnCompletion = NO;
    widthAnim.fillMode = kCAFillModeForwards;

    // 使用 beginTime 做 seek（与 scroll 动画及 tray 实现一致），避免 timeOffset
    // 在暂停/恢复后导致 fillMode 不可靠、动画回弹到0重新播放的问题
    double clampedOffsetMs = MAX(0, MIN(offsetMs, lineDurationMs));
    CFTimeInterval now = [self.layer convertTime:CACurrentMediaTime() fromLayer:nil];
    widthAnim.beginTime = now * _playbackRate - (clampedOffsetMs / 1000.0);

    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    // 初始化为0宽度，让动画从 beginTime 计算的位置开始驱动
    _maskLayer.bounds = CGRectMake(0, 0, 0, kTouchBarHeight);

    [_maskLayer removeAnimationForKey:@"maskWidthAnim"];
    [_maskLayer addAnimation:widthAnim forKey:@"maskWidthAnim"];
    [CATransaction commit];

    _maskLayer.speed = _playbackRate;

  } else if (lineDurationMs <= 0 || !_wBYw) {
    if (_wBYw) {
      [CATransaction begin];
      [CATransaction setDisableActions:YES];
      _maskLayer.bounds = CGRectMake(0, 0, totalTextWidth, kTouchBarHeight);
      [CATransaction commit];
      [_maskLayer removeAnimationForKey:@"maskWidthAnim"];
    }
  } else {
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    _maskLayer.bounds = CGRectMake(0, 0, totalTextWidth, kTouchBarHeight);
    [CATransaction commit];
    [_maskLayer removeAnimationForKey:@"maskWidthAnim"];
  }

    // ====== 滚动动画 ======
  if (totalTextWidth > mainRegionWidth) {
    CGFloat scrollWidth = totalTextWidth - mainRegionWidth;
    CGFloat startX = totalTextWidth / 2; // 从中心点开始滚动

    NSMutableArray<NSNumber*>* sKeyTimes = [NSMutableArray array];
    NSMutableArray<NSNumber*>* sValues = [NSMutableArray array];

    if (hasTiming) {
      // 逐字滚动：根据每个词的结束时间计算滚动节点
      [sKeyTimes addObject:@0];
      [sValues addObject:@(startX)];

      __block CGFloat curWidth = 0;
      for (NSUInteger i = 0; i < words.count; i++) {
        curWidth += [spanWidths[i] doubleValue];
        if (curWidth <= mainRegionWidth / 2) continue; // 前 1/2 不滚动

        CGFloat sWidth = MIN(curWidth - mainRegionWidth / 2, scrollWidth);
        double end = [words[i][@"end"] doubleValue];
        double offset = MAX(MIN((end - lineStart) / lineDurationMs, 1), 0);
        if (sKeyTimes.count > 0 && offset < [sKeyTimes.lastObject doubleValue]) {
          offset = [sKeyTimes.lastObject doubleValue];
        }
        [sKeyTimes addObject:@(offset)];
        [sValues addObject:@(startX - sWidth)];

        if (curWidth - mainRegionWidth / 2 > scrollWidth) break; // 滚动完成
      }
      [sKeyTimes addObject:@1.0];
      [sValues addObject:@(startX - scrollWidth)]; // 滚动到终点
    } else {
      // 非逐字：前 1/2 静止，中间匀速滚动，末尾停住
      CGFloat p1 = (mainRegionWidth / 2) / totalTextWidth;
      CGFloat p2 = scrollWidth / totalTextWidth;
      sKeyTimes = [@[@0, @(p1), @(p1 + p2), @1] mutableCopy];
      sValues = [@[@(startX), @(startX), @(startX - scrollWidth), @(startX - scrollWidth)] mutableCopy];
    }

    // 创建滚动动画
    CAKeyframeAnimation *scrollAnim = [CAKeyframeAnimation animationWithKeyPath:@"position.x"];
    scrollAnim.keyTimes = sKeyTimes;
    scrollAnim.values = sValues;
    scrollAnim.calculationMode = kCAAnimationLinear;
    scrollAnim.duration = lineDurationMs / 1000.0; // 转换为秒
    scrollAnim.removedOnCompletion = NO;
    scrollAnim.fillMode = kCAFillModeForwards;

    // 同步动画进度与播放时间
    double clampedOffset = MAX(0, MIN(offsetMs, lineDurationMs));
    CFTimeInterval now = [self.layer convertTime:CACurrentMediaTime() fromLayer:nil];
    scrollAnim.beginTime = now * _playbackRate - (clampedOffset / 1000.0);
    _baseText.speed = _playbackRate;
    _highlightText.speed = _playbackRate;

    // 添加动画
    [_baseText addAnimation:scrollAnim forKey:@"scroll"];
    [_highlightText addAnimation:scrollAnim forKey:@"scroll"];
  }

  // ====== 翻译滚动（右侧区域超宽时与主歌词同步匀速滚动） ======
  if (hasTranslation && transTotalWidth > transRegionWidth && lineDurationMs > 0) {
    CGFloat transScrollWidth = transTotalWidth - transRegionWidth;
    CGFloat transStartX = transTotalWidth / 2;
    CGFloat tp1 = (transRegionWidth / 2) / transTotalWidth;
    CGFloat tp2 = transScrollWidth / transTotalWidth;
    CAKeyframeAnimation* transScrollAnim = [CAKeyframeAnimation animationWithKeyPath:@"position.x"];
    transScrollAnim.keyTimes = @[@0, @(tp1), @(tp1 + tp2), @1];
    transScrollAnim.values = @[@(transStartX), @(transStartX), @(transStartX - transScrollWidth), @(transStartX - transScrollWidth)];
    transScrollAnim.calculationMode = kCAAnimationLinear;
    transScrollAnim.duration = lineDurationMs / 1000.0;
    transScrollAnim.removedOnCompletion = NO;
    transScrollAnim.fillMode = kCAFillModeForwards;
    double clampedTransOffset = MAX(0, MIN(offsetMs, lineDurationMs));
    CFTimeInterval transNow = [self.layer convertTime:CACurrentMediaTime() fromLayer:nil];
    transScrollAnim.beginTime = transNow * _playbackRate - (clampedTransOffset / 1000.0);
    _transText.speed = _playbackRate;
    _transHighlightText.speed = _playbackRate;
    [_transText addAnimation:transScrollAnim forKey:@"transScroll"];
    [_transHighlightText addAnimation:transScrollAnim forKey:@"transScroll"];
  }

  // ====== 翻译进度扫光：与主歌词高亮严格同步（复用主歌词的逐字时间轴与进度比例） ======
  if (hasTranslation) {
    BOOL mainHighlightActive = _wBYw && hasTiming && words.count > 0;
    if (!mainHighlightActive) {
      // 主歌词没有逐字进度（或关闭了逐字高亮）时，翻译也不单独跑进度，保持静止
      [CATransaction begin];
      [CATransaction setDisableActions:YES];
      _transHighlightText.hidden = YES;
      _transHighlightText.mask = nil;
      [CATransaction commit];
    } else if (lineDurationMs <= 0) {
      [CATransaction begin];
      [CATransaction setDisableActions:YES];
      _transHighlightText.hidden = NO;
      _transHighlightText.mask = _transMaskLayer;
      _transMaskLayer.bounds = CGRectMake(0, 0, transTotalWidth, kTouchBarHeight);
      [CATransaction commit];
      [_transMaskLayer removeAnimationForKey:@"transMaskWidthAnim"];
    } else if (totalTextWidth > 0) {
      // 关键帧与主歌词动画完全相同：同一组词起点时间（wordTimes）对应相同的进度百分比，
      // 翻译遮罩宽度只是按 transTotalWidth / totalTextWidth 等比缩放，因此两边扫光时刻一致。
      NSMutableArray<NSNumber*>* transCumWidths = [NSMutableArray array];
      NSMutableArray<NSNumber*>* transWordTimes = [NSMutableArray array];
      __block CGFloat accWidth = 0;
      for (NSUInteger i = 0; i < words.count; i++) {
        double start = [words[i][@"start"] doubleValue];
        double t = MAX(MIN((start - lineStart) / lineDurationMs, 1), 0);
        if (transWordTimes.count > 0 && t < [transWordTimes.lastObject doubleValue]) {
          t = [transWordTimes.lastObject doubleValue];
        }
        [transWordTimes addObject:@(t)];
        [transCumWidths addObject:@((accWidth / totalTextWidth) * transTotalWidth)];
        if (i < spanWidths.count) accWidth += [spanWidths[i] doubleValue];
      }
      [transWordTimes addObject:@1.0];
      [transCumWidths addObject:@(transTotalWidth)];

      CAKeyframeAnimation* transWidthAnim = [CAKeyframeAnimation animationWithKeyPath:@"bounds.size.width"];
      transWidthAnim.keyTimes = transWordTimes;
      transWidthAnim.values = transCumWidths;
      transWidthAnim.calculationMode = kCAAnimationLinear;
      transWidthAnim.duration = lineDurationMs / 1000.0;
      transWidthAnim.removedOnCompletion = NO;
      transWidthAnim.fillMode = kCAFillModeForwards;

      double clampedOffsetMs = MAX(0, MIN(offsetMs, lineDurationMs));
      CFTimeInterval now = [self.layer convertTime:CACurrentMediaTime() fromLayer:nil];
      transWidthAnim.beginTime = now * _playbackRate - (clampedOffsetMs / 1000.0);

      [CATransaction begin];
      [CATransaction setDisableActions:YES];
      _transHighlightText.hidden = NO;
      _transHighlightText.mask = _transMaskLayer;
      _transMaskLayer.bounds = CGRectMake(0, 0, 0, kTouchBarHeight);
      [_transMaskLayer removeAnimationForKey:@"transMaskWidthAnim"];
      [_transMaskLayer addAnimation:transWidthAnim forKey:@"transMaskWidthAnim"];
      [CATransaction commit];
      _transMaskLayer.speed = _playbackRate;
    }
  }

  [CATransaction flush];

  // 保存数据供恢复
  _lastText = text;
  _lastWords = words;
  _lastHasTiming = hasTiming;
  _lastLyricWidth = width;

  // 暂停时立即冻结动画，避免后续调用（如 setPlaying:progress:）重新激活
  if (!_isPlaying) {
    [self setAnimationsPaused:YES];
  }
}

- (void)setAnimationsPaused:(BOOL)paused {
  if (paused) {
    if (!_lastText || _lastTotalTextWidth <= 0) return;

    CALayer* maskPres = [_maskLayer presentationLayer];
    CGFloat curMaskW = maskPres ? maskPres.bounds.size.width : _maskLayer.bounds.size.width;

    CALayer* basePres = [_baseText presentationLayer];
    CGFloat curScrollX = basePres ? basePres.position.x : _baseText.position.x;

    CALayer* transPres = [_transText presentationLayer];
    CGFloat curTransScrollX = transPres ? transPres.position.x : _transText.position.x;

    CALayer* transMaskPres = [_transMaskLayer presentationLayer];
    CGFloat curTransMaskW = transMaskPres ? transMaskPres.bounds.size.width : _transMaskLayer.bounds.size.width;

    double lineDurMs = _lineEndMs - _lineStartMs;
    double offsetMs = 0;
    if (_lastTotalTextWidth > 0 && lineDurMs > 0) {
      offsetMs = (curMaskW / _lastTotalTextWidth) * lineDurMs;
      offsetMs = MAX(0, MIN(offsetMs, lineDurMs));
    }
    _lastOffsetMs = offsetMs;

    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    [_baseText removeAllAnimations];
    [_highlightText removeAllAnimations];
    [_transText removeAllAnimations];
    [_transHighlightText removeAllAnimations];
    [_transMaskLayer removeAllAnimations];
    [_maskLayer removeAllAnimations];
    _baseText.speed = 1; _baseText.timeOffset = 0; _baseText.beginTime = 0;
    _highlightText.speed = 1; _highlightText.timeOffset = 0; _highlightText.beginTime = 0;
    _transText.speed = 1; _transText.timeOffset = 0; _transText.beginTime = 0;
    _transHighlightText.speed = 1; _transHighlightText.timeOffset = 0; _transHighlightText.beginTime = 0;
    _transMaskLayer.speed = 1; _transMaskLayer.timeOffset = 0; _transMaskLayer.beginTime = 0;
    _maskLayer.speed = 1; _maskLayer.timeOffset = 0; _maskLayer.beginTime = 0;

    _baseText.position = CGPointMake(curScrollX, _baseText.position.y);
    _highlightText.position = CGPointMake(curScrollX, _highlightText.position.y);
    _transText.position = CGPointMake(curTransScrollX, _transText.position.y);
    _transHighlightText.position = CGPointMake(curTransScrollX, _transHighlightText.position.y);

    if (_wBYw && _hasWordTiming) {
      _maskLayer.bounds = CGRectMake(0, 0, curMaskW, kTouchBarHeight);
    }
    if (_wBYw && _transHighlightText.mask != nil) {
      _transMaskLayer.bounds = CGRectMake(0, 0, curTransMaskW, kTouchBarHeight);
    }
    [CATransaction commit];
  } else {
    // 恢复
    if (_lastText && _lastWords) {
      [self updateLyricWithText:_lastText
                          words:_lastWords
                    lineStartMs:_lineStartMs
                      lineEndMs:_lineEndMs
                 hasWordTiming:_lastHasTiming
                    lyricWidth:_lastLyricWidth
                       offset:_lastOffsetMs
                translationText:_lastTranslation
               translationWords:_lastTransWords];
    }
  }
}

- (void)setPlaying:(BOOL)playing progress:(double)progress {
  if (_isPlaying == playing) return;
  _isPlaying = playing;
  if (playing && progress > 0 && _lastText) {
    double offsetMs = (progress * 1000 - _lineStartMs) + 50;
    offsetMs = MAX(0, offsetMs);
    [self updateLyricWithText:_lastText
                        words:_lastWords
                  lineStartMs:_lineStartMs
                    lineEndMs:_lineEndMs
               hasWordTiming:_lastHasTiming
                  lyricWidth:_lastLyricWidth
                     offset:offsetMs
              translationText:_lastTranslation
             translationWords:_lastTransWords];
  } else {
    [self setAnimationsPaused:!playing];
  }
}

- (void)setPlaybackRate:(double)rate {
  _playbackRate = rate;
  if (!_isPlaying) return;
  NSArray* layers = @[_baseText, _highlightText, _transText, _transHighlightText, _transMaskLayer, _maskLayer];
  CFTimeInterval refNow = [self.layer convertTime:CACurrentMediaTime() fromLayer:nil];
  for (CALayer* layer in layers) {
    CFTimeInterval currentLayerTime = (refNow - layer.beginTime) * layer.speed;
    layer.speed = rate;
    layer.beginTime = refNow - currentLayerTime / rate;
  }
}

- (void)setWordByWord:(BOOL)wBYw {
  _wBYw = wBYw;
}

- (void)setPlayedColor:(NSColor*)color {
  _playedColor = color;
}

- (void)setPlayedColorLight:(NSColor*)color {
  _playedColorLight = color;
}

- (void)viewDidChangeEffectiveAppearance {
  [self updateColor];
}

- (void)layout {
  [super layout];
  // NSTouchBar 调整宽度后，仅更新裁剪区与文字位置（不重置动画）
  CGFloat w = self.bounds.size.width;
  if (w > 0 && w != _lastLayoutWidth) {
    _lastLayoutWidth = w;
    _lyricAreaWidth = w;

    BOOL hasTranslation = _lastTranslation.length > 0;
    CGFloat mainRegionWidth = hasTranslation ? (w - kSideGap) / 2.0 : w;
    CGFloat transRegionWidth = hasTranslation ? w - kSideGap - mainRegionWidth : 0;

    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    if (hasTranslation) {
      _mainClip.frame = CGRectMake(0, 0, mainRegionWidth, kTouchBarHeight);
      _transClip.frame = CGRectMake(mainRegionWidth + kSideGap, 0, transRegionWidth, kTouchBarHeight);
      _dividerLayer.frame = CGRectMake(mainRegionWidth + kSideGap / 2.0 - 0.5, 5, 1, kTouchBarHeight - 10);
    } else {
      _mainClip.frame = CGRectMake(0, 0, w, kTouchBarHeight);
    }

    // 如果有歌词数据，重新计算居中位置
    if (_lastText && _lastTotalTextWidth > 0) {
      CGFloat textX = (_lastTotalTextWidth <= mainRegionWidth) ? (mainRegionWidth - _lastTotalTextWidth) / 2.0 : 0;
      CGFloat textHeight = _mainFont.ascender - _mainFont.descender;
      CGFloat yPos = (kTouchBarHeight - textHeight) / 2.0;
      CGRect textFrame = CGRectMake(textX, yPos, _lastTotalTextWidth, textHeight);
      _baseText.frame = textFrame;
      _highlightText.frame = textFrame;
      if (hasTranslation) {
        CGFloat transWidth = [_lastTranslation sizeWithAttributes:@{NSFontAttributeName: _transFont}].width;
        CGFloat transHeight = _transFont.ascender - _transFont.descender;
        CGFloat transX = (transWidth <= transRegionWidth) ? (transRegionWidth - transWidth) / 2.0 : 0;
        CGFloat transY = (kTouchBarHeight - transHeight) / 2.0;
        _transText.frame = CGRectMake(transX, transY, transWidth, transHeight);
        _transHighlightText.frame = _transText.frame;
      }
    }
    [CATransaction commit];
  }
}

- (void)updateColor {
  // 更新歌词文字颜色（基础白色 + 高亮色）
  if (_baseText.string && [_baseText.string isKindOfClass:[NSAttributedString class]]) {
    NSAttributedString* attrStr = (NSAttributedString*)_baseText.string;
    NSString* plainText = attrStr.string;
    NSColor* unplayed = DefaultButtonColor(); // 白色
    NSDictionary* baseAttrs = @{NSFontAttributeName: _mainFont, NSForegroundColorAttributeName: unplayed};
    _baseText.string = [[NSAttributedString alloc] initWithString:plainText attributes:baseAttrs];

    NSColor* played = [self playedColor];
    if (!_hasWordTiming || !_wBYw) played = unplayed;
    NSDictionary* playedAttrs = @{NSFontAttributeName: _mainFont, NSForegroundColorAttributeName: played};
    _highlightText.string = [[NSAttributedString alloc] initWithString:plainText attributes:playedAttrs];
  }
  if (_transText.string && !_transText.hidden &&
      [_transText.string isKindOfClass:[NSAttributedString class]]) {
    NSString* transPlain = ((NSAttributedString*)_transText.string).string;
    NSColor* unplayed = DefaultButtonColor();
    NSDictionary* transBaseAttrs = @{NSFontAttributeName: _transFont, NSForegroundColorAttributeName: unplayed};
    _transText.string = [[NSAttributedString alloc] initWithString:transPlain attributes:transBaseAttrs];

    if (_transHighlightText.string && [_transHighlightText.string isKindOfClass:[NSAttributedString class]]) {
      NSColor* played = [self playedColor];
      if (!_wBYw) played = unplayed;
      NSDictionary* transPlayedAttrs = @{NSFontAttributeName: _transFont, NSForegroundColorAttributeName: played};
      _transHighlightText.string = [[NSAttributedString alloc] initWithString:transPlain attributes:transPlayedAttrs];
    }
  }
}

@end

// ================ TouchbarManager ================
static NSString* const kPrevItemIdentifier = @"com.vutron.touchbar.prev";
static NSString* const kPlayItemIdentifier = @"com.vutron.touchbar.play";
static NSString* const kNextItemIdentifier = @"com.vutron.touchbar.next";
static NSString* const kLikeItemIdentifier = @"com.vutron.touchbar.like";
static NSString* const kLyricItemIdentifier = @"com.vutron.touchbar.lyric";

@implementation TouchbarManager {
  NSMutableDictionary<NSString*, NSTouchBarItem*>* _itemsByIdentifier;
  BOOL _persistent;
  BOOL _showControls;
  NSTimer* _persistTimer;
  __weak NSWindow* _lastWindow;
  id _becomeActiveObserver;
  id _resignActiveObserver;
  id _wakeObserver;
}

- (instancetype)init {
  self = [super init];
  if (!self) return nil;
  _isFMMode = NO;
  _persistent = NO;
  _showControls = YES;
  _itemsByIdentifier = [NSMutableDictionary dictionary];
  [self setupTouchBar];
  return self;
}

- (void)dealloc {
  if (_persistTimer) {
    [_persistTimer invalidate];
    _persistTimer = nil;
  }
  if (_persistent) {
    DismissSystemModalBar(_touchBar);
  }
  if (_becomeActiveObserver) {
    [[NSNotificationCenter defaultCenter] removeObserver:_becomeActiveObserver];
  }
  if (_resignActiveObserver) {
    [[NSNotificationCenter defaultCenter] removeObserver:_resignActiveObserver];
  }
  if (_wakeObserver) {
    [[[NSWorkspace sharedWorkspace] notificationCenter] removeObserver:_wakeObserver];
  }
}

// ================ 跨应用常驻控制 ================

- (BOOL)isPersistent {
  return _persistent;
}

- (void)setPersistent:(BOOL)persistent {
  if (![NSThread isMainThread]) {
    __weak __typeof(self) weakSelf = self;
    dispatch_async(dispatch_get_main_queue(), ^{
      [weakSelf setPersistent:persistent];
    });
    return;
  }
  if (_persistent == persistent) return;
  _persistent = persistent;

  if (persistent) {
    [self startPersistent];
  } else {
    [self stopPersistent];
  }
}

- (void)startPersistent {
  if (!SystemModalPresentSelector()) {
    NSLog(@"[TouchBar] 当前系统不支持系统模态 Touch Bar 接口，无法开启跨应用常驻");
    _persistent = NO;
    return;
  }

  __weak __typeof(self) weakSelf = self;
  if (!_becomeActiveObserver) {
    NSOperationQueue* mainQueue = [NSOperationQueue mainQueue];
    // 应用前后台切换时重新呈现，避免系统把系统模态栏收回
    _becomeActiveObserver = [[NSNotificationCenter defaultCenter]
        addObserverForName:NSApplicationDidBecomeActiveNotification
                    object:nil
                     queue:mainQueue
                usingBlock:^(NSNotification* note) {
                  (void)note;
                  __strong __typeof(weakSelf) strongSelf = weakSelf;
                  if (strongSelf && strongSelf->_persistent) {
                    PresentSystemModalBar(strongSelf->_touchBar);
                  }
                }];
    _resignActiveObserver = [[NSNotificationCenter defaultCenter]
        addObserverForName:NSApplicationDidResignActiveNotification
                    object:nil
                     queue:mainQueue
                usingBlock:^(NSNotification* note) {
                  (void)note;
                  __strong __typeof(weakSelf) strongSelf = weakSelf;
                  if (strongSelf && strongSelf->_persistent) {
                    PresentSystemModalBar(strongSelf->_touchBar);
                  }
                }];
    // 睡眠唤醒后系统可能收回系统模态栏
    _wakeObserver = [[[NSWorkspace sharedWorkspace] notificationCenter]
        addObserverForName:NSWorkspaceDidWakeNotification
                    object:nil
                     queue:mainQueue
                usingBlock:^(NSNotification* note) {
                  (void)note;
                  __strong __typeof(weakSelf) strongSelf = weakSelf;
                  if (strongSelf && strongSelf->_persistent) {
                    PresentSystemModalBar(strongSelf->_touchBar);
                  }
                }];
  }

  PresentSystemModalBar(_touchBar);

  // 冷启动 install 后窗口/Control Strip 可能尚未就绪，延迟 500ms 再呈现一次
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.5 * NSEC_PER_SEC)),
                 dispatch_get_main_queue(), ^{
                   __strong __typeof(weakSelf) strongSelf = weakSelf;
                   if (strongSelf && strongSelf->_persistent) {
                     PresentSystemModalBar(strongSelf->_touchBar);
                   }
                 });

  if (!_persistTimer) {
    // 锁屏解锁、Touch Bar 进程重启或被其他应用抢占后，系统会收回系统模态栏。
    // 只在完全不可见时重新呈现；正常显示期间不重复调用，避免打断歌词动画。
    _persistTimer = [NSTimer scheduledTimerWithTimeInterval:1.5
                                                    repeats:YES
                                                      block:^(NSTimer* timer) {
                                                        (void)timer;
                                                        __strong __typeof(weakSelf) strongSelf = weakSelf;
                                                        if (!strongSelf || !strongSelf->_persistent) return;
                                                        if (!strongSelf->_touchBar.isVisible) {
                                                          PresentSystemModalBar(strongSelf->_touchBar);
                                                        }
                                                      }];
  }
}

- (void)stopPersistent {
  if (_persistTimer) {
    [_persistTimer invalidate];
    _persistTimer = nil;
  }
  DismissSystemModalBar(_touchBar);
  // 重建 NSTouchBar 实例，避免系统模态栏与窗口级 Touch Bar 状态冲突
  // 以及 AppKit 对同一指针赋值时的 no-op 优化
  [self rebuildTouchBarAndAttach];
}

- (void)setShowControls:(BOOL)showControls {
  if (![NSThread isMainThread]) {
    __weak __typeof(self) weakSelf = self;
    dispatch_async(dispatch_get_main_queue(), ^{
      [weakSelf setShowControls:showControls];
    });
    return;
  }
  if (_showControls == showControls) return;
  _showControls = showControls;
  [self rebuildTouchBarAndAttach];
}

- (void)rebuildTouchBar {
  CGFloat targetWidth = _showControls ? kLyricWithControlsWidth : kLyricDefaultWidth;
  [_lyricView setAreaWidth:targetWidth];

  [_itemsByIdentifier removeAllObjects];

  // 每次重建轻量 NSCustomTouchBarItem 包装（复用原有按钮与歌词视图），避免跨 NSTouchBar 实例冲突
  NSCustomTouchBarItem* prevItem = [[NSCustomTouchBarItem alloc] initWithIdentifier:kPrevItemIdentifier];
  prevItem.view = _prevButton;
  prevItem.visibilityPriority = NSTouchBarItemPriorityHigh;
  _itemsByIdentifier[kPrevItemIdentifier] = prevItem;

  NSCustomTouchBarItem* playItem = [[NSCustomTouchBarItem alloc] initWithIdentifier:kPlayItemIdentifier];
  playItem.view = _playButton;
  playItem.visibilityPriority = NSTouchBarItemPriorityHigh;
  _itemsByIdentifier[kPlayItemIdentifier] = playItem;

  NSCustomTouchBarItem* nextItem = [[NSCustomTouchBarItem alloc] initWithIdentifier:kNextItemIdentifier];
  nextItem.view = _nextButton;
  nextItem.visibilityPriority = NSTouchBarItemPriorityHigh;
  _itemsByIdentifier[kNextItemIdentifier] = nextItem;

  NSCustomTouchBarItem* likeItem = [[NSCustomTouchBarItem alloc] initWithIdentifier:kLikeItemIdentifier];
  likeItem.view = _likeButton;
  likeItem.visibilityPriority = NSTouchBarItemPriorityHigh;
  _itemsByIdentifier[kLikeItemIdentifier] = likeItem;

  NSCustomTouchBarItem* lyricItem =
      [[NSCustomTouchBarItem alloc] initWithIdentifier:kLyricItemIdentifier];
  lyricItem.view = _lyricView;
  lyricItem.visibilityPriority = NSTouchBarItemPriorityHigh;
  _itemsByIdentifier[kLyricItemIdentifier] = lyricItem;

  NSTouchBar* newBar = [[NSTouchBar alloc] init];
  newBar.delegate = self;
  if (_showControls) {
    newBar.defaultItemIdentifiers = @[
      kPrevItemIdentifier,
      kPlayItemIdentifier,
      kNextItemIdentifier,
      kLikeItemIdentifier,
      NSTouchBarItemIdentifierFlexibleSpace,
      kLyricItemIdentifier,
      NSTouchBarItemIdentifierFlexibleSpace
    ];
  } else {
    newBar.defaultItemIdentifiers = @[ kLyricItemIdentifier ];
  }
  _touchBar = newBar;
}

- (void)rebuildTouchBarAndAttach {
  NSTouchBar* oldBar = _touchBar;
  if (_persistent && oldBar) {
    DismissSystemModalBar(oldBar);
  }
  [self rebuildTouchBar];
  if (_persistent) {
    PresentSystemModalBar(_touchBar);
  } else if (_lastWindow) {
    _lastWindow.touchBar = nil;
    _lastWindow.touchBar = _touchBar;
  }
}

- (void)setupTouchBar {
  _lyricView = [[TouchbarLyricView alloc] initWithWidth:(_showControls ? kLyricWithControlsWidth : kLyricDefaultWidth)];
  _prevButton = [self createNativeButtonWithType:ButtonTypePrev index:0];
  _playButton = [self createNativeButtonWithType:ButtonTypePlay index:1];
  _nextButton = [self createNativeButtonWithType:ButtonTypeNext index:2];
  _likeButton = [self createNativeButtonWithType:ButtonTypeLike index:3];

  [self rebuildTouchBar];
}

// === 补全这个方法：创建系统原生按钮 ===
- (NSButton*)createNativeButtonWithType:(ButtonType)type index:(NSInteger)index {
  NSButton *button = [NSButton buttonWithTitle:@"" target:self 
                                         action:@selector(touchbarButtonClicked:)];
  button.bezelStyle = NSBezelStyleRounded; // TouchBar 标准按钮样式
  button.tag = index;
  button.imagePosition = NSImageOnly;
  button.contentTintColor = [NSColor whiteColor];
  button.translatesAutoresizingMaskIntoConstraints = NO;
  [button.widthAnchor constraintEqualToConstant:kButtonWidth].active = YES;
  
  // 使用 macOS 系统自带的矢量图标 (SF Symbols)
  NSString *iconName = @"";
  switch (type) {
    case ButtonTypePrev:        iconName = @"backward.fill";        break;
    case ButtonTypePlay:        iconName = @"play.fill";            break;
    case ButtonTypeNext:        iconName = @"forward.fill";         break;
    case ButtonTypeLike:        iconName = @"heart";                break;
    case ButtonTypeThumbsDown:  iconName = @"hand.thumbsdown.fill"; break;
  }
  
  if (@available(macOS 11.0, *)) {
    NSImage *image = [NSImage imageWithSystemSymbolName:iconName 
                                accessibilityDescription:nil];
    if (image) {
      NSImageSymbolConfiguration *config = 
          [NSImageSymbolConfiguration configurationWithScale:NSImageSymbolScaleMedium];
      NSImage *symImage = [image imageWithSymbolConfiguration:config];
      if (type == ButtonTypeThumbsDown) {
        symImage = FlipImageHorizontally(symImage);
      }
      button.image = symImage;
    }
  }
  return button;
}

// === 这个方法你已经有，确保它在这附近 ===
- (void)touchbarButtonClicked:(NSButton *)sender {
  if (self.onButtonClick) {
    self.onButtonClick(sender.tag); // 把 index 传给 napi 回调
  }
}

// ================ NSTouchBarDelegate ================
- (NSTouchBarItem*)touchBar:(NSTouchBar*)touchBar makeItemForIdentifier:(NSTouchBarItemIdentifier)identifier {
  // 系统内置标识符（固定空格等）返回 nil，让 NSTouchBar 使用默认实现
  if ([identifier isEqualToString:NSTouchBarItemIdentifierFixedSpaceSmall] ||
      [identifier isEqualToString:NSTouchBarItemIdentifierFixedSpaceLarge] ||
      [identifier isEqualToString:NSTouchBarItemIdentifierFlexibleSpace]) {
    return nil;
  }
  NSTouchBarItem* item = _itemsByIdentifier[identifier];
  return item;
}

- (void)installOnWindow {
  NSWindow* window = [NSApp keyWindow];
  if (!window) {
    for (NSWindow* w in [NSApp windows]) {
      if (w.isVisible) {
        window = w;
        break;
      }
    }
  }
  if (window) {
    _lastWindow = window;
    window.touchBar = _touchBar;
  }
}

- (void)installOnWindowWithView:(NSView*)view {
  NSWindow* window = [view window];
  if (window) {
    _lastWindow = window;
    window.touchBar = _touchBar;
  } else {
    [self installOnWindow];
  }
}

- (void)updateLyricWithText:(NSString*)text
                      words:(NSArray<NSDictionary*>*)words
                  lineStartMs:(double)lineStart
                    lineEndMs:(double)lineEnd
               hasWordTiming:(BOOL)hasTiming
                  lyricWidth:(CGFloat)width
                     offset:(double)offsetMs
            translationText:(NSString*)translationText
           translationWords:(NSArray<NSDictionary*>*)translationWords {
  [_lyricView updateLyricWithText:text words:words lineStartMs:lineStart
                        lineEndMs:lineEnd hasWordTiming:hasTiming
                       lyricWidth:width offset:offsetMs
                  translationText:translationText
                 translationWords:translationWords];
}

- (void)setPlaying:(BOOL)playing progress:(double)progress {
  [_lyricView setPlaying:playing progress:progress];
  
  // 更新播放按钮图标
  if (_playButton) {
    NSString *iconName = playing ? @"pause.fill" : @"play.fill";
    if (@available(macOS 11.0, *)) {
      NSImage *image = [NSImage imageWithSystemSymbolName:iconName accessibilityDescription:nil];
      NSImageSymbolConfiguration *config = [NSImageSymbolConfiguration configurationWithScale:NSImageSymbolScaleMedium];
      _playButton.image = [image imageWithSymbolConfiguration:config];
    }
  }
}

- (void)setPlaybackRate:(double)rate {
  [_lyricView setPlaybackRate:rate];
}

- (void)setLikeState:(BOOL)liked {
  if (_likeButton) {
    NSString *iconName = liked ? @"heart.fill" : @"heart"; // 实心 vs 空心
    if (@available(macOS 11.0, *)) {
      NSImage *image = [NSImage imageWithSystemSymbolName:iconName accessibilityDescription:nil];
      NSImageSymbolConfiguration *config = [NSImageSymbolConfiguration configurationWithScale:NSImageSymbolScaleMedium];
      _likeButton.image = [image imageWithSymbolConfiguration:config];
    }
  }
}

- (void)setFMMode:(BOOL)isFM {
  _isFMMode = isFM;
  if (_prevButton) {
    NSString *iconName = isFM ? @"hand.thumbsdown.fill" : @"backward.fill";
    if (@available(macOS 11.0, *)) {
      NSImage *image = [NSImage imageWithSystemSymbolName:iconName accessibilityDescription:nil];
      NSImageSymbolConfiguration *config = [NSImageSymbolConfiguration configurationWithScale:NSImageSymbolScaleMedium];
      NSImage *symImage = [image imageWithSymbolConfiguration:config];
      if (isFM && symImage) {
        symImage = FlipImageHorizontally(symImage);
      }
      _prevButton.image = symImage;
    }
  }
}

- (void)setWordByWord:(BOOL)wBYw {
  [_lyricView setWordByWord:wBYw];
}

- (void)setPlayedColor:(NSColor*)color {
  [_lyricView setPlayedColor:color];
}

- (void)setPlayedColorLight:(NSColor*)color {
  [_lyricView setPlayedColorLight:color];
}

@end
