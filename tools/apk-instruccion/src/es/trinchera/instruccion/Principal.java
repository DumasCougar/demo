package es.trinchera.instruccion;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Instrucción como app de Android: enseña la web oficial, así que se actualiza sola. */
public class Principal extends Activity {
    static final String HOST = "dumascougar.github.io", RUTA = "/instruccion/", INICIO = "https://" + HOST + RUTA;
    static final int BARRAS = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | 0x10;   // 0x10: iconos oscuros también abajo
    // Lo que Chrome tiene y un WebView no: compartir y no apagar la pantalla
    static final String PUENTE = "(function(){if(window.__apk||!window.TrincheraApp)return;window.__apk=1;var A=window.TrincheraApp;"
        + "var def=function(k,v){try{Object.defineProperty(navigator,k,{value:v,configurable:true})}catch(e){}};"
        + "def('share',function(o){o=o||{};A.compartir(String(o.title||''),[o.text,o.url].filter(Boolean).join('\\n'));return Promise.resolve()});"
        + "def('standalone',true);"
        + "def('wakeLock',{request:function(){A.despierta(true);return Promise.resolve({released:false,release:function(){this.released=true;A.despierta(false);return Promise.resolve()},addEventListener:function(){},removeEventListener:function(){}})}});})();";
    WebView web; View completa; WebChromeClient.CustomViewCallback cierra; ValueCallback<Uri[]> elige;

    static boolean propia(Uri u) { return u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(RUTA); }

    /** Todo lo que no es Instrucción se abre fuera: Avanzada, Rancho, WhatsApp… */
    void fuera(String url) {
        if (url == null || url.startsWith("about:")) return;
        try {
            if (url.startsWith("intent:")) {
                Intent i = Intent.parseUri(url, Intent.URI_INTENT_SCHEME); String web = i.getStringExtra("browser_fallback_url");
                i.addCategory(Intent.CATEGORY_BROWSABLE); i.setComponent(null); i.setSelector(null);
                try { startActivity(i); } catch (ActivityNotFoundException e) { if (web != null && web.startsWith("https://")) fuera(web); }
                return;
            }
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url)); i.addCategory(Intent.CATEGORY_BROWSABLE); startActivity(i);
        } catch (Exception e) { android.widget.Toast.makeText(this, "No hay ninguna app para abrir esto", android.widget.Toast.LENGTH_LONG).show(); }
    }

    class Puente {
        @JavascriptInterface public void compartir(final String titulo, final String texto) {
            runOnUiThread(new Runnable() { public void run() {
                Intent i = new Intent(Intent.ACTION_SEND); i.setType("text/plain"); i.putExtra(Intent.EXTRA_SUBJECT, titulo); i.putExtra(Intent.EXTRA_TEXT, texto);
                startActivity(Intent.createChooser(i, null));
            } });
        }
        @JavascriptInterface public void despierta(final boolean si) {
            runOnUiThread(new Runnable() { public void run() {
                if (si) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } });
        }
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this); web.setBackgroundColor(0xFFF6F4EE); setContentView(web); getWindow().getDecorView().setSystemUiVisibility(BARRAS);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(true); s.setJavaScriptCanOpenWindowsAutomatically(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Puente(), "TrincheraApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { if (propia(Uri.parse(url))) return false; fuera(url); return true; }
            @Override public void onPageStarted(WebView v, String url, Bitmap f) { v.evaluateJavascript(PUENTE, null); }
            @Override public void onPageFinished(WebView v, String url) { v.evaluateJavascript(PUENTE, null); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                v.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><body style='background:#F6F4EE;color:#071230;font-family:sans-serif;text-align:center;padding:35vh 24px 0'><h2>Sin conexión, soldado</h2><p>La primera vez hace falta internet para abrir Instrucción.</p><p><a style='display:inline-block;background:#071230;color:#fff;padding:14px 28px;border-radius:12px;text-decoration:none' href='" + INICIO + "'>Reintentar</a></p>", "text/html", "utf-8", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onCreateWindow(WebView v, boolean dialogo, boolean gesto, Message m) {
                final WebView t = new WebView(Principal.this); t.getSettings().setJavaScriptEnabled(true);   // ventana de paso: solo sirve para saber a dónde va
                t.setWebViewClient(new WebViewClient() {
                    boolean ya;
                    @Override public boolean shouldOverrideUrlLoading(WebView w, String url) { ir(w, url); return true; }
                    @Override public void onPageStarted(WebView w, String url, Bitmap f) { if (!url.startsWith("about:")) { w.stopLoading(); ir(w, url); } }
                    void ir(final WebView w, String url) {
                        if (ya || url.startsWith("about:")) return; ya = true;
                        if (propia(Uri.parse(url))) web.loadUrl(url); else fuera(url);
                        w.post(new Runnable() { public void run() { w.destroy(); } });
                    }
                });
                ((WebView.WebViewTransport) m.obj).setWebView(t); m.sendToTarget(); return true;
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (elige != null) elige.onReceiveValue(null); elige = cb;
                try { startActivityForResult(p.createIntent(), 1); } catch (ActivityNotFoundException e) { elige = null; return false; }
                return true;
            }
            @Override public void onShowCustomView(View v, CustomViewCallback cb) {   // modo mesilla a pantalla completa
                if (completa != null) { cb.onCustomViewHidden(); return; }
                completa = v; cierra = cb; ((ViewGroup) getWindow().getDecorView()).addView(v, new ViewGroup.LayoutParams(-1, -1));
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
            }
            @Override public void onHideCustomView() {
                if (completa == null) return;
                ((ViewGroup) getWindow().getDecorView()).removeView(completa); completa = null; getWindow().getDecorView().setSystemUiVisibility(BARRAS); cierra.onCustomViewHidden();
            }
        });
        if (b == null || web.restoreState(b) == null) abre(getIntent());
    }
    void abre(Intent i) { Uri u = i == null ? null : i.getData(); web.loadUrl(propia(u) ? u.toString() : INICIO); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (propia(i.getData())) abre(i); }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    @Override protected void onActivityResult(int q, int r, Intent d) { if (q == 1 && elige != null) { elige.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r, d)); elige = null; } }

    /** «Atrás» lo gestiona la web (cierra hojas, vuelve a la pestaña anterior); si ya no tiene a dónde ir, se sale. */
    @Override public void onBackPressed() {
        if (completa != null) { web.evaluateJavascript("document.exitFullscreen&&document.exitFullscreen()", null); return; }
        if (!web.canGoBack()) { finish(); return; }
        web.goBack();
        web.postDelayed(new Runnable() { public void run() {
            web.evaluateJavascript("!!(history.state&&history.state.ins)", new ValueCallback<String>() { public void onReceiveValue(String v) { if ("false".equals(v)) finish(); } });
        } }, 350);
    }
    @Override protected void onDestroy() { ((ViewGroup) web.getParent()).removeView(web); web.destroy(); super.onDestroy(); }
}
