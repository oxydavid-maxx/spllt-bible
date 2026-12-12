import { StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QuizFormsPage } from '../src/ui/admin/QuizForms';
import { theme } from '../src/ui/Theme';

export default function QuizFormsScreen() {
  return <><Stack.Screen options={{ title: '答題表單', headerShown: true, headerBackButtonDisplayMode: 'minimal', headerBackTitle: '返回' }} /><SafeAreaView edges={['bottom', 'left', 'right']} style={styles.page}><QuizFormsPage /></SafeAreaView></>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background },
});
