package kz.drakkkkon.terminalkvest;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Главный экран: интерфейс лежит в assets/www и показывается в WebView. */
public class MainActivity extends Activity {
    private static final String HOST = "app.terminalkvest.local";
    private static final int PICK = 1, SAVE = 2;
    private final Downloader downloader = new Downloader();

    private WebView web;
    private ValueCallback<Uri[]> filePick;
    private String pendingSave;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#ABA695"));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath() == null ? "" : u.getPath().substring(1);
                if (path.startsWith("__dl/")) return downloader.open(getCacheDir(), path.substring(5));
                try {
                    String type = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "text/javascript"
                            : path.endsWith(".css") ? "text/css" : path.endsWith(".wasm") ? "application/wasm" : path.endsWith(".png") ? "image/png" : path.endsWith(".woff2") ? "font/woff2" : "font/ttf";
                    return new WebResourceResponse(type, "utf-8", getAssets().open("www/" + path));
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                }
            }

            // страница интерфейса упала (например, кончилась память): открываем заново, а не закрываем приложение
            @Override
            public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail detail) {
                toast("Не хватило памяти, экран открыт заново");
                recreate();
                return true;
            }

            // Мост Android виден только своим страницам: никуда наружу этот WebView не уходит
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOST.equals(r.getUrl().getHost());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (filePick != null) filePick.onReceiveValue(null);
                filePick = cb;
                String[] wanted = p.getAcceptTypes();
                boolean picture = wanted != null && wanted.length > 0 && wanted[0].startsWith("image/");
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(picture ? "image/*" : "*/*");
                try {
                    startActivityForResult(i, PICK);
                } catch (Exception e) {
                    filePick = null;
                    return false;
                }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private class Bridge {
        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "?";
            }
        }

        @JavascriptInterface
        public void playHtml(String id, String html) {
            if (!id.matches("[\\w-]{1,40}")) return;
            try (OutputStream out = new java.io.FileOutputStream(new File(getCacheDir(), "game-" + id + ".html"))) {
                out.write(html.getBytes(StandardCharsets.UTF_8));
            } catch (IOException e) {
                runOnUiThread(() -> toast("Не удалось открыть игру"));
                return;
            }
            startActivity(new Intent(MainActivity.this, GameActivity.class).putExtra("id", id));
        }

        @JavascriptInterface
        public int versionCode() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
            } catch (Exception e) {
                return Integer.MAX_VALUE;
            }
        }

        @JavascriptInterface
        public void update(String url, String sha256) {
            runOnUiThread(() -> startUpdate(url, sha256));
        }

        @JavascriptInterface
        public void saveFile(String name, String content) {
            runOnUiThread(() -> {
                pendingSave = content;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(i, SAVE);
                } catch (Exception e) {
                    toast("Нет приложения для сохранения файлов");
                }
            });
        }

        @JavascriptInterface
        public void download(int id, String url) {
            String agent = "TerminalKvest/" + version() + " (Android)";
            downloader.start(getCacheDir(), id, url, agent, (error, name) -> runOnUiThread(() ->
                    web.evaluateJavascript("window.appDownloaded(" + id + "," + JSONObject.quote(error) + "," + JSONObject.quote(name) + ")", null)));
        }

        @JavascriptInterface
        public void release(int id) {
            Downloader.file(getCacheDir(), id).delete();
        }

        @JavascriptInterface
        public void colors(String bar, String bg, boolean lightBar, boolean lightBg) {
            runOnUiThread(() -> {
                getWindow().setStatusBarColor(Color.parseColor(bar));
                getWindow().setNavigationBarColor(Color.parseColor(bg));
                web.setBackgroundColor(Color.parseColor(bg));
                // на светлой полосе значки системы должны быть тёмными
                if (android.os.Build.VERSION.SDK_INT >= 30) {
                    WindowInsetsController c = getWindow().getInsetsController();
                    if (c != null) {
                        int status = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
                        int nav = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        c.setSystemBarsAppearance((lightBar ? status : 0) | (lightBg ? nav : 0), status | nav);
                    }
                } else {
                    int flags = (lightBar ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : 0) | (lightBg ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
                    getWindow().getDecorView().setSystemUiVisibility(flags);
                }
            });
        }
    }

    private void startUpdate(String url, String sha256) {
        if (!url.startsWith(Updater.SOURCE) || url.contains("..")) {
            updateState("error", "неверный адрес обновления");
            return;
        }
        if (!getPackageManager().canRequestPackageInstalls()) {
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                updateState("permission", "");
            } catch (Exception e) {
                updateState("error", "разрешите установку из этого приложения в настройках телефона");
            }
            return;
        }
        File apk = Downloader.file(getCacheDir(), 0);   // номер 0 занят обновлением
        downloader.start(getCacheDir(), 0, url, "TerminalKvest (Android)", (error, name) -> {
            String problem = error;
            try {
                if (problem.isEmpty() && !Updater.sha256(apk).equalsIgnoreCase(sha256)) problem = "файл повреждён, попробуйте ещё раз";
                if (problem.isEmpty()) Updater.install(getApplicationContext(), apk);
            } catch (Exception e) {
                problem = String.valueOf(e.getMessage());
            }
            apk.delete();
            String result = problem;
            runOnUiThread(() -> updateState(result.isEmpty() ? "install" : "error", result));
        });
    }

    private void updateState(String state, String message) {
        web.evaluateJavascript("window.appUpdate(" + JSONObject.quote(state) + "," + JSONObject.quote(message) + ")", null);
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK && filePick != null) {
            filePick.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null);
            filePick = null;
        } else if (request == SAVE && result == RESULT_OK && data != null && pendingSave != null) {
            try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                out.write(pendingSave.getBytes(StandardCharsets.UTF_8));
                toast("Файл сохранён");
            } catch (Exception e) {
                toast("Не удалось сохранить файл");
            }
            pendingSave = null;
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.appBack && window.appBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
}
