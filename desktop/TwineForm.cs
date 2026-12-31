using System;
using System.Drawing;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace TerminalQuest
{
    /// <summary>Игра Twine со своими скриптами. Это чужой код: отдельное окно и профиль, без моста, файлов и интернета.</summary>
    class TwineForm : Form
    {
        const string Policy = "default-src 'unsafe-inline' 'unsafe-eval' data: blob:; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";
        const string Guard = "<script>['RTCPeerConnection','webkitRTCPeerConnection','WebTransport'].forEach(function(n){try{Object.defineProperty(window,n,{value:undefined})}catch(e){}})</script>";
        readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.Black };

        public static async Task Open(Form owner, string id, string html)
        {
            if (!Regex.IsMatch(id, @"^[\w-]{1,40}$", RegexOptions.ECMAScript)) return;
            var f = new TwineForm { Text = "Terminal Quest: игра Twine", Size = owner.Size, StartPosition = FormStartPosition.CenterParent, Icon = owner.Icon, BackColor = Color.Black };
            f.Controls.Add(f.web); f.Show(owner);
            var host = "https://" + id.ToLowerInvariant().Replace('_', '-') + ".game.invalid/";
            // весь трафик, кроме самой игры, уходит в несуществующий прокси
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Data, "twine"), new CoreWebView2EnvironmentOptions("--proxy-server=127.0.0.1:9 --force-webrtc-ip-handling-policy=disable_non_proxied_udp"));
            await f.web.EnsureCoreWebView2Async(env);
            var c = f.web.CoreWebView2;
            c.Settings.AreDevToolsEnabled = false; c.Settings.AreHostObjectsAllowed = false; c.Settings.IsWebMessageEnabled = false; c.Settings.AreDefaultContextMenusEnabled = false; c.Settings.IsStatusBarEnabled = false;
            var page = Encoding.UTF8.GetBytes(Guarded(html));
            c.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            c.WebResourceRequested += (s, e) => e.Response = e.Request.Uri == host
                ? env.CreateWebResourceResponse(new MemoryStream(page), 200, "OK", "Content-Type: text/html; charset=utf-8\r\nContent-Security-Policy: " + Policy + "\r\nX-DNS-Prefetch-Control: off")
                : env.CreateWebResourceResponse(null, 403, "Forbidden", "");
            c.NavigationStarting += (s, e) => { if (e.Uri != host && !e.Uri.StartsWith(host + "#")) e.Cancel = true; };
            c.NewWindowRequested += (s, e) => e.Handled = true;
            c.PermissionRequested += (s, e) => e.State = CoreWebView2PermissionState.Deny;
            c.DownloadStarting += (s, e) => e.Cancel = true;
            c.Navigate(host);
        }

        static string Guarded(string html)
        {
            int at = 0;
            foreach (Match m in Regex.Matches(html.Substring(0, Math.Min(html.Length, 4000)), "<head[^>]*>|<!doctype[^>]*>", RegexOptions.IgnoreCase))
            {
                at = m.Index + m.Length;
                if (m.Value.StartsWith("<head", StringComparison.OrdinalIgnoreCase)) break;
            }
            return html.Insert(at, Guard);
        }
    }
}
