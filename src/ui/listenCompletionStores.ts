import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { taipeiDate } from '../domain/gamificationV1';
import { createListenedChapters } from '../services/listenedChapters';
import { createReaderAutoplayPreferencesStore, LISTEN_COMPLETION_KEY } from '../services/readerAutoplayPreferences';

/**
 * 朗讀聽完就算讀完 (光佑 2026-12-13): one switch and one record of what was listened to, shared by 我的帳戶 (the
 * switch) and the reader (which listens). Both are kept on this phone, per member.
 *
 * Android only in this version: background playback and its progress events have not been verified on iOS yet, so
 * an iPhone shows no switch and completes nothing by itself. One constant, so the two places cannot disagree.
 */
export const LISTEN_COMPLETION_AVAILABLE = Platform.OS === 'android';

const storage = { getItem: (key: string) => SecureStore.getItemAsync(key), setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value) };
export const listenCompletionPreferences = createReaderAutoplayPreferencesStore(storage, LISTEN_COMPLETION_KEY);
export const listenedChapters = createListenedChapters(storage, { today: () => taipeiDate() });
