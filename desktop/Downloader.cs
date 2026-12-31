using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace TerminalQuest
{
    /// <summary>Загрузка квестов: только https, до 40 МБ, без адресов домашней сети. Правила те же, что на Android.</summary>
    class Downloader
    {
        const long Limit = 40L * 1024 * 1024;
        readonly string folder;
        static readonly HttpClient http;
        public class Result { public string Error = "", Name = ""; }

        static Downloader()
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            http = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false }) { Timeout = Timeout.InfiniteTimeSpan };
            http.DefaultRequestHeaders.UserAgent.ParseAdd("TerminalQuest/" + Program.Version + " (Windows)");
        }
        public Downloader(string folder)
        {
            this.folder = folder;
            try { if (Directory.Exists(folder)) Directory.Delete(folder, true); } catch { /* файл ещё занят установщиком */ }
        }
        public string FileOf(int id) => Path.Combine(folder, "dl-" + id);
        public void Release(int id) { try { File.Delete(FileOf(id)); } catch { /* удалится при следующем запуске */ } }

        public async Task<Result> Get(int id, string address)
        {
            // общий предел времени: сайт, который отдаёт по байту, не держит загрузку вечно
            using (var stop = new CancellationTokenSource(TimeSpan.FromMinutes(5)))
                try { Directory.CreateDirectory(folder); return new Result { Name = await Task.Run(() => Fetch(new Uri(address), FileOf(id), stop.Token)) }; }
                catch (OperationCanceledException) { return new Result { Error = "сайт отвечает слишком долго" }; }
                catch (HttpRequestException) { return new Result { Error = "нет связи с сайтом, проверьте интернет" }; }
                catch (SocketException) { return new Result { Error = "нет связи с сайтом, проверьте интернет" }; }
                catch (Exception e) { return new Result { Error = e.Message }; }
        }

        static async Task<string> Fetch(Uri url, string target, CancellationToken stop)
        {
            for (int hop = 0; hop < 6; hop++)
            {
                if (url.Scheme == "http") url = new UriBuilder(url) { Scheme = "https", Port = url.Port == 80 ? 443 : url.Port }.Uri;
                await Check(url);
                using (var r = await http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, stop))
                {
                    int code = (int)r.StatusCode;
                    if (code >= 300 && code < 400 && r.Headers.Location != null) { url = new Uri(url, r.Headers.Location); continue; }
                    if (code != 200) throw new IOException("сервер ответил " + code);
                    using (var input = await r.Content.ReadAsStreamAsync())
                    using (var output = File.Create(target))
                    {
                        var buf = new byte[81920]; long total = 0; int n;
                        while ((n = await input.ReadAsync(buf, 0, buf.Length, stop)) > 0)
                        {
                            if ((total += n) > Limit) throw new IOException("файл больше 40 МБ");
                            output.Write(buf, 0, n);
                        }
                    }
                    return NameOf(url, r.Content.Headers.TryGetValues("Content-Disposition", out var d) ? d.FirstOrDefault() : null);
                }
            }
            throw new IOException("слишком много переадресаций");
        }

        static async Task Check(Uri url)
        {
            if (url.Scheme != "https") throw new IOException("такую ссылку скачать нельзя");
            foreach (var a in await Dns.GetHostAddressesAsync(url.DnsSafeHost)) if (Local(a)) throw new IOException("адрес локальной сети");
        }
        internal static bool Local(IPAddress a)
        {
            if (a.IsIPv4MappedToIPv6) a = a.MapToIPv4();
            var b = a.GetAddressBytes();
            if (b.Length == 4)
                return b[0] == 0 || b[0] == 10 || b[0] == 127 || b[0] >= 224 || (b[0] == 100 && (b[1] & 0xC0) == 64) || (b[0] == 169 && b[1] == 254)
                    || (b[0] == 172 && (b[1] & 0xF0) == 16) || (b[0] == 192 && b[1] == 168) || (b[0] == 198 && (b[1] & 0xFE) == 18);
            if (b[0] == 0 && b[1] == 0x64 && b[2] == 0xFF && b[3] == 0x9B) return Local(new IPAddress(b.Skip(12).ToArray()));
            return IPAddress.IsLoopback(a) || a.Equals(IPAddress.IPv6Any) || a.IsIPv6LinkLocal || a.IsIPv6SiteLocal || a.IsIPv6Multicast || (b[0] & 0xFE) == 0xFC;
        }
        static string NameOf(Uri url, string disposition)
        {
            try
            {
                var m = Regex.Match(disposition ?? "", "filename\\*?=(?:UTF-8'')?\"?([^\";]+)", RegexOptions.IgnoreCase);
                return Path.GetFileName(Uri.UnescapeDataString(m.Success ? m.Groups[1].Value : url.AbsolutePath.Substring(url.AbsolutePath.LastIndexOf('/') + 1)));
            }
            catch { return ""; }
        }
        public static string Sha256(string file)
        {
            using (var s = SHA256.Create()) using (var f = File.OpenRead(file)) return string.Concat(s.ComputeHash(f).Select(x => x.ToString("x2")));
        }
    }
}
