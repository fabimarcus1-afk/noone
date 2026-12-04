import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewProps } from 'react-native-webview';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const DEFAULT_APP_URL = 'https://vuna-final-halisi.vercel.app';

type WebViewInstance = WebView<Record<string, unknown>>;

function isPrivateLanHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  );
}

function resolveAppUrl(): { url: string; host: string; origin: string } {
  const raw = (process.env.EXPO_PUBLIC_APP_URL ?? DEFAULT_APP_URL).trim();
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' && isPrivateLanHost(parsed.hostname))
    ) {
      return { url: parsed.toString(), host: parsed.hostname, origin: parsed.origin };
    }
  } catch {
    // Fallback to default HTTPS backend URL
  }
  const fallback = new URL(DEFAULT_APP_URL);
  return { url: fallback.toString(), host: fallback.hostname, origin: fallback.origin };
}

function isAllowedInWebView(targetUrl: string, appHost: string, appOrigin: string): boolean {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.origin === appOrigin) {
      return true;
    }
    if (parsed.protocol !== 'https:') {
      return false;
    }
    const sameVercelHost =
      appHost.endsWith('.vercel.app') && parsed.hostname.endsWith('.vercel.app');
    return (
      parsed.hostname === appHost ||
      sameVercelHost ||
      parsed.hostname.endsWith('.supabase.co') ||
      parsed.hostname === 'accounts.google.com' ||
      parsed.hostname.endsWith('.google.com') ||
      parsed.hostname.endsWith('.gstatic.com')
    );
  } catch {
    return false;
  }
}

function VunaMobileShell() {
  const webViewRef = useRef<WebViewInstance>(null);
  const { url: appUrl, host: appHost, origin: appOrigin } = useMemo(() => resolveAppUrl(), []);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  useEffect(() => {
    const timer = setTimeout(() => {
      void SplashScreen.hideAsync().catch(() => undefined);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (
      Platform.OS === 'android' &&
      cameraPermission &&
      !cameraPermission.granted &&
      cameraPermission.canAskAgain
    ) {
      void requestCameraPermission();
    }
  }, [cameraPermission, requestCameraPermission]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [canGoBack]);

  const webViewProps: WebViewProps = {
    source: { uri: appUrl },
    style: styles.webView,
    javaScriptEnabled: true,
    domStorageEnabled: true,
    allowFileAccess: true,
    allowsInlineMediaPlayback: true,
    allowsBackForwardNavigationGestures: true,
    mediaPlaybackRequiresUserAction: false,
    mediaCapturePermissionGrantType: 'grantIfSameHostElseDeny',
    setSupportMultipleWindows: false,
    pullToRefreshEnabled: true,
    onLoadEnd: () => {
      setLoading(false);
      void SplashScreen.hideAsync().catch(() => undefined);
    },
    onError: () => {
      setLoading(false);
      setHasError(true);
      void SplashScreen.hideAsync().catch(() => undefined);
    },
    onHttpError: (event) => {
      if (event.nativeEvent.statusCode >= 500) {
        setLoading(false);
        setHasError(true);
      }
    },
    onNavigationStateChange: (navState) => {
      setCanGoBack(navState.canGoBack);
    },
    onShouldStartLoadWithRequest: (request) => {
      if (request.url === 'about:blank') return true;
      if (isAllowedInWebView(request.url, appHost, appOrigin)) {
        return true;
      }
      if (
        request.url.startsWith('https://') ||
        request.url.startsWith('mailto:') ||
        request.url.startsWith('tel:')
      ) {
        void Linking.openURL(request.url);
      }
      return false;
    },
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      {hasError ? (
        <View style={styles.errorContainer}>
          <Text style={styles.brandTitle}>Vuna Halisi</Text>
          <Text style={styles.errorHeading}>Connexion réseau indisponible</Text>
          <Text style={styles.errorText}>
            Vérifiez votre connexion Internet (Wi-Fi ou données mobiles) puis réessayez d’ouvrir
            votre espace agro-pastoral.
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            activeOpacity={0.85}
            onPress={() => {
              setHasError(false);
              setLoading(true);
              webViewRef.current?.reload();
            }}
          >
            <Text style={styles.retryButtonText}>Réessayer</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.webContainer}>
          <WebView<Record<string, unknown>> ref={webViewRef} {...webViewProps} />

          {loading && (
            <View style={styles.loadingOverlay} pointerEvents="none">
              <ActivityIndicator size="large" color="#ffffff" />
              <Text style={styles.loadingText}>Chargement de Vuna Halisi…</Text>
            </View>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <VunaMobileShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#104b35',
  },
  webContainer: {
    flex: 1,
    backgroundColor: '#f6f8f5',
  },
  webView: {
    flex: 1,
    backgroundColor: '#f6f8f5',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#104b35',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  errorContainer: {
    flex: 1,
    backgroundColor: '#104b35',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  brandTitle: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 18,
  },
  errorHeading: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  errorText: {
    color: '#d8ece2',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 24,
  },
  retryButton: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 12,
    minHeight: 48,
    justifyContent: 'center',
  },
  retryButtonText: {
    color: '#104b35',
    fontSize: 15,
    fontWeight: '700',
  },
});
