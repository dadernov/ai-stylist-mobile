import { ReactNode, RefObject, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, ScrollViewInstance, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha, usePalette } from './palette';

const FADE = 56;

/**
 * A row of words wider than the screen (the category words): it scrolls sideways, and where it runs on past an edge the
 * words fade into the page there instead of being cut mid-word by it. Each fade shows only while there is more that
 * way. The row's own style (height, margins) goes in `style`, its padding and gaps in `contentContainerStyle`.
 */
export function FadeRow({ children, style, contentContainerStyle, scroller }: {
  /** The row's own scroll, for a row that brings something into view. */
  scroller?: RefObject<ScrollViewInstance | null>;
  children: ReactNode; style?: StyleProp<ViewStyle>; contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  const c = usePalette();
  const [box, setBox] = useState(0);
  const [content, setContent] = useState(0);
  const [offset, setOffset] = useState(0);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => setOffset(event.nativeEvent.contentOffset.x);
  const before = offset > 2;
  const after = content - box - offset > 2;
  const clear = alpha(c.ground, 0);
  return (
    <View style={style} onLayout={event => { const next = Math.round(event.nativeEvent.layout.width); setBox(value => (value === next ? value : next)); }}>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={contentContainerStyle} onScroll={onScroll} scrollEventThrottle={32}
        onContentSizeChange={width => setContent(Math.round(width))} style={styles.fill}>
        {children}
      </ScrollView>
      {before ? <LinearGradient pointerEvents="none" colors={[c.ground, clear]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.fade, styles.left]} /> : null}
      {after ? <LinearGradient pointerEvents="none" colors={[clear, c.ground]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.fade, styles.right]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 0 },
  fade: { position: 'absolute', top: 0, bottom: 0, width: FADE },
  left: { left: 0 },
  right: { right: 0 },
});
