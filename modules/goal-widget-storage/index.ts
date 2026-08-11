import { Platform } from 'react-native';

type GoalWidgetStorageNative = {
  setSnapshot: (json: string, suiteName: string, fileName: string) => boolean;
  getSnapshot: (suiteName: string, fileName: string) => string | null;
  setPending: (json: string, suiteName: string) => void;
  getPending: (suiteName: string) => string | null;
  reloadWidgets: (kind?: string | null) => void;
};

let native: GoalWidgetStorageNative | null = null;

if (Platform.OS === 'ios') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireNativeModule } = require('expo-modules-core') as {
      requireNativeModule: <T>(name: string) => T;
    };
    native = requireNativeModule<GoalWidgetStorageNative>('GoalWidgetStorage');
  } catch {
    native = null;
  }
}

export default native;
