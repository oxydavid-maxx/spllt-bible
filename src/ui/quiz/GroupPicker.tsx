import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { theme } from '../Theme';

/**
 * 我的小組 (光佑 2026-12-12): the same list as the form's 所屬小組 question, 「尚未加入小組」 included. The list opens
 * in place, under the field, never as a panel over a panel: the 加入 screen is itself a full-screen page.
 * 我的帳戶 puts the same picker in its 「我的小組」 panel (光佑 2026-12-13), the one place the group is changed later.
 */
export function GroupPicker({ value, options, onChange, disabled = false, startOpen = false }: { value: string | null; options: readonly string[]; onChange: (group: string) => void; disabled?: boolean; /** 我的帳戶's panel is only this list, so it opens with the list already shown. */ startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return <View>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `我的小組，${value}` : '我的小組，還沒選'}
      accessibilityState={{ expanded: open, disabled }}
      disabled={disabled}
      onPress={() => setOpen((shown) => !shown)}
      style={[styles.field, open && styles.fieldOpen]}
    >
      <Text style={[styles.value, !value && styles.placeholder]}>{value ?? '選一個'}</Text>
      <Text style={styles.arrow}>{open ? '▲' : '▼'}</Text>
    </Pressable>
    {open ? <ScrollView style={styles.list} nestedScrollEnabled keyboardShouldPersistTaps="handled">
      {options.map((group) => {
        const selected = group === value;
        return <Pressable
          key={group}
          accessibilityRole="radio"
          accessibilityLabel={group}
          accessibilityState={{ checked: selected }}
          onPress={() => { onChange(group); setOpen(false); }}
          style={[styles.option, selected && styles.optionSelected]}
        >
          <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{group}</Text>
        </Pressable>;
      })}
    </ScrollView> : null}
  </View>;
}

const styles = StyleSheet.create({
  field: { minHeight: theme.control.cta, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: theme.spacing.lg, borderRadius: theme.radius.button, borderWidth: theme.control.hairline, borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.surfaceMuted },
  fieldOpen: { borderColor: theme.colors.primary, borderWidth: 2 },
  value: { color: theme.colors.ink, fontSize: theme.type.heading.size, lineHeight: theme.type.heading.line },
  placeholder: { color: theme.colors.muted },
  arrow: { color: theme.colors.primaryText, fontSize: theme.type.label.size },
  list: { maxHeight: 264, marginTop: theme.spacing.xs, borderRadius: theme.radius.button, borderWidth: theme.control.hairline, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  option: { minHeight: theme.control.tap, justifyContent: 'center', paddingHorizontal: theme.spacing.lg },
  optionSelected: { backgroundColor: theme.colors.primarySoft },
  optionText: { color: theme.colors.ink, fontSize: theme.type.body.size, lineHeight: theme.type.body.line },
  optionTextSelected: { fontWeight: '800' },
});
