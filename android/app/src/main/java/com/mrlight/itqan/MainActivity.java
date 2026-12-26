package com.mrlight.itqan;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Affiche l'application web embarquée dans l'APK. Aucune permission, aucun accès réseau. */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final int PICK = 1, SAVE = 2;
    WebView web;
    ValueCallback<Uri[]> picked;
    String pending;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (b != null) pending = b.getString("pending");
        // Téléphone : portrait ; tablette : libre, avec double page à l'horizontale.
        if (getResources().getConfiguration().smallestScreenWidthDp < 600) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.sable));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);   // lecture du fichier choisi à l'import
        s.setTextZoom(100);
        s.setSupportZoom(false);
        web.addJavascriptInterface(new Bridge(), "ItqanApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String p = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
                try { return new WebResourceResponse(mime(p), "utf-8", getAssets().open("www" + p)); }
                catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picked != null) picked.onReceiveValue(null);
                picked = cb;
                // Tous les types : certains téléphones ne reconnaissent pas .json
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try { startActivityForResult(i, PICK); } catch (ActivityNotFoundException e) { picked = null; return false; }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    static String mime(String p) {
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".png")) return "image/png";
        return "application/json";
    }

    class Bridge {
        @JavascriptInterface public void save(String name, String text) {
            runOnUiThread(() -> {
                pending = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, SAVE); } catch (ActivityNotFoundException e) { saved(false); }
            });
        }
        @JavascriptInterface public void night(boolean on) {
            runOnUiThread(() -> {
                int c = on ? 0xFF14130F : getColor(R.color.sable);
                getWindow().setStatusBarColor(c); getWindow().setNavigationBarColor(c); web.setBackgroundColor(c);
                getWindow().getDecorView().setSystemUiVisibility(on ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
            });
        }
    }

    void saved(boolean ok) { pending = null; web.evaluateJavascript("window.itqanSaved&&itqanSaved(" + ok + ")", null); }

    @Override protected void onActivityResult(int req, int res, Intent d) {
        super.onActivityResult(req, res, d);
        Uri u = res == RESULT_OK && d != null ? d.getData() : null;
        if (req == PICK && picked != null) { picked.onReceiveValue(u == null ? null : new Uri[]{u}); picked = null; }
        if (req == SAVE) {
            boolean ok = false;
            if (u != null && pending != null) try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) {
                o.write(pending.getBytes(StandardCharsets.UTF_8)); ok = true;
            } catch (Exception e) { ok = false; }
            saved(ok);
        }
    }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); if (pending != null && pending.length() < 200000) b.putString("pending", pending); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.itqanBack?itqanBack():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }
    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
}
