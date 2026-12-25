import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DomWebView, type DomWebViewRef } from '@expo/dom-webview';
import Svg, { Path } from 'react-native-svg';
import { readAlongPlan, splitDevotionReference } from '../../domain/devotionReading';
import type { DevotionalPost } from '../../services/devotionClient';
import { READ_ALONG_HIGHLIGHT } from '../readAlongBridge';
import { STARTED_NIGHT } from '../look';
import { theme } from '../Theme';

/**
 * The 靈修 tab (維護者 2026-10-14): the pastor's post for the day, the paragraph being read aloud lit,
 * and the day's song at the end. The song's player is loaded only when it is played, so an idle tab
 * makes no request; it plays only while the screen is on (YouTube does not allow background play)
 * and pauses the moment the app leaves the screen.
 *
 * The words follow the reader's 調整字體 size and spacing, and what is being read is lit in the same grey
 * as scripture, so the two tabs read as one page (維護者 2026-10-14). Since 2026-10-21 that is the sentence or
 * two being heard (readAlongPlan), or the whole paragraph while its audio has not started or the phone's own
 * voice reads it.
 */

/** The SDK's own defaults (BIBLE_READER_FONT.DEFAULT, READER_LINE_SPACING.DEFAULT): unchanged readers see the old page. */
const DEFAULT_FONT_SIZE = 16;
const DEFAULT_LINE_SPACING = 1.7;

export type DevotionalState =
  | { kind: 'loading' }
  /** `awaiting`: today or later, so the post may still come (靈修請待發佈); otherwise that day simply has none. */
  | { kind: 'missing'; awaiting?: boolean }
  | { kind: 'error'; onRetry: () => void }
  | { kind: 'ready'; post: DevotionalPost };

export interface DevotionalViewProps {
  state: DevotionalState;
  onEndChange?: (atEnd: boolean) => void;
  /** The paragraph being read, counted across sections in reading order; -1 when none. */
  activeIndex: number;
  /** The part of it being heard: 0 its heading, n ≥ 1 piece n - 1, -1 (default) the whole paragraph. */
  activePart?: number;
  /** `${api}/api/devotional/player`: a page on our own server, so YouTube sees a real embedding site. */
  playerUrl: string;
  /** Raised when the reading has finished and the song should follow. */
  songRequest: number;
  songFollows: boolean;
  insets: { top: number; bottom: number };
  /** The reader's 調整字體 settings; the SDK defaults when the member never changed them. */
  fontSize?: number;
  lineSpacing?: number;
  /** The 靈修 is being read aloud now: starting or resuming moves to the paragraph being read. */
  speaking?: boolean;
}

type SongState = 'poster' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

export function devotionMeta(post: DevotionalPost): string {
  return `傳道 · ${post.date.replaceAll('-', '.')} (${post.weekday}) 讀經：${post.passages}`;
}

export function songCaption(song: SongState, songFollows: boolean): string {
  if (song === 'playing') return '播放中 · 螢幕關掉就停';
  if (song === 'error') return '詩歌暫時無法播放，點一下再試';
  if (song === 'paused') return '已暫停 · 螢幕亮著才播';
  return songFollows ? '朗讀完自動播放 · 螢幕亮著才播' : '點一下播放 · 螢幕亮著才播';
}

const PLAY = 'window.qmPlay&&window.qmPlay();true;';
const PAUSE = 'window.qmPause&&window.qmPause();true;';

/** A paragraph drawn as its pieces, one of them lit; the leading citation keeps its small grey label. */
function pieceTexts(pieces: string[], reference: string, lit: number, referenceSize: number) {
  let offset = 0;
  return pieces.flatMap((piece, index) => {
    const start = offset;
    offset += piece.length;
    const style = index === lit ? styles.pieceLit : undefined;
    const label = start < reference.length ? Math.min(reference.length, offset) - start : 0;
    return [
      label > 0 ? <Text key={`${index}:label`} testID="devotion-reference" style={[styles.reference, { fontSize: referenceSize }, style]}>{piece.slice(0, label)}</Text> : null,
      label < piece.length ? <Text key={index} style={style}>{piece.slice(label)}</Text> : null,
    ];
  });
}

