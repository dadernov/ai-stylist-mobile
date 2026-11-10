import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, BookOpen, Camera, ChevronLeft, ChevronRight, Footprints, Heart, Images, Lightbulb, LucideIcon, ScanLine, ShieldCheck, Shirt, SlidersHorizontal, Wrench, X } from 'lucide-react-native';
import { helpTopics, HELP_INTRO, HelpTopic } from '../data/help';
import { helpTopicsZh, HELP_INTRO_ZH } from '../data/help.zh';
import { helpTopicsEn, HELP_INTRO_EN } from '../data/help.en';
import { TYPE } from '../constants/theme';
import { useTheme } from '../constants/ThemeContext';
import { useLanguage, useT } from '../constants/i18n';
import { AppPressable } from './AppPressable';
import { StageIconButton } from './stage/StageButton';
import { StudioBackdrop } from './studio/StudioBackdrop';
import { Wordmark } from './studio/Wordmark';
import { font, hairline, INK, INK_ON_DARK, inkSoft, mono, useReducedMotion } from './studio/studio';

const icons: Record<string, LucideIcon> = {
  start: BookOpen, shoes: Footprints, person: Camera, garments: Shirt, wardrobe: Images,
  fitting: ScanLine, ideas: Lightbulb, saved: Heart, settings: SlidersHorizontal, problems: Wrench, data: ShieldCheck,
};

/** The help: the wordmark, then the topics on hairlines; a topic reads as an article. The toolbar's title is a show note. */
export function ProductHelp({ onClose }: { onClose: () => void }) {
  const [topic, setTopic] = useState<HelpTopic | null>(null);
  const { isDark } = useTheme();
  const reduced = useReducedMotion();
  const ink = isDark ? INK_ON_DARK : INK;
  const soft = inkSoft(isDark);
  const line = hairline(isDark);
  const t = useT();
  const { lang } = useLanguage();
  const topics = lang === 'zh' ? helpTopicsZh : lang === 'en' ? helpTopicsEn : helpTopics;

  return <Modal visible presentationStyle="fullScreen" animationType={reduced ? 'none' : 'slide'} onRequestClose={() => topic ? setTopic(null) : onClose()}>
    {/* Native modals need a provider in their own window to measure system insets. */}
    <SafeAreaProvider style={styles.screen}>
      <StudioBackdrop>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.content}>
          <View style={[styles.toolbar, { borderColor: line }]}>
            {topic ? <StageIconButton icon={ArrowLeft} label={t('К разделам справки')} onPress={() => setTopic(null)} />
              : <View style={styles.toolbarSpace} />}
            <Text accessibilityRole="header" style={[mono(500), styles.toolbarTitle, { color: ink }]}>{t('Справка')}</Text>
            <StageIconButton icon={X} label={t('Закрыть справку')} onPress={onClose} />
          </View>
          <ScrollView key={topic?.id || 'contents'} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
            {topic ? <>
              <Text accessibilityRole="header" style={[font('semibold'), styles.title, { color: ink }]}>{t(topic.title)}</Text>
              <Text style={[font('regular'), styles.summary, { color: soft }]}>{t(topic.summary)}</Text>
              {topic.sections.map(section => <View key={section.title} style={styles.section}>
                <Text accessibilityRole="header" style={[TYPE.sectionTitle, { color: ink }]}>{t(section.title)}</Text>
                {section.paragraphs.map(paragraph => <Text key={paragraph} selectable style={[font('regular'), styles.paragraph, { color: ink }]}>{t(paragraph)}</Text>)}
              </View>)}
              <AppPressable accessibilityRole="button" onPress={() => setTopic(null)} style={[styles.backLink, { borderColor: line }]}>
                <ChevronLeft size={18} color={ink} strokeWidth={1.6} />
                <Text style={[font('medium'), styles.backText, { color: ink }]}>{t('Все разделы справки')}</Text>
              </AppPressable>
            </> : <>
              <View accessible accessibilityRole="header" accessibilityLabel="TryLook" style={styles.masthead}>
                <Wordmark width={208} color={ink} />
              </View>
              <Text style={[font('regular'), styles.intro, { color: soft }]}>{lang === 'zh' ? HELP_INTRO_ZH : lang === 'en' ? HELP_INTRO_EN : HELP_INTRO}</Text>
              <View style={[styles.topics, { borderColor: line }]}>
                {topics.map(item => {
                  const Icon = icons[item.id] || BookOpen;
                  return <AppPressable key={item.id} accessibilityRole="button" accessibilityLabel={t(item.title)}
                    onPress={() => setTopic(item)} style={[styles.topic, { borderColor: line }]}>
                    {/* In a View: on the web a bare svg would paint under a surface laid out absolutely behind it. */}
                    <View><Icon size={22} color={ink} strokeWidth={1.4} /></View>
                    <View style={styles.topicText}>
                      <Text style={[font('medium'), styles.topicTitle, { color: ink }]}>{t(item.title)}</Text>
                      <Text style={[font('regular'), styles.topicSummary, { color: soft }]}>{t(item.summary)}</Text>
                    </View>
                    <ChevronRight size={16} strokeWidth={1.6} color={soft} />
                  </AppPressable>;
                })}
              </View>
            </>}
          </ScrollView>
        </View>
      </SafeAreaView>
      </StudioBackdrop>
    </SafeAreaProvider>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth },
  toolbarSpace: { width: 36, height: 36 },
  toolbarTitle: { flex: 1, minWidth: 0, fontSize: 11, lineHeight: 15, letterSpacing: 1.5, textTransform: 'uppercase', textAlign: 'center' },
  scroll: { paddingHorizontal: 20, paddingTop: 30, paddingBottom: 40 },
  masthead: { alignSelf: 'flex-start' },
  title: { fontSize: 34, lineHeight: 40, letterSpacing: -0.4 },
  intro: { fontSize: 15, lineHeight: 23, marginTop: 16, marginBottom: 26 },
  summary: { fontSize: 15, lineHeight: 22, marginTop: 12, marginBottom: 6 },
  topics: { borderBottomWidth: StyleSheet.hairlineWidth },
  topic: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, minHeight: 76, borderTopWidth: StyleSheet.hairlineWidth },
  topicText: { flex: 1, minWidth: 0, gap: 3 },
  topicTitle: { fontSize: 16, lineHeight: 21 },
  topicSummary: { fontSize: 13, lineHeight: 18 },
  section: { paddingTop: 28, gap: 10 },
  paragraph: { fontSize: 15, lineHeight: 24 },
  backLink: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 48, marginTop: 30, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
  backText: { flexShrink: 1, fontSize: 15, lineHeight: 21 },
});
