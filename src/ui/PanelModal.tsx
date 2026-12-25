import { useEffect, useState } from 'react';
import { Modal, Platform, type ModalProps } from 'react-native';
import { dressPhoneAgain, STARTED_NIGHT } from './look';

const DARK_ANDROID = STARTED_NIGHT && Platform.OS === 'android';
/**
 * Every panel of the app, instead of React Native's Modal (tests/tools/panelModal.test.ts).
 * On Android a Modal is a window of its own, which takes the colour of its navigation bar from the activity's day or night as it
 * opens (ReactModalHostView.kt updateProperties, WindowUtil.kt enableEdgeToEdge). Loading a web page puts the phone's own light back
 * on the activity, so after the scripture had loaded every panel opened over a white bar (光佑's Pixel, 2026-12-25). By night the
 * activity is dressed again just before, and the panel reaches under the bar, which then shows the panel. By day nothing changes.
 */
export function PanelModal(props: ModalProps) {
  const wanted = props.visible !== false, [dressed, setDressed] = useState(false);
  useEffect(() => {
    if (!DARK_ANDROID || !wanted) return undefined;
    dressPhoneAgain();
    const timer = setTimeout(() => setDressed(true), 60);
    return () => { clearTimeout(timer); setDressed(false); };
  }, [wanted]);
  return DARK_ANDROID ? <Modal {...props} visible={wanted && dressed} statusBarTranslucent navigationBarTranslucent /> : <Modal {...props} />;
}
