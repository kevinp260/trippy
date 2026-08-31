import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The application id is a permanent identifier: the Play Store listing, the
 * signing certificate, and the Google OAuth client are all bound to it, and it
 * cannot be changed after the first release. It is read from the environment
 * so no domain is baked into the repository, but whatever value is used for the
 * first upload is the value forever.
 */
const appId = process.env.MOBILE_APP_ID ?? "app.trippy.mobile";

/**
 * The WebView serves the app from https://localhost, so an http:// API — which
 * is what a local backend is — is blocked as mixed content before the network
 * security config is ever consulted. Opt in only for development builds; a
 * released app talks to an https API and must never carry this.
 */
const allowMixedContent = process.env.MOBILE_ALLOW_MIXED_CONTENT === "true";

const config: CapacitorConfig = {
  appId,
  appName: "Trippy",
  webDir: "www",

  android: {
    // https rather than the default capacitor:// scheme, so the WebView origin
    // is one Django's CORS configuration can name and Google's sign-in checks
    // will accept.
    androidScheme: "https",
    allowMixedContent,
  },

  server: {
    // Capacitor's fallback answers every extensionless path with the root
    // index.html, which for a Next export is the landing page's markup rather
    // than the requested screen's. NextExportRouteProcessor resolves those
    // paths properly instead.
    html5mode: false,
  },

  plugins: {
    SplashScreen: {
      // Hidden by the platform on its own. Holding it until the web layer
      // says it is ready would need the app to call SplashScreen.hide(), and
      // if that call never runs the app hangs on the logo with no way out.
      launchAutoHide: true,
      launchShowDuration: 600,
      backgroundColor: "#f7f9fc",
      showSpinner: false,
    },
  },
};

export default config;
