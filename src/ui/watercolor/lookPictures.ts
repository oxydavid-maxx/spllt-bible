import type { ImageSourcePropType } from 'react-native';

/** The choices of 外觀, drawn once from monthScene.ts at 192 by 246, 2 KB each: twelve live drawings would be 1,500 paths. */
const MONTHS: Array<() => ImageSourcePropType> = [
  () => require('../../../assets/watercolor/look-01.webp'),
  () => require('../../../assets/watercolor/look-02.webp'),
  () => require('../../../assets/watercolor/look-03.webp'),
  () => require('../../../assets/watercolor/look-04.webp'),
  () => require('../../../assets/watercolor/look-05.webp'),
  () => require('../../../assets/watercolor/look-06.webp'),
  () => require('../../../assets/watercolor/look-07.webp'),
  () => require('../../../assets/watercolor/look-08.webp'),
  () => require('../../../assets/watercolor/look-09.webp'),
  () => require('../../../assets/watercolor/look-10.webp'),
  () => require('../../../assets/watercolor/look-11.webp'),
  () => require('../../../assets/watercolor/look-12.webp'),
];
export const lookPicture = (background: 'month' | number): ImageSourcePropType => background === 'month' ? require('../../../assets/watercolor/look-month.webp') : MONTHS[background - 1]();
