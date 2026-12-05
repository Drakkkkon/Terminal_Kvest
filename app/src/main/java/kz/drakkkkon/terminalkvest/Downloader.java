package kz.drakkkkon.terminalkvest;

import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.net.URLDecoder;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Скачивает страницы и файлы квестов во временную папку; интерфейс забирает их по адресу __dl/номер. */
class Downloader {
    private static final long LIMIT = 40L * 1024 * 1024;
    private final ExecutorService pool = Executors.newFixedThreadPool(3);

    interface Done {
        void done(String error, String name);
    }

    static File file(File cache, int id) {
        return new File(cache, "dl-" + id);
    }

    WebResourceResponse open(File cache, String id) {
        try {
            return new WebResourceResponse("application/octet-stream", null, new FileInputStream(file(cache, Integer.parseInt(id))));
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
        }
    }

    void start(File cache, int id, String address, String agent, Done done) {
        pool.execute(() -> {
            try {
                done.done("", fetch(new URL(address), file(cache, id), agent));
            } catch (UnknownHostException e) {
                done.done("нет связи с сайтом, проверьте интернет", "");
            } catch (Exception e) {
                done.done(String.valueOf(e.getMessage()), "");
            }
        });
    }

    private String fetch(URL url, File target, String agent) throws IOException {
        for (int hop = 0; hop < 6; hop++) {
            // незащищённые ссылки открываются по https
            if (url.getProtocol().equals("http")) url = new URL("https", url.getHost(), url.getPort() == 80 ? -1 : url.getPort(), url.getFile());
            check(url);
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", agent);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                // адрес может прийти с русскими буквами в UTF-8, а заголовок читается как Latin-1
                String next = new String(c.getHeaderField("Location").getBytes(StandardCharsets.ISO_8859_1), StandardCharsets.UTF_8);
                url = new URL(new URL(url, next.replace(" ", "%20")).toString());
                url = new URL(ascii(url.toString()));
                continue;
            }
            if (code != 200) throw new IOException("сервер ответил " + code);
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(target)) {
                byte[] buf = new byte[16384];
                long total = 0;
                int n;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > LIMIT) throw new IOException("файл больше 40 МБ");
                    out.write(buf, 0, n);
                }
            }
            return name(url, c.getHeaderField("Content-Disposition"));
        }
        throw new IOException("слишком много переадресаций");
    }

    private static String ascii(String s) throws IOException {
        StringBuilder out = new StringBuilder();
        for (byte b : s.getBytes(StandardCharsets.UTF_8)) {
            if (b > 32) out.append((char) b);
            else out.append(String.format("%%%02X", b & 255));
        }
        return out.toString();
    }

    /** Только обычные сайты: никаких файлов и адресов домашней сети. */
    private static void check(URL url) throws IOException {
        if (!url.getProtocol().equals("https")) throw new IOException("такую ссылку скачать нельзя");
        for (InetAddress a : InetAddress.getAllByName(url.getHost())) {
            byte[] b = a.getAddress();
            boolean privateV6 = b.length == 16 && (b[0] & 0xfe) == 0xfc;                   // fc00::/7
            boolean carrier = b.length == 4 && (b[0] & 255) == 100 && (b[1] & 0xc0) == 64;  // 100.64.0.0/10
            boolean reserved = b.length == 4 && (b[0] == 0 || ((b[0] & 255) == 198 && (b[1] & 0xfe) == 18));
            boolean nat64 = b.length == 16 && b[0] == 0 && b[1] == 100 && (b[2] & 255) == 0xff && (b[3] & 255) == 0x9b && isLocal(b);
            if (reserved || nat64 || a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress() || a.isAnyLocalAddress() || a.isMulticastAddress() || privateV6 || carrier)
                throw new IOException("адрес локальной сети");
        }
    }

    /** Внутри NAT64 спрятан обычный адрес IPv4: локальные не пропускаем. */
    private static boolean isLocal(byte[] v6) throws UnknownHostException {
        InetAddress a = InetAddress.getByAddress(new byte[]{v6[12], v6[13], v6[14], v6[15]});
        return a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress() || a.isAnyLocalAddress();
    }

    private static String name(URL url, String disposition) {
        try {
            if (disposition != null) {
                Matcher m = Pattern.compile("filename\\*?=(?:UTF-8'')?\"?([^\";]+)", Pattern.CASE_INSENSITIVE).matcher(disposition);
                if (m.find()) return URLDecoder.decode(m.group(1).replace("+", "%2B"), "UTF-8");
            }
            String path = url.getPath();
            return URLDecoder.decode(path.substring(path.lastIndexOf('/') + 1).replace("+", "%2B"), "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }
}
