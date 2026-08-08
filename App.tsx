import { useEffect, useState, type ComponentProps } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useFonts, Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import {
  SourceSans3_400Regular,
  SourceSans3_600SemiBold,
  SourceSans3_700Bold,
} from '@expo-google-fonts/source-sans-3';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { TodayScreen } from './src/screens/TodayScreen';
import { PlanScreen } from './src/screens/PlanScreen';
import { ProofScreen } from './src/screens/ProofScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { handleAuthCallbackUrl } from './src/services/auth';
import {
  syncEveningReminders,
  syncMidnightReminders,
} from './src/services/notifications';
import * as Notifications from 'expo-notifications';
import { useAppStore } from './src/store';
import { useAuthStore } from './src/store/authStore';
import { colors } from './src/theme';

const Tab = createBottomTabNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: 'transparent',
    card: colors.paper,
    text: colors.ink,
    border: colors.line,
    primary: colors.accent,
  },
};

type IconName = ComponentProps<typeof Ionicons>['name'];

const TAB_ICONS: Record<string, { outline: IconName; filled: IconName }> = {
  Today: { outline: 'sunny-outline', filled: 'sunny' },
  Plan: { outline: 'create-outline', filled: 'create' },
  Proof: { outline: 'camera-outline', filled: 'camera' },
  History: { outline: 'time-outline', filled: 'time' },
  Settings: { outline: 'settings-outline', filled: 'settings' },
};

function TabBarIcon({
  routeName,
  color,
  focused,
}: {
  routeName: string;
  color: string;
  focused: boolean;
}) {
  const icons = TAB_ICONS[routeName] ?? { outline: 'ellipse-outline' as const, filled: 'ellipse' as const };
  return (
    <View style={styles.tabIconWrap}>
      <Ionicons name={focused ? icons.filled : icons.outline} size={24} color={color} />
    </View>
  );
}

function RootTabs() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarIcon: ({ color, focused }) => (
          <TabBarIcon routeName={route.name} color={color} focused={focused} />
        ),
        tabBarLabelStyle: {
          fontFamily: 'SourceSans3_600SemiBold',
          fontSize: 11,
          marginTop: 2,
        },
        // Let the bar grow with the home indicator; don't use a cramped fixed height.
        tabBarStyle: {
          backgroundColor: colors.mist,
          borderTopColor: colors.line,
          borderTopWidth: StyleSheet.hairlineWidth,
          paddingTop: 8,
          paddingBottom: bottomPad,
          minHeight: 56 + bottomPad,
        },
        tabBarItemStyle: {
          paddingTop: 4,
        },
      })}
    >
      <Tab.Screen name="Today" component={TodayScreen} options={{ title: 'Today' }} />
      <Tab.Screen name="Plan" component={PlanScreen} options={{ title: 'Plan' }} />
      <Tab.Screen name="Proof" component={ProofScreen} options={{ title: 'Proof' }} />
      <Tab.Screen name="History" component={HistoryScreen} options={{ title: 'History' }} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [hydrated, setHydrated] = useState(useAppStore.persist.hasHydrated());
  const [fontsLoaded] = useFonts({
    Fraunces_600SemiBold,
    SourceSans3_400Regular,
    SourceSans3_600SemiBold,
    SourceSans3_700Bold,
    // Required: custom useFonts can leave vector icons blank until this loads.
    ...Ionicons.font,
  });
  const eveningReminders = useAppStore((s) => s.settings.eveningReminders);
  const midnightReminder = useAppStore((s) => s.settings.midnightReminder);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const initAuth = useAuthStore((s) => s.init);

  useEffect(() => {
    const unsub = useAppStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useAppStore.persist.hasHydrated());
    return unsub;
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void initAuth();
  }, [hydrated, initAuth]);

  useEffect(() => {
    if (!hydrated) return;
    const onUrl = ({ url }: { url: string }) => {
      void (async () => {
        try {
          const session = await handleAuthCallbackUrl(url);
          if (session) {
            useAuthStore.setState({ session, user: session.user });
            try {
              await useAuthStore.getState().syncNow();
            } catch {
              /* sync optional */
            }
          }
        } catch {
          /* ignore non-auth links */
        }
      })();
    };
    const sub = Linking.addEventListener('url', onUrl);
    void Linking.getInitialURL().then((url) => {
      if (url) onUrl({ url });
    });
    return () => sub.remove();
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    (async () => {
      const ok = await syncEveningReminders(eveningReminders);
      if (!cancelled && eveningReminders && !ok) {
        updateSettings({ eveningReminders: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, eveningReminders, updateSettings]);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    (async () => {
      const ok = await syncMidnightReminders(midnightReminder);
      if (!cancelled && midnightReminder && !ok) {
        updateSettings({ midnightReminder: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, midnightReminder, updateSettings]);

  useEffect(() => {
    if (!hydrated) return;
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const kind = response.notification.request.content.data?.kind;
      if (kind !== 'midnight') return;
      void (async () => {
        try {
          const result = await useAppStore.getState().runEnforcement();
          if (result.enforcedDates.length === 0) return;
          // runEnforcement already fires local notify with exact Ft
        } catch {
          /* ignore */
        }
      })();
    });
    return () => sub.remove();
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const { session, syncNow, registerPush } = useAuthStore.getState();
      if (!session) return;
      void syncNow().catch(() => undefined);
      void registerPush().catch(() => undefined);
    });
    return () => sub.remove();
  }, [hydrated]);

  if (!fontsLoaded || !hydrated) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator color={colors.ink} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <LinearGradient colors={[colors.paper, colors.mist, colors.paperDeep]} style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['top']}>
          <NavigationContainer theme={navTheme}>
            <RootTabs />
          </NavigationContainer>
          <StatusBar style="dark" />
        </SafeAreaView>
      </LinearGradient>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paper,
  },
  tabIconWrap: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
