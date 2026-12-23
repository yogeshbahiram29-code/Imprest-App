package in.mahatransco.walchandnagar.officesuite;

import android.content.Context;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Bridges web `window.print()` calls inside Capacitor's Android WebView to the
 * native Android PrintManager ("Print / Save as PDF" system dialog).
 */
@CapacitorPlugin(name = "NativePrint")
public class PrintPlugin extends Plugin {

    @PluginMethod
    public void print(PluginCall call) {
        final String rawJob = call.getString("jobName", "MSETCL_Office_Suite");
        final String safeJob = (rawJob == null || rawJob.trim().isEmpty())
            ? "MSETCL_Office_Suite"
            : rawJob.trim().replaceAll("[^a-zA-Z0-9._\\- ]", "_");
        final String paperSize = call.getString("paperSize", "A4");
        final boolean landscape = Boolean.TRUE.equals(call.getBoolean("landscape", false));

        getBridge().executeOnMainThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                PrintManager printManager = (PrintManager) getContext().getSystemService(Context.PRINT_SERVICE);
                if (webView == null || printManager == null) {
                    notifyAfterPrint();
                    call.reject("Android print service is unavailable on this device.");
                    return;
                }

                PrintDocumentAdapter baseAdapter = webView.createPrintDocumentAdapter(safeJob);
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
                        baseAdapter.onFinish();
                        notifyAfterPrint();
                    }
                };

                PrintAttributes.MediaSize media = "Letter".equalsIgnoreCase(paperSize)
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
                notifyAfterPrint();
                call.reject("Could not open Android Print / Save PDF dialog: " + ex.getMessage(), ex);
            }
        });
    }

    private void notifyAfterPrint() {
        WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.post(() ->
                webView.evaluateJavascript("window.dispatchEvent(new Event('afterprint'));", null)
            );
        }
    }
}
