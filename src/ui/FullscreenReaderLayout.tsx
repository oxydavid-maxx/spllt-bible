import { DEVOTION_VOICES, type DevotionVoice } from '../domain/devotionVoice';
import { cloneElement, isValidElement, useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Alert, BackHandler, Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { PanelModal } from './PanelModal';
import { SheetBackdrop } from './SheetBackdrop';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import { ChapterAudioAutoplayNotice, ChapterAudioAutoplayToggle, ChapterAudioControls, type ChapterAudioControlsHandle } from './ChapterAudioControls';
import { SettingSwitchRow } from './SettingSwitchRow';
import { devotionFab } from './devotion/devotionFabModel';
import { BookGlyph, Dots, GrownLeafGlyph, LeafGlyph, PenGlyph, PlayPauseGlyph } from './devotion/glyphs';
import { formatChapterTitleZhTw, formatReferenceZhTw } from '../domain/scriptureReference';
import { theme } from './Theme';
import { STARTED_MONTH } from './monthPalette';
import { sceneMonth, STARTED_NIGHT, useLook } from './look';
import { ShareSheet } from './ShareApp';
import { drawnText, roomFor, STARTED_SIZE } from './textSize';
import { LookPage, lookName } from './LookPage';
import { nightSky, sceneOf } from './watercolor/monthScene';
import { formatReadingDateHeader, formatReadingDateLabel } from './ReadingDateNavigator';
import { setReaderImmersed } from './readerImmersionState';
import type { ReaderOverlayControls } from './YouVersionReader';
import type { ReaderCanvasInsets, ReaderRevealReason } from './readerSettingsBridge';
import type { ReadAlongPosition } from './readAlongBridge';
import { initialReadAlong, readAlong, showReturnToNarration } from './readAlongFollow';
import { useReduceMotion } from './useReduceMotion';
import { READER_SPEEDS } from '../services/readerSpeedPreference';
import { taipeiDate } from '../domain/gamificationV1';

// Layout A (docs/design/reader-page.md §5, §5.1), in dp. Every tool floats over the scripture, so the
// reader never changes size between normal and collapsed; the canvas keeps room under the tools.
const ROW = 48; // the collapsed bar
// A date row and a row of chapters, every word one size and no frames (光佑 2026-12-26 「A」: 「字體還是不一樣大，而且還是不夠美觀」); what is tapped in them reaches past the row (hitSlop).
const DATE_ROW = 42, CHIPS_ROW = 45, HEADER = DATE_ROW + CHIPS_ROW;
const CHIP_GAP = STARTED_SIZE.app > 1 ? 14 : 20;
const TAB_BAR = 49; // bottom tabs above the system inset (expo-router's tab bar height)
const ACTION = 53; // ○ and ▶
const GAP = 12;
const CARD_ROOM = 64; // chapter-end card above ○ ▶

/** `notice`: a bar under the header (補 12/22): the chapter's own heading starts below it. */
/** Room the scripture keeps under the overlays, from insets taken with the system bars showing. */
export function readerCanvasInsets(insets: { top: number; bottom: number }, notice = 0): ReaderCanvasInsets {
  return {
    top: Math.round(insets.top + HEADER + GAP + notice),
    bottom: Math.round(TAB_BAR + insets.bottom + GAP + ACTION + GAP + CARD_ROOM),
  };
}

export function useReaderChrome() {
  const liveInsets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false);
  const [toolsVisible, setToolsVisible] = useState(true);
  const [atChapterEnd, setAtChapterEnd] = useState(false);
  // A selected verse opens the reader's own action sheet at the bottom of the scripture.
  const [verseSelected, setVerseSelected] = useState(false);
  const [verseClearSignal, setVerseClearSignal] = useState(0);
  // A settings / chapter / version sheet is open (reported by YouVersionReader).
  const [sheetOpen, setSheetOpen] = useState(false);
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const collapsed = focused && !toolsVisible;
  // Hiding the system bars while collapsed shrinks the live insets, and they grow back a few frames
  // after the tools reappear. ▶ and the scripture keep the largest insets seen with the tools showing
  // (the app is portrait-only): a smaller inset would move ▶, and a changed canvas inset changes the
  // reader page script, which makes the WebView reload the page back to the chapter top.
  const settled = useRef(liveInsets);
  if (!collapsed) {
    const kept = settled.current;
    if (liveInsets.top > kept.top || liveInsets.bottom > kept.bottom || liveInsets.left > kept.left || liveInsets.right > kept.right) {
      settled.current = { top: Math.max(kept.top, liveInsets.top), bottom: Math.max(kept.bottom, liveInsets.bottom), left: Math.max(kept.left, liveInsets.left), right: Math.max(kept.right, liveInsets.right) };
    }
  }
  // The reader's messages arrive through stable callbacks; they read the latest guards from here.
  const guards = useRef({ focused, screenReaderEnabled, popupOpen: false });
  guards.current = { focused, screenReaderEnabled, popupOpen: moreOpen || audioOpen || infoOpen };
  // The tabs and the system navigation step aside while collapsed and while a verse's action sheet or a
  // settings / chapter / version sheet is open: the tab bar floats over the scripture, so it would
  // otherwise cover the sheet's buttons (the font row sat half under it, 2026-09-28).
  const barsHidden = focused && (!toolsVisible || verseSelected || sheetOpen);
  useEffect(() => { setReaderImmersed(barsHidden); }, [barsHidden]);
  useEffect(() => {
    let active = true;
    let latestEvent: boolean | null = null;
    const applyScreenReaderState = (enabled: boolean) => {
      if (!active) return;
      setScreenReaderEnabled(enabled);
      if (enabled) setToolsVisible(true);
    };
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', enabled => {
      latestEvent = enabled;
      applyScreenReaderState(enabled);
    });
    void AccessibilityInfo.isScreenReaderEnabled().then(enabled => applyScreenReaderState(latestEvent ?? enabled)).catch(() => {});
    return () => { active = false; subscription.remove(); };
  }, []);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    setToolsVisible(true);
    setReaderImmersed(false);
    return () => {
      setFocused(false);
      setToolsVisible(true);
      setReaderImmersed(false);
      setMoreOpen(false);
      setAudioOpen(false);
      setInfoOpen(false);
    };
  }, []));

  const showTools = useCallback(() => { setToolsVisible(true); }, []);
  const hideTools = useCallback(() => {
    const { focused: isFocused, screenReaderEnabled: talkBack, popupOpen } = guards.current;
    if (!isFocused || talkBack || popupOpen) return;
    setToolsVisible(false);
  }, []);
  const revealTools = useCallback((_reason?: ReaderRevealReason) => showTools(), [showTools]);
  const handleCanvasScroll = useCallback(({ direction, deltaY }: { direction: 'up' | 'down'; deltaY: number }) => {
    if (Math.abs(deltaY) < 12) return;
    if (direction === 'down') hideTools();
    else showTools();
  }, [hideTools, showTools]);
  const handleCanvasEdge = useCallback(({ atEnd }: { atEnd: boolean }) => setAtChapterEnd(atEnd), []);
  // Read-along (2026-09-29): the page follows the narrated verse until a finger drag or a verse
  // selection lets go; only 回到朗讀處 follows again. See readAlongFollow.ts.
  const [readAlongState, dispatchReadAlong] = useReducer(readAlong, initialReadAlong);
  const reduceMotion = useReduceMotion();
  const handleNarration = useCallback((verse: number | null) => dispatchReadAlong({ type: 'narration', verse }), []);
  const handleFollowRelease = useCallback(() => dispatchReadAlong({ type: 'release' }), []);
  const handleFollowPosition = useCallback((position: ReadAlongPosition) => dispatchReadAlong({ type: 'position', position }), []);
  const returnToNarration = useCallback(() => dispatchReadAlong({ type: 'request' }), []);
  const handleReadAlongChapter = useCallback(() => dispatchReadAlong({ type: 'chapter' }), []);
  const handleVerseSelection = useCallback((selected: boolean) => {
    setVerseSelected(selected);
    if (selected) dispatchReadAlong({ type: 'select' });
  }, []);
  const handleSheetOpenChange = useCallback((open: boolean) => setSheetOpen(open), []);
  const clearVerseSelection = useCallback(() => { setVerseSelected(false); setVerseClearSignal(value => value + 1); }, []);
  // Back first closes a verse's action sheet, then brings collapsed tools back, and stays on the page
  // either way (YouVersion). With the tools visible and nothing selected, Back is untouched.
  useEffect(() => {
    if (!focused || (!collapsed && !verseSelected)) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (verseSelected) clearVerseSelection();
      else showTools();
      return true;
    });
    return () => subscription.remove();
  }, [focused, collapsed, verseSelected, clearVerseSelection, showTools]);
  const openMore = useCallback(() => { setMoreOpen(true); setAudioOpen(false); setInfoOpen(false); showTools(); }, [showTools]);
  const closeMore = useCallback(() => { setMoreOpen(false); showTools(); }, [showTools]);
  const openAudio = useCallback(() => { setAudioOpen(true); setMoreOpen(false); setInfoOpen(false); showTools(); }, [showTools]);
  const closeAudio = useCallback(() => { setAudioOpen(false); showTools(); }, [showTools]);
  const openInfo = useCallback(() => { setInfoOpen(true); setMoreOpen(false); setAudioOpen(false); showTools(); }, [showTools]);
  const closeInfo = useCallback(() => { setInfoOpen(false); showTools(); }, [showTools]);
  const returnToNarrationVisible = focused && showReturnToNarration(readAlongState, verseSelected || sheetOpen);
  return { focused, toolsVisible: focused && toolsVisible, collapsed, barsHidden, atChapterEnd, verseSelected, verseClearSignal, settledInsets: settled.current, screenReaderEnabled, moreOpen, audioOpen, infoOpen,
    readAlong: readAlongState, returnToNarrationVisible, reduceMotion,
    hideTools, showTools, revealTools, handleCanvasScroll, handleCanvasEdge, handleVerseSelection, handleSheetOpenChange, clearVerseSelection, openMore, closeMore, openAudio, closeAudio, openInfo, closeInfo,
    handleNarration, handleFollowRelease, handleFollowPosition, returnToNarration, handleReadAlongChapter };
}
/** The 靈修 tab and the green completion circles (維護者 2026-10-14). Absent when signed out. */
export interface ReaderDevotion {
  /** The 靈修 tab is showing instead of the chapter. */
  selected: boolean;
  onSelect: () => void;
  /** The tab's content, laid out clear of the header above and the corner buttons below. */
  renderView: (insets: { top: number; bottom: number }) => ReactNode;
  atEnd?: boolean;
  /** The day's post has been fetched and exists (asked for by `prepare` at the last chapter's end). */
  available: boolean;
  prepare: () => void;
  completed: boolean;
  /** Marking cannot be saved for this day (outside the 7-day window). */
  disabled: boolean;
  onToggle: () => void;
  speaking: boolean;
  onPlayPause: () => void;
  banner: string | null;
  voice?: DevotionVoice;
  onVoiceChange?: (voice: DevotionVoice) => void;
  followEnabled: boolean;
  onFollowChange: (enabled: boolean) => void;
}
export interface FullscreenReaderLayoutProps {
  reader: ReactNode;
  controls: ReaderOverlayControls;
  chrome: ReturnType<typeof useReaderChrome>;
  audioOwnerActive?: boolean;
  selectionSource?: 'ASSIGNED' | 'FREE';
  activeReferenceIndex?: number;
  chapterUsfm: string;
  versionId: number | null;
  references: string[];
  onSelectReference: (index: number) => void;
  selectedDate: string;
  previousDate?: string;
  nextDate?: string;
  onSelectDate: (date: string) => void;
  onOpenReadingPlan?: () => void;
  completed?: boolean;
  completionDisabled?: boolean;
  completionPending?: boolean;
  completionFailed?: boolean;
  completionLabel?: string;
  completionFeedback?: ReactNode;
  onComplete?: () => void;
  onUndo?: () => void;
  noPlanMessage?: string;
  /** A chapter to begin with on a day without a plan: it is not called 自由, and there is nothing to complete. */
  opening?: boolean;
  /** 主日: this in place of the scripture, with no chapter chosen. */
  restDay?: { title: string; body: string };
  statusMessage?: string;
  canOpenYouVersion?: boolean;
  onOpenYouVersion?: () => void;
  versionOptions?: Array<{ versionId: number; translationName: string; languageTag: string }>;
  onSelectVersion?: (versionId: number) => void | Promise<void>;
  metadata: { translationName: string; publisher: string; copyrightNotice: string; officialUrl: string; audioAttribution?: string } | null;
  accountEntry?: ReactNode;
  loginGate?: ReactNode;
  updateBanner?: ReactNode;
  /** Shown under the tools row while the tools are open: the App Store 換裝 banner (2026-12-06). */
  topNotice?: ReactNode;
  narrationSpeed?: number;
  onSelectNarrationSpeed?: (speed: number) => void;
  devotion?: ReaderDevotion;
  /** 答題 (光佑 2026-12-24): the day's church form, one chip after 靈修. Absent: the member has no 答題 yet. */
  quiz?: { status: 'none' | 'open' | 'answered'; score: number | null; looking?: boolean; onPress: () => void } | null;
  /** Which of the day's chapters are read: every one once the day is completed, each as it is listened to before that. */
  readReferences?: readonly boolean[];
}
export function FullscreenReaderLayout({ reader, controls, chrome, audioOwnerActive = chrome.focused, selectionSource = 'ASSIGNED', activeReferenceIndex = 0, restDay, opening = false, chapterUsfm, versionId, references, onSelectReference, selectedDate, previousDate, nextDate, onSelectDate, onOpenReadingPlan, completed = false, completionDisabled = false, completionPending = false, completionFailed = false, completionLabel, completionFeedback, onComplete, onUndo, noPlanMessage, statusMessage, canOpenYouVersion = false, onOpenYouVersion, versionOptions, onSelectVersion, metadata, accountEntry, loginGate, updateBanner, topNotice, narrationSpeed = 1, onSelectNarrationSpeed, devotion, quiz, readReferences }: FullscreenReaderLayoutProps) {
  const insets = chrome.settledInsets;
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [sharing, setSharing] = useState(false);
  const [versionPageOpen, setVersionPageOpen] = useState(false), [lookPageOpen, setLookPageOpen] = useState(false);
  const look = useLook(), scene = sceneMonth(look, STARTED_MONTH);
  const audioControlRef = useRef<ChapterAudioControlsHandle | null>(null);
  const curatedVersions = versionOptions !== undefined && onSelectVersion !== undefined;
  const { handleCanvasEdge, clearVerseSelection, handleReadAlongChapter } = chrome;
  const verseSelected = useRef(chrome.verseSelected);
  verseSelected.current = chrome.verseSelected;
  useEffect(() => { if (!chrome.moreOpen) { setVersionPageOpen(false); setLookPageOpen(false); } }, [chrome.moreOpen]);
  useEffect(() => {
    if (!chrome.focused) return;
    return () => NavigationBar.setHidden(false);
  }, [chrome.focused]);
  // A new chapter starts away from its end (the reader reports the end again once its text is laid
  // out), and a verse selected in the old chapter no longer applies, so its sheet closes.
  // A new chapter is read from its start, following the narration again. So is this one after its picture changed.
  useEffect(() => {
    handleCanvasEdge({ atEnd: false });
    handleReadAlongChapter();
    if (verseSelected.current) clearVerseSelection();
  }, [chapterUsfm, scene, handleCanvasEdge, clearVerseSelection, handleReadAlongChapter]);
  // The system's back and a tap outside: out of a page of the ⋯ sheet first, then out of the sheet.
  const backInMore = versionPageOpen ? () => setVersionPageOpen(false) : lookPageOpen ? () => setLookPageOpen(false) : chrome.closeMore;
  const closeVersionPage = () => { setVersionPageOpen(false); chrome.closeMore(); };
  const openOfficial = (open: () => void) => { chrome.closeMore(); open(); };
  const openYouVersion = () => {
    if (!canOpenYouVersion || !onOpenYouVersion) return;
    const launch = () => openOfficial(onOpenYouVersion);
    if (!audioControlRef.current) { launch(); return; }
    void audioControlRef.current.pause().then(launch).catch(() => Alert.alert('朗讀', '暫停朗讀失敗，請再試一次。'));
  };
  const chapterTitle = formatChapterTitleZhTw(chapterUsfm) || '選擇章節';
  const selectedDateHeader = formatReadingDateHeader(selectedDate, taipeiDate());
  const widestAdjacentDate = Math.max(formatReadingDateLabel(previousDate ?? '').length, formatReadingDateLabel(nextDate ?? '').length);
  const adjacentDateTextWidth = widestAdjacentDate * drawnText(17) * fontScale * 0.58;
  const nextDateControlWidth = Math.max(theme.control.tap, adjacentDateTextWidth + 18 + theme.spacing.xxs * 2);
  // The day in the middle is written whole; what is left is shared by the two sides.
  const headerColumnWidth = (windowWidth - insets.left - insets.right - theme.spacing.xxs * 4 - (selectedDateHeader.length * drawnText(12.5) + 12) * fontScale) / 2;
  const showAdjacentDateLabels = headerColumnWidth >= nextDateControlWidth;
  // More chapters than fit: the chosen one is brought into sight.
  const chipsScroll = useRef<ScrollView>(null), chipPlaces = useRef<number[]>([]);
  const showChip = (index: number) => { const x = chipPlaces.current[index]; if (x !== undefined) chipsScroll.current?.scrollTo?.({ x: Math.max(0, x - 28), animated: false }); };
  const completionAccessibilityLabel = completionFailed ? '同步失敗，重試同步' : completionPending ? '同步中' : completed ? '已完成，可撤銷完成確認' : completionDisabled ? completionLabel ?? '目前無法完成' : '完成讀經';
  const completionActionDisabled = completionDisabled || completionPending;
  const assignedIndex = selectionSource === 'ASSIGNED' && references.length > 0
    ? Math.max(0, Math.min(activeReferenceIndex, references.length - 1))
    : -1;
  useEffect(() => { showChip(assignedIndex); }, [assignedIndex]);
  const nextIndex = assignedIndex >= 0 && assignedIndex < references.length - 1 ? assignedIndex + 1 : -1;
  const onDevotion = Boolean(devotion?.selected);
  const leaf = devotion ? devotionFab({ onDevotion, devotionCompleted: devotion.completed, crowded: chrome.returnToNarrationVisible, atDevotionEnd: devotion.atEnd }) : null;
  const leafDisabled = Boolean(devotion?.disabled);
  const atEnd = !chrome.collapsed && chrome.atChapterEnd && !onDevotion;
  // 2026-10-17 (維護者): the last chapter's end points to the day's 靈修 every day, like 繼續讀 between chapters.
  // Not when it is done or not posted, nor while a narrated chapter with auto-follow will carry over by itself.
  const atLastChapterEnd = atEnd && assignedIndex >= 0 && nextIndex < 0;
  // Asked once per arrival there (2026-10-19 review): `prepare` is read on arrival, so a rebuilt binding (every
  // answer makes one) never asks again while the member stays at the end.
  const prepareDevotion = useRef(devotion?.prepare);
  prepareDevotion.current = devotion?.prepare;
  const devotionShown = Boolean(devotion);
  useEffect(() => { if (atLastChapterEnd) prepareDevotion.current?.(); }, [atLastChapterEnd, devotionShown]);
  const devotionNext = Boolean(atLastChapterEnd && devotion?.available && !devotion.completed && !(chrome.readAlong.narrating && devotion.followEnabled));
  // The last chapter read to its end: the same ○ grows into the day's completion call (one button, one record).
  // Not while 回到朗讀處 holds the bottom-left: on a 360 dp phone the grown ○ would run into it.
  const completionExpanded = atEnd && assignedIndex >= 0 && nextIndex < 0 && !completed && !completionActionDisabled && !completionFailed && !chrome.returnToNarrationVisible;
  const quizCalls = quiz?.status === 'open' && (completed || restDay !== undefined) && !quiz.looking;
  const nextReference = atEnd && nextIndex >= 0 ? references[nextIndex] : undefined;
  const currentChipLabel = assignedIndex >= 0 ? formatReferenceZhTw(references[assignedIndex]) : `${opening ? '' : '自由 '}${formatReferenceZhTw(chapterUsfm)}`;
  const actionBottom = TAB_BAR + insets.bottom + GAP;
  const aboveActions = actionBottom + ACTION + GAP;
  const collapsedGroupWidth = Math.floor(windowWidth * 0.4) - theme.spacing.lg;
  const openChapterPicker = () => { if (controls.ready) openOfficial(controls.openChapterPicker); };
  const continueReading = () => {
    if (nextIndex < 0) return;
    handleCanvasEdge({ atEnd: false });
    onSelectReference(nextIndex);
  };
  // ▶ on the 靈修 tab reads the 靈修; a chapter still playing stops first, so two voices never overlap.
  const playDevotion = () => {
    if (!devotion) return;
    if (!devotion.speaking) void audioControlRef.current?.pause().catch(() => undefined);
    devotion.onPlayPause();
  };
  const feedback = isValidElement<{ bottomOffset?: number }>(completionFeedback) ? cloneElement(completionFeedback, { bottomOffset: aboveActions }) : completionFeedback;
  return (
    <View style={styles.root}>
      {chrome.focused && <><StatusBar hidden={chrome.collapsed} style={STARTED_NIGHT ? 'light' : 'dark'} /><NavigationBar hidden={chrome.barsHidden} style={STARTED_NIGHT ? 'light' : 'dark'} /></>}
      {onDevotion && devotion ? <View style={styles.devotionLayer}>{devotion.renderView({ top: insets.top + HEADER, bottom: aboveActions + ACTION })}</View> : null}
      <View accessibilityLabel="經文" importantForAccessibility={onDevotion || restDay ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={onDevotion || Boolean(restDay)} style={[styles.surface, { paddingLeft: insets.left, paddingRight: insets.right }, !controls.ready && { paddingTop: insets.top + HEADER, paddingBottom: aboveActions }]}>{reader}</View>
      {restDay ? <View style={[styles.rest, !quiz && styles.restAlone]}><Text accessibilityRole="header" style={styles.restTitle}>{restDay.title}</Text><Text style={styles.restBody}>{restDay.body}</Text></View> : null}
      {chrome.collapsed ? <Pressable
        accessibilityRole="button"
        accessibilityLabel="展開閱讀工具"
        accessibilityHint={assignedIndex >= 0 ? `目前${chapterTitle}，今日第${assignedIndex + 1}段，共${references.length}段` : `目前自由閱讀${chapterTitle}`}
        onPress={chrome.showTools}
        style={[styles.collapsedBar, { paddingLeft: theme.spacing.lg + insets.left, paddingRight: theme.spacing.xs + insets.right }]}
      >
        <View style={[styles.collapsedGroup, { maxWidth: collapsedGroupWidth }]}>
          <View style={styles.collapsedChip}><Text numberOfLines={1} style={styles.collapsedChipText}>{currentChipLabel}</Text></View>
          {assignedIndex >= 0 ? <>
            <View style={styles.segments}>{references.map((reference, index) => <View key={`${index}:${reference}`} style={[styles.segment, index === assignedIndex && styles.segmentOn]} />)}</View>
            <Text numberOfLines={1} style={styles.collapsedPosition}>{`${assignedIndex + 1}/${references.length}`}</Text>
          </> : null}
        </View>
        <View style={styles.collapsedExpand}><MaterialCommunityIcons name="chevron-down" size={26} color={theme.colors.muted} /></View>
      </Pressable> : <SafeAreaView edges={['top', 'left', 'right']} accessibilityLabel="閱讀工具列" style={[styles.header, scene ? { backgroundColor: STARTED_NIGHT ? nightSky(scene) : sceneOf(scene).sky } : null]}>
        <View accessibilityLabel="閱讀日期工具列" style={styles.dateRow}>
          <View style={styles.headerSide}>
            <Pressable accessibilityRole="button" accessibilityLabel="上一個排定讀經日" hitSlop={4} accessibilityHint={previousDate ? `前往${formatReadingDateLabel(previousDate)}` : undefined} disabled={!previousDate} onPress={() => previousDate && onSelectDate(previousDate)} style={[styles.dateStep, !previousDate && styles.disabled]}>
              <MaterialCommunityIcons name="chevron-left" size={15} color={previousDate ? theme.colors.primary : theme.colors.muted} />
              {previousDate && showAdjacentDateLabels ? <Text numberOfLines={1} style={styles.sideDateText}>{formatReadingDateLabel(previousDate)}</Text> : null}
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="整份讀經計畫" accessibilityHint={`目前閱讀日期${selectedDateHeader}`} onPress={onOpenReadingPlan} disabled={!onOpenReadingPlan} style={styles.planDate}>
            <Text accessibilityRole="header" accessibilityLabel={`目前閱讀日期${selectedDateHeader}`} numberOfLines={1} ellipsizeMode="tail" style={styles.dateTitle}>{selectedDateHeader}</Text>
            <Text style={styles.dateCaret}>▾</Text>
          </Pressable>
          <View style={[styles.headerSide, styles.trailingSide]}>
            <Pressable accessibilityRole="button" accessibilityLabel="下一個排定讀經日" hitSlop={4} accessibilityHint={nextDate ? `前往${formatReadingDateLabel(nextDate)}` : undefined} disabled={!nextDate} onPress={() => nextDate && onSelectDate(nextDate)} style={[styles.dateStep, styles.nextDateStep, !nextDate && styles.disabled]}>
              {nextDate && showAdjacentDateLabels ? <Text numberOfLines={1} style={styles.sideDateText}>{formatReadingDateLabel(nextDate)}</Text> : null}
              <MaterialCommunityIcons name="chevron-right" size={15} color={nextDate ? theme.colors.primary : theme.colors.muted} />
            </Pressable>
          </View>
        </View>
        <View accessibilityLabel="今日讀經章節" style={[styles.chipsRow, restDay && !quiz && styles.chipsNone]}>
          <ScrollView ref={chipsScroll} horizontal showsHorizontalScrollIndicator={false} style={restDay ? styles.hidden : styles.chipsScroller} contentContainerStyle={styles.chipsContent}>
            {assignedIndex < 0 && !restDay ? <ReaderChip label={currentChipLabel} accessibilityLabel={`自由閱讀：${chapterTitle}`} accessibilityHint="選擇其他章節" selected onPress={openChapterPicker} /> : null}
            {references.map((reference, index) => {
              const selected = index === assignedIndex && !onDevotion;
              return <View key={`${index}:${reference}`} onLayout={(event) => { chipPlaces.current[index] = event.nativeEvent.layout.x; if (index === assignedIndex) showChip(index); }}><ReaderChip
                label={formatReferenceZhTw(reference)}
                accessibilityLabel={`${formatChapterTitleZhTw(reference)}，今日第${index + 1}段，共${references.length}段`}
                accessibilityHint={selected ? '選擇其他章節' : undefined}
                selected={selected}
                done={readReferences?.[index]}
                onPress={selected ? openChapterPicker : () => onSelectReference(index)}
              /></View>;
            })}
            {devotion ? <ReaderChip label="靈修" leaf accessibilityLabel="靈修，傳道的每日靈修" selected={onDevotion} done={devotion.completed} onPress={devotion.onSelect} /> : null}
            {noPlanMessage ? <Text accessibilityRole="text" numberOfLines={2} style={styles.noPlanText}>{noPlanMessage}</Text> : null}
          </ScrollView>
          {/* Outside the scroller: three chapters and 靈修 already fill the row, and 答題 must be in sight. */}
          {quiz ? <View style={restDay ? undefined : styles.quizChip}><ReaderChip
            label={quiz.looking ? '查分數中' : quiz.status === 'answered' && quiz.score !== null ? `${quiz.score}分` : '答題'}
            accessibilityLabel={quiz.status === 'answered' ? `答題，已經答了${quiz.score === null ? '' : `，${quiz.score}分`}` : quiz.looking ? '答題，正在查你的分數' : quiz.status === 'open' ? '答題，還沒答' : '答題，題目還沒放上來'}
            accessibilityHint={quiz.status === 'none' ? undefined : '打開教會的表單'}
            selected={false} done={quiz.status === 'answered'} tick={quiz.score === null} onPress={quiz.onPress} /></View> : null}
          <View style={styles.chipsGap} />
          <Pressable accessibilityRole="button" accessibilityLabel="更多閱讀工具" hitSlop={restDay && !quiz ? 12 : 6} onPress={chrome.openMore} android_ripple={{ color: theme.colors.primarySoft }} style={[styles.iconButton, restDay && !quiz && styles.moreSmall]}>
            <Dots />
          </Pressable>
        </View>
        {topNotice}
      </SafeAreaView>}
      {/* A selected verse's action sheet takes the bottom; these step aside but stay mounted (▶ owns the audio). */}
      <View pointerEvents="box-none" style={[styles.aboveActions, { left: theme.spacing.lg + insets.left, right: theme.spacing.lg + insets.right, bottom: aboveActions }, chrome.verseSelected && styles.stepAside]}>
        <ChapterAudioAutoplayNotice active={chrome.focused} />
        {devotion?.banner ? <Text accessibilityLiveRegion="polite" style={styles.devotionBanner}>{devotion.banner}</Text> : null}
        {statusMessage ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.statusBanner}>{statusMessage}</Text> : null}
        {nextReference ? <Pressable accessibilityRole="button" accessibilityLabel={`繼續讀 ${formatChapterTitleZhTw(nextReference)}`} onPress={continueReading} android_ripple={{ color: theme.colors.primarySoft }} style={styles.nextCard}>
          <Text numberOfLines={1} style={styles.nextCardText}>{`繼續讀 ${formatReferenceZhTw(nextReference)} ›`}</Text>
        </Pressable> : null}
        {devotionNext && devotion ? <Pressable accessibilityRole="button" accessibilityLabel="接著讀靈修" onPress={devotion.onSelect} android_ripple={{ color: theme.colors.primarySoft }} style={styles.nextCard}>
          <Text numberOfLines={1} style={styles.nextCardText}>接著讀靈修 ›</Text>
        </Pressable> : null}
      </View>
      <View accessibilityLabel="讀經動作" accessible={false} pointerEvents="box-none" style={[styles.actionRow, { right: theme.spacing.sm + insets.right, bottom: actionBottom }, chrome.verseSelected && styles.stepAside]}>
        {chrome.collapsed || !leaf || !devotion ? null : <Pressable
          accessibilityRole="button"
          accessibilityLabel={leaf.label}
          accessibilityState={{ disabled: leafDisabled, checked: leaf.done }}
          disabled={leafDisabled}
          onPress={devotion.onToggle}
          android_ripple={{ color: theme.colors.primarySoft }}
          style={[styles.leafAction, leaf.expanded && styles.leafExpanded, leaf.done && styles.leafDone, leafDisabled && styles.disabled]}
        >
          {leaf.done ? <GrownLeafGlyph /> : <LeafGlyph size={leaf.expanded ? 20 : 24} />}
          {leaf.expanded ? <Text style={styles.leafExpandedText}>{leaf.label}</Text> : null}
        </Pressable>}
        {chrome.collapsed || restDay || opening ? null : <Pressable
          accessibilityRole="button"
          accessibilityLabel={completionAccessibilityLabel}
          accessibilityHint={completed ? '長按查看說明；點按可撤銷所選日期的完成確認' : '長按查看完成狀態說明'}
          accessibilityState={{ disabled: completionActionDisabled, busy: completionPending, checked: completed }}
          disabled={completionActionDisabled}
          onPress={completionFailed ? onComplete : completed ? onUndo : onComplete}
          onLongPress={() => Alert.alert('讀經完成狀態', completed ? '已完成所選日期的讀經。點按可依確認流程撤銷。' : completionPending ? '完成記錄正在同步。同步成功前不會顯示加分。' : completionDisabled ? completionLabel ?? '目前無法完成此日期。' : '按一下，這天就讀完了。')}
          android_ripple={{ color: theme.colors.primarySoft }}
          style={[styles.completionAction, completionExpanded && styles.completionExpanded, completed && styles.completionActionComplete, completionActionDisabled && styles.disabled]}
        >
          {completionPending || completionFailed ? <MaterialCommunityIcons name={completionPending ? 'clock-outline' : 'sync-alert'} size={26} color={theme.colors.primary} /> : <BookGlyph completed={completed} size={26} />}
          {completionExpanded ? <Text style={styles.completionExpandedText}>完成今日讀經</Text> : null}
        </Pressable>}
        {chrome.collapsed || !quiz ? null : <Pressable
          accessibilityRole="button"
          accessibilityLabel={quiz.status === 'answered' ? `看答題${quiz.score === null ? '' : `，${quiz.score}分`}` : '去答題'}
          onPress={quiz.onPress}
          android_ripple={{ color: theme.colors.primarySoft }}
          style={[styles.quizAction, quizCalls && styles.quizExpanded, quiz.status === 'answered' && styles.quizDone]}
        >
          {quiz.status === 'answered' ? quiz.score === null ? <MaterialCommunityIcons name="check" size={26} color={theme.colors.white} /> : <Text numberOfLines={1} style={styles.quizScore}>{`${quiz.score}分`}</Text>
            : quiz.looking ? <MaterialCommunityIcons name="clock-outline" size={26} color={theme.colors.primary} /> : <PenGlyph size={26} />}
          {quizCalls ? <Text style={styles.completionExpandedText}>去答題</Text> : null}
        </Pressable>}
        <View accessible={false} style={restDay ? styles.hidden : styles.audioCell}>
          {/* Kept mounted on the 靈修 tab: it owns the chapter's player. */}
          <View style={onDevotion ? styles.hidden : styles.audioInner}>
            <ChapterAudioControls ref={audioControlRef} chapterUsfm={chapterUsfm} versionId={versionId} translationName={metadata?.translationName} bottomCell={false} readerAction active={audioOwnerActive} visible={chrome.focused} sharedOwner />
          </View>
          {onDevotion && devotion ? <Pressable accessibilityRole="button" accessibilityLabel={devotion.speaking ? '暫停朗讀' : '朗讀靈修'} onPress={playDevotion} style={styles.devotionPlay}><PlayPauseGlyph playing={devotion.speaking} /></Pressable> : null}
        </View>
      </View>
      {/* Read-along let go (a finger drag or a selected verse): the only way back, bottom-left, clear of ▶. */}
      {chrome.returnToNarrationVisible ? <View pointerEvents="box-none" style={[styles.returnRow, { left: theme.spacing.lg + insets.left, bottom: actionBottom }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="回到朗讀處"
          accessibilityHint="捲到正在朗讀的經文，並繼續跟著朗讀捲動"
          onPress={chrome.returnToNarration}
          android_ripple={{ color: theme.colors.primarySoft }}
          style={styles.returnToNarration}
        >
          {chrome.readAlong.position === 'above' || chrome.readAlong.position === 'below'
            ? <MaterialCommunityIcons name={chrome.readAlong.position === 'above' ? 'arrow-up' : 'arrow-down'} size={20} color={theme.colors.primary} />
            : null}
          <Text style={styles.returnToNarrationText}>回到朗讀處</Text>
        </Pressable>
      </View> : null}
      {feedback}
      {sharing ? <ShareSheet onClose={() => setSharing(false)} /> : null}
      <PanelModal transparent animationType="fade" visible={chrome.moreOpen} onRequestClose={backInMore}>
        {chrome.moreOpen && <SheetBackdrop label="關閉更多閱讀工具" onPress={backInMore} style={styles.scrim}><View style={styles.sheetHost}><SafeAreaView style={styles.sheet} edges={['top', 'bottom', 'left', 'right']} accessibilityViewIsModal>
          {versionPageOpen && curatedVersions ? <CuratedVersionChoices options={versionOptions} versionId={versionId} onSelect={onSelectVersion} onBack={() => setVersionPageOpen(false)} onClose={closeVersionPage} /> : lookPageOpen ? <LookPage onBack={() => setLookPageOpen(false)} onClose={chrome.closeMore} /> : <>
          <View style={styles.sheetHeader}><Text accessibilityRole="header" style={styles.heading}>更多閱讀工具</Text><Pressable accessibilityRole="button" accessibilityLabel="關閉" onPress={chrome.closeMore} style={styles.iconButton}><Text style={styles.close}>關閉</Text></Pressable></View>
          <ScrollView style={styles.menuScroller} contentContainerStyle={styles.menuContent}>
            <MenuButton label="選擇譯本" disabled={!curatedVersions && !controls.ready} onPress={() => curatedVersions ? setVersionPageOpen(true) : openOfficial(controls.openVersionPicker)} />
            <MenuButton label="調整字體" disabled={!controls.ready} onPress={() => openOfficial(controls.openSettings)} />
            <MenuButton label="字的大小" value={STARTED_SIZE.name} onPress={() => setLookPageOpen(true)} />
            <MenuButton label="外觀" value={lookName(look)} onPress={() => setLookPageOpen(true)} />
            <MenuButton label="選擇其他章節" disabled={!controls.ready} onPress={() => openOfficial(controls.openChapterPicker)} />
            <MenuButton label="分享給朋友" onPress={() => { chrome.closeMore(); setTimeout(() => setSharing(true), 350); /* an iPhone shows one sheet after the other has gone */ }} />
            <MenuButton label="在 YouVersion 開啟此章" disabled={!canOpenYouVersion || !onOpenYouVersion} onPress={openYouVersion} />
            <ChapterAudioAutoplayToggle active={chrome.focused} />
            {devotion ? <SettingSwitchRow
              label="接續靈修"
              description="經文念完，接著念靈修和詩歌"
              help={'打開後，按 ▶ 朗讀今天的經文，最後一章念完會接著念傳道的靈修，念完再播詩歌 (螢幕亮著才播)。\n\n自己讀、不聽朗讀的人不受影響，按「完成今日讀經」不會跳頁。預設是關的。'}
              enabled={devotion.followEnabled}
              hint={devotion.followEnabled ? '目前開啟，點一下關閉' : '目前關閉，點一下開啟'}
              onPress={() => devotion.onFollowChange(!devotion.followEnabled)}
            /> : null}
            {onSelectNarrationSpeed ? <>
              <Text accessibilityRole="header" style={styles.heading}>朗讀速度</Text>
              <View style={styles.speedRow}>
                {READER_SPEEDS.map((speed) => {
                  const selected = speed === narrationSpeed;
                  return <Pressable key={speed} accessibilityRole="button" accessibilityLabel={'朗讀速度 ' + speed + ' 倍'} accessibilityState={{ selected }} onPress={() => onSelectNarrationSpeed(speed)} style={[styles.speedChoice, selected && styles.speedChoiceSelected]}>
                    <Text style={[styles.speedLabel, selected && styles.speedLabelSelected]}>{String(speed) + 'x'}</Text>
                  </Pressable>;
                })}
              </View>
            </> : null}
            {devotion?.voice && devotion.onVoiceChange ? <>
              <Text accessibilityRole="header" style={styles.heading}>靈修朗讀聲音</Text>
              <View style={styles.speedRow}>
                {DEVOTION_VOICES.map(voice => {
                  const selected = voice.id === devotion.voice;
                  return <Pressable key={voice.id} accessibilityRole="button" accessibilityLabel={`靈修朗讀聲音 ${voice.label}`} accessibilityState={{ selected }} onPress={() => devotion.onVoiceChange?.(voice.id)} style={[styles.speedChoice, selected && styles.speedChoiceSelected]}>
                    <Text style={[styles.speedLabel, selected && styles.speedLabelSelected]}>{voice.label}</Text>
                  </Pressable>;
                })}
              </View>
            </> : null}
            {accountEntry}
            {loginGate}
            {updateBanner}
            <MenuButton label="版本資訊" onPress={chrome.openInfo} />
          </ScrollView>
          </>}
        </SafeAreaView></View></SheetBackdrop>}
      </PanelModal>
      <PanelModal transparent animationType="fade" visible={chrome.infoOpen} onRequestClose={chrome.closeInfo}>
        {chrome.infoOpen && <SheetBackdrop label="關閉版本資訊" onPress={chrome.closeInfo} style={styles.scrim}><View style={styles.sheetHost}><SafeAreaView style={styles.sheet} edges={['top', 'bottom', 'left', 'right']} accessibilityViewIsModal>
          <View style={styles.sheetHeader}><Text accessibilityRole="header" style={styles.heading}>版本資訊</Text><Pressable accessibilityRole="button" accessibilityLabel="關閉" onPress={chrome.closeInfo} style={styles.iconButton}><Text style={styles.close}>關閉</Text></Pressable></View>
          <ScrollView style={styles.menuScroller} contentContainerStyle={styles.menuContent}>
            {metadata ? <><Text style={styles.heading}>{metadata.translationName}</Text><Text selectable style={styles.body}>{metadata.publisher}</Text><Text selectable style={styles.body}>{metadata.copyrightNotice}</Text>{metadata.audioAttribution && <Text selectable style={styles.body}>{metadata.audioAttribution}</Text>}{metadata.officialUrl && <MenuButton label="開啟官方版本資訊" onPress={() => { void Linking.openURL(metadata.officialUrl).catch(() => {}); }} />}</> : <Text style={styles.body}>版本資訊尚未載入。</Text>}
          </ScrollView>
        </SafeAreaView></View></SheetBackdrop>}
      </PanelModal>
    </View>
  );
}

const CHIP_REACH = { top: 5, bottom: 5 };
function ReaderChip({ label, accessibilityLabel, accessibilityHint, selected, onPress, leaf = false, done = false, tick = true }: { done?: boolean; /** Shows ✓ when done; 答題 shows its score instead. */ tick?: boolean; label: string; accessibilityLabel: string; accessibilityHint?: string; selected: boolean; onPress: () => void; leaf?: boolean }) {
  return <Pressable hitSlop={CHIP_REACH} accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint} accessibilityState={{ selected }} accessibilityValue={done ? { text: '已完成' } : undefined} onPress={onPress} style={styles.chipTouch}>
    <View style={[styles.chip, leaf && styles.chipLeaf, selected && styles.chipSelected]}>{leaf ? <LeafGlyph size={15} color={theme.colors.ink} /> : null}<Text numberOfLines={1} style={[styles.chipText, selected && styles.chipTextSelected]}>{done && tick ? `${label} ✓` : label}</Text></View>
  </Pressable>;
}

function CuratedVersionChoices({ options, versionId, onSelect, onBack, onClose }: {
  options: NonNullable<FullscreenReaderLayoutProps['versionOptions']>;
  versionId: number | null;
  onSelect: NonNullable<FullscreenReaderLayoutProps['onSelectVersion']>;
  onBack: () => void;
  onClose: () => void;
}) {
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const mounted = useRef(true);
  const saving = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const select = async (nextVersionId: number) => {
    if (saving.current) return;
    saving.current = true;
    setPendingId(nextVersionId);
    setSaveFailed(false);
    try {
      await onSelect(nextVersionId);
      if (mounted.current) onClose();
    } catch {
      if (mounted.current) setSaveFailed(true);
    } finally {
      if (mounted.current) {
        saving.current = false;
        setPendingId(null);
      }
    }
  };
  const groups = [
    { label: '繁體中文', options: options.filter(option => /^zh-Hant(?:-|$)/i.test(option.languageTag)) },
    { label: 'English', options: options.filter(option => /^en(?:-|$)/i.test(option.languageTag)) },
  ].filter(group => group.options.length > 0);
  return <>
    <View style={styles.sheetHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel="返回更多閱讀工具" onPress={onBack} style={styles.iconButton}><Text style={styles.close}>返回</Text></Pressable>
      <Text accessibilityRole="header" style={styles.heading}>選擇譯本</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="關閉譯本選擇" onPress={onClose} style={styles.iconButton}><Text style={styles.close}>關閉</Text></Pressable>
    </View>
    <ScrollView style={styles.menuScroller} contentContainerStyle={styles.menuContent}>
      {groups.map(group => <View key={group.label} accessibilityRole="radiogroup" accessibilityLabel={group.label}>
        <Text accessibilityRole="header" style={styles.versionGroupHeading}>{group.label}</Text>
        {group.options.map(option => {
          const selected = option.versionId === versionId;
          return <Pressable key={option.versionId} accessibilityRole="radio" accessibilityLabel={option.translationName} accessibilityState={{ checked: selected, disabled: pendingId !== null, busy: pendingId === option.versionId }} disabled={pendingId !== null} onPress={() => { void select(option.versionId); }} style={[styles.versionOption, selected && styles.versionOptionSelected]}>
            <Text style={styles.radioMark}>{selected ? '●' : '○'}</Text><Text style={styles.versionOptionLabel}>{option.translationName}</Text>
          </Pressable>;
        })}
      </View>)}
      {groups.length === 0 && <Text style={styles.body}>目前沒有可選譯本。</Text>}
      {pendingId !== null && <Text accessibilityLiveRegion="polite" style={styles.body}>正在儲存譯本…</Text>}
      {saveFailed && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.versionError}>譯本未儲存，請再試一次。</Text>}
    </ScrollView>
  </>;
}

function MenuButton({ label, value, onPress, disabled = false }: { label: string; value?: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={value ? `${label}，${value}` : label} disabled={disabled} onPress={onPress} style={[styles.menuButton, value ? styles.menuPair : null, disabled && styles.disabled]}><Text style={styles.menuLabel}>{label}</Text>{value ? <Text style={styles.menuValue}>{value} ›</Text> : null}</Pressable>;
}

const floating = { elevation: 4, shadowColor: theme.colors.ink, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.28, shadowRadius: 8 } as const;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: STARTED_NIGHT ? theme.colors.background : theme.colors.surface },
  surface: { flex: 1 },
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, backgroundColor: theme.colors.surface, borderBottomWidth: theme.control.hairline, borderBottomColor: theme.colors.border },
  restAlone: { paddingBottom: 28 },
  rest: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', paddingBottom: 20, backgroundColor: theme.colors.surface }, restTitle: { color: theme.colors.ink, fontSize: 20, lineHeight: 28, fontWeight: '800' }, restBody: { color: theme.colors.muted, fontSize: 16, lineHeight: 24, marginTop: 7 },
  dateRow: { minHeight: DATE_ROW, flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', gap: theme.spacing.xxs, paddingHorizontal: theme.spacing.xxs },
  dateTitle: { flexShrink: 1, color: theme.colors.ink, fontSize: 17, lineHeight: 24, fontWeight: '700', textAlign: 'center' },
  headerSide: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  planDate: { flexShrink: 0, maxWidth: '64%', minHeight: DATE_ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  dateCaret: { color: theme.colors.primaryText, fontSize: theme.type.micro.size, paddingLeft: theme.spacing.xxs },
  trailingSide: { justifyContent: 'flex-end' },
  dateStep: { minWidth: 48, minHeight: DATE_ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 0, paddingHorizontal: theme.spacing.xxs },
  nextDateStep: { justifyContent: 'flex-end' },
  sideDateText: { color: theme.colors.muted, fontSize: 17, lineHeight: 24, fontWeight: '500' },
  chipsRow: { minHeight: CHIPS_ROW, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, paddingLeft: theme.spacing.md, paddingRight: theme.spacing.xs },
  chipsNone: { minHeight: 27, paddingBottom: 9 }, moreSmall: { minHeight: 27 },
  chipsScroller: { flexGrow: 0, flexShrink: 1, minWidth: 0 }, chipsGap: { flex: 1 },
  chipsContent: { alignItems: 'center', gap: CHIP_GAP },
  chipTouch: { minHeight: CHIPS_ROW - 6, justifyContent: 'center' },
  chip: { height: roomFor(33), justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  chipSelected: { borderBottomColor: theme.colors.primary },
  quizChip: { marginLeft: CHIP_GAP - theme.spacing.xs }, // as far from the last chapter as the chapters are from each other
  chipLeaf: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  chipText: { color: theme.colors.muted, fontSize: 17, lineHeight: 24, fontWeight: '500' },
  chipTextSelected: { color: theme.colors.ink, fontWeight: '700' },
  noPlanText: { maxWidth: 240, color: theme.colors.muted, fontSize: theme.type.micro.size, lineHeight: theme.type.micro.line },
  iconButton: { minHeight: CHIPS_ROW - 6, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  collapsedBar: { position: 'absolute', top: 0, left: 0, right: 0, height: ROW, zIndex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.colors.surface, borderBottomWidth: theme.control.hairline, borderBottomColor: theme.colors.border },
  collapsedGroup: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, overflow: 'hidden' },
  collapsedChip: { flexShrink: 0, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: theme.colors.primaryFill },
  collapsedChipText: { color: theme.colors.white, fontSize: 14, lineHeight: 16, fontWeight: '700' },
  segments: { flexShrink: 1, minWidth: 0, flexDirection: 'row', gap: 3 },
  segment: { flexShrink: 1, width: 18, minWidth: 4, height: 4, borderRadius: 2, backgroundColor: theme.colors.border },
  segmentOn: { backgroundColor: theme.colors.primaryFill },
  collapsedPosition: { flexShrink: 0, color: theme.colors.muted, fontSize: 13, lineHeight: 16, fontWeight: '600' },
  collapsedExpand: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  aboveActions: { position: 'absolute', zIndex: 3, gap: theme.spacing.sm },
  statusBanner: { alignSelf: 'flex-end', color: theme.colors.ink, backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.chip, overflow: 'hidden', fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs },
  nextCard: { height: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.lg, borderRadius: 26, backgroundColor: theme.colors.primaryFill, ...floating },
  nextCardText: { color: theme.colors.white, fontSize: 17, lineHeight: 22, fontWeight: '700' },
  actionRow: { position: 'absolute', zIndex: 3, flexDirection: 'row', alignItems: 'center', gap: 11 },
  completionAction: { width: ACTION, height: ACTION, flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, borderRadius: ACTION / 2, borderWidth: 2, borderColor: theme.colors.primary, backgroundColor: theme.colors.surface, ...floating },
  completionExpanded: { width: 'auto', paddingLeft: 11, paddingRight: 15, gap: 6 },
  completionActionComplete: { backgroundColor: theme.colors.primaryFill },
  completionExpandedText: { color: theme.colors.primaryText, fontSize: 17, lineHeight: 20, fontWeight: '800' },
  leafAction: { width: ACTION, height: ACTION, flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, borderRadius: ACTION / 2, borderWidth: 2, borderColor: theme.colors.primary, backgroundColor: theme.colors.surface, ...floating },
  quizAction: { minWidth: ACTION, height: ACTION, flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: ACTION / 2, borderWidth: 2, borderColor: theme.colors.primary, backgroundColor: theme.colors.surface, ...floating },
  quizExpanded: { paddingLeft: 11, paddingRight: 15 }, quizDone: { backgroundColor: theme.colors.primaryFill, paddingHorizontal: 6 }, quizScore: { color: theme.colors.white, fontSize: 17, fontWeight: '800' },
  leafExpanded: { width: 'auto', paddingLeft: 14, paddingRight: 18 },
  leafDone: { backgroundColor: theme.colors.primaryFill },
  leafExpandedText: { color: theme.colors.primaryText, fontSize: 16, lineHeight: 20, fontWeight: '800' },
  audioInner: { width: ACTION, height: ACTION, alignItems: 'center', justifyContent: 'center' },
  hidden: { display: 'none' },
  devotionPlay: { width: ACTION, height: ACTION, borderRadius: ACTION / 2, alignItems: 'center', justifyContent: 'center' },
  devotionLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1, backgroundColor: theme.colors.surface },
  devotionBanner: { alignSelf: 'flex-end', color: theme.colors.white, backgroundColor: theme.colors.inkFill, borderRadius: 10, overflow: 'hidden', fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 6, ...floating },
  audioCell: { width: ACTION, height: ACTION, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: ACTION / 2, backgroundColor: theme.colors.primaryFill, ...floating },
  disabled: { opacity: 0.4 },
  stepAside: { display: 'none' },
  returnRow: { position: 'absolute', zIndex: 3, height: ACTION, justifyContent: 'center' },
  returnToNarration: { minHeight: theme.control.tap, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.lg, borderRadius: 24, backgroundColor: theme.colors.surface, borderWidth: theme.control.hairline, borderColor: theme.colors.borderStrong, ...floating },
  returnToNarrationText: { color: theme.colors.primaryText, fontSize: 16, lineHeight: 22, fontWeight: '800' },
  speedRow: { flexDirection: 'row', gap: theme.spacing.sm },
  speedChoice: { flex: 1, minHeight: theme.control.tap, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.chip, borderWidth: theme.control.hairline, borderColor: theme.colors.borderStrong },
  speedChoiceSelected: { backgroundColor: theme.colors.primaryFill, borderColor: theme.colors.primary },
  speedLabel: { color: theme.colors.ink, fontSize: theme.type.body.size, fontWeight: '700' },
  speedLabelSelected: { color: theme.colors.white },
  scrim: { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  // The percentage must resolve against the full-screen scrim, not an intrinsic-height wrapper.
  // Each inner container can shrink so overflowing controls become ScrollView content, not clips.
  sheetHost: { maxHeight: '85%', flexShrink: 1 },
  sheet: { flexShrink: 1, minHeight: 0, backgroundColor: theme.colors.surface, borderTopLeftRadius: theme.radius.card, borderTopRightRadius: theme.radius.card },
  sheetHeader: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg },
  heading: { color: theme.colors.ink, fontSize: theme.type.heading.size, lineHeight: theme.type.heading.line, fontWeight: '700', flexShrink: 1 },
  close: { color: theme.colors.primaryText, fontSize: theme.type.label.size, fontWeight: '700' },
  menuScroller: { flexShrink: 1, minHeight: 0 },
  menuContent: { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.lg, gap: theme.spacing.sm },
  menuButton: { minHeight: 48, justifyContent: 'center', borderBottomWidth: theme.control.hairline, borderBottomColor: theme.colors.border },
  menuPair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
  menuValue: { flexShrink: 1, color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  menuLabel: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line },
  versionGroupHeading: { color: theme.colors.muted, fontSize: theme.type.label.size, fontWeight: '700', paddingTop: theme.spacing.md, paddingBottom: theme.spacing.sm },
  versionOption: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.sm, paddingVertical: theme.spacing.md, borderRadius: theme.radius.chip },
  versionOptionSelected: { backgroundColor: theme.colors.primarySoft },
  radioMark: { color: theme.colors.primaryText, fontSize: 20 },
  versionOptionLabel: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line, flex: 1 },
  versionError: { color: theme.colors.danger, fontSize: theme.type.body.size, lineHeight: theme.type.body.line },
  body: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line },
});
