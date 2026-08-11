import { useEffect, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, AppState, StyleSheet, View } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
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
import { CaptureScreen } from './src/screens/CaptureScreen';
import { FriendsScreen } from './src/screens/FriendsScreen';
import { FriendProfileScreen, type FriendsStackParamList } from './src/screens/FriendProfileScreen';
import { MoreScreen, type MoreStackParamList } from './src/screens/MoreScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { todayBudapest } from './src/domain/dates';
import { handleAuthCallbackUrl } from './src/services/auth';
import { acceptFriendInvite, friendlyRpcError } from './src/services/friends';
import {
  syncEveningReminders,
  syncMidnightReminders,
} from './src/services/notifications';
import * as Notifications from 'expo-notifications';
import { useAppStore } from './src/store';
import { useAuthStore } from './src/store/authStore';
import { subscribeWidgetAppState } from './src/services/widgetBridge';
import { colors } from './src/theme';

const Tab = createBottomTabNavigator();
const FriendsStackNav = createNativeStackNavigator<FriendsStackParamList>();
const MoreStackNav = createNativeStackNavigator<MoreStackParamList>();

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
  Capture: { outline: 'camera-outline', filled: 'camera' },
  Friends: { outline: 'people-outline', filled: 'people' },
  More: { outline: 'ellipsis-horizontal-circle-outline', filled: 'ellipsis-horizontal-circle' },
};

const stackScreenOptions = {
  headerStyle: { backgroundColor: colors.paper },
  headerTintColor: colors.ink,
  headerTitleStyle: {
    fontFamily: 'SourceSans3_600SemiBold' as const,
    fontSize: 17,
    color: colors.ink,
  },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: 'transparent' },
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

function FriendsStack() {
  return (
    <FriendsStackNav.Navigator screenOptions={stackScreenOptions}>
      <FriendsStackNav.Screen
        name="FriendsHome"
        component={FriendsScreen}
        options={{ headerShown: false }}
      />
      <FriendsStackNav.Screen
        name="FriendProfile"
        component={FriendProfileScreen}
        options={({ route }) => ({
          title: route.params.displayName || route.params.email || 'Friend',
        })}
      />
    </FriendsStackNav.Navigator>
  );
}

function MoreStack() {
  return (
    <MoreStackNav.Navigator screenOptions={stackScreenOptions}>
      <MoreStackNav.Screen
        name="MoreHome"
        component={MoreScreen}
        options={{ headerShown: false }}
      />
      <MoreStackNav.Screen name="History" component={HistoryScreen} options={{ title: 'History' }} />
      <MoreStackNav.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: 'Settings' }}
      />
    </MoreStackNav.Navigator>
  );
}

function RootTabs() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 12);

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
        tabBarStyle: {
          backgroundColor: colors.mist,
          borderTopColor: colors.line,
          borderTopWidth: StyleSheet.hairlineWidth,
          paddingTop: 10,
          paddingBottom: bottomPad,
          minHeight: 58 + bottomPad,
        },
        tabBarItemStyle: {
          paddingTop: 4,
        },
      })}
    >
      <Tab.Screen name="Today" component={TodayScreen} options={{ title: 'Today' }} />
      <Tab.Screen name="Capture" component={CaptureScreen} options={{ title: 'Capture' }} />
      <Tab.Screen name="Friends" component={FriendsStack} options={{ title: 'Friends' }} />
      <Tab.Screen name="More" component={MoreStack} options={{ title: 'More' }} />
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
          if (url.includes('friend-invite')) {
            const parsed = Linking.parse(url);
            const code =
              typeof parsed.queryParams?.code === 'string'
                ? parsed.queryParams.code
                : Array.isArray(parsed.queryParams?.code)
                  ? parsed.queryParams?.code[0]
                  : null;
            if (code && useAuthStore.getState().session) {
              try {
                const res = await acceptFriendInvite(code);
                Alert.alert(
                  'Friend added',
                  res.already
                    ? 'You were already friends.'
                    : `Connected with ${res.display_name ?? 'your friend'}.`,
                );
              } catch (e) {
                Alert.alert('Invite failed', friendlyRpcError(e));
              }
            } else if (code) {
              Alert.alert(
                'Sign in required',
                'Sign in under More → Settings, then open the invite link again.',
              );
            }
            return;
          }
          if (url.includes('://today') || url.includes('://widget')) {
            return;
          }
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
    return subscribeWidgetAppState({
      getTodayPlan: () => useAppStore.getState().plans[todayBudapest()],
      setGoalStatus: (date, goalId, status, via) => {
        useAppStore.getState().setGoalStatus(date, goalId, status, via);
      },
    });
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
