package kz.drakkkkon.terminalkvest;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;

/**
 * Игра Twine со своими скриптами. Это чужой код, поэтому здесь отдельный WebView:
 * без моста Android, без доступа к файлам и к интернету.
 */
public class GameActivity extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        String id = String.valueOf(getIntent().getStringExtra("id"));
        if (!id.matches("[\\w-]{1,40}")) {
            finish();
            return;
        }
        // у каждой игры свой адрес, поэтому сохранения разных игр не смешиваются
        String host = id.toLowerCase().replace('_', '-') + ".game.invalid";
        File file = new File(getCacheDir(), "game-" + id + ".html");
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (host.equals(r.getUrl().getHost()) && "/".equals(r.getUrl().getPath())) {
                    try {
                        return new WebResourceResponse("text/html", "utf-8", new FileInputStream(file));
                    } catch (IOException ignored) {
                        // ниже вернётся пустой ответ
                    }
                }
                return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !host.equals(r.getUrl().getHost());
            }
        });
        setContentView(web);
        web.loadUrl("https://" + host + "/");
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