export function DevotionalView({ state, activeIndex, activePart = -1, playerUrl, songRequest, songFollows, insets, onEndChange, fontSize = DEFAULT_FONT_SIZE, lineSpacing = DEFAULT_LINE_SPACING, speaking = false }: DevotionalViewProps) {
  const viewport = useRef({ height: 0, content: 0, y: 0 });
  const reportEnd = () => {
    const v = viewport.current;
    onEndChange?.(state.kind === 'ready' && v.height > 0 && v.content > 0 && v.y + v.height >= v.content - 2);
  };
  const scroller = useRef<ScrollView | null>(null);
  const sectionTops = useRef(new Map<number, number>());
  const paragraphTops = useRef(new Map<number, { section: number; y: number; height: number; first: boolean }>());
  const player = useRef<DomWebViewRef | null>(null);
  // A delayed ready message must not auto-start audio after handing off to YouTube.
  const handedOff = useRef(false);
  const [song, setSong] = useState<SongState>('poster');
  const post = state.kind === 'ready' ? state.post : null;
  const songKey = post ? `${post.date}:${post.song.youtubeId}` : '';
  const plan = useMemo(() => post ? readAlongPlan(post) : [], [post]);

  useEffect(() => { onEndChange?.(false); viewport.current = { height: 0, content: 0, y: 0 }; setSong('poster'); handedOff.current = false; sectionTops.current.clear(); paragraphTops.current.clear(); }, [songKey]);
  // The date row and chapter chips lie over the top of the page; read at scroll time, so a header
  // that collapses or comes back while reading does not move the page by itself.
  const headerTop = useRef(insets.top);
  headerTop.current = insets.top;
  // Follows the reading only while it is heard: a paused page stays where the member scrolled it.
  useEffect(() => {
    if (!speaking || activeIndex < 0) return;
    // The first paragraph carries the title and heading in its speech, so the page starts at the top.
    if (activeIndex === 0) { scroller.current?.scrollTo({ y: 0, animated: true }); return; }
    const place = paragraphTops.current.get(activeIndex);
    if (!place) return;
    // The paragraph starts just under the header, where the title sits on an unscrolled page; a section's first
    // paragraph brings its heading along, since that is said (and lit) first.
    const top = (sectionTops.current.get(place.section) ?? 0) + (place.first ? 0 : place.y);
    scroller.current?.scrollTo({ y: Math.max(0, top - headerTop.current - 14), animated: true });
  }, [activeIndex, speaking]);
  // Within a paragraph taller than the screen: once the piece heard nears the bottom, it moves up to a third of
  // the way down. Its place is estimated from its share of the paragraph's characters, like its time.
  useEffect(() => {
    const pieces = plan[activeIndex]?.pieces;
    const place = paragraphTops.current.get(activeIndex);
    if (!speaking || activePart < 1 || !pieces || !place) return;
    const total = pieces.reduce((sum, piece) => sum + piece.length, 0);
    const before = pieces.slice(0, activePart - 1).reduce((sum, piece) => sum + piece.length, 0);
    const paragraphTop = (sectionTops.current.get(place.section) ?? 0) + place.y;
    const top = paragraphTop + place.height * before / total;
    const bottom = paragraphTop + place.height * (before + pieces[activePart - 1].length) / total;
    const v = viewport.current;
    const shown = v.height - headerTop.current - insets.bottom;
    if (v.height <= 0 || shown <= 0 || bottom <= v.y + headerTop.current + shown * 0.85) return;
    scroller.current?.scrollTo({ y: Math.max(0, top - headerTop.current - shown / 3), animated: true });
  }, [activePart, activeIndex, speaking, plan, insets.bottom]);
  const handledRequest = useRef(songRequest);
  useEffect(() => {
    if (songRequest === handledRequest.current) return;
    handledRequest.current = songRequest;
    // With the screen off the song waits for a tap.
    if (!post || !post.song.youtubeId || AppState.currentState !== 'active') return;
    handedOff.current = false;
    if (song === 'paused') player.current?.injectJavaScript(PLAY);
    else if (song !== 'playing' && song !== 'loading') setSong('loading');
  }, [songRequest, post, song]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') return;
      player.current?.injectJavaScript(PAUSE);
      setSong((current) => current === 'playing' || current === 'loading' ? 'paused' : current);
    });
    return () => subscription.remove();
  }, []);

  if (state.kind !== 'ready') {
    return <View style={[styles.center, { paddingTop: insets.top + theme.spacing.xl, paddingBottom: insets.bottom }]}>
      {state.kind === 'loading' ? <><ActivityIndicator color={theme.colors.primary} /><Text style={styles.note}>正在載入今天的靈修…</Text></>
        : state.kind === 'missing' ? (state.awaiting ? <Text style={styles.awaiting}>靈修請待發佈</Text> : <Text style={styles.note}>這一天的靈修還沒有上傳</Text>)
          : <><Text accessibilityRole="alert" style={styles.note}>靈修暫時無法載入</Text><Pressable accessibilityRole="button" accessibilityLabel="重試載入靈修" onPress={state.onRetry} style={styles.retry}><Text style={styles.retryText}>重試</Text></Pressable></>}
    </View>;
  }

  const devotional = state.post;
  const songTitle = devotional.song.title ?? '今天的詩歌';
  const attribution = [devotional.song.title, devotional.song.channel].filter(Boolean).join(' · ');
  const openYouTube = async () => {
    if (song === 'playing' || song === 'loading') {
      handedOff.current = true;
      player.current?.injectJavaScript(PAUSE);
      setSong('paused');
    }
    try { await Linking.openURL(`https://www.youtube.com/watch?v=${devotional.song.youtubeId}`); }
    catch { Alert.alert('目前無法開啟 YouTube，請稍後再試'); }
  };
  const caption = songCaption(song, songFollows);
  let unit = -1;
  const playerMounted = song !== 'poster' && song !== 'error';
  const scale = fontSize / DEFAULT_FONT_SIZE;
  const text = {
    title: { fontSize: Math.round(19 * scale), lineHeight: Math.round(26 * scale) },
    heading: { fontSize: Math.round(theme.type.body.size * scale), lineHeight: Math.round(theme.type.body.line * scale) },
    paragraph: { fontSize, lineHeight: Math.round(fontSize * lineSpacing) },
  };
  return <ScrollView ref={scroller} accessibilityLabel="靈修" scrollEventThrottle={100}
    onLayout={(event) => { viewport.current.height = event.nativeEvent.layout.height; reportEnd(); }}
    onContentSizeChange={(_width, height) => { viewport.current.content = height; reportEnd(); }}
    onScroll={(event) => { const e = event.nativeEvent; viewport.current = { y: e.contentOffset.y, height: e.layoutMeasurement.height, content: e.contentSize.height }; reportEnd(); }}
    style={styles.scroll} contentContainerStyle={[styles.content, { paddingTop: insets.top + 14, paddingBottom: insets.bottom }]}>
    <View style={styles.titleBlock}>
      <Text accessibilityRole="header" style={[styles.title, text.title]}>{`《${devotional.title}》`}</Text>
      <Text style={styles.meta}>{devotionMeta(devotional)}</Text>
    </View>
    {devotional.sections.map((section, sectionIndex) => {
      const first = unit + 1;
      return <View key={`${sectionIndex}:${section.heading}`} onLayout={(event) => { sectionTops.current.set(sectionIndex, event.nativeEvent.layout.y); }} style={styles.section}>
      {/* The heading said before a section's first paragraph is lit while it is said. */}
      <Text accessibilityRole="header" style={[styles.heading, first === activeIndex && activePart === 0 && styles.headingLit, text.heading]}>{section.heading}</Text>
      {section.paragraphs.map((paragraph, paragraphIndex) => {
        unit += 1;
        const index = unit;
        const parts = splitDevotionReference(paragraph);
        const active = index === activeIndex;
        const pieces = active && activePart >= 1 ? plan[index]?.pieces : undefined;
        // An active paragraph keeps the lit padding throughout, so lighting its pieces never moves the words.
        return <Text key={paragraphIndex} onLayout={(event) => { const { y, height } = event.nativeEvent.layout; paragraphTops.current.set(index, { section: sectionIndex, y, height, first: paragraphIndex === 0 }); }} style={[styles.paragraph, active && (activePart < 0 ? styles.paragraphLit : styles.paragraphActive), text.paragraph]}>
          {pieces ? pieceTexts(pieces, parts.reference, activePart - 1, fontSize * 0.65)
            : <>{parts.reference ? <Text testID="devotion-reference" style={[styles.reference, { fontSize: fontSize * 0.65 }]}>{parts.reference}</Text> : null}{parts.body}</>}
        </Text>;
      })}
    </View>;
    })}
    {devotional.song.youtubeId ? <>
    {playerMounted ? <View style={styles.songCard}>
      <View style={styles.songMedia}>
        <DomWebView
          ref={player}
          source={{ uri: `${playerUrl}?v=${encodeURIComponent(devotional.song.youtubeId)}` }}
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          scrollEnabled={false}
          style={styles.fill}
          containerStyle={styles.fill}
          onMessage={(event) => {
            const message = event.nativeEvent.data;
            if (message === 'ready') { if (AppState.currentState === 'active' && !handedOff.current) player.current?.injectJavaScript(PLAY); else { player.current?.injectJavaScript(PAUSE); setSong('paused'); } }
            // Playing also reports an explicit tap on the existing player's controls after returning.
            else if (message === 'playing') { if (AppState.currentState === 'active') setSong('playing'); else { player.current?.injectJavaScript(PAUSE); setSong('paused'); } }
            else if (message === 'paused') setSong('paused');
            else if (message === 'ended') setSong('ended');
            else if (message.startsWith('error')) setSong('error');
          }}
        />
        {song === 'loading' ? <View pointerEvents="none" style={styles.songPlay}><ActivityIndicator color={theme.colors.white} /></View> : null}
      </View>
      <View style={styles.songCaption}>
        <Text numberOfLines={1} style={styles.songTitle}>{songTitle}</Text>
        <Text style={styles.songNote}>{caption}</Text>
      </View>
    </View> : <Pressable accessibilityRole="button" accessibilityLabel={`播放詩歌 ${songTitle}`} onPress={() => { handedOff.current = false; setSong('loading'); }} style={styles.poster}>
      <View pointerEvents="none" style={styles.songPlay}><Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M8 5v14l11-7z" fill={theme.colors.white} /></Svg></View>
      <View pointerEvents="none" style={styles.posterCaption}>
        <Text numberOfLines={1} style={styles.songTitle}>{songTitle}</Text>
        <Text style={styles.songNote}>{caption}</Text>
      </View>
    </Pressable>}
    <View style={styles.songSource}>
      {attribution ? <Text testID="song-attribution" numberOfLines={2} ellipsizeMode="tail" style={styles.attribution}>{attribution}</Text> : null}
      <Pressable accessibilityRole="link" accessibilityLabel={`在 YouTube 開啟 ${songTitle}`} onPress={openYouTube} style={styles.youtubeLink}><Text style={styles.youtubeLinkText}>在 YouTube 開啟 ›</Text></Pressable>
    </View>
    </> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: theme.colors.surface },
  content: { paddingHorizontal: theme.spacing.lg, gap: 14 },
  center: { flex: 1, alignItems: 'center', gap: theme.spacing.md, backgroundColor: theme.colors.surface, paddingHorizontal: theme.spacing.lg },
  note: { color: theme.colors.muted, fontSize: theme.type.body.size, lineHeight: theme.type.body.line, textAlign: 'center' },
  // 維護者 2026-10-19: the wait-for-today message reads a little larger than an ordinary note.
  awaiting: { color: theme.colors.muted, fontSize: 18, lineHeight: 26, textAlign: 'center' },
  retry: { minHeight: theme.control.tap, paddingHorizontal: theme.spacing.xl, borderRadius: theme.radius.button, borderWidth: theme.control.hairline, borderColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' },
  retryText: { color: theme.colors.primaryText, fontSize: theme.type.label.size, fontWeight: '800' },
  titleBlock: { gap: 2 },
  title: { color: theme.colors.ink, fontSize: 19, lineHeight: 26, fontWeight: '800' },
  meta: { color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  section: { gap: 6 },
  heading: { color: theme.colors.primaryText, fontSize: theme.type.body.size, lineHeight: theme.type.body.line, fontWeight: '800' },
  paragraph: { color: theme.colors.ink, fontSize: 16, lineHeight: 27 },
  // Installed YouVersion verse labels: .65em and --yv-muted-foreground (#636161 in light mode).
  reference: { color: STARTED_NIGHT ? theme.colors.muted : '#636161' },
  paragraphLit: { backgroundColor: `#${READ_ALONG_HIGHLIGHT}`, borderRadius: 8, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 6, marginHorizontal: -8 },
  paragraphActive: { paddingHorizontal: 8, paddingVertical: 6, marginHorizontal: -8 },
  pieceLit: { backgroundColor: `#${READ_ALONG_HIGHLIGHT}` },
  headingLit: { alignSelf: 'flex-start', backgroundColor: `#${READ_ALONG_HIGHLIGHT}`, borderRadius: 6, overflow: 'hidden', paddingHorizontal: 6, marginHorizontal: -6 },
  poster: { borderRadius: theme.radius.button, overflow: 'hidden', backgroundColor: theme.colors.inkFill, aspectRatio: 16 / 9, justifyContent: 'flex-end' },
  posterCaption: { paddingHorizontal: theme.spacing.md, paddingVertical: 10, gap: 2 },
  songCard: { borderRadius: theme.radius.button, overflow: 'hidden', backgroundColor: theme.colors.inkFill },
  songMedia: { aspectRatio: 16 / 9 },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  songPlay: { position: 'absolute', left: '50%', top: '42%', width: 54, height: 54, marginLeft: -27, marginTop: -27, borderRadius: 27, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  songCaption: { paddingHorizontal: theme.spacing.md, paddingVertical: 10, gap: 2 },
  songTitle: { color: theme.colors.white, fontSize: theme.type.label.size, lineHeight: theme.type.label.line, fontWeight: '800' },
  songSource: { gap: 2, marginTop: -6 },
  attribution: { color: theme.colors.muted, fontSize: theme.type.caption.size, lineHeight: theme.type.caption.line },
  // Same secondary action as ReadingCalendarCard's 整份計畫 ›.
  youtubeLink: { marginLeft: 'auto', minHeight: theme.control.tap, justifyContent: 'center' },
  youtubeLinkText: { color: theme.colors.primaryText, fontSize: theme.type.caption.size, fontWeight: '800' },
  songNote: { color: theme.colors.primarySoft, fontSize: theme.type.micro.size, lineHeight: theme.type.micro.line },
});
