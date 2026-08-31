package app.trippy.mobile;

import android.content.Context;
import android.content.res.AssetManager;

import com.getcapacitor.ProcessedRoute;
import com.getcapacitor.RouteProcessor;

import java.io.IOException;
import java.io.InputStream;

/**
 * Maps a requested URL onto the file the static export actually produced.
 *
 * The web bundle is a Next.js static export: one directory per route, each
 * holding an index.html. Routes with a dynamic segment only exist under the
 * placeholder name that generateStaticParams supplied, so a request for
 * /trips/42/ has to be answered with /trips/_id/index.html. The page itself
 * reads the real id back out of the address bar.
 *
 * The literal path is always tried first, so concrete routes that look dynamic
 * — /trips/new/ is the one that matters — are never shadowed by the
 * placeholder.
 *
 * Capacitor's own html5mode fallback cannot do this job: it answers every
 * extensionless path with the root index.html, which is the landing page's
 * prerendered markup rather than the requested screen's. It is disabled in
 * capacitor.config.ts so that requests reach this class instead.
 */
public class NextExportRouteProcessor implements RouteProcessor {

    /** Where Capacitor unpacks the web bundle inside the APK. */
    private static final String ASSET_ROOT = "public";

    /**
     * Ordered longest-first: the two-parameter timeline route has to be tried
     * before the single-parameter trip route, or its second id collapses into
     * the first rule's tail.
     */
    private static final String[][] REWRITES = {
        { "^/trips/[^/]+/timeline/[^/]+(/.*)?$", "/trips/_id/timeline/_id$1" },
        { "^/trips/[^/]+(/.*)?$", "/trips/_id$1" },
        { "^/auth/reset-password/[^/]+(/.*)?$", "/auth/reset-password/_key$1" },
        { "^/auth/verify-email/[^/]+(/.*)?$", "/auth/verify-email/_key$1" },
        { "^/share/[^/]+(/.*)?$", "/share/_token$1" },
    };

    private final AssetManager assets;

    public NextExportRouteProcessor(Context context) {
        this.assets = context.getAssets();
    }

    @Override
    public ProcessedRoute process(String basePath, String path) {
        ProcessedRoute route = new ProcessedRoute();
        route.setAsset(true);

        // Capacitor calls this twice with different conventions. When it passes
        // a basePath it has already resolved the file it wants and only needs
        // the two joined; leave that case alone.
        if (basePath != null && !basePath.isEmpty()) {
            route.setPath(basePath + path);
            route.setIgnoreAssetPath(true);
            return route;
        }

        route.setPath(resolve(path));
        return route;
    }

    private String resolve(String path) {
        String candidate = withIndex(path);
        if (exists(candidate)) {
            return candidate;
        }

        for (String[] rewrite : REWRITES) {
            if (!path.matches(rewrite[0])) {
                continue;
            }
            String rewritten = withIndex(path.replaceAll(rewrite[0], rewrite[1]));
            if (exists(rewritten)) {
                return rewritten;
            }
        }

        // Nothing matched. Hand back the original so Capacitor reports its own
        // 404 rather than this class inventing one.
        return candidate;
    }

    /** A directory URL is served by the index.html inside it. */
    private String withIndex(String path) {
        if (path.endsWith("/")) {
            return path + "index.html";
        }
        return path;
    }

    private boolean exists(String path) {
        String assetPath = ASSET_ROOT + path;
        try (InputStream stream = assets.open(assetPath)) {
            return stream != null;
        } catch (IOException notFound) {
            return false;
        }
    }
}
