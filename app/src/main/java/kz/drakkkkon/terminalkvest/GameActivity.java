package kz.drakkkkon.terminalkvest;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Игра Twine со своими скриптами. Это чужой код, поэтому здесь отдельный WebView:
 * без моста Android, без доступа к файлам и к интернету.
 */
public class GameActivity extends Activity {
    private static final String POLICY = "default-src 'unsafe-inline' 'unsafe-eval' data: blob:; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";
    private static final String GUARD = "<script>['RTCPeerConnection','webkitRTCPeerConnection','WebTransport'].forEach(function(n){try{Object.defineProperty(window,n,{value:undefined})}catch(e){}})</script>";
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
                        Map<String, String> headers = new HashMap<>();
                        // setBlockNetworkLoads не останавливает WebSocket: это делает политика страницы
                        headers.put("Content-Security-Policy", POLICY);
                        headers.put("X-DNS-Prefetch-Control", "off");
                        return new WebResourceResponse("text/html", "utf-8", 200, "OK", headers, guarded(file));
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

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                // игре не хватило памяти: закрываем только её
                Toast.makeText(GameActivity.this, "Игра перестала отвечать и закрыта", Toast.LENGTH_LONG).show();
                finish();
                return true;
            }
        });
        setContentView(web);
        web.loadUrl("https://" + host + "/");
    }

    /** Вставляет в начало игры отключение WebRTC: политика страницы его не закрывает. */
    private static InputStream guarded(File file) throws IOException {
        byte[] bytes = new byte[(int) file.length()];
        try (DataInputStream in = new DataInputStream(new FileInputStream(file))) {
            in.readFully(bytes);
        }
        String html = new String(bytes, StandardCharsets.UTF_8);
        Matcher head = Pattern.compile("<head[^>]*>|<!doctype[^>]*>", Pattern.CASE_INSENSITIVE).matcher(html);
        int at = 0;
        while (head.find() && head.start() < 2000) {
            at = head.end();
            if (head.group().toLowerCase().startsWith("<head")) break;
        }
        return new ByteArrayInputStream((html.substring(0, at) + GUARD + html.substring(at)).getBytes(StandardCharsets.UTF_8));
    }

    // в фоне чужие скрипты и звук не должны работать
    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) {
            web.onPause();
            web.pauseTimers();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.resumeTimers();
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.resumeTimers();   // таймеры общие для всех WebView приложения
            web.destroy();
        }
        super.onDestroy();
    }
}
