package in.mahatransco.walchandnagar.officesuite;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Renders standalone A4/Letter print HTML inside a dedicated offscreen WebView
 * (completely isolated from the mobile viewport, dark theme, and Material 3 CSS)
 * and sends it to Android's native PrintManager ("Print / Save as PDF" dialog).
 */
@CapacitorPlugin(name = "ImprestPrint")
public class ImprestPrintPlugin extends Plugin {

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private WebView activePrintWebView;

    @PluginMethod
    public void printHtml(PluginCall call) {
        final String html = call.getString("html", "");
        if (html == null || html.trim().isEmpty()) {
            notifyAfterPrint();
            call.reject("Print HTML is empty.");
            return;
        }

        final String rawJob = call.getString("jobName", "MSETCL_Office_Suite");
        final String safeJob = (rawJob == null || rawJob.trim().isEmpty())
            ? "MSETCL_Office_Suite"
            : rawJob.trim().replaceAll("[^a-zA-Z0-9._\\- ]", "_");
        final String orientation = call.getString("orientation", "portrait");
        final boolean landscape = "landscape".equalsIgnoreCase(orientation);
        final String paperSize = call.getString("paperSize", "A4");
        final boolean isLetter = "Letter".equalsIgnoreCase(paperSize);

        // 96 CSS px/in: A4 (8.27x11.69in) -> 794x1123; Letter (8.5x11in) -> 816x1056
        final int widthPx = isLetter ? (landscape ? 1056 : 816) : (landscape ? 1123 : 794);
        final int heightPx = isLetter ? (landscape ? 816 : 1056) : (landscape ? 794 : 1123);

        getBridge().executeOnMainThread(() -> {
            Activity activity = getActivity();
            if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
                notifyAfterPrint();
                call.reject("Activity is unavailable for printing.");
                return;
            }

            try {
                // Destroy any stale print WebView before creating a new one
                destroyPrintWebView(activePrintWebView);

                final WebView printWebView = new WebView(activity);
                activePrintWebView = printWebView;

                printWebView.setBackgroundColor(Color.WHITE);
                printWebView.setInitialScale(100);
                printWebView.setVerticalScrollBarEnabled(false);
                printWebView.setHorizontalScrollBarEnabled(false);

                WebSettings settings = printWebView.getSettings();
                settings.setJavaScriptEnabled(true);
                settings.setUseWideViewPort(true);
                settings.setLoadWithOverviewMode(true);
                settings.setDefaultTextEncodingName("UTF-8");
                settings.setTextZoom(100);
                settings.setAllowFileAccess(false);
                settings.setAllowContentAccess(false);
                settings.setDomStorageEnabled(false);

                printWebView.measure(
                    View.MeasureSpec.makeMeasureSpec(widthPx, View.MeasureSpec.EXACTLY),
                    View.MeasureSpec.makeMeasureSpec(heightPx, View.MeasureSpec.EXACTLY)
                );
                printWebView.layout(0, 0, widthPx, heightPx);

                final AtomicBoolean printStarted = new AtomicBoolean(false);
                final AtomicBoolean pageFinishedOnce = new AtomicBoolean(false);

                final Runnable triggerPrint = () -> {
                    if (!printStarted.compareAndSet(false, true)) {
                        return;
                    }
                    Activity act = getActivity();
                    if (act == null || act.isFinishing() || act.isDestroyed()) {
                        destroyPrintWebView(printWebView);
                        notifyAfterPrint();
                        call.reject("Activity closed before print dialog opened.");
                        return;
                    }
                    try {
                        PrintManager printManager = (PrintManager) act.getSystemService(Context.PRINT_SERVICE);
                        if (printManager == null) {
                            destroyPrintWebView(printWebView);
                            notifyAfterPrint();
                            call.reject("Android print service is unavailable on this device.");
                            return;
                        }

                        PrintDocumentAdapter baseAdapter = printWebView.createPrintDocumentAdapter(safeJob);
                        PrintDocumentAdapter wrappedAdapter = new PrintDocumentAdapter() {
                            @Override
                            public void onStart() {
                                baseAdapter.onStart();
                            }

                            @Override
                            public void onLayout(
                                PrintAttributes oldAttributes,
                                PrintAttributes newAttributes,
                                CancellationSignal cancellationSignal,
                                LayoutResultCallback callback,
                                Bundle extras
                            ) {
                                baseAdapter.onLayout(oldAttributes, newAttributes, cancellationSignal, callback, extras);
                            }

                            @Override
                            public void onWrite(
                                PageRange[] pages,
                                ParcelFileDescriptor destination,
                                CancellationSignal cancellationSignal,
                                WriteResultCallback callback
                            ) {
                                baseAdapter.onWrite(pages, destination, cancellationSignal, callback);
                            }

                            @Override
                            public void onFinish() {
                                try {
                                    baseAdapter.onFinish();
                                } finally {
                                    mainHandler.post(() -> destroyPrintWebView(printWebView));
                                    notifyAfterPrint();
                                }
                            }
                        };

                        PrintAttributes.MediaSize media = isLetter
                            ? PrintAttributes.MediaSize.NA_LETTER
                            : PrintAttributes.MediaSize.ISO_A4;
                        media = landscape ? media.asLandscape() : media.asPortrait();

                        PrintAttributes attrs = new PrintAttributes.Builder()
                            .setMediaSize(media)
                            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                            .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                            .build();

                        printManager.print(safeJob, wrappedAdapter, attrs);

                        JSObject ret = new JSObject();
                        ret.put("started", true);
                        call.resolve(ret);
                    } catch (Exception ex) {
                        destroyPrintWebView(printWebView);
                        notifyAfterPrint();
                        call.reject("Could not open Android Print / Save PDF dialog: " + ex.getMessage(), ex);
                    }
                };

                printWebView.addJavascriptInterface(new Object() {
                    @JavascriptInterface
                    public void onReady() {
                        mainHandler.post(() -> mainHandler.postDelayed(triggerPrint, 60));
                    }
                }, "ImprestPrintReady");

                printWebView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        if (!pageFinishedOnce.compareAndSet(false, true)) {
                            return;
                        }
                        // Fallback in case Google Fonts stall offline on substation networks
                        mainHandler.postDelayed(triggerPrint, 1800);

                        view.evaluateJavascript(
                            "(function(){" +
                            "var imgs = Array.prototype.slice.call(document.images || []);" +
                            "var waitImgs = Promise.all(imgs.map(function(img){" +
                            "  if (img.complete) return Promise.resolve();" +
                            "  return new Promise(function(r){" +
                            "    img.addEventListener('load', r, {once:true});" +
                            "    img.addEventListener('error', r, {once:true});" +
                            "  });" +
                            "}));" +
                            "var waitFonts = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(function(){}) : Promise.resolve();" +
                            "Promise.race([Promise.all([waitFonts, waitImgs]), new Promise(function(r){ setTimeout(r, 1500); })])" +
                            "  .then(function(){ if (window.ImprestPrintReady) window.ImprestPrintReady.onReady(); });" +
                            "})();",
                            null
                        );
                    }
                });

                printWebView.loadDataWithBaseURL("https://localhost/", html, "text/html", "UTF-8", null);
            } catch (Exception ex) {
                destroyPrintWebView(activePrintWebView);
                notifyAfterPrint();
                call.reject("Failed to prepare document for printing: " + ex.getMessage(), ex);
            }
        });
    }

    private void destroyPrintWebView(WebView view) {
        if (view == null) return;
        if (activePrintWebView == view) {
            activePrintWebView = null;
        }
        try {
            view.stopLoading();
            view.removeJavascriptInterface("ImprestPrintReady");
            view.setWebViewClient(new WebViewClient());
            view.loadUrl("about:blank");
            view.destroy();
        } catch (Exception ignored) {
            // Best-effort cleanup
        }
    }

    private void notifyAfterPrint() {
        WebView mainWebView = getBridge() != null ? getBridge().getWebView() : null;
        if (mainWebView != null) {
            mainWebView.post(() ->
                mainWebView.evaluateJavascript("window.dispatchEvent(new Event('afterprint'));", null)
            );
        }
    }

    @Override
    protected void handleOnDestroy() {
        mainHandler.post(() -> destroyPrintWebView(activePrintWebView));
        super.handleOnDestroy();
    }
}
