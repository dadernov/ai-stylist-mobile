import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LucideIcon } from 'lucide-react-native';
import { FadeInView } from '../ui/FadeInView';
import { font, serif, useReducedMotion } from '../studio/studio';
import { Hanger } from './Rail';
import { Rail } from './Rail';
import { RoomButton } from './RoomButton';
import { useRoomColors } from './tokens';

export type RoomEmptyProps = {
  title: string;
  hint?: string;
  /** The one thing to do: a primary RoomButton. */
  actionLabel?: string;
  onAction?: () => void;
  /** What stands for the empty place: an empty hanger on a piece of the rod (default), or a small line icon. */
  object?: 'hanger' | 'icon' | 'none';
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
};

const NATIVE = Platform.OS !== 'web';

/**
 * An empty place in the room: one object of the room (an empty hanger swaying a little on a piece of the rod), a Playfair
 * line, one line on what to do, one button. Strings arrive through t(). Still under reduced motion.
 */
export function RoomEmpty({ title, hint, actionLabel, onAction, object = 'hanger', icon: Icon, style }: RoomEmptyProps) {
  const c = useRoomColors();
  const reduced = useReducedMotion();
  const sway = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced || object !== 'hanger') return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(sway, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      Animated.timing(sway, { toValue: -1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE })
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduced, object, sway]);
  const hangerWidth = 150;
  const hangerHeight = hangerWidth / (480 / 306);
  return (
    <FadeInView style={[styles.wrap, style]}>
      {object === 'hanger' ? (
        <View style={styles.object}>
          <Rail width={220} height={8} style={{ position: 'absolute', top: hangerHeight * 0.1 - 4, left: 0 }} />
          {/* Turned about its hook on the rod: the pivot is the hanger's top. */}
          <Animated.View style={{ position: 'absolute', left: (220 - hangerWidth) / 2, top: 0, transform: [
            { translateY: -hangerHeight / 2 }, { rotate: sway.interpolate({ inputRange: [-1, 1], outputRange: ['-2.5deg', '2.5deg'] }) }, { translateY: hangerHeight / 2 }] }}>
            <Hanger width={hangerWidth} garmentHeight={0} shadow={false} />
          </Animated.View>
        </View>
      ) : object === 'icon' && Icon ? (
        <View style={styles.icon}><Icon size={30} strokeWidth={1.2} color={c.ink} /></View>
      ) : null}
      <Text accessibilityRole="header" style={[serif('regular'), styles.title, { color: c.ink }]}>{title}</Text>
      {hint ? <Text style={[font('regular'), styles.hint, { color: c.soft }]}>{hint}</Text> : null}
      {actionLabel && onAction ? <RoomButton label={actionLabel} onPress={onAction} style={styles.action} /> : null}
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 16, alignItems: 'center' },
  object: { width: 220, height: 104, marginBottom: 18 },
  icon: { marginBottom: 18 },
  title: { fontSize: 28, lineHeight: 33, letterSpacing: -0.3, textAlign: 'center' },
  hint: { fontSize: 15, lineHeight: 22, marginTop: 8, maxWidth: 320, textAlign: 'center' },
  action: { marginTop: 22, alignSelf: 'stretch' }
});
