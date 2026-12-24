import { theme } from './Theme';

/** The phone's own switch in this month's colours; Android's knob is teal unless told otherwise. */
export const SWITCH_COLORS = { trackColor: { true: theme.colors.bar, false: theme.colors.border }, thumbColor: theme.colors.primary };
