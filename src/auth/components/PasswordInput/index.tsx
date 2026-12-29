import React, { useRef, useState } from 'react';
import { Platform, StyleProp, TextInput, TextInputProps, TextStyle, TouchableOpacity, View, ViewStyle } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { useTheme } from '../../../contexts/ThemeContext';
import { getAdminTheme } from '../../../theme/adminTheme';

interface PasswordInputProps extends Omit<TextInputProps, 'style' | 'secureTextEntry' | 'onChangeText' | 'value'> {
  value: string;
  onChangeText: (text: string) => void;
  /** Named in the show / hide button's screen-reader label, e.g. "new password", "webhook secret". */
  subject?: string;
  /** Border, height and background of the row, to match the form around it. */
  containerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<TextStyle>;
  /** Icon shown before the text. */
  leading?: React.ReactNode;
  iconColor?: string;
}

/**
 * Password / secret field with an eye button. Hidden by default; every field has its own button. The same
 * TextInput stays mounted when it is shown or hidden, so the text, focus and keyboard are kept.
 */
export default function PasswordInput({
  value, onChangeText, subject = 'password', containerStyle, style, leading, iconColor, editable = true, ...input
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const justHidden = useRef(false);
  const { isDark } = useTheme();
  const theme = getAdminTheme(isDark);
  const color = iconColor ?? theme.textSecondary;

  const toggle = () => {
    justHidden.current = visible;
    setVisible(!visible);
  };

  const handleChange = (text: string) => {
    // iOS wipes a field on the first key press after it is hidden again: put the earlier text back
    if (Platform.OS === 'ios' && justHidden.current && value.length > 1 && text.length <= 1) {
      onChangeText(text ? value + text : value.slice(0, -1));
    } else {
      onChangeText(text);
    }
    justHidden.current = false;
  };

  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center' },
        containerStyle ?? {
          borderWidth: 1, borderColor: theme.border, borderRadius: 10, height: 48, marginBottom: 16,
          paddingHorizontal: 12, backgroundColor: theme.cardBg,
        },
      ]}
    >
      {leading}
      <TextInput
        placeholderTextColor={theme.textMuted}
        keyboardAppearance={isDark ? 'dark' : 'light'}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        accessibilityLabel={subject.charAt(0).toUpperCase() + subject.slice(1)}
        {...input}
        editable={editable}
        value={value}
        onChangeText={handleChange}
        secureTextEntry={!visible}
        style={[{ flex: 1, minWidth: 0, fontSize: 16, color: theme.textPrimary, paddingVertical: 0 }, style]}
      />
      <TouchableOpacity
        onPress={toggle}
        disabled={!editable}
        style={{ padding: 6, marginLeft: 4 }}
        hitSlop={{ top: 12, bottom: 12, left: 6, right: 12 }}
        accessibilityRole="button"
        accessibilityLabel={`${visible ? 'Hide' : 'Show'} ${subject}`}
      >
        {visible ? <EyeOff size={18} color={color} /> : <Eye size={18} color={color} />}
      </TouchableOpacity>
    </View>
  );
}
