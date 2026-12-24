import { expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ FlatList: 'FlatList', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: (value: unknown) => value } }));
import { faceOf } from '../../src/ui/gamification/PeopleList';

it('writes one letter in a friend’s circle: the last character of a Chinese name, the first letter of any other', () => {
  expect(['林以諾', 'Caleb Wang', ' ivy ', ''].map(faceOf)).toEqual(['諾', 'C', 'I', '']);
});
